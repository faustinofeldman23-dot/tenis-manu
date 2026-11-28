// Viento de todo el planeta: grilla de 10° con viento y temperatura actuales (Open-Meteo).
// Se renueva cada 3 horas en el CDN para no pasarse del límite gratuito.
export default async function handler(req, res) {
  const lats = [], lngs = [];
  for (let la = -70; la <= 70; la += 10) for (let lo = -180; lo < 180; lo += 10) { lats.push(la); lngs.push(lo); }
  const chunks = [];
  for (let i = 0; i < lats.length; i += 180) chunks.push([lats.slice(i, i + 180), lngs.slice(i, i + 180)]);
  try {
    const parts = await Promise.all(chunks.map(([a, b]) => fetch(`https://api.open-meteo.com/v1/forecast?latitude=${a.join(',')}&longitude=${b.join(',')}&current=wind_speed_10m,wind_direction_10m,temperature_2m&wind_speed_unit=kmh`, { signal: AbortSignal.timeout(25000) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })));
    const all = parts.flat();
    // [velocidad km/h, dirección de donde viene (°), temperatura °C] en el mismo orden que la grilla
    const g = all.map(x => [Math.round(x.current?.wind_speed_10m ?? 0), Math.round(x.current?.wind_direction_10m ?? 0), Math.round(x.current?.temperature_2m ?? 0)]);
    if (g.length !== lats.length) throw new Error('grilla incompleta');
    res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=10800, stale-while-revalidate=43200, stale-if-error=172800');
    res.status(200).json({ time: Date.now(), lat0: -70, lng0: -180, step: 10, rows: 15, cols: 36, g });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store'); res.status(503).json({ error: String(e) });
  }
}
