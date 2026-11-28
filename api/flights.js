// Aviones en vuelo: redes comunitarias ADS-B (adsb.lol y airplanes.live) en las zonas de más tráfico del mundo
// (radio de 250 millas náuticas cada una). El CDN de Vercel guarda el resultado 60 s y lo
// renueva solo en segundo plano (stale-while-revalidate), así los datos siempre están frescos.
const ZONES = [
  [51.5, -0.5], [50.1, 8.6], [48.9, 2.4], [40.7, -73.9], [41.9, -87.8], [33.9, -118.2], [32.9, -97], [33.6, -84.4], [35.6, 139.8], [31.2, 121.5],
  [22.3, 113.9], [28.6, 77.1], [25.3, 55.4], [1.4, 104], [-23.4, -46.5], [-34.8, -58.5], [-33.9, 151.2], [19.4, -99.1], [52.3, 4.8], [40.5, -3.6],
  [41.8, 12.3], [48.4, 11.8], [55.6, 12.6], [41.3, 28.8], [55.8, 37.6], [52.2, 21], [37.9, 23.9], [38.9, -77.2], [28.4, -81.3], [37.6, -122.2],
  [47.4, -122.3], [39.8, -104.9], [33.4, -112], [29.8, -95.3], [43.7, -79.6], [44.9, -93.2], [40.1, 116.6], [37.5, 126.8], [13.7, 100.7], [19.1, 72.9],
  [24.9, 46.7], [30.1, 31.4], [-26.1, 28.2], [-6.1, 106.7], [-37.7, 144.8], [-33.4, -70.8], [4.7, -74.1], [-12, -77.1], [14.5, 121], [30.6, 104],
  [45.5, -73.7], [49.2, -123.2], [21.3, -157.9], [64.1, -21.9], [36.7, 3.2], [6.5, 3.3], [-1.3, 36.9], [-31.9, 115.9], [43.1, 141.4], [25.1, 121.2],
];
const sleep = ms => new Promise(r => setTimeout(r, ms));

export default async function handler(req, res) {
  const end = Date.now() + 48000, seen = new Map();
  const add = list => { for (const a of list) { if (a.lat == null || a.lon == null || a.alt_baro === 'ground' || !a.hex) continue; seen.set(a.hex, a); } };
  const get = async (url, [la, lo]) => {
    for (let i = 0; i < 3 && Date.now() < end; i++) {
      try {
        const r = await fetch(url(la, lo), { headers: { 'User-Agent': 'PlanetaEnVivo/1.1' }, signal: AbortSignal.timeout(10000) });
        if (r.status === 429) { await sleep(1500 * (i + 1)); continue; }
        return r.ok ? (await r.json()).ac || [] : [];
      } catch { await sleep(300); }
    }
    return [];
  };
  // Dos redes comunitarias ADS-B gratuitas trabajan en paralelo sobre la misma lista de zonas:
  // adsb.lol la toma desde el principio y airplanes.live desde el final (pide 1 por segundo).
  const queue = [...ZONES];
  const adsbLol = async () => { while (queue.length && Date.now() < end) add(await get((la, lo) => `https://api.adsb.lol/v2/lat/${la}/lon/${lo}/dist/250`, queue.shift())); };
  const airplanesLive = async () => { while (queue.length && Date.now() < end) { const t = Date.now(); add(await get((la, lo) => `https://api.airplanes.live/v2/point/${la}/${lo}/250`, queue.pop())); await sleep(Math.max(0, 1100 - (Date.now() - t))); } };
  await Promise.all([adsbLol(), adsbLol(), adsbLol(), airplanesLive()]);
  // [lat, lng, altura (m), rumbo (°), velocidad (m/s), vuelo, matrícula, modelo, hex, descripción, operador, squawk, emergencia, ascenso (ft/min)]
  const states = [...seen.values()].map(a => [
    +a.lat.toFixed(3), +a.lon.toFixed(3),
    Math.round((+a.alt_baro || +a.alt_geom || 0) * 0.3048),
    Math.round(a.track ?? a.true_heading ?? 0),
    Math.round((a.gs || 0) * 0.5144),
    (a.flight || '').trim(), a.r || null, a.t || null, a.hex,
    a.desc || null, a.ownOp || null, a.squawk || null,
    a.emergency && a.emergency !== 'none' ? a.emergency : null,
    Math.round(a.baro_rate ?? a.geom_rate ?? 0),
  ]);
  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=600, stale-if-error=86400');
  if (!states.length) { res.setHeader('Cache-Control', 'no-store'); return res.status(503).json({ error: 'sin datos', states: [], time: Math.floor(Date.now() / 1000) }); }
  if (new URL(req.url, 'http://x').searchParams.has('resumen')) return res.status(200).json({ time: Math.floor(Date.now() / 1000), aviones: states.length, ejemplo: states.slice(0, 3) });
  res.status(200).json({ time: Math.floor(Date.now() / 1000), states });
}
