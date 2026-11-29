// Nubes reales del planeta (mosaico de satélites meteorológicos, se actualiza cada ~3 horas).
// Fuente: clouds.matteason.co.uk (imágenes de EUMETSAT y NOAA). Se sirve desde acá para que
// el navegador la pueda usar como textura sin problemas, y el CDN la guarda 3 horas.
export default async function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams, w = q.get('size') === '4096' ? 4096 : 2048;
  try {
    const r = await fetch(`https://clouds.matteason.co.uk/images/${w}x${w / 2}/clouds.jpg`, { headers: { 'User-Agent': 'PlanetaEnVivo/1.4' }, signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error(r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (q.has('check')) return res.status(200).json({ ok: true, bytes: buf.length, type: r.headers.get('content-type'), modified: r.headers.get('last-modified') });
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=10800, stale-while-revalidate=21600, stale-if-error=86400');
    res.status(200).send(buf);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store'); res.status(503).json({ error: String(e) });
  }
}
