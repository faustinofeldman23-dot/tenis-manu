// Auroras en vivo: pronóstico de 30 minutos de la NOAA (modelo OVATION), cada 10 minutos.
export default async function handler(req, res) {
  try {
    const r = await fetch('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', { headers: { 'User-Agent': 'PlanetaEnVivo/1.3' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    // [lat, lng, probabilidad %] solo donde hay chances reales de ver aurora
    const pts = d.coordinates.filter(c => c[2] >= 8).map(([lon, lat, p]) => [lat, lon > 180 ? lon - 360 : lon, p]);
    const north = Math.max(0, ...pts.filter(p => p[0] > 0).map(p => p[2])), south = Math.max(0, ...pts.filter(p => p[0] < 0).map(p => p[2]));
    res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600, stale-while-revalidate=3600, stale-if-error=86400');
    res.status(200).json({ obs: d['Observation Time'], forecast: d['Forecast Time'], north, south, pts });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store'); res.status(503).json({ error: String(e), pts: [] });
  }
}
