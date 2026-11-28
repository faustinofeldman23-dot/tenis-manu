import { tr, anyFailed, ORBITS, NATS } from './_tr.js';
// Espacio en vivo: próximos lanzamientos de cohetes y personas en el espacio (The Space Devs)
// y asteroides que pasan cerca de la Tierra (NASA/JPL). Se guarda 1 hora en el CDN.
const diag = {};
const get = (u, ms = 20000) => fetch(u, { headers: { 'User-Agent': 'PlanetaEnVivo/1.3', Accept: 'application/json' }, signal: AbortSignal.timeout(ms) })
  .then(r => { diag[u.split('/')[2] + u.split('?')[0].slice(-22)] = r.status; return r.ok ? r.json() : null; })
  .catch(e => { diag[u.split('/')[2] + u.split('?')[0].slice(-22)] = String(e).slice(0, 80); return null; });
// Si el servidor principal nos limita, usamos el de desarrollo (mismos datos, sin límite)
const getLL = async path => (await get('https://ll.thespacedevs.com' + path)) || get('https://lldev.thespacedevs.com' + path);
const img = x => typeof x === 'string' ? x : x?.thumbnail_url || x?.image_url || null;

export default async function handler(req, res) {
  const [ln, as, cad] = await Promise.all([
    getLL('/2.3.0/launches/upcoming/?limit=12&mode=normal&hide_recent_previous=true'),
    getLL('/2.3.0/astronauts/?in_space=true&limit=40&mode=normal'),
    get('https://ssd-api.jpl.nasa.gov/cad.api?date-min=now&date-max=%2B60&dist-max=0.05&sort=dist&fullname=true'),
  ]);
  const launches = (ln?.results || []).map(l => ({
    id: l.id, name: l.name, net: l.net, status: l.status?.abbrev || l.status?.name || '', statusName: l.status?.name || '',
    provider: l.launch_service_provider?.name || '', rocket: l.rocket?.configuration?.full_name || l.rocket?.configuration?.name || '',
    mission: l.mission?.name || '', desc: (l.mission?.description || '').slice(0, 400), orbit: l.mission?.orbit?.name || '',
    pad: l.pad?.name || '', place: l.pad?.location?.name || '', cc: l.pad?.country?.alpha_2_code || l.pad?.location?.country?.alpha_2_code || l.pad?.country_code || '',
    lat: +l.pad?.latitude, lng: +l.pad?.longitude, img: img(l.image) || img(l.rocket?.configuration?.image),
    video: (l.vid_urls || l.vidURLs || []).map(v => v.url || v).find(Boolean) || null,
    prob: l.probability ?? null,
  })).filter(l => isFinite(l.lat) && isFinite(l.lng));
  const people = (as?.results || []).filter(a => !/non-human/i.test(a.type?.name || '')).map(a => ({
    name: a.name, agency: a.agency?.abbrev || a.agency?.name || '', img: img(a.image) || a.profile_image_thumbnail || a.profile_image || null,
    nat: Array.isArray(a.nationality) ? a.nationality.map(n => n.nationality_name || n.name || n).join(', ') : a.nationality || '',
    days: a.time_in_space || null, flights: a.flights_count ?? null, job: a.type?.name || '',
  }));
  let asteroids = [];
  if (cad?.data) {
    const f = Object.fromEntries(cad.fields.map((k, i) => [k, i]));
    asteroids = cad.data.slice(0, 15).map(r => {
      const h = +r[f.h], dkm = +r[f.dist] * 149597870.7, size = h ? 1329 / Math.sqrt(0.14) * Math.pow(10, -h / 5) * 1000 : null;
      return { name: (r[f.fullname] || r[f.des]).trim(), date: r[f.cd], km: Math.round(dkm), lunar: +(dkm / 384400).toFixed(2), kms: +(+r[f.v_rel]).toFixed(1), size: size ? Math.round(size) : null };
    });
  }
  // Si algo falló, no lo guardamos tanto tiempo en el CDN, así se reintenta pronto
  // Todo en español
  const STATUS = { 'Go for Launch': 'Listo para despegar', 'To Be Confirmed': 'A confirmar', 'To Be Determined': 'Fecha a definir', 'On Hold': 'En espera', 'Launch in Flight': 'En vuelo', 'Launch Successful': 'Lanzamiento exitoso', 'Launch Failure': 'Lanzamiento fallido', 'Partial Failure': 'Falla parcial', 'Payload Deployed': 'Carga desplegada' };
  for (const l of launches) {
    l.statusName = STATUS[l.statusName] || l.statusName; l.orbit = ORBITS[l.orbit] || l.orbit;
    l.mission = l.mission.replace(/Unknown Payload/i, 'Carga desconocida'); l.name = l.name.replace(/Unknown Payload/i, 'Carga desconocida');
    if (/^Details TBD\.?$/i.test(l.desc)) l.desc = 'Todavía no se conocen los detalles.';
  }
  for (const l of launches) {
    for (const k of ['name', 'rocket', 'mission']) l[k] = l[k].replace(/Long March/g, 'Larga Marcha');
    l.pad = l.pad.replace(/^Space Launch Complex/i, 'Complejo de Lanzamiento Espacial').replace(/^Launch Complex/i, 'Complejo de Lanzamiento').replace(/^Launch Area/i, 'Área de lanzamiento').replace(/^Launch Pad/i, 'Plataforma').replace(/^Unknown Pad$/i, 'Plataforma a confirmar').replace(/^Commercial LC-/i, 'Complejo comercial ').replace(/\(launch location (\d+)\)/i, '(punto de lanzamiento $1)').replace(/^South China Sea/i, 'Mar de China Meridional').replace(/^Yellow Sea/i, 'Mar Amarillo');
  }
  const [descs, places, orbits, provs] = await Promise.all([tr(launches.map(l => l.desc)), tr(launches.map(l => l.place)), tr(launches.map(l => l.orbit)), tr(launches.map(l => /^(SpaceX|Rocket Lab|Arianespace|Blue Origin|ExPace|CAS Space|Galactic Energy|LandSpace|ISRO|JAXA|Roscosmos|NASA|United Launch Alliance.*)$/.test(l.provider) ? '' : l.provider))]);
  const trFail = anyFailed(descs, places, orbits, provs);
  launches.forEach((l, i) => { l.desc = descs[i]; l.place = places[i]; l.orbit = orbits[i]; if (provs[i]) l.provider = provs[i]; });
  // Países conocidos con diccionario; el resto con el traductor
  const raw = people.map(p => p.nat.split(', ')), unk = [...new Set(raw.flat().filter(n => n && !NATS[n]))], tu = await tr(unk);
  const M = Object.fromEntries(unk.map((n, i) => [n, (tu[i] || n).replace(/^\p{Ll}/u, c => c.toUpperCase())]));
  people.forEach((p, i) => { p.nat = raw[i].map(n => NATS[n] || M[n] || n).join(', '); });
  const ok = launches.length || people.length || asteroids.length, partial = !launches.length || !people.length || !asteroids.length || trFail || anyFailed(tu);
  res.setHeader('Cache-Control', !ok ? 'no-store' : partial ? 'public, max-age=120, s-maxage=600, stale-while-revalidate=3600' : 'public, max-age=600, s-maxage=3600, stale-while-revalidate=21600, stale-if-error=86400');
  const out = { time: Date.now(), launches, people, asteroids };
  if (new URL(req.url, 'http://x').searchParams.has('diag')) out.diag = diag;
  res.status(ok ? 200 : 503).json(out);
}
