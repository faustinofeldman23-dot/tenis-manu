// Eventos naturales abiertos de la NASA (EONET) con los títulos en español.
// Se traduce el tipo de evento con reglas fijas para no estropear nombres propios.
const RULES = [
  [/^Prescribed Fire\s*/i, 'Quema controlada '], [/^(.*?)\s*Prescribed Fire\b/i, 'Quema controlada $1'],
  [/^(.*?)\s*Wildfire\b/i, 'Incendio forestal $1'], [/^Wildfire\s*/i, 'Incendio forestal '], [/^(.*?)\s*Fire\b(?=,|$)/i, 'Incendio $1'],
  [/\bSuper Typhoon\b/i, 'Supertifón'], [/\bTyphoon\b/i, 'Tifón'], [/\bHurricane\b/i, 'Huracán'], [/\bTropical Storm\b/i, 'Tormenta tropical'], [/\bTropical Depression\b/i, 'Depresión tropical'], [/\bTropical Cyclone\b/i, 'Ciclón tropical'], [/\bSevere Cyclonic Storm\b/i, 'Tormenta ciclónica severa'], [/\bCyclone\b/i, 'Ciclón'], [/\bPost-Tropical\b/i, 'Postropical'],
  [/^(.*?)\s*Volcano\b/i, 'Volcán $1'], [/\bFloods?\b/i, 'Inundaciones'], [/\bFlooding\b/i, 'Inundaciones'], [/\bDust Storm\b/i, 'Tormenta de polvo'], [/\bLandslide\b/i, 'Deslizamiento'], [/\bDrought\b/i, 'Sequía'], [/\bSnow(storm)?\b/i, 'Nevada'], [/\bHeat Wave\b/i, 'Ola de calor'],
  [/,\s*United States\b/, ', Estados Unidos'], [/\bMexico\b/, 'México'], [/\bJapan\b/, 'Japón'], [/\bPhilippines\b/, 'Filipinas'], [/\bItaly\b/, 'Italia'], [/\bPeru\b/, 'Perú'], [/\bIceland\b/, 'Islandia'], [/\bRussia\b/, 'Rusia'], [/\bPapua New Guinea\b/, 'Papúa Nueva Guinea'], [/\bNew Zealand\b/, 'Nueva Zelanda'], [/\bBrazil\b/, 'Brasil'], [/\bCanada\b/, 'Canadá'], [/\bAustralia\b/, 'Australia'], [/\bGreece\b/, 'Grecia'], [/\bSpain\b/, 'España'], [/\bTurkey\b/, 'Turquía'], [/\bEthiopia\b/, 'Etiopía'], [/\bDemocratic Republic of the Congo\b/, 'República Democrática del Congo'],
];
const es = t => { let s = String(t || ''); for (const [re, to] of RULES) s = s.replace(re, to); return s.replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').trim(); };
export default async function handler(req, res) {
  try {
    const r = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=21', { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    d.events.forEach(e => { e.title = es(e.title); });
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600, stale-if-error=86400');
    res.status(200).json({ events: d.events });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store'); res.status(503).json({ error: String(e), events: [] });
  }
}
