// Órbitas (TLE) de los satélites activos, de CelesTrak. Antes estaban fijas en un archivo y se iban
// desactualizando; ahora se bajan solas y el CDN las renueva cada 6 horas en segundo plano.
// ?n=2000 devuelve una muestra más chica (para celulares).
export default async function handler(req, res) {
  const n = Math.max(200, Math.min(20000, parseInt(new URL(req.url, 'http://x').searchParams.get('n')) || 20000));
  try {
    const r = await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle', { headers: { 'User-Agent': 'PlanetaEnVivo/1.1' }, signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error(r.status);
    const lines = (await r.text()).trim().split(/\r?\n/), out = [];
    const recs = [];
    for (let i = 0; i + 2 < lines.length + 1; i += 3) if (lines[i + 1]?.startsWith('1 ') && lines[i + 2]?.startsWith('2 ')) recs.push([lines[i].trim(), lines[i + 1], lines[i + 2]]);
    if (recs.length < 100) throw new Error('pocos datos');
    // Las estaciones espaciales y el Hubble van siempre; del resto se toma una muestra pareja
    const KEY = /ZARYA|TIANHE|^HST$/, key = recs.filter(r => KEY.test(r[0])), rest = recs.filter(r => !KEY.test(r[0]));
    for (const r of key) out.push(r.join('\n'));
    const step = Math.max(1, rest.length / n);
    for (let k = 0; k < rest.length; k += step) out.push(rest[Math.floor(k)].join('\n'));
    res.setHeader('X-Total-Sats', String(recs.length));
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400, stale-if-error=604800');
    res.status(200).send(out.join('\n'));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).send('');
  }
}
