// Noticias internacionales en español: junta los RSS de varios medios. El CDN las guarda
// 5 minutos y las renueva solo en segundo plano.
const FEEDS = [
  ['BBC Mundo', 'https://feeds.bbci.co.uk/mundo/rss.xml'],
  ['El País', 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/internacional/portada'],
  ['France 24', 'https://www.france24.com/es/rss'],
  ['DW', 'https://rss.dw.com/xml/rss-sp-all'],
  ['Euronews', 'https://es.euronews.com/rss'],
  ['Europa Press', 'https://www.europapress.es/rss/rss.aspx?ch=00069'],
];
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const clean = s => (s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)
  .replace(/\s+/g, ' ').trim();
const tag = (x, t) => clean(x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i'))?.[1]);
const img = x => (x.match(/<media:content[^>]+url="([^"]+)"/i) || x.match(/<media:thumbnail[^>]+url="([^"]+)"/i) || x.match(/<enclosure[^>]+url="([^"]+)"[^>]*type="image/i) || x.match(/<img[^>]+src="([^"]+)"/i))?.[1]?.replace(/&amp;/g, '&') || '';

async function feed([source, url]) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 PlanetaEnVivo' }, signal: AbortSignal.timeout(9000) });
  const xml = await r.text();
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(([x]) => ({
    title: tag(x, 'title'),
    desc: tag(x, 'description').slice(0, 400),
    url: tag(x, 'link') || (x.match(/<guid[^>]*>(https?:[^<]+)<\/guid>/i)?.[1] ?? ''),
    domain: source,
    img: img(x),
    time: new Date(tag(x, 'pubDate') || tag(x, 'dc:date') || Date.now()).toISOString(),
  })).filter(a => a.title && a.url).slice(0, 30);
}

export default async function handler(req, res) {
  const all = (await Promise.allSettled(FEEDS.map(feed))).flatMap(r => r.status === 'fulfilled' ? r.value : []);
  const day = Date.now() - 2 * 864e5;
  const articles = all.filter(a => Date.parse(a.time) > day).sort((a, b) => Date.parse(b.time) - Date.parse(a.time)).slice(0, 150);
  res.setHeader('Cache-Control', articles.length ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=1800, stale-if-error=86400' : 'no-store');
  if (new URL(req.url, 'http://x').searchParams.has('resumen')) return res.status(200).json({ notas: articles.length, porMedio: Object.fromEntries(FEEDS.map(([f]) => [f, articles.filter(a => a.domain === f).length])), ejemplo: articles.slice(0, 2) });
  res.status(articles.length ? 200 : 503).json({ time: Date.now(), articles });
}
