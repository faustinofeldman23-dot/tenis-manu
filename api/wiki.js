import { tr, anyFailed } from './_tr.js';
// Wikipedia: titulares del mundo (de la edición en inglés, traducidos), lo más leído y "un día como hoy" en español.
export default async function handler(req, res) {
  const d = new Date(), p = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`;
  const get = u => fetch(u, { headers: { 'User-Agent': 'PlanetaEnVivo/1.3 (sitio educativo)' }, signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const strip = h => String(h || '').replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const [en, es] = await Promise.all([get('https://api.wikimedia.org/feed/v1/wikipedia/en/featured/' + p), get('https://api.wikimedia.org/feed/v1/wikipedia/es/featured/' + p)]);
  const raw = (en.news || []).map(n => ({ text: strip(n.story), link: n.links?.[0]?.content_urls?.desktop?.page, img: n.links?.find(l => l.thumbnail)?.thumbnail?.source }));
  const texts = await tr(raw.map(n => n.text));
  raw.forEach((n, i) => { n.text = texts[i]; });
  // "Un día como hoy": si no hay en español, se traduce el de inglés
  let fail = anyFailed(texts);
  let otd = (es.onthisday || []).slice(0, 6).map(o => ({ year: o.year, text: o.text }));
  if (!otd.length) { const e = (en.onthisday || []).slice(0, 6); const t = await tr(e.map(o => o.text)); otd = e.map((o, i) => ({ year: o.year, text: t[i] })); fail = fail || anyFailed(t); }
  const mostread = (es.mostread?.articles || []).slice(0, 8).map(a => ({ title: a.normalizedtitle, views: a.views, url: a.content_urls?.desktop?.page, desc: a.description }));
  res.setHeader('Cache-Control', fail ? 'public, max-age=60, s-maxage=120' : 'public, max-age=900, s-maxage=3600, stale-while-revalidate=21600, stale-if-error=86400');
  res.status(200).json({ news: raw, otd, mostread });
}
