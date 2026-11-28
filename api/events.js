import { tr } from './_tr.js';
// Eventos naturales abiertos de la NASA (EONET) con los títulos traducidos al español.
export default async function handler(req, res) {
  try {
    const r = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=21', { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    const titles = await tr(d.events.map(e => e.title));
    d.events.forEach((e, i) => { e.title = titles[i]; });
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600, stale-if-error=86400');
    res.status(200).json({ events: d.events });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store'); res.status(503).json({ error: String(e), events: [] });
  }
}
