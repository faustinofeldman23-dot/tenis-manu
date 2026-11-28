import { tr, anyFailed } from './_tr.js';
// Datos extra de un avión: ruta (origen y destino), aerolínea y foto, desde adsbdb.com.
// Se guarda 6 horas en el CDN para no pedir lo mismo dos veces.
export default async function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams;
  const cs = (q.get('cs') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  const hex = (q.get('hex') || '').toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, 6);
  const get = u => fetch(u, { headers: { 'User-Agent': 'PlanetaEnVivo/1.2' }, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [route, ac] = await Promise.all([
    cs.length >= 3 ? get(`https://api.adsbdb.com/v0/callsign/${cs}`) : null,
    hex.length === 6 ? get(`https://api.adsbdb.com/v0/aircraft/${hex}`) : null,
  ]);
  const fr = route?.response?.flightroute, a = ac?.response?.aircraft;
  const ap = x => x && { name: x.name, city: x.municipality, iata: x.iata_code, icao: x.icao_code, country: x.country_name, cc: x.country_iso_name, lat: x.latitude, lng: x.longitude };
  const o = ap(fr?.origin), d = ap(fr?.destination);
  // Nombres de aeropuertos y países en español
  const tt = await tr([o?.name, d?.name, o?.country, d?.country, a?.registered_owner_country_name]), [on, dn, oc, dc, ow] = tt;
  if (o) { o.name = on; o.country = oc; } if (d) { d.name = dn; d.country = dc; }
  res.setHeader('Cache-Control', anyFailed(tt) ? 'public, max-age=60, s-maxage=120' : 'public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400');
  res.status(200).json({
    airline: fr?.airline?.name || null,
    origin: o, destination: d,
    aircraft: a ? { type: a.type, maker: a.manufacturer, owner: a.registered_owner, ownerCountry: ow, reg: a.registration, photo: a.url_photo_thumbnail || a.url_photo || null } : null,
  });
}
