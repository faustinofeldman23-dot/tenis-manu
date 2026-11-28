// Barcos con AIS en el mar Báltico (datos abiertos de Digitraffic, Finlandia).
// Se achica la respuesta (de varios MB a unos pocos cientos de KB) para que cargue rápido en el celu,
// y el CDN la renueva sola cada 2 minutos en segundo plano.
export default async function handler(req, res) {
  try {
    const r = await fetch('https://meri.digitraffic.fi/api/ais/v1/locations', {
      headers: { 'Accept-Encoding': 'gzip', 'Digitraffic-User': 'PlanetaEnVivo/1.1' },
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json(), cut = Date.now() - 3600e3;
    // [lat, lng, velocidad (nudos), rumbo (°), mmsi]
    const ships = d.features.filter(f => f.properties.timestampExternal > cut && f.geometry?.coordinates).map(f => {
      const [lng, lat] = f.geometry.coordinates, p = f.properties;
      return [+lat.toFixed(4), +lng.toFixed(4), +(p.sog ?? 0).toFixed(1), Math.round(p.cog ?? p.heading ?? 0), f.mmsi ?? p.mmsi];
    });
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=900, stale-if-error=86400');
    res.status(200).json({ time: Date.now(), ships });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ error: String(e), ships: [] });
  }
}
