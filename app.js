import Globe from 'https://esm.sh/globe.gl@2.46.2?deps=three@0.187.0';
import { ShaderMaterial, TextureLoader, Vector2 } from 'https://esm.sh/three@0.187.0';
import * as solar from 'https://esm.sh/solar-calculator@0.3.0';
import { CITIES, COUNTRIES, flag } from './data.js';
import { twoline2satrec, propagate, gstime, eciToGeodetic, degreesLat, degreesLong, ecfToLookAngles, eciToEcf } from 'https://esm.sh/satellite.js@5.0.0';

const IMG = 'https://unpkg.com/three-globe@2.45.6/example/img/';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => ' ' + String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ. ]/g, ' ') + ' ';
const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
const ago = t => { const s = (t - Date.now()) / 1000, a = Math.abs(s); return a < 60 ? 'ahora' : a < 3600 ? rtf.format(Math.round(s / 60), 'minute') : a < 86400 ? rtf.format(Math.round(s / 3600), 'hour') : rtf.format(Math.round(s / 86400), 'day'); };
const fmt = n => Math.round(n).toLocaleString('es-AR');
const getJSON = async (u, ms = 20000) => { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(r.status); return r.json(); };
const km = (a, b, c, d) => { const R = 6371, t = Math.PI / 180, x = Math.sin((c - a) * t / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin((d - b) * t / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const cityTime = (tz, o = {}) => new Date().toLocaleTimeString('es-AR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false, ...o });
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

// Celular / pantalla táctil: menos carga para que el globo no se trabe
const TOUCH = matchMedia('(hover:none),(pointer:coarse)').matches;
const SMALL = () => innerWidth <= 900;

// ---------- Estado ----------
const S = { quakes: [], events: [], fires: [], news: [], newsPins: [], wiki: [], otd: [], mostread: [], iss: null, issTrack: [], issOver: '', planes: [], planesAt: 0, kp: null, cities: CITIES.map(c => ({ ...c, kind: 'city', id: 'c-' + c.name })), feedFilter: 'all', citySort: 'pop', upd: {} };
const L = {
  vuelos: { on: true, name: 'Aviones en vuelo', short: 'Aviones', icon: '✈️', color: '#ffd27a' },
  barcos: { on: true, name: 'Barcos', short: 'Barcos', icon: '🚢', color: '#3dffc5' },
  sismos: { on: true, name: 'Sismos', short: 'Sismos', icon: '〰️', color: '#ff6a3d' },
  eventos: { on: true, name: 'Incendios, tormentas y volcanes', short: 'Naturaleza', icon: '🔥', color: '#ffb347' },
  noticias: { on: true, name: 'Noticias', short: 'Noticias', icon: '📰', color: '#b48cff' },
  iss: { on: true, name: 'Estación Espacial', short: 'ISS', icon: '🛰️', color: '#a6ff6b' },
  sats: { on: !TOUCH, name: 'Satélites activos', short: 'Satélites', icon: '📡', color: '#5ce1ff' },
  ciudades: { on: true, name: 'Ciudades', short: 'Ciudades', icon: '🏙️', color: '#7fd8ff' },
  dia: { on: true, name: 'Día y noche', short: 'Día/noche', icon: '🌗', color: '#ffd76a' },
};
// Recordar qué capas dejó prendidas cada uno
const saved = store.get('capas', null);
if (saved) for (const k in saved) if (L[k]) L[k].on = !!saved[k];
const saveLayers = () => store.set('capas', Object.fromEntries(Object.entries(L).map(([k, l]) => [k, l.on])));

const EV = { wildfires: ['🔥', 'Incendio'], severeStorms: ['🌀', 'Tormenta'], volcanoes: ['🌋', 'Volcán'], seaLakeIce: ['🧊', 'Hielo marino'], floods: ['🌊', 'Inundación'], drought: ['🏜️', 'Sequía'], dustHaze: ['🌫️', 'Polvo y humo'], earthquakes: ['〰️', 'Sismo'], landslides: ['⛰️', 'Deslizamiento'], manmade: ['🏭', 'Origen humano'], snow: ['❄️', 'Nevada'], tempExtremes: ['🌡️', 'Temperatura extrema'], waterColor: ['💧', 'Color del agua'] };
const WX = { 0: ['☀️', 'Despejado'], 1: ['🌤️', 'Mayormente despejado'], 2: ['⛅', 'Parcialmente nublado'], 3: ['☁️', 'Nublado'], 45: ['🌫️', 'Niebla'], 48: ['🌫️', 'Niebla con escarcha'], 51: ['🌦️', 'Llovizna leve'], 53: ['🌦️', 'Llovizna'], 55: ['🌧️', 'Llovizna intensa'], 61: ['🌧️', 'Lluvia leve'], 63: ['🌧️', 'Lluvia'], 65: ['🌧️', 'Lluvia fuerte'], 66: ['🌧️', 'Lluvia helada'], 67: ['🌧️', 'Lluvia helada fuerte'], 71: ['🌨️', 'Nevada leve'], 73: ['🌨️', 'Nevada'], 75: ['❄️', 'Nevada fuerte'], 77: ['🌨️', 'Granizo fino'], 80: ['🌦️', 'Chaparrones'], 81: ['🌧️', 'Chaparrones fuertes'], 82: ['⛈️', 'Chaparrones violentos'], 85: ['🌨️', 'Chubascos de nieve'], 86: ['❄️', 'Chubascos de nieve fuertes'], 95: ['⛈️', 'Tormenta eléctrica'], 96: ['⛈️', 'Tormenta con granizo'], 99: ['⛈️', 'Tormenta fuerte con granizo'] };
const wx = (c, day = 1) => { const w = WX[c] || ['🌡️', '—']; return [!day && c <= 2 ? '🌙' : w[0], w[1]]; };
const aqiInfo = a => a == null ? ['—', '#8b97b5'] : a <= 50 ? ['Bueno', '#4ade80'] : a <= 100 ? ['Moderado', '#facc15'] : a <= 150 ? ['Malo p/ sensibles', '#fb923c'] : a <= 200 ? ['Malo', '#f87171'] : a <= 300 ? ['Muy malo', '#c084fc'] : ['Peligroso', '#be123c'];

const STOPS = [[1, [255, 224, 102]], [3, [255, 159, 67]], [5, [255, 77, 77]], [6, [214, 36, 122]], [7, [142, 27, 255]]];
const magRGB = m => { m = Math.max(1, Math.min(7, m)); for (let i = 1; i < STOPS.length; i++) if (m <= STOPS[i][0]) { const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i], t = (m - a) / (b - a); return ca.map((v, k) => Math.round(v + (cb[k] - v) * t)); } return STOPS[4][1]; };
const magColor = (m, al = 1) => `rgba(${magRGB(m).join(',')},${al})`;
const dirES = s => s.replace(/(\d+) km ([NSEW]{1,3}) of /, (_, k, d) => `${k} km al ${d.replace(/W/g, 'O')} de `);

// Regiones para decir "dónde hay" aviones
const REGIONS = [
  ['Medio Oriente', 12, 42, 30, 63, 26, 47],
  ['Europa', 35, 72, -25, 45, 49, 10],
  ['Centroamérica y Caribe', 5, 24, -118, -58, 16, -85],
  ['Norteamérica', 15, 75, -170, -50, 40, -96],
  ['Sudamérica', -58, 13, -92, -32, -20, -60],
  ['Asia Oriental', 18, 55, 98, 150, 33, 118],
  ['Sudeste Asiático', -11, 18, 92, 130, 6, 110],
  ['India y Sur de Asia', 0, 36, 60, 98, 21, 78],
  ['Oceanía', -50, -10, 110, 180, -28, 142],
  ['África', -36, 37, -20, 52, 3, 20],
  ['Rusia y Asia Central', 36, 80, 45, 180, 55, 80],
];
const regionOf = (lat, lng) => REGIONS.find(r => lat >= r[1] && lat <= r[2] && lng >= r[3] && lng <= r[4]);

// Aerolíneas por código ICAO del vuelo (las 3 primeras letras): [nombre, código IATA]
const AIRLINES = { ARG: ['Aerolíneas Argentinas', 'AR'], JES: ['JetSMART Argentina', 'WJ'], JAT: ['JetSMART', 'JA'], FBZ: ['Flybondi', 'FO'], LAN: ['LATAM', 'LA'], LPE: ['LATAM Perú', 'LP'], TAM: ['LATAM Brasil', 'JJ'], GLO: ['Gol', 'G3'], AZU: ['Azul', 'AD'], SKU: ['Sky Airline', 'H2'], BOV: ['Boliviana de Aviación', 'OB'], AVA: ['Avianca', 'AV'], CMP: ['Copa Airlines', 'CM'], AMX: ['Aeroméxico', 'AM'], VOI: ['Volaris', 'Y4'], VIV: ['Viva Aerobus', 'VB'], AAL: ['American Airlines', 'AA'], UAL: ['United Airlines', 'UA'], DAL: ['Delta', 'DL'], SWA: ['Southwest', 'WN'], JBU: ['JetBlue', 'B6'], ASA: ['Alaska Airlines', 'AS'], NKS: ['Spirit', 'NK'], FFT: ['Frontier', 'F9'], SKW: ['SkyWest', 'OO'], RPA: ['Republic Airways', 'YX'], ENY: ['Envoy', 'MQ'], EDV: ['Endeavor Air', '9E'], JIA: ['PSA Airlines', 'OH'], ACA: ['Air Canada', 'AC'], WJA: ['WestJet', 'WS'], AFR: ['Air France', 'AF'], KLM: ['KLM', 'KL'], DLH: ['Lufthansa', 'LH'], BAW: ['British Airways', 'BA'], IBE: ['Iberia', 'IB'], AEA: ['Air Europa', 'UX'], VLG: ['Vueling', 'VY'], RYR: ['Ryanair', 'FR'], EZY: ['easyJet', 'U2'], EJU: ['easyJet', 'EC'], WZZ: ['Wizz Air', 'W6'], EWG: ['Eurowings', 'EW'], SWR: ['Swiss', 'LX'], AUA: ['Austrian', 'OS'], ITY: ['ITA Airways', 'AZ'], TAP: ['TAP Air Portugal', 'TP'], SAS: ['SAS', 'SK'], FIN: ['Finnair', 'AY'], NAX: ['Norwegian', 'DY'], LOT: ['LOT', 'LO'], EIN: ['Aer Lingus', 'EI'], VIR: ['Virgin Atlantic', 'VS'], THY: ['Turkish Airlines', 'TK'], PGT: ['Pegasus', 'PC'], AFL: ['Aeroflot', 'SU'], UAE: ['Emirates', 'EK'], QTR: ['Qatar Airways', 'QR'], ETD: ['Etihad', 'EY'], SVA: ['Saudia', 'SV'], ETH: ['Ethiopian', 'ET'], MSR: ['EgyptAir', 'MS'], RAM: ['Royal Air Maroc', 'AT'], SAA: ['South African', 'SA'], AIC: ['Air India', 'AI'], IGO: ['IndiGo', '6E'], SIA: ['Singapore Airlines', 'SQ'], CPA: ['Cathay Pacific', 'CX'], ANA: ['ANA', 'NH'], JAL: ['Japan Airlines', 'JL'], KAL: ['Korean Air', 'KE'], AAR: ['Asiana', 'OZ'], CCA: ['Air China', 'CA'], CES: ['China Eastern', 'MU'], CSN: ['China Southern', 'CZ'], CHH: ['Hainan Airlines', 'HU'], EVA: ['EVA Air', 'BR'], CAL: ['China Airlines', 'CI'], THA: ['Thai Airways', 'TG'], MAS: ['Malaysia Airlines', 'MH'], GIA: ['Garuda', 'GA'], PAL: ['Philippine Airlines', 'PR'], QFA: ['Qantas', 'QF'], VOZ: ['Virgin Australia', 'VA'], ANZ: ['Air New Zealand', 'NZ'], FDX: ['FedEx', 'FX'], UPS: ['UPS', '5X'], GTI: ['Atlas Air', '5Y'], DHK: ['DHL', 'D0'], BCS: ['DHL', 'QY'], CLX: ['Cargolux', 'CV'] };
const TYPES = { A19N: 'Airbus A319neo', A20N: 'Airbus A320neo', A21N: 'Airbus A321neo', A318: 'Airbus A318', A319: 'Airbus A319', A320: 'Airbus A320', A321: 'Airbus A321', A332: 'Airbus A330-200', A333: 'Airbus A330-300', A339: 'Airbus A330-900neo', A343: 'Airbus A340-300', A359: 'Airbus A350-900', A35K: 'Airbus A350-1000', A388: 'Airbus A380 (el más grande del mundo)', BCS1: 'Airbus A220-100', BCS3: 'Airbus A220-300', B737: 'Boeing 737-700', B738: 'Boeing 737-800', B739: 'Boeing 737-900', B37M: 'Boeing 737 MAX 7', B38M: 'Boeing 737 MAX 8', B39M: 'Boeing 737 MAX 9', B3XM: 'Boeing 737 MAX 10', B744: 'Boeing 747-400 (Jumbo)', B748: 'Boeing 747-8 (Jumbo)', B752: 'Boeing 757-200', B763: 'Boeing 767-300', B764: 'Boeing 767-400', B772: 'Boeing 777-200', B77L: 'Boeing 777-200LR / carguero', B77W: 'Boeing 777-300ER', B788: 'Boeing 787-8 Dreamliner', B789: 'Boeing 787-9 Dreamliner', B78X: 'Boeing 787-10 Dreamliner', E170: 'Embraer 170', E75L: 'Embraer 175', E75S: 'Embraer 175', E190: 'Embraer 190', E195: 'Embraer 195', E290: 'Embraer E190-E2', E295: 'Embraer E195-E2', CRJ2: 'Bombardier CRJ200', CRJ7: 'Bombardier CRJ700', CRJ9: 'Bombardier CRJ900', AT72: 'ATR 72', AT75: 'ATR 72-500', AT76: 'ATR 72-600', DH8D: 'De Havilland Dash 8-400', C172: 'Cessna 172 (avioneta)', C182: 'Cessna 182 (avioneta)', PC12: 'Pilatus PC-12', GLF6: 'Gulfstream G650 (jet privado)', GLEX: 'Bombardier Global Express (jet privado)', C68A: 'Cessna Citation Latitude (jet privado)', CL35: 'Bombardier Challenger 350 (jet privado)', A400: 'Airbus A400M (militar)', C130: 'Lockheed C-130 Hercules (militar)', K35R: 'Boeing KC-135 (militar)' };
const titleCase = s => String(s).toLowerCase().replace(/(^|[\s-])\S/g, c => c.toUpperCase());
function planeData(p) {
  const r = planesRaw[p.i] || [];
  const cs = r[5] || '', icao = cs.slice(0, 3), al = /^[A-Z]{3}\d/.test(cs) ? AIRLINES[icao] : null;
  return { cs, flightNo: al ? al[1] + cs.slice(3) : cs, airline: al?.[0] || r[10] || null, reg: r[6], type: r[7], model: TYPES[r[7]] || (r[9] ? titleCase(r[9]) : r[7] || 'Modelo desconocido'), hex: r[8], squawk: r[11], emerg: r[12] || (['7500', '7600', '7700'].includes(r[11]) ? { 7500: 'secuestro', 7600: 'sin radio', 7700: 'emergencia general' }[r[11]] : null), vr: r[13] || 0, alt: r[2], hdg: r[3], spd: r[4] };
}
const DIRS = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
const ARROWS = ['⬆', '↗', '➡', '↘', '⬇', '↙', '⬅', '↖'];
const dirIdx = az => Math.round((((az % 360) + 360) % 360) / 45) % 8;
const dirOf = az => DIRS[dirIdx(az)];

// ---------- Globo ----------
const sunPosAt = dt => { const day = new Date(+dt).setUTCHours(0, 0, 0, 0), t = solar.century(dt), lng = (day - dt) / 864e5 * 360 - 180; return [lng - solar.equationOfTime(t) / 4, solar.declination(t)]; };

const shader = {
  uniforms: { dayTexture: { value: null }, nightTexture: { value: null }, sunPosition: { value: new Vector2() }, globeRotation: { value: new Vector2() }, dayOnly: { value: 0 } },
  vertexShader: `varying vec3 vNormal; varying vec2 vUv;
    void main(){ vNormal = normalize(normalMatrix * normal); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `#define PI 3.141592653589793
    uniform sampler2D dayTexture; uniform sampler2D nightTexture; uniform vec2 sunPosition; uniform vec2 globeRotation; uniform float dayOnly;
    varying vec3 vNormal; varying vec2 vUv;
    float toRad(in float a){ return a * PI / 180.0; }
    vec3 P2C(in vec2 c){ float th = toRad(90.0 - c.x); float ph = toRad(90.0 - c.y); return vec3(sin(ph)*cos(th), cos(ph), sin(ph)*sin(th)); }
    void main(){
      float iLon = toRad(globeRotation.x); float iLat = -toRad(globeRotation.y);
      mat3 rX = mat3(1,0,0, 0,cos(iLat),-sin(iLat), 0,sin(iLat),cos(iLat));
      mat3 rY = mat3(cos(iLon),0,sin(iLon), 0,1,0, -sin(iLon),0,cos(iLon));
      vec3 sun = rX * rY * P2C(sunPosition);
      float k = dot(normalize(vNormal), normalize(sun));
      vec4 d = texture2D(dayTexture, vUv);
      vec4 n = texture2D(nightTexture, vUv) * 1.35 + vec4(0.0, 0.012, 0.035, 0.0);
      float b = max(smoothstep(-0.12, 0.12, k), dayOnly);
      vec4 c = mix(n, d, b);
      float tw = clamp(1.0 - abs(k) * 7.0, 0.0, 1.0) * (1.0 - dayOnly);
      c.rgb += vec3(0.32, 0.12, 0.02) * tw * 0.22;
      gl_FragColor = c;
    }`,
};
const material = new ShaderMaterial(shader);
const tipBox = h => `<div class="tip" style="opacity:1;position:static;transform:none">${h}</div>`;

const world = new Globe($('#globe'), { animateIn: true, rendererConfig: { antialias: !TOUCH, powerPreference: 'high-performance' } })
  .backgroundImageUrl(IMG + 'night-sky.png')
  .globeMaterial(material)
  .showAtmosphere(true).atmosphereColor('#4da6ff').atmosphereAltitude(0.2)
  .onZoom(({ lng, lat }) => material.uniforms.globeRotation.value.set(lng, lat))
  // Sismos (columnas de luz) e incendios (puntos naranjas, dibujados en WebGL para que no pesen)
  .pointLat('lat').pointLng('lng')
  .pointColor(d => d.kind === 'quake' ? magColor(d.mag, .92) : 'rgba(255,122,26,.95)')
  .pointAltitude(d => d.kind === 'quake' ? Math.max(.005, (d.mag - 0.5) * 0.022) : .003)
  .pointRadius(d => d.kind === 'quake' ? .07 + Math.max(0, d.mag) * .035 : TOUCH ? .17 : .13)
  .pointResolution(TOUCH ? 6 : 8).pointsMerge(false).pointsTransitionDuration(0)
  .pointLabel(d => d.kind === 'quake' ? tipBox(`<b>M ${d.mag.toFixed(1)}</b> · ${esc(dirES(d.place))}<br><span style="color:#8b97b5">${ago(d.time)}</span>`) : tipBox(esc(d.tip)))
  .onPointClick(d => select(d))
  .onGlobeClick((_, ev) => onGlobeTap(ev))
  // Ruta del avión elegido (origen → destino)
  .arcStartLat('sLat').arcStartLng('sLng').arcEndLat('eLat').arcEndLng('eLng').arcColor(() => ['rgba(255,210,122,.95)', 'rgba(92,225,255,.95)'])
  .arcStroke(.6).arcDashLength(.35).arcDashGap(.15).arcDashAnimateTime(2600).arcAltitudeAutoScale(.35).arcsTransitionDuration(0)
  // Ondas de sismos recientes y huella de la ISS
  .ringLat('lat').ringLng('lng').ringColor(d => d.ring).ringMaxRadius('r').ringPropagationSpeed('speed').ringRepeatPeriod('period')
  // Trayectorias: tormentas y órbita de la ISS
  .pathPoints('pts').pathPointLat(p => p[0]).pathPointLng(p => p[1]).pathPointAlt(p => p[2] ?? .002).pathColor('color').pathStroke('stroke')
  .pathDashLength(d => d.dash ? .03 : 1).pathDashGap(d => d.dash ? .015 : 0).pathDashAnimateTime(d => d.dash ? 60000 : 0).pathTransitionDuration(0)
  // Aviones, satélites y barcos
  .particlesList(d => d).particleLat('lat').particleLng('lng').particleAltitude('alt').particlesSize(s => s.size).particlesSizeAttenuation(false).particlesColor(s => s.color)
  // Marcadores HTML
  .htmlLat('lat').htmlLng('lng').htmlAltitude(d => d.alt || 0).htmlElement(d => d._el || (d._el = makeMarker(d))).htmlTransitionDuration(0)
  .htmlElementVisibilityModifier((el, v) => { el.style.opacity = v ? 1 : 0; if (!TOUCH) el.style.pointerEvents = v ? 'auto' : 'none'; });

try { world.onParticleClick?.((...a) => onGlobeTap(a.find(x => x && x.clientX != null))); } catch {}
try { world.renderer().setPixelRatio(Math.min(devicePixelRatio || 1, TOUCH ? 1.5 : 2)); } catch {}

const ctr = world.controls();
ctr.autoRotate = true; ctr.autoRotateSpeed = 0.35; ctr.enableDamping = true; ctr.dampingFactor = TOUCH ? 0.12 : 0.1;
ctr.rotateSpeed = TOUCH ? 0.6 : 1; ctr.zoomSpeed = TOUCH ? 0.9 : 1;
let rotateWanted = true, idleTimer, dragging = false;
const stopRotate = () => { ctr.autoRotate = false; clearTimeout(idleTimer); if (rotateWanted) idleTimer = setTimeout(() => { if (!tour.on) ctr.autoRotate = true; }, 25000); };
const g = $('#globe');
g.addEventListener('pointerdown', () => { dragging = true; stopRotate(); if (tour.on) toggleTour(false); });
addEventListener('pointerup', () => { dragging = false; }); addEventListener('pointercancel', () => { dragging = false; });
g.addEventListener('touchstart', () => { dragging = true; }, { passive: true });
addEventListener('touchend', e => { if (!e.touches.length) dragging = false; }, { passive: true });
g.addEventListener('contextmenu', e => e.preventDefault());

const homeLng = -new Date().getTimezoneOffset() / 4;
const HOME_ALT = () => SMALL() ? 3.1 : 2.5;
world.pointOfView({ lat: 12, lng: homeLng, altitude: HOME_ALT() });
const fly = (lat, lng, altitude = 1.35, ms = 1600) => { stopRotate(); world.pointOfView({ lat, lng, altitude }, ms); };

// Tamaño: pantalla completa siempre. Se ignoran los saltos chicos de altura (barra del navegador del celu)
let lastW = 0, lastH = 0, rzT;
const resize = () => {
  const w = innerWidth, h = innerHeight;
  if (w === lastW && Math.abs(h - lastH) < 120) return;
  lastW = w; lastH = h; world.width(w).height(h); applyOffset(true);
};
addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(resize, 180); });
addEventListener('orientationchange', () => { lastW = 0; clearTimeout(rzT); rzT = setTimeout(resize, 350); });

// En el celu, cuando se abre un panel abajo, el globo sube para que se vea lo elegido
let offCur = 0, offAnim;
function applyOffset(now) {
  const panel = document.body.classList.contains('panel-open'), det = document.body.classList.contains('has-detail');
  const target = SMALL() ? (det ? innerHeight * 0.27 : panel ? innerHeight * 0.24 : 0) : 0;
  const cam = world.camera();
  const set = v => { offCur = v; if (Math.abs(v) < .5) cam.clearViewOffset(); else cam.setViewOffset(innerWidth, innerHeight, 0, v, innerWidth, innerHeight); cam.updateProjectionMatrix(); };
  cancelAnimationFrame(offAnim);
  if (now) return set(target);
  const from = offCur, t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / 320), e = 1 - (1 - k) ** 3; set(from + (target - from) * e); if (k < 1) offAnim = requestAnimationFrame(step); };
  offAnim = requestAnimationFrame(step);
}
resize();

new TextureLoader().loadAsync(IMG + 'earth-blue-marble.jpg').then(t => { material.uniforms.dayTexture.value = t; return new TextureLoader().loadAsync(IMG + 'earth-night.jpg'); })
  .then(t => { material.uniforms.nightTexture.value = t; setTimeout(() => $('#loader').classList.add('gone'), 400); })
  .catch(() => $('#loader').classList.add('gone'));
const updateSun = () => { material.uniforms.sunPosition.value.set(...sunPosAt(Date.now())); };
updateSun();

// ---------- Marcadores ----------
function makeMarker(d) {
  const el = document.createElement('div');
  el.className = 'mk';
  if (d.kind === 'event') el.innerHTML = `<span class="mk-emoji">${d.icon}</span>`;
  else if (d.kind === 'newsPin') el.innerHTML = `<i class="mk-news"></i>`;
  else if (d.kind === 'iss') el.innerHTML = `<div class="mk-iss">🛰️<span>ISS</span></div>`;
  else if (d.kind === 'sun') el.innerHTML = `<span class="mk-emoji" style="font-size:22px;filter:drop-shadow(0 0 14px #ffd000)">☀️</span>`;
  else if (d.kind === 'city') el.innerHTML = `<div class="mk-city ${d.pop >= 9 ? 'big' : ''}"><i></i><span>${esc(d.name)}</span></div>`;
  el.insertAdjacentHTML('beforeend', `<div class="tip">${esc(d.tip || d.title || d.name)}</div>`);
  el.addEventListener('click', e => { e.stopPropagation(); select(d); });
  return el;
}
const sunMarker = { kind: 'sun', id: 'sun', tip: 'Punto donde el Sol está justo arriba ahora' };

function renderHtml() {
  const [slng, slat] = sunPosAt(Date.now());
  Object.assign(sunMarker, { lat: slat, lng: ((slng + 540) % 360) - 180 });
  const h = [];
  if (L.dia.on) h.push(sunMarker);
  if (L.ciudades.on) h.push(...(TOUCH ? S.cities.filter(c => c.pop >= 4 || c.cc === 'AR') : S.cities));
  if (L.eventos.on) h.push(...S.events.filter(e => e.cat !== 'wildfires'));
  if (L.noticias.on) h.push(...S.newsPins);
  if (L.iss.on && S.iss) h.push(S.iss);
  world.htmlElementsData(h);
}
function renderQuakes() {
  world.pointsData([...(L.sismos.on ? S.quakes : []), ...(L.eventos.on ? S.fires : [])]);
  renderRings();
}
function renderRings() {
  const now = Date.now(), rings = [];
  if (L.sismos.on) for (const q of S.quakes) if ((q.mag >= 4.5 && now - q.time < 864e5) || (q.mag >= 2.5 && now - q.time < 2 * 3600e3)) {
    const c = magRGB(q.mag); rings.push({ lat: q.lat, lng: q.lng, r: 1.5 + q.mag * 1.1, speed: 1.6 + q.mag * .3, period: 2600 - q.mag * 180, ring: t => `rgba(${c.join(',')},${(1 - t) * .9})` });
  }
  if (L.iss.on && S.iss) rings.push({ lat: S.iss.lat, lng: S.iss.lng, r: 9, speed: 3, period: 3000, ring: t => `rgba(166,255,107,${(1 - t) * .5})` });
  if (L.vuelos.on) for (const p of S.emerg || []) rings.push({ lat: p.lat, lng: p.lng, r: 4, speed: 3, period: 900, ring: t => `rgba(255,59,92,${1 - t})` });
  if (selPlane) rings.push({ lat: selPlane.lat, lng: selPlane.lng, r: 2.2, speed: 1.4, period: 1100, ring: t => `rgba(255,236,170,${1 - t})` });
  world.ringsData(rings);
}
function renderPaths() {
  const p = [];
  if (L.eventos.on) for (const e of S.events) if (e.track) p.push({ pts: e.track, color: ['rgba(255,179,71,.15)', 'rgba(255,179,71,.95)'], stroke: 1.2 });
  if (L.iss.on && S.issTrack.length) p.push({ pts: S.issTrack, color: ['rgba(166,255,107,.05)', 'rgba(166,255,107,.85)', 'rgba(166,255,107,.05)'], stroke: .8, dash: true });
  if (selPlane) {
    // Hacia dónde va en los próximos 30 minutos si sigue igual
    const r = planesRaw[selPlane.i], h = r[3] * Math.PI / 180, pts = [];
    for (let k = 0; k <= 12; k++) { const d = r[4] * k * 150; pts.push([selPlane.lat + d * Math.cos(h) / 111320, selPlane.lng + d * Math.sin(h) / (111320 * Math.max(.2, Math.cos(selPlane.lat * Math.PI / 180))), selPlane.alt]); }
    p.push({ pts, color: ['rgba(255,236,170,.95)', 'rgba(255,236,170,0)'], stroke: 1 });
  }
  world.pathsData(p);
}
const renderAll = () => { renderHtml(); renderQuakes(); renderPaths(); renderParticles(true); material.uniforms.dayOnly.value = L.dia.on ? 0 : 1; renderLayerUI(); };

// Toques en el globo: en el celu los marcadores no capturan el dedo (para que arrastrar no se trabe),
// así que el toque busca el marcador más cercano en pantalla.
function onGlobeTap(ev) {
  if (ev && tapNear(ev)) return;
  if (SMALL() && document.body.classList.contains('panel-open')) setPanel(false);
}
function tapNear(ev) {
  const pov = world.pointOfView(), r = TOUCH ? 32 : 18, cand = [...world.htmlElementsData(), ...world.pointsData(), ...(L.vuelos.on ? S.planes : [])];
  let best = null, bd = r * r;
  for (const d of cand) {
    if (d.lat == null || km(pov.lat, pov.lng, d.lat, d.lng) > 7500) continue;
    const s = world.getScreenCoords(d.lat, d.lng, d.alt || 0); if (!s) continue;
    const dx = s.x - ev.clientX, dy = s.y - ev.clientY, dd = dx * dx + dy * dy;
    if (dd < bd) { bd = dd; best = d; }
  }
  if (best) { select(best); return true; }
  return false;
}
let planeTipShown = store.get('tipAvion', false);

// ---------- Datos: sismos (USGS) ----------
async function loadQuakes() {
  try {
    const [day, week] = await Promise.all([getJSON('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson'), getJSON('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson')]);
    const m = new Map();
    for (const f of [...week.features, ...day.features]) {
      const p = f.properties, [lng, lat, depth] = f.geometry.coordinates;
      if (p.mag == null) continue;
      m.set(f.id, { kind: 'quake', id: f.id, lat, lng, depth, mag: p.mag, place: p.place || 'Ubicación desconocida', time: p.time, url: p.url, tsunami: p.tsunami, felt: p.felt, alert: p.alert, sig: p.sig });
    }
    S.quakes = [...m.values()].sort((a, b) => b.time - a.time);
    S.upd.sismos = Date.now();
    renderQuakes(); afterData();
  } catch (e) { console.warn('sismos', e); }
}

// ---------- Datos: eventos naturales (NASA EONET) ----------
async function loadEvents() {
  try {
    const d = await getJSON('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=21', 30000);
    S.events = d.events.map(e => {
      const g = e.geometry, last = g[g.length - 1], cat = e.categories[0]?.id;
      let [lng, lat] = last.type === 'Point' ? last.coordinates : avg(last.coordinates[0]);
      const [icon, name] = EV[cat] || ['📍', e.categories[0]?.title || 'Evento'];
      const track = cat === 'severeStorms' && g.length > 1 ? g.filter(x => x.type === 'Point').map(x => [x.coordinates[1], x.coordinates[0], .004]) : null;
      return { kind: 'event', id: e.id, cat, icon, catName: name, title: e.title, lat, lng, time: Date.parse(last.date), start: Date.parse(g[0].date), mag: last.magnitudeValue, magUnit: last.magnitudeUnit, url: e.sources?.[0]?.url, source: e.sources?.[0]?.id, track, tip: `${name}: ${e.title}` };
    }).sort((a, b) => b.time - a.time);
    S.fires = S.events.filter(e => e.cat === 'wildfires');
    S.upd.eventos = Date.now();
    renderHtml(); renderQuakes(); renderPaths(); afterData();
  } catch (e) { console.warn('eventos', e); }
}
const avg = ring => { let x = 0, y = 0; for (const [a, b] of ring) { x += a; y += b; } return [x / ring.length, y / ring.length]; };

// ---------- Datos: noticias (medios en español + Wikipedia) ----------
function locate(title) {
  const t = norm(title), hits = COUNTRIES.filter(c => c.keys.some(k => t.includes(k.includes(' ') || k.length > 5 ? k : ' ' + k)));
  if (!hits.length) return null;
  return hits.length > 1 ? hits.find(c => c.cc !== 'US') : hits[0];
}
async function loadNews() {
  try {
    const d = await getJSON('/api/news', 60000);
    const seen = new Set();
    S.news = d.articles.filter(a => { const k = norm(a.title).slice(0, 60); if (seen.has(k) || !a.title) return false; seen.add(k); return true; }).map((a, i) => {
      const c = locate(a.title) || locate(a.desc || '');
      return { kind: 'news', id: 'n' + norm(a.title).slice(0, 40).replace(/\s+/g, '-') + i, title: a.title, desc: a.desc, url: a.url, domain: a.domain, img: a.img, time: Math.min(Date.now(), Date.parse(a.time) || Date.now()), country: c, lat: c?.lat, lng: c?.lng };
    });
    S.upd.noticias = Date.now();
  } catch (e) { console.warn('noticias', e); if (!S.news.length) S.news = []; }
  const by = new Map();
  for (const n of S.news) if (n.country) { const k = n.country.cc; if (!by.has(k)) by.set(k, []); by.get(k).push(n); }
  S.newsPins = [...by.values()].map(list => ({ kind: 'newsPin', id: 'np-' + list[0].country.cc, lat: list[0].country.lat, lng: list[0].country.lng, list, country: list[0].country, time: Math.max(...list.map(x => x.time)), tip: `${list[0].country.name}: ${list.length} noticia${list.length > 1 ? 's' : ''}` }));
  renderHtml(); afterData();
}
async function loadWiki() {
  const d = new Date(), p = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`;
  const strip = h => h.replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, '').trim();
  try {
    const [en, es] = await Promise.all([getJSON('https://api.wikimedia.org/feed/v1/wikipedia/en/featured/' + p).catch(() => ({})), getJSON('https://api.wikimedia.org/feed/v1/wikipedia/es/featured/' + p).catch(() => ({}))]);
    S.wiki = (en.news || []).map(n => ({ text: strip(n.story), link: n.links?.[0]?.content_urls?.desktop?.page, img: n.links?.find(l => l.thumbnail)?.thumbnail?.source }));
    S.otd = (es.onthisday || en.onthisday || []).slice(0, 6).map(o => ({ year: o.year, text: o.text }));
    S.mostread = (es.mostread?.articles || []).slice(0, 8).map(a => ({ title: a.normalizedtitle, views: a.views, url: a.content_urls?.desktop?.page, desc: a.description }));
    renderNews(); renderStats();
  } catch (e) { console.warn('wiki', e); }
}

// ---------- Datos: ISS ----------
let issPrev = null;
async function loadISS() {
  try {
    const d = await getJSON('https://api.wheretheiss.at/v1/satellites/25544', 8000);
    const iss = S.iss || { kind: 'iss', id: 'iss', alt: .06, tip: 'Estación Espacial Internacional' };
    Object.assign(iss, { lat: d.latitude, lng: d.longitude, speed: d.velocity, height: d.altitude, vis: d.visibility, footprint: d.footprint, time: d.timestamp * 1000 });
    const first = !S.iss; S.iss = iss; S.upd.iss = Date.now();
    if (first) { renderHtml(); loadIssTrack(); renderLayerUI(); }
    else if (L.iss.on && !dragging) renderHtml();
    renderQuakes();
    if (!issPrev || Date.now() - issPrev > 60000) { issPrev = Date.now(); issWhere(); }
    if (detailItem?.kind === 'iss') showDetail(iss, true);
  } catch (e) { console.warn('iss', e); }
}
async function loadIssTrack() {
  const now = Math.floor(Date.now() / 1000), ts = Array.from({ length: 20 }, (_, i) => now - 2700 + i * 290);
  try {
    const parts = await Promise.all([ts.slice(0, 10), ts.slice(10)].map(t => getJSON('https://api.wheretheiss.at/v1/satellites/25544/positions?timestamps=' + t.join(','))));
    S.issTrack = parts.flat().map(p => [p.latitude, p.longitude, .06]);
    renderPaths();
  } catch (e) { console.warn('iss track', e); }
}
async function issWhere() {
  try {
    const d = await getJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${S.iss.lat}&longitude=${S.iss.lng}&localityLanguage=es`, 8000);
    const ocean = d.localityInfo?.informative?.find(x => /océano|mar /i.test(x.name))?.name;
    S.issOver = d.countryName ? `${d.countryName}${d.principalSubdivision ? ' · ' + d.principalSubdivision : ''}` : ocean || 'el océano';
    renderLayerUI();
  } catch { S.issOver = ''; }
}

// ---------- Datos: aviones (adsb.lol, vía /api/flights) ----------
let planesRaw = [];
async function loadPlanes() {
  try {
    const d = await getJSON('/api/flights', 55000);
    if (!d.states?.length) throw new Error('vacío');
    const selHex = selPlane ? planesRaw[selPlane.i]?.[8] : null;
    planesRaw = d.states; S.planesAt = d.time * 1000; S.upd.vuelos = S.planesAt;
    S.planes = planesRaw.map((p, i) => ({ kind: 'plane', id: 'p-' + p[8], i, lat: p[0], lng: p[1], alt: Math.min(.02, p[2] / 12000 * .018) + .002 }));
    // Colores por altura: naranja = bajando o despegando, amarillo = medio, blanco = crucero alto
    S.planeSets = [[], [], []];
    for (const p of S.planes) { const a = planesRaw[p.i][2]; S.planeSets[a < 3000 ? 0 : a < 9000 ? 1 : 2].push(p); }
    S.emerg = S.planes.filter(p => planeData(p).emerg);
    if (selHex) { selPlane = S.planes.find(p => planesRaw[p.i][8] === selHex) || null; if (!selPlane && detailItem?.kind === 'plane') closeDetail(); else if (selPlane && detailItem?.kind === 'plane') detailItem = selPlane; }
    movePlanes(); renderParticles(true); renderRings(); afterData();
    if (!planeTipShown && L.vuelos.on) { planeTipShown = true; store.set('tipAvion', true); setTimeout(() => toast('✈️ Tip: tocá cualquier avión para ver qué vuelo es, de dónde viene y a dónde va'), 2500); }
  } catch (e) { console.warn('aviones', e); }
}
function movePlanes() {
  if (!planesRaw.length || !L.vuelos.on) return;
  const dt = Math.min(1800, (Date.now() - S.planesAt) / 1000);
  for (let i = 0; i < planesRaw.length; i++) {
    const [lat, lng, , hdg, vel] = planesRaw[i], d = vel * dt, h = hdg * Math.PI / 180, p = S.planes[i];
    p.lat = lat + d * Math.cos(h) / 111320;
    p.lng = ((lng + d * Math.sin(h) / (111320 * Math.max(.2, Math.cos(lat * Math.PI / 180))) + 540) % 360) - 180;
  }
}
// Un solo "pulso" que mueve aviones y satélites y redibuja una vez. No redibuja mientras el dedo arrastra
// el globo (eso era lo que lo hacía trabarse) ni con la pestaña en segundo plano.
let lastParticles = 0;
function renderParticles(force) {
  if (!force && (dragging || document.hidden)) return;
  lastParticles = Date.now();
  const ps = S.planeSets || [[], [], []];
  ['#ff9a4d', '#ffd27a', '#fff6d8'].forEach((c, k) => { ps[k].color = c; ps[k].size = TOUCH ? 2.6 : 3; });
  SATS.pts.color = '#5ce1ff'; SATS.pts.size = TOUCH ? 1.4 : 1.6; SHIPS.color = '#3dffc5'; SHIPS.size = 2.4;
  world.particlesData([...(L.vuelos.on ? ps : []), L.sats.on && SATS.pts, L.barcos.on && SHIPS].filter(a => a && a.length));
}
function tickParticles() {
  movePlanes(); moveSats(); renderParticles();
  if (selPlane || S.emerg?.length) { renderRings(); if (selPlane) renderPaths(); }
  if (detailItem?.kind === 'plane' && !dragging) showDetail(detailItem, true);
}

// Satélites activos (CelesTrak, vía /api/sats) propagados en el navegador
const SATS = { rec: [], pts: [] };
async function loadSats() {
  try {
    const r = await fetch('/api/sats?n=' + (TOUCH ? 2500 : 12000), { signal: AbortSignal.timeout(40000) });
    if (!r.ok) throw new Error(r.status);
    const t = (await r.text()).trim().split(/\r?\n/), rec = [];
    SATS.total = +r.headers.get('X-Total-Sats') || 0;
    for (let i = 0; i + 2 < t.length + 1; i += 3) try { const x = twoline2satrec(t[i + 1], t[i + 2]); x.name = t[i].trim(); rec.push(x); } catch {}
    if (!rec.length) throw new Error('vacío');
    SATS.rec = rec; SATS.pts = rec.map(() => ({ lat: 0, lng: 0, alt: .09 })); S.upd.sats = Date.now();
    moveSats(); renderParticles(true); afterData();
  } catch (e) { console.warn('sats', e); }
}
function moveSats() {
  if (!L.sats.on || !SATS.rec.length) return;
  const now = new Date(), gs = gstime(now);
  SATS.rec.forEach((r, i) => { const pv = propagate(r, now); if (!pv.position) return; const geo = eciToGeodetic(pv.position, gs), p = SATS.pts[i]; p.lat = degreesLat(geo.latitude); p.lng = degreesLong(geo.longitude); p.alt = Math.min(geo.height / 6371, 1.4); });
}
// Barcos con AIS en el mar Báltico (Digitraffic, Finlandia, vía /api/ships)
let SHIPS = [];
async function loadShips() {
  try {
    const d = await getJSON('/api/ships', 40000);
    if (!d.ships?.length) throw new Error('vacío');
    SHIPS = d.ships.map(s => ({ lat: s[0], lng: s[1], alt: .001, sog: s[2] }));
    S.upd.barcos = d.time || Date.now();
    renderParticles(true); afterData();
  } catch (e) { console.warn('barcos', e); }
}

// ---------- Datos: clima y aire de las ciudades (Open-Meteo) ----------
async function loadWeather() {
  const lat = S.cities.map(c => c.lat).join(','), lng = S.cities.map(c => c.lng).join(',');
  try {
    const [w, a] = await Promise.all([
      getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`),
      getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,pm2_5`).catch(() => []),
    ]);
    S.cities.forEach((c, i) => {
      const cw = w[i]?.current, dd = w[i]?.daily;
      if (cw) Object.assign(c, { temp: cw.temperature_2m, feels: cw.apparent_temperature, hum: cw.relative_humidity_2m, code: cw.weather_code, wind: cw.wind_speed_10m, isDay: cw.is_day, sunrise: dd?.sunrise?.[0]?.slice(11), sunset: dd?.sunset?.[0]?.slice(11), tmax: dd?.temperature_2m_max?.[0], tmin: dd?.temperature_2m_min?.[0] });
      if (a[i]?.current) Object.assign(c, { aqi: a[i].current.us_aqi, pm25: a[i].current.pm2_5 });
      c.tip = `${c.name} · ${cityTime(c.tz)}${c.temp != null ? ' · ' + Math.round(c.temp) + '°' : ''}`;
      c._el?.querySelector('.tip') && (c._el.querySelector('.tip').textContent = c.tip);
    });
    S.upd.ciudades = Date.now();
    renderCities(); renderStats(); renderLayerUI();
  } catch (e) { console.warn('clima', e); }
}

// ---------- Datos: clima espacial (NOAA) ----------
async function loadKp() {
  try { const d = await getJSON('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'); const l = d[d.length - 1]; S.kp = { kp: +(l.Kp ?? l[1]), time: l.time_tag ?? l[0] }; renderStats(); } catch (e) { console.warn('kp', e); }
}

// ---------- Selección y detalle ----------
let detailItem = null;
function select(d) {
  if (!d) return;
  const alt = d.kind === 'city' ? 1.1 : d.kind === 'iss' ? 1.8 : d.kind === 'plane' ? Math.min(world.pointOfView().altitude, .9) : d.kind === 'newsPin' || d.kind === 'news' ? 1.6 : 1.3;
  if (d.kind === 'plane') { selPlane = d; S.planeRoute = null; world.arcsData([]); loadPlaneExtra(d); renderRings(); renderPaths(); }
  else if (selPlane) { selPlane = null; world.arcsData([]); renderRings(); renderPaths(); }
  if (SMALL()) setPanel(false, true);
  showDetail(d);
  if (d.lat != null) fly(d.lat, d.lng, alt);
}
function showDetail(d, quiet) {
  detailItem = d;
  const b = $('#detail-body');
  let h = '';
  if (d.kind === 'quake') {
    const felt = d.felt ? `<div><small>Lo sintieron</small><b>${fmt(d.felt)}</b></div>` : `<div><small>Significancia</small><b>${d.sig ?? '—'}</b></div>`;
    h = `<div class="d-kicker" style="color:${magColor(d.mag)}">Sismo · ${d.mag >= 6 ? 'fuerte' : d.mag >= 4.5 ? 'moderado' : 'leve'}</div>
      <div class="d-title">${esc(dirES(d.place))}</div><div class="d-sub">${new Date(d.time).toLocaleString('es-AR')} · ${ago(d.time)}</div>
      <div class="d-grid"><div><small>Magnitud</small><b style="color:${magColor(d.mag)}">${d.mag.toFixed(1)}</b></div><div><small>Profundidad</small><b>${Math.round(d.depth)} km</b></div>${felt}</div>
      ${d.tsunami ? '<div class="d-text" style="color:#ff8a8a">⚠️ El USGS marcó este sismo con posible alerta de tsunami. Revisá las fuentes oficiales locales.</div>' : ''}
      ${nearCity(d)}<a class="d-link" href="${esc(d.url)}" target="_blank" rel="noopener">Ver en USGS ↗</a>`;
  } else if (d.kind === 'event') {
    h = `<div class="d-kicker" style="color:var(--event)">${d.icon} ${esc(d.catName)} · NASA EONET</div>
      <div class="d-title">${esc(d.title)}</div><div class="d-sub">Activo desde ${new Date(d.start).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })} · último dato ${ago(d.time)}</div>
      <div class="d-grid"><div><small>Latitud</small><b>${d.lat.toFixed(2)}°</b></div><div><small>Longitud</small><b>${d.lng.toFixed(2)}°</b></div><div><small>${d.mag ? esc(d.magUnit) : 'Fuente'}</small><b>${d.mag ? fmt(d.mag) : esc(d.source || '—')}</b></div></div>
      ${d.track ? `<div class="d-text">La línea naranja en el globo muestra el recorrido de la tormenta (${d.track.length} posiciones).</div>` : ''}
      ${nearCity(d)}${d.url ? `<a class="d-link" href="${esc(d.url)}" target="_blank" rel="noopener">Ver la fuente ↗</a>` : ''}`;
  } else if (d.kind === 'news') {
    h = `<div class="d-kicker" style="color:var(--news)">📰 Noticia${d.country ? ' · ' + flag(d.country.cc) + ' ' + esc(d.country.name) : ''}</div>
      <div class="d-title">${esc(d.title)}</div><div class="d-sub">${esc(d.domain)} · ${ago(d.time)}</div>
      ${d.img ? `<img class="d-img" src="${esc(d.img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      ${d.desc && d.desc !== d.title ? `<div class="d-text">${esc(d.desc)}</div>` : ''}
      <a class="d-link" href="${esc(d.url)}" target="_blank" rel="noopener">Leer la nota completa ↗</a>`;
  } else if (d.kind === 'newsPin') {
    h = `<div class="d-kicker" style="color:var(--news)">📰 Noticias de las últimas horas</div><div class="d-title">${flag(d.country.cc)} ${esc(d.country.name)}</div>
      <div class="d-list">${d.list.map(n => itemHTML(n)).join('')}</div>`;
  } else if (d.kind === 'iss') {
    h = `<div class="d-kicker" style="color:var(--iss)">🛰️ En órbita · en vivo</div><div class="d-title">Estación Espacial Internacional</div>
      <div class="d-sub">${S.issOver ? 'Ahora pasa sobre ' + esc(S.issOver) : 'Calculando dónde está…'}</div>
      <div class="d-grid"><div><small>Velocidad</small><b>${fmt(d.speed)}</b><small>km/h</small></div><div><small>Altura</small><b>${fmt(d.height)}</b><small>km</small></div><div><small>Está de</small><b>${d.vis === 'daylight' ? 'día ☀️' : 'noche 🌙'}</b></div></div>
      <div class="d-text">Da una vuelta a la Tierra cada 93 minutos: ve unos 16 amaneceres por día. La línea punteada verde muestra su órbita de los últimos y próximos 45 minutos.</div>`;
  } else if (d.kind === 'plane') {
    h = planeHTML(d);
  } else if (d.kind === 'city') {
    h = cityHTML(d); loadCityExtra(d);
  } else if (d.kind === 'sun') {
    h = `<div class="d-kicker" style="color:#ffd76a">☀️ Punto subsolar</div><div class="d-title">El Sol está justo arriba de este punto</div>
      <div class="d-sub">${d.lat.toFixed(2)}°, ${d.lng.toFixed(2)}°</div><div class="d-text">La sombra del globo muestra dónde es de noche ahora. Las luces son las ciudades vistas desde el espacio por la NASA.</div>`;
  }
  b.innerHTML = h;
  const wasOpen = document.body.classList.contains('has-detail');
  $('#detail').hidden = false; document.body.classList.add('has-detail');
  if (!quiet) $('#detail').scrollTop = 0;
  if (!wasOpen) applyOffset();
}
const closeDetail = () => {
  $('#detail').hidden = true; detailItem = null; document.body.classList.remove('has-detail'); applyOffset();
  if (selPlane) { selPlane = null; world.arcsData([]); renderRings(); renderPaths(); }
};
$('#detail-close').onclick = closeDetail;
$('#detail-body').addEventListener('click', e => { const it = e.target.closest('[data-id]'); if (it) { e.preventDefault(); select(findItem(it.dataset.id)); } });
// Deslizar hacia abajo el detalle lo cierra (celu)
swipeDown($('#detail'), () => $('#detail').scrollTop <= 0, closeDetail);

// ---------- Avión elegido ----------
let selPlane = null;
const planeCache = new Map();
async function loadPlaneExtra(p) {
  const d = planeData(p), key = d.hex + '|' + d.cs;
  let x = planeCache.get(key);
  if (!x) {
    try { x = await getJSON(`/api/plane?cs=${encodeURIComponent(d.cs)}&hex=${d.hex}`, 12000); } catch { x = {}; }
    planeCache.set(key, x);
  }
  if (selPlane !== p) return;
  S.planeRoute = x;
  const o = x.origin, de = x.destination;
  if (o?.lat != null && de?.lat != null) world.arcsData([{ sLat: o.lat, sLng: o.lng, eLat: de.lat, eLng: de.lng }]);
  if (detailItem === p) showDetail(p, true);
}
function planeHTML(p) {
  const d = planeData(p), x = S.planeRoute || {}, o = x.origin, de = x.destination, ac = x.aircraft;
  const kmh = d.spd * 3.6, alt = d.alt, near = S.cities.map(c => [c, km(p.lat, p.lng, c.lat, c.lng)]).sort((a, b) => a[1] - b[1])[0];
  const where = near && near[1] < 600 ? `cerca de ${flag(near[0].cc)} ${near[0].name}` : regionOf(p.lat, p.lng)?.[0] ? `sobre ${regionOf(p.lat, p.lng)[0]}` : 'sobre el océano';
  const phase = alt < 300 ? 'Despegando o aterrizando' : d.vr > 500 ? '↗ Subiendo' : d.vr < -500 ? '↘ Bajando' : alt > 9000 ? 'En crucero' : 'Volando';
  const airline = x.airline || d.airline;
  const leg = (a, ic) => a ? `<div class="pl-ap"><span class="pl-ic">${ic}</span><span><b>${esc(a.iata || a.icao || '')}</b><small>${esc(a.city || a.name)}${a.cc ? ' ' + flag(a.cc) : ''}</small></span></div>` : '';
  let done = 0;
  if (o?.lat != null && de?.lat != null) { const tot = km(o.lat, o.lng, de.lat, de.lng), left = km(p.lat, p.lng, de.lat, de.lng); done = Math.max(0, Math.min(1, 1 - left / tot)); }
  const eta = de?.lat != null && kmh > 100 ? km(p.lat, p.lng, de.lat, de.lng) / kmh : null;
  return `${d.emerg ? `<div class="pl-alert">🚨 Este avión está marcando <b>${esc(d.emerg)}</b> (código ${esc(d.squawk || '—')})</div>` : ''}
    <div class="d-kicker" style="color:var(--plane)">✈️ Avión en vuelo · en vivo</div>
    <div class="d-title">${esc(d.flightNo || 'Vuelo sin nombre')}${airline ? ` <span class="pl-air">· ${esc(airline)}</span>` : ''}</div>
    <div class="d-sub">${esc(d.model)}${d.reg ? ' · matrícula ' + esc(d.reg) : ''} · ${esc(where)}</div>
    ${o || de ? `<div class="pl-route">${leg(o, '🛫')}<div class="pl-bar"><i style="width:${(done * 100).toFixed(0)}%"></i><span style="left:${(done * 100).toFixed(0)}%">✈</span></div>${leg(de, '🛬')}</div>
      <div class="d-sub" style="margin-top:6px">${o?.name ? esc(o.name) : ''}${o && de ? ' → ' : ''}${de?.name ? esc(de.name) : ''}${eta != null ? ` · llega en ~${eta < 1 ? Math.round(eta * 60) + ' min' : Math.floor(eta) + ' h ' + Math.round((eta % 1) * 60) + ' min'}` : ''}</div>` : (S.planeRoute ? '' : '<div class="d-sub" style="margin-top:8px">Buscando de dónde viene y a dónde va…</div>')}
    ${ac?.photo ? `<img class="d-img" src="${esc(ac.photo)}" alt="Foto del avión" loading="lazy" onerror="this.remove()">` : ''}
    <div class="d-grid">
      <div><small>Altura</small><b>${fmt(alt)} m</b><small>${fmt(alt * 3.281)} pies</small></div>
      <div><small>Velocidad</small><b>${fmt(kmh)}</b><small>km/h</small></div>
      <div><small>Rumbo</small><b>${ARROWS[dirIdx(d.hdg)]} ${Math.round(d.hdg)}°</b><small>hacia el ${dirOf(d.hdg)}</small></div>
      <div><small>Estado</small><b style="font-size:13px">${phase}</b><small>${d.vr ? (d.vr > 0 ? '+' : '') + fmt(d.vr * 0.00508 * 60) + ' m/min' : 'nivelado'}</small></div>
      <div><small>Código ICAO</small><b>${esc(d.hex?.toUpperCase() || '—')}</b></div>
      <div><small>Squawk</small><b>${esc(d.squawk || '—')}</b></div>
    </div>
    ${ac?.owner ? `<div class="d-text">Dueño registrado: ${esc(titleCase(ac.owner))}${ac.ownerCountry ? ' (' + esc(ac.ownerCountry) + ')' : ''}.</div>` : ''}
    <div class="d-text" style="color:var(--muted);font-size:12px">La línea punteada muestra a dónde llega en 30 minutos si sigue así${o && de ? ', y el arco, su ruta' : ''}. Ruta y foto según adsbdb (pueden no estar al día).</div>
    <a class="d-link" href="https://adsb.lol/?icao=${esc(d.hex)}" target="_blank" rel="noopener">Seguirlo en el radar ↗</a>${d.cs ? ` · <a class="d-link" href="https://www.flightradar24.com/${esc(d.cs)}" target="_blank" rel="noopener">Flightradar24 ↗</a>` : ''}`;
}

function nearCity(d) {
  const c = S.cities.map(c => [c, km(d.lat, d.lng, c.lat, c.lng)]).sort((a, b) => a[1] - b[1])[0];
  return c && c[1] < 1500 ? `<div class="d-text">📍 A ${fmt(c[1])} km de <a href="#" data-id="${esc(c[0].id)}">${esc(c[0].name)}</a> ${flag(c[0].cc)}</div>` : '';
}
function cityHTML(c) {
  const [ic, txt] = wx(c.code, c.isDay), [aq, aqc] = aqiInfo(c.aqi);
  return `<div class="d-kicker" style="color:var(--city)">${flag(c.cc)} Ciudad · ${fmt(c.pop * 1e6)} habitantes (área metro)</div>
    <div class="d-title">${esc(c.name)}</div><div class="d-sub mono">${cityTime(c.tz, { second: '2-digit' })} · ${new Date().toLocaleDateString('es-AR', { timeZone: c.tz, weekday: 'long', day: 'numeric', month: 'long' })}</div>
    <div class="d-grid">
      <div><small>Clima</small><b>${c.temp != null ? Math.round(c.temp) + '°' : '—'}</b><small>${ic} ${txt}</small></div>
      <div><small>Sensación</small><b>${c.feels != null ? Math.round(c.feels) + '°' : '—'}</b><small>💧 ${c.hum ?? '—'}% · 💨 ${c.wind != null ? Math.round(c.wind) : '—'} km/h</small></div>
      <div><small>Aire (AQI)</small><b style="color:${aqc}">${c.aqi ?? '—'}</b><small>${aq}</small></div>
      <div><small>Amanecer</small><b>${c.sunrise || '—'}</b></div><div><small>Atardecer</small><b>${c.sunset || '—'}</b></div><div><small>Mín / Máx</small><b>${c.tmin != null ? Math.round(c.tmin) + '° / ' + Math.round(c.tmax) + '°' : '—'}</b></div>
    </div><div id="city-extra"><div class="d-text" style="color:var(--muted)">Cargando…</div></div>`;
}
async function loadCityExtra(c) {
  const near = [...S.quakes.filter(q => q.mag >= 2.5), ...S.events].filter(x => km(c.lat, c.lng, x.lat, x.lng) < 1200).sort((a, b) => b.time - a.time).slice(0, 5);
  const news = S.news.filter(n => n.country?.cc === c.cc).slice(0, 4);
  let wiki = '';
  try {
    const w = await getJSON('https://es.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(c.wiki.replace(/ /g, '_')), 10000);
    wiki = `${w.thumbnail ? `<img class="d-img" src="${esc(w.originalimage?.source || w.thumbnail.source)}" alt="${esc(c.name)}" loading="lazy">` : ''}<div class="d-text">${esc(w.extract)}</div><a class="d-link" href="${esc(w.content_urls?.desktop?.page)}" target="_blank" rel="noopener">Wikipedia ↗</a>`;
  } catch {}
  if (detailItem !== c) return;
  $('#city-extra').innerHTML = wiki
    + (near.length ? `<div class="section-title" style="padding-left:0">Pasando cerca</div><div class="d-list">${near.map(itemHTML).join('')}</div>` : '')
    + (news.length ? `<div class="section-title" style="padding-left:0">Noticias de ${esc(COUNTRIES.find(x => x.cc === c.cc)?.name || 'su país')}</div><div class="d-list">${news.map(itemHTML).join('')}</div>` : '');
}

// ---------- Listas ----------
const allItems = () => [...S.quakes.filter(q => q.mag >= 2.5), ...S.events, ...S.news];
const findItem = id => id === 'iss' ? S.iss : id === 'sun' ? sunMarker : [...allItems(), ...S.quakes, ...S.cities, ...S.newsPins].find(x => x.id === id);
function itemHTML(d) {
  if (d.kind === 'quake') return `<button class="item" data-id="${esc(d.id)}"><span class="ic" style="color:${magColor(d.mag)};background:${magColor(d.mag, .13)}">${d.mag.toFixed(1)}</span><span class="tx"><span class="t1">${esc(dirES(d.place))}</span><span class="t2"><span>Sismo · ${Math.round(d.depth)} km prof.</span><span>${ago(d.time)}</span></span></span></button>`;
  if (d.kind === 'event') return `<button class="item" data-id="${esc(d.id)}"><span class="ic">${d.icon}</span><span class="tx"><span class="t1">${esc(d.title)}</span><span class="t2"><span>${esc(d.catName)}</span><span>${ago(d.time)}</span></span></span></button>`;
  if (d.kind === 'news') return `<button class="item" data-id="${esc(d.id)}">${d.img ? `<img class="th" src="${esc(d.img)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : `<span class="ic" style="color:var(--news)">📰</span>`}<span class="tx"><span class="t1">${esc(d.title)}</span><span class="t2"><span>${d.country ? flag(d.country.cc) + ' ' : ''}${esc(d.domain)}</span><span>${ago(d.time)}</span></span></span></button>`;
  if (d.kind === 'city') return `<button class="item" data-id="${esc(d.id)}"><span class="ic">${flag(d.cc)}</span><span class="tx"><span class="t1">${esc(d.name)}</span></span></button>`;
  return '';
}
const FILTERS = { all: 'Todo', quake: 'Sismos', event: 'Naturaleza', news: 'Noticias' };
function renderFeed() {
  $('#feed-filters').innerHTML = Object.entries(FILTERS).map(([k, v]) => `<button class="chip ${S.feedFilter === k ? 'on' : ''}" data-f="${k}">${v}</button>`).join('');
  const items = allItems().filter(x => S.feedFilter === 'all' || x.kind === S.feedFilter).sort((a, b) => b.time - a.time).slice(0, 150);
  $('#feed').innerHTML = items.length ? items.map(itemHTML).join('') : '<div class="empty">Cargando lo que pasa en el mundo…</div>';
}
$('#feed-filters').onclick = e => { const f = e.target.dataset.f; if (f) { S.feedFilter = f; renderFeed(); } };
for (const id of ['#feed', '#news', '#cities']) $(id).addEventListener('click', e => { const it = e.target.closest('[data-id]'); if (it && !e.target.closest('a')) { e.preventDefault(); select(findItem(it.dataset.id)); } });

function renderNews() {
  let h = '';
  if (S.news.length) h += `<div class="section-title">Últimas noticias del mundo</div>` + S.news.slice(0, 60).map(itemHTML).join('');
  if (S.wiki.length) h += `<div class="section-title">Titulares del mundo · Wikipedia (inglés)</div>` + S.wiki.map(w => `<a class="item" href="${esc(w.link)}" target="_blank" rel="noopener">${w.img ? `<img class="th" src="${esc(w.img)}" alt="" loading="lazy">` : '<span class="ic">🌐</span>'}<span class="tx"><span class="t1" style="-webkit-line-clamp:4">${esc(w.text)}</span></span></a>`).join('');
  $('#news').innerHTML = h || '<div class="empty">Buscando noticias…</div>';
}
function renderCities() {
  const k = S.citySort, now = Date.now();
  const off = c => { const p = new Date(now).toLocaleString('en-US', { timeZone: c.tz, hourCycle: 'h23' }); return (Date.parse(p) - Date.parse(new Date(now).toLocaleString('en-US', { timeZone: 'UTC', hourCycle: 'h23' }))); };
  const list = [...S.cities].sort((a, b) => k === 'pop' ? b.pop - a.pop : k === 'temp' ? (b.temp ?? -99) - (a.temp ?? -99) : k === 'aqi' ? (b.aqi ?? -1) - (a.aqi ?? -1) : off(b) - off(a));
  $('#cities').innerHTML = list.map(c => {
    const [ic] = wx(c.code, c.isDay), [, aqc] = aqiInfo(c.aqi);
    return `<button class="city-row ${c.isDay === 0 ? 'night' : ''}" data-id="${esc(c.id)}"><span class="fl">${flag(c.cc)}</span><span class="nm">${esc(c.name)}<small>${c.pop >= 1 ? c.pop.toFixed(1) + ' M hab.' : fmt(c.pop * 1e6) + ' hab.'}${c.aqi != null ? ` · aire <b style="color:${aqc}">${c.aqi}</b>` : ''}</small></span>
      <span class="wx">${c.temp != null ? `${ic} ${Math.round(c.temp)}°` : '…'}</span><span class="tm" data-tz="${c.tz}">${cityTime(c.tz)}<small>${new Date().toLocaleDateString('es-AR', { timeZone: c.tz, weekday: 'short' })}</small></span></button>`;
  }).join('');
}
$('#stats').addEventListener('click', e => { const b = e.target.closest('[data-plane]'); if (b) { const p = S.planes.find(x => x.id === b.dataset.plane); if (p) { if (!L.vuelos.on) toggleLayer('vuelos', true); select(p); } } });
$('.sortbar').onclick = e => { const s = e.target.dataset.sort; if (!s) return; S.citySort = s; document.querySelectorAll('.sortbar button').forEach(b => b.classList.toggle('active', b === e.target)); renderCities(); };

function renderStats() {
  const now = Date.now(), q24 = S.quakes.filter(q => now - q.time < 864e5), top = [...q24].sort((a, b) => b.mag - a.mag)[0], wk = S.quakes.filter(q => q.mag >= 4.5);
  const cats = {}; for (const e of S.events) cats[e.catName] = (cats[e.catName] || 0) + 1;
  const byCountry = false, ctry = {}; for (const p of planesRaw) { const k = TYPES[p[7]] || p[7]; if (k) ctry[k] = (ctry[k] || 0) + 1; }
  const bars = (o, n = 6) => { const e = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n), m = e[0]?.[1] || 1; return e.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><i style="width:${(v / m * 100).toFixed(0)}%"></i><span>${fmt(v)}</span></div>`).join(''); };
  const night = S.cities.filter(c => c.isDay === 0).length, hot = [...S.cities].filter(c => c.temp != null).sort((a, b) => b.temp - a.temp), dirty = [...S.cities].filter(c => c.aqi != null).sort((a, b) => b.aqi - a.aqi)[0];
  const kp = S.kp?.kp, aur = kp == null ? '—' : kp >= 7 ? 'Tormenta geomagnética fuerte: auroras visibles lejos de los polos' : kp >= 5 ? 'Tormenta geomagnética: buenas auroras en latitudes altas' : kp >= 4 ? 'Actividad alta: auroras posibles cerca de los polos' : 'Tranquilo: auroras solo en zonas polares';
  const reg = planeRegions();
  $('#stats').innerHTML = `
    <div class="stat-grid">
      <div class="stat"><div class="k">Sismos · últimas 24 h</div><div class="v">${fmt(q24.length)}</div><div class="s">${wk.length} de M4.5+ en la semana</div></div>
      <div class="stat"><div class="k">El más fuerte hoy</div><div class="v" style="color:${top ? magColor(top.mag) : 'inherit'}">${top ? 'M ' + top.mag.toFixed(1) : '—'}</div><div class="s">${top ? esc(dirES(top.place)).slice(0, 48) : ''}</div></div>
      <div class="stat"><div class="k">Aviones en el aire</div><div class="v">${planesRaw.length ? fmt(planesRaw.length) : '—'}</div><div class="s">${planesRaw.length ? 'detectados por la red ADS-B' : 'cargando…'}</div></div>
      <div class="stat"><div class="k">Barcos en el Báltico</div><div class="v">${SHIPS.length ? fmt(SHIPS.length) : '—'}</div><div class="s">${SHIPS.length ? `${fmt(SHIPS.filter(s => s.sog > 0.5).length)} navegando ahora` : 'cargando…'}</div></div>
      <div class="stat"><div class="k">Eventos naturales activos</div><div class="v">${fmt(S.events.length)}</div><div class="s">según NASA EONET</div></div>
      <div class="stat"><div class="k">Ciudades de noche</div><div class="v">${night} / ${S.cities.length}</div><div class="s">de las principales del mundo</div></div>
      <div class="stat"><div class="k">Índice Kp (Sol)</div><div class="v">${kp != null ? kp.toFixed(1) : '—'}</div><div class="s">${aur}</div></div>
      ${(() => { if (!S.planes.length) return ''; const by = f => S.planes.reduce((a, b) => f(b) > f(a) ? b : a); const hi = by(p => planesRaw[p.i][2]), fa = by(p => planesRaw[p.i][4]), dh = planeData(hi), df = planeData(fa);
        return `<button class="stat" data-plane="${esc(hi.id)}"><div class="k">✈️ Avión más alto</div><div class="v">${fmt(dh.alt)} m</div><div class="s">${esc(dh.flightNo || dh.reg || '—')} · ${esc(dh.model)}</div></button>
        <button class="stat" data-plane="${esc(fa.id)}"><div class="k">⚡ Avión más rápido</div><div class="v">${fmt(df.spd * 3.6)} km/h</div><div class="s">${esc(df.flightNo || df.reg || '—')} · ${esc(df.model)}</div></button>`; })()}
      ${S.emerg?.length ? `<button class="stat" data-plane="${esc(S.emerg[0].id)}" style="border-color:#ff3b5c66"><div class="k">🚨 En emergencia ahora</div><div class="v" style="color:#ff6b81">${S.emerg.length}</div><div class="s">Tocá para ver cuál</div></button>` : ''}
      <div class="stat"><div class="k">Satélites en órbita</div><div class="v">${SATS.rec.length ? fmt(SATS.rec.length) : '—'}</div><div class="s">${TOUCH ? 'muestra (en el celu se muestran menos)' : 'activos según CelesTrak'}</div></div>
    </div>
    ${hot.length ? `<div class="section-title">Temperaturas ahora</div><div class="bars"><div class="bar"><span>🔥 Más calor</span><span>${flag(hot[0].cc)} ${esc(hot[0].name)}</span><span>${Math.round(hot[0].temp)}°</span></div><div class="bar"><span>🥶 Más frío</span><span>${flag(hot.at(-1).cc)} ${esc(hot.at(-1).name)}</span><span>${Math.round(hot.at(-1).temp)}°</span></div>${dirty ? `<div class="bar"><span>😷 Peor aire</span><span>${flag(dirty.cc)} ${esc(dirty.name)}</span><span>${dirty.aqi}</span></div>` : ''}</div>` : ''}
    ${reg.length ? `<div class="section-title">Dónde hay más aviones ahora</div><div class="bars">${bars(Object.fromEntries(reg.map(r => [r.name, r.n])), 8)}</div>` : ''}
    ${Object.keys(cats).length ? `<div class="section-title">Eventos activos por tipo</div><div class="bars">${bars(cats)}</div>` : ''}
    ${planesRaw.length ? `<div class="section-title">${byCountry ? 'Aviones en el aire por país de registro' : 'Modelos de avión más volados ahora'}</div><div class="bars">${bars(ctry, 8)}</div>` : ''}
    ${S.mostread.length ? `<div class="section-title">Lo más leído hoy en Wikipedia en español</div>${S.mostread.map((a, i) => `<a class="item" href="${esc(a.url)}" target="_blank" rel="noopener"><span class="ic">${i + 1}</span><span class="tx"><span class="t1">${esc(a.title)}</span><span class="t2"><span>${esc(a.desc || '')}</span><span>${fmt(a.views)} visitas</span></span></span></a>`).join('')}` : ''}
    ${S.otd.length ? `<div class="section-title">Un día como hoy</div>${S.otd.map(o => `<div class="otd"><b>${o.year}</b> · ${esc(o.text)}</div>`).join('')}` : ''}
    <div class="section-title">Fuentes</div><div class="d-text" style="padding:0 10px;font-size:12px;color:var(--muted)">USGS (sismos) · NASA EONET (eventos naturales) · adsb.lol (aviones) · CelesTrak (órbitas de satélites) · Digitraffic (barcos) · BBC Mundo, El País, France 24, DW, Euronews y Europa Press (noticias) · Where the ISS at (Estación Espacial) · Open-Meteo (clima y aire) · NOAA SWPC (clima espacial) · Wikipedia · NASA Blue Marble y Black Marble (imágenes de la Tierra). Todo se actualiza solo, sin que tengas que hacer nada.</div>`;
}

// ---------- "Dónde hay" ----------
let regCache = { at: 0, list: [] };
function planeRegions() {
  if (regCache.at === S.planesAt && regCache.list.length) return regCache.list;
  const m = new Map();
  for (const p of planesRaw) { const r = regionOf(p[0], p[1]); if (!r) continue; const o = m.get(r[0]) || { name: r[0], n: 0, lat: r[5], lng: r[6] }; o.n++; m.set(r[0], o); }
  regCache = { at: S.planesAt, list: [...m.values()].sort((a, b) => b.n - a.n) };
  return regCache.list;
}
const upd = k => S.upd[k] ? `Actualizado ${ago(S.upd[k])}` : 'Cargando…';
let goIdx = {};
function layerInfo(k) {
  const now = Date.now();
  switch (k) {
    case 'vuelos': {
      const r = planeRegions();
      return { n: planesRaw.length, where: r.length ? `Más tráfico: ${r.slice(0, 3).map(x => `${x.name} (${fmt(x.n)})`).join(' · ')} · tocá uno para ver su vuelo${S.emerg?.length ? ` · 🚨 ${S.emerg.length} en emergencia` : ''}` : 'Buscando aviones…', go: r.length ? 'Ir' : '',
        act: () => { const i = (goIdx.vuelos = ((goIdx.vuelos ?? -1) + 1) % Math.min(4, r.length)); const x = r[i]; closeDetail(); fly(x.lat, x.lng, 1.2); toast(`✈️ ${x.name}: ${fmt(x.n)} aviones en vuelo${r.length > 1 ? ' · tocá «Ir» de nuevo para la próxima zona' : ''}`); } };
    }
    case 'barcos': {
      const moving = SHIPS.filter(s => s.sog > 0.5).length;
      return { n: SHIPS.length, where: SHIPS.length ? `Mar Báltico y golfo de Finlandia · ${fmt(moving)} navegando ahora` : 'Buscando barcos…', go: SHIPS.length ? 'Ir' : '',
        act: () => { closeDetail(); fly(59.3, 21.5, .5); toast(`🚢 ${fmt(SHIPS.length)} barcos con AIS en el mar Báltico (datos abiertos de Finlandia)`); } };
    }
    case 'sismos': {
      const q24 = S.quakes.filter(q => now - q.time < 864e5), top = [...q24].sort((a, b) => b.mag - a.mag)[0];
      return { n: q24.length, label: 'hoy', where: top ? `El más fuerte hoy: M${top.mag.toFixed(1)} · ${dirES(top.place)}` : 'Buscando sismos…', go: top ? 'Ir' : '', act: () => select(top) };
    }
    case 'eventos': {
      const c = {}; for (const e of S.events) { const k = e.icon + ' ' + e.catName; c[k] = (c[k] || 0) + 1; }
      const big = S.events.find(e => ['severeStorms', 'volcanoes', 'floods'].includes(e.cat)) || S.events[0];
      return { n: S.events.length, where: S.events.length ? Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}: ${v}`).join(' · ') : 'Buscando eventos…', go: big ? 'Ir' : '', act: () => select(big) };
    }
    case 'noticias': {
      const top = [...S.newsPins].sort((a, b) => b.list.length - a.list.length);
      return { n: S.news.length, where: top.length ? `En ${top.length} países · más en ${top.slice(0, 3).map(p => flag(p.country.cc) + ' ' + p.country.name).join(', ')}` : 'Buscando noticias…', go: top.length ? 'Ir' : '', act: () => select(top[0]) };
    }
    case 'iss':
      return { n: S.iss ? 1 : 0, where: S.iss ? (S.issOver ? `Ahora pasa sobre ${S.issOver}` : 'En órbita, a 28.000 km/h') : 'Buscando…', go: S.iss ? 'Ir' : '', act: () => select(S.iss) };
    case 'sats':
      return { n: SATS.rec.length, where: SATS.rec.length ? `Rodean todo el planeta${TOUCH ? ' (en el celu se muestra una parte)' : ''} · se ven mejor de lejos` : 'Calculando órbitas…', go: SATS.rec.length ? 'Ver' : '', act: () => { closeDetail(); stopRotate(); world.pointOfView({ altitude: 3.6 }, 1400); } };
    case 'ciudades': {
      const night = S.cities.filter(c => c.isDay === 0).length;
      return { n: S.cities.length, where: S.upd.ciudades ? `Clima en vivo · ${night} de noche ahora` : 'Cargando clima…', go: 'Lista', act: () => { closeDetail(); openTab('ciudades'); } };
    }
    case 'dia':
      return { n: null, where: 'La sombra muestra dónde es de noche ahora', go: 'Sol', act: () => select(sunMarker) };
  }
  return { n: null, where: '' };
}
const UPD_KEY = { vuelos: 'vuelos', barcos: 'barcos', sismos: 'sismos', eventos: 'eventos', noticias: 'noticias', iss: 'iss', sats: 'sats', ciudades: 'ciudades' };

// ---------- Capas: panel izquierdo, botones rápidos y menú de 3 puntitos ----------
function renderLayerUI() {
  const counts = { sismos: S.quakes.length, eventos: S.events.length, noticias: S.news.filter(n => n.country).length, vuelos: planesRaw.length, iss: S.iss ? 1 : 0, sats: SATS.rec.length, barcos: SHIPS.length, ciudades: S.cities.length };
  $('#layers').innerHTML = Object.entries(L).map(([k, l]) => `<button class="layer ${l.on ? 'on' : ''}" data-l="${k}" style="color:${l.color}"><span class="sw"></span><span style="color:var(--text)">${l.name}</span><span class="cnt">${counts[k] != null ? fmt(counts[k]) : ''}</span><span class="tg"></span></button>`).join('');
  $('#quick').innerHTML = Object.entries(L).filter(([k]) => k !== 'dia').map(([k, l]) => `<button class="qchip ${l.on ? 'on' : ''}" data-l="${k}" style="--c:${l.color}">${l.icon} ${l.short}${counts[k] ? ` <b>${counts[k] > 999 ? (counts[k] / 1000).toFixed(1).replace('.0', '') + 'k' : counts[k]}</b>` : ''}</button>`).join('') + `<button class="qchip sky" data-sky="1">⭐ Cielo</button><button class="qchip more" data-more="1">⋯ Más</button>`;
  if (!$('#sheet').hidden) renderSheet();
}
function renderSheet() {
  $('#sheet-list').innerHTML = Object.entries(L).map(([k, l]) => {
    const i = layerInfo(k), u = UPD_KEY[k] ? upd(UPD_KEY[k]) : '';
    return `<div class="ly ${l.on ? 'on' : ''}" data-l="${k}" style="--c:${l.color}" role="button" aria-pressed="${l.on}">
      <span class="ly-ic">${l.icon}</span>
      <span class="ly-tx"><span class="ly-name">${l.name}${i.n ? ` <b>${fmt(i.n)}${i.label ? ' ' + i.label : ''}</b>` : ''}</span><span class="ly-where">${esc(i.where)}</span>${u ? `<span class="ly-upd">${u}</span>` : ''}</span>
      <span class="ly-btns"><span class="tg"></span>${i.go ? `<button class="ly-go" data-go="${k}">${i.go} ›</button>` : ''}<button class="ly-solo" data-solo="${k}">solo esto</button></span>
    </div>`;
  }).join('');
  const last = Math.max(0, ...Object.values(S.upd));
  $('#sheet-foot').textContent = `Los datos se actualizan solos: aviones cada 1 min, sismos cada 1 min, barcos cada 2 min, la ISS cada 5 s.${last ? ' Último dato: ' + ago(last) + '.' : ''}`;
}
function toggleLayer(k, on = !L[k].on) { L[k].on = on; saveLayers(); renderAll(); }
function openSheet(open = true) {
  $('#sheet').hidden = !open; $('#sheet-bg').hidden = !open; $('#btn-dots').classList.toggle('on', open);
  if (open) { if (SMALL()) setPanel(false); renderSheet(); }
}
$('#layers').onclick = e => { const b = e.target.closest('[data-l]'); if (b) toggleLayer(b.dataset.l); };
$('#quick').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.more) return openSheet(); if (b.dataset.sky) return openTab('cielo'); toggleLayer(b.dataset.l); };
$('#btn-dots').onclick = () => openSheet($('#sheet').hidden);
$('#btn-open-sheet').onclick = () => openSheet();
$('#sheet-sky').onclick = () => { openSheet(false); openTab('cielo'); };
$('#sheet-close').onclick = () => openSheet(false);
$('#sheet-bg').onclick = () => openSheet(false);
swipeDown($('#sheet'), () => $('#sheet-list').scrollTop <= 0, () => openSheet(false));
$('#sheet-list').onclick = e => {
  const go = e.target.closest('[data-go]'), solo = e.target.closest('[data-solo]'), row = e.target.closest('[data-l]');
  if (go) { const k = go.dataset.go, i = layerInfo(k); if (!L[k].on) toggleLayer(k, true); openSheet(false); i.act?.(); return; }
  if (solo) { const k = solo.dataset.solo; for (const x in L) if (x !== 'dia') L[x].on = x === k; saveLayers(); renderAll(); return; }
  if (row) toggleLayer(row.dataset.l);
};
document.querySelector('.sheet-actions').onclick = e => {
  const a = e.target.dataset.all; if (a == null) return;
  for (const k in L) L[k].on = a === '1' ? true : a === '0' ? k === 'dia' : !['sats', 'ciudades', 'noticias'].includes(k);
  saveLayers(); renderAll();
  if (a === 'lite') toast('Modo liviano: menos cosas en pantalla, el globo va más fluido');
};
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#sheet').hidden) openSheet(false); else if (detailItem) closeDetail(); } });

// Aviso cortito
let toastT;
function toast(msg) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.style.cssText = 'position:fixed;left:50%;top:calc(110px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:45;max-width:min(92vw,520px);background:rgba(14,20,38,.95);border:1px solid rgba(140,170,255,.2);border-radius:14px;padding:10px 14px;font-size:13.5px;line-height:1.4;box-shadow:0 10px 40px #0009;transition:opacity .3s;text-align:center'; document.body.appendChild(el); }
  el.textContent = msg; el.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => { el.style.opacity = 0; }, 4200);
}

// ---------- Pestañas y panel inferior (celu) ----------
function openTab(t) {
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('active', p.id === 'pane-' + t));
  if (SMALL()) setPanel(true);
  if (t === 'cielo') renderSky();
}
function setPanel(open, quiet) {
  const was = document.body.classList.contains('panel-open');
  $('#right').classList.toggle('open', open); document.body.classList.toggle('panel-open', open);
  if (open && detailItem) closeDetail();
  if (was !== open && !quiet) applyOffset();
}
document.querySelector('.tabs').onclick = e => {
  const t = e.target.dataset.tab; if (!t) return;
  if (SMALL() && $('#right').classList.contains('open') && e.target.classList.contains('active')) return setPanel(false);
  openTab(t);
};
$('#grab').onclick = () => setPanel(!$('#right').classList.contains('open'));
// Deslizar el panel con el dedo
(() => {
  let y0 = null;
  for (const el of [$('#grab'), document.querySelector('.tabs')]) {
    el.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; if (dy > 40) setPanel(false); else if (dy < -40) setPanel(true); }, { passive: true });
  }
})();
function swipeDown(el, canStart, fn) {
  let y0 = null;
  el.addEventListener('touchstart', e => { y0 = canStart() ? e.touches[0].clientY : null; }, { passive: true });
  el.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; if (dy > 90 && SMALL()) fn(); }, { passive: true });
}

// ---------- Ticker y contadores ----------
function renderTicker() {
  if (SMALL()) return;
  const now = Date.now(), t = [];
  for (const q of S.quakes.filter(q => q.mag >= 4.5 && now - q.time < 864e5).slice(0, 6)) t.push(`<button data-id="${esc(q.id)}"><b style="color:${magColor(q.mag)}">M${q.mag.toFixed(1)}</b> ${esc(dirES(q.place))} · ${ago(q.time)}</button>`);
  for (const n of S.news.slice(0, 10)) t.push(`<button data-id="${esc(n.id)}"><b style="color:var(--news)">${n.country ? flag(n.country.cc) : '📰'}</b> ${esc(n.title)}</button>`);
  for (const e of S.events.filter(e => e.cat !== 'wildfires').slice(0, 5)) t.push(`<button data-id="${esc(e.id)}"><b>${e.icon}</b> ${esc(e.title)}</button>`);
  if (planesRaw.length) t.push(`<button><b style="color:var(--plane)">✈</b> ${fmt(planesRaw.length)} aviones en el aire ahora</button>`);
  if (SHIPS.length) t.push(`<button><b style="color:var(--ship)">🚢</b> ${fmt(SHIPS.length)} barcos en el Báltico</button>`);
  if (t.length) $('#ticker').innerHTML = t.join('');
}
$('#ticker').onclick = e => { const b = e.target.closest('[data-id]'); if (b) select(findItem(b.dataset.id)); };

const POP0 = 8.27e9, T0 = Date.UTC(2026, 0, 1), YR = 365.25 * 864e5;
function tickCounters() {
  if (SMALL()) return;
  const now = Date.now(), mid = new Date(now).setUTCHours(0, 0, 0, 0), sd = (now - mid) / 1000;
  $('#c-pop').textContent = fmt(POP0 + (now - T0) / YR * 70e6);
  $('#c-births').textContent = fmt(sd * 132e6 / (YR / 1000));
  $('#c-deaths').textContent = fmt(sd * 62e6 / (YR / 1000));
  $('#c-co2').textContent = fmt(sd * 37.8e9 / (YR / 1000));
  $('#c-orbits').textContent = (sd / 5556).toFixed(2);
}
function tickClocks() {
  const d = new Date();
  $('#clock-utc').textContent = d.toLocaleTimeString('es-AR', { timeZone: 'UTC', hour12: false });
  $('#clock-local').textContent = d.toLocaleTimeString('es-AR', { hour12: false });
  document.querySelectorAll('#cities .tm[data-tz]').forEach(el => { el.firstChild.textContent = cityTime(el.dataset.tz); });
}

let afterT;
function afterData() { clearTimeout(afterT); afterT = setTimeout(() => { renderFeed(); renderNews(); renderStats(); renderTicker(); renderLayerUI(); }, 200); }

// ---------- Búsqueda ----------
const sr = $('#search-results');
$('#search').addEventListener('input', e => {
  const q = norm(e.target.value).trim();
  if (q.length < 2) { sr.hidden = true; return; }
  const res = [...S.cities.filter(c => norm(c.name).includes(q)).map(c => ({ c, label: c.name, sub: 'Ciudad' })), ...COUNTRIES.filter(c => norm(c.name).includes(q)).map(c => ({ p: c, label: c.name, sub: 'País' }))].slice(0, 7);
  sr.innerHTML = res.map((r, i) => `<button data-i="${i}" class="${i ? '' : 'sel'}">${flag((r.c || r.p).cc)} ${esc(r.label)}<small>${r.sub}</small></button>`).join('') || '<div class="empty">Sin resultados</div>';
  sr.hidden = false; sr._res = res;
});
const pick = r => { sr.hidden = true; $('#search').value = ''; $('#search').blur(); if (r.c) select(r.c); else { const pin = S.newsPins.find(p => p.country.cc === r.p.cc); if (pin) showDetail(pin); if (SMALL()) setPanel(false); fly(r.p.lat, r.p.lng, 1.5); } };
sr.onclick = e => { const b = e.target.closest('[data-i]'); if (b) pick(sr._res[b.dataset.i]); };
$('#search').addEventListener('keydown', e => { if (e.key === 'Enter' && sr._res?.length && !sr.hidden) pick(sr._res[0]); if (e.key === 'Escape') sr.hidden = true; });
document.addEventListener('click', e => { if (!e.target.closest('.search')) sr.hidden = true; });

// ---------- Tour y controles ----------
const tour = { on: false, i: 0, t: null };
function tourList() {
  const now = Date.now();
  return [
    L.sismos.on && S.quakes.filter(q => q.mag >= 5 && now - q.time < 3 * 864e5).sort((a, b) => b.mag - a.mag).slice(0, 4),
    L.iss.on && [S.iss],
    L.eventos.on && S.events.filter(e => ['severeStorms', 'volcanoes', 'floods'].includes(e.cat)).slice(0, 4),
    L.noticias.on && [...S.newsPins].sort((a, b) => b.list.length - a.list.length).slice(0, 4),
    L.ciudades.on && [...S.cities].sort(() => Math.random() - .5).slice(0, 3),
  ].filter(Boolean).flat().filter(Boolean);
}
function toggleTour(on = !tour.on) {
  tour.on = on; $('#btn-tour').classList.toggle('on', on); $('#btn-tour').textContent = on ? '❚❚ Pausa' : '▶ Tour';
  clearInterval(tour.t);
  if (on) { const step = () => { const l = tourList(); if (!l.length) return; select(l[tour.i++ % l.length]); }; step(); tour.t = setInterval(step, 8000); }
}
$('#btn-tour').onclick = () => toggleTour();
$('#btn-rotate').onclick = () => { rotateWanted = !rotateWanted; ctr.autoRotate = rotateWanted; $('#btn-rotate').classList.toggle('on', rotateWanted); };
$('#btn-home').onclick = () => { closeDetail(); world.pointOfView({ lat: 12, lng: homeLng, altitude: HOME_ALT() }, 1500); };

// ---------- Cielo: estrellas, planetas, Luna y satélites sobre tu ciudad ----------
// Todo se calcula en el navegador con efemérides (astronomy-engine) y las órbitas de CelesTrak.
let Astro = null;
const loadAstro = () => Astro ? Promise.resolve(Astro) : import('https://esm.sh/astronomy-engine@2.1.19').then(m => (Astro = m.Observer ? m : m.default));
// [nombre, ascensión recta (h), declinación (°), magnitud, nota]
const STARS = [
  ['Sirio', 6.752, -16.72, -1.46, 'la estrella más brillante del cielo'], ['Canopus', 6.399, -52.70, -0.74, 'la segunda más brillante'], ['Alfa Centauri', 14.660, -60.83, -0.27, 'la estrella más cercana que se ve a simple vista'],
  ['Arturo', 14.261, 19.18, -0.05, ''], ['Vega', 18.616, 38.78, 0.03, ''], ['Capella', 5.278, 46.0, 0.08, ''], ['Rigel', 5.242, -8.20, 0.13, 'el pie de Orión'], ['Proción', 7.655, 5.22, 0.34, ''],
  ['Achernar', 1.629, -57.24, 0.46, ''], ['Betelgeuse', 5.919, 7.41, 0.5, 'gigante roja de Orión'], ['Hadar', 14.064, -60.37, 0.61, 'puntero de la Cruz del Sur'], ['Altair', 19.846, 8.87, 0.76, ''],
  ['Acrux', 12.443, -63.10, 0.76, 'pie de la Cruz del Sur'], ['Aldebarán', 4.599, 16.51, 0.85, 'el ojo del Toro'], ['Antares', 16.490, -26.43, 0.96, 'el corazón del Escorpión'], ['Espiga', 13.420, -11.16, 0.97, ''],
  ['Pólux', 7.755, 28.03, 1.14, ''], ['Fomalhaut', 22.961, -29.62, 1.16, ''], ['Deneb', 20.690, 45.28, 1.25, ''], ['Mimosa', 12.795, -59.69, 1.25, 'Cruz del Sur'], ['Régulo', 10.139, 11.97, 1.35, ''],
  ['Castor', 7.577, 31.89, 1.58, ''], ['Gacrux', 12.519, -57.11, 1.63, 'Cruz del Sur'], ['Bellatrix', 5.419, 6.35, 1.64, ''], ['Alnilam', 5.603, -1.20, 1.69, 'Tres Marías'], ['Alnitak', 5.679, -1.94, 1.77, 'Tres Marías'],
  ['Mintaka', 5.533, -0.30, 2.23, 'Tres Marías'], ['Saiph', 5.796, -9.67, 2.09, ''], ['Polaris', 2.530, 89.26, 1.98, 'la estrella polar (marca el norte)'], ['Delta Crucis', 12.252, -58.75, 2.79, 'Cruz del Sur'], ['Shaula', 17.560, -37.10, 1.62, ''],
];
const LINES = [['Acrux', 'Gacrux'], ['Mimosa', 'Delta Crucis'], ['Alnitak', 'Alnilam'], ['Alnilam', 'Mintaka'], ['Betelgeuse', 'Bellatrix'], ['Bellatrix', 'Mintaka'], ['Alnitak', 'Saiph'], ['Saiph', 'Rigel'], ['Rigel', 'Mintaka'], ['Betelgeuse', 'Alnitak'], ['Alfa Centauri', 'Hadar']];
const FUZZY = [['Nube Grande de Magallanes', 5.392, -69.76, '☁️', 'una galaxia vecina, se ve como una nubecita'], ['Nube Chica de Magallanes', 0.877, -72.83, '☁️', 'otra galaxia vecina']];
const PLANETS = [['Moon', 'Luna', '🌙', '#f5f1dc'], ['Venus', 'Venus', '✨', '#fff4c2'], ['Jupiter', 'Júpiter', '🟠', '#ffd9a0'], ['Mars', 'Marte', '🔴', '#ff7a59'], ['Saturn', 'Saturno', '🪐', '#f3dc9b'], ['Mercury', 'Mercurio', '⚪', '#d9d9d9']];
const altTxt = a => a > 70 ? 'casi arriba de tu cabeza' : a > 40 ? 'alto en el cielo' : a > 15 ? 'a media altura' : 'bajito, cerca del horizonte';
const quad = az => ['Norte', 'Este', 'Sur', 'Oeste'][Math.round((((az % 360) + 360) % 360) / 90) % 4];
const moonName = ph => ph < 22.5 || ph >= 337.5 ? 'Luna nueva' : ph < 67.5 ? 'Luna creciente' : ph < 112.5 ? 'Cuarto creciente' : ph < 157.5 ? 'Creciente gibosa' : ph < 202.5 ? 'Luna llena' : ph < 247.5 ? 'Menguante gibosa' : ph < 292.5 ? 'Cuarto menguante' : 'Luna menguante';
const hhmm = (d, tz) => d ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }) : '—';
const dayTxt = (d, tz) => { const k = x => x.toLocaleDateString('en-CA', { timeZone: tz }); const t = new Date(); return k(d) === k(t) ? 'hoy' : k(d) === k(new Date(+t + 864e5)) ? 'mañana' : d.toLocaleDateString('es-AR', { weekday: 'long', timeZone: tz }); };
S.sky = store.get('cielo', null) || { name: 'Buenos Aires', lat: -34.6, lng: -58.38, tz: 'America/Argentina/Buenos_Aires' };

function skyCompute(A) {
  const now = new Date(), o = S.sky, obs = new A.Observer(o.lat, o.lng, 0), objs = [];
  const hz = (ra, dec) => A.Horizon(now, obs, ra, dec, 'normal');
  const sunEq = A.Equator(A.Body.Sun, now, obs, true, true), sunH = hz(sunEq.ra, sunEq.dec), sun = { az: sunH.azimuth, alt: sunH.altitude };
  for (const [n, ra, dec, mag, note] of STARS) { const h = hz(ra, dec); objs.push({ kind: 'star', name: n, note, mag, az: h.azimuth, alt: h.altitude }); }
  for (const [n, ra, dec, icon, note] of FUZZY) { const h = hz(ra, dec); objs.push({ kind: 'fuzzy', name: n, note, icon, mag: 1, az: h.azimuth, alt: h.altitude }); }
  let moon = null;
  for (const [b, n, icon, color] of PLANETS) {
    const eq = A.Equator(A.Body[b], now, obs, true, true), h = hz(eq.ra, eq.dec), il = A.Illumination(A.Body[b], now);
    const x = { kind: b === 'Moon' ? 'moon' : 'planet', name: n, icon, color, mag: il.mag, az: h.azimuth, alt: h.altitude };
    if (b === 'Moon') { const ph = A.MoonPhase(now); x.phase = ph; x.frac = il.phase_fraction; x.note = `${moonName(ph)} · ${Math.round(il.phase_fraction * 100)}% iluminada`; moon = x; }
    objs.push(x);
  }
  // Satélites: ángulo de visión desde tu lugar
  const gd = { latitude: o.lat * Math.PI / 180, longitude: o.lng * Math.PI / 180, height: 0.05 }, gm = gstime(now), sats = [];
  for (const r of SATS.rec) {
    const pv = propagate(r, now); if (!pv.position) continue;
    const la = ecfToLookAngles(gd, eciToEcf(pv.position, gm)), el = la.elevation * 180 / Math.PI;
    if (el > 10) sats.push({ kind: 'sat', name: r.name, az: la.azimuth * 180 / Math.PI, alt: el, range: la.rangeSat, key: /ZARYA|TIANHE|^HST$/.test(r.name || '') });
  }
  const scale = SATS.total && SATS.rec.length ? SATS.total / SATS.rec.length : 1;
  // Próximo paso de la Estación Espacial
  let pass = null; const iss = SATS.rec.find(r => /ZARYA/.test(r.name || ''));
  if (iss) {
    const sunVec = A.GeoVector(A.Body.Sun, now, true), sl = Math.hypot(sunVec.x, sunVec.y, sunVec.z), su = [sunVec.x / sl, sunVec.y / sl, sunVec.z / sl];
    let cur = null;
    for (let t = 0; t < 36 * 3600 && !pass; t += 20) {
      const d = new Date(+now + t * 1000), pv = propagate(iss, d); if (!pv.position) continue;
      const la = ecfToLookAngles(gd, eciToEcf(pv.position, gstime(d))), el = la.elevation * 180 / Math.PI, az = la.azimuth * 180 / Math.PI;
      if (el > 10) {
        if (!cur) cur = { start: d, azStart: az, max: el, end: d, azEnd: az, lit: false };
        cur.end = d; cur.azEnd = az; if (el > cur.max) { cur.max = el; cur.azMax = az; }
        const p = pv.position, dot = p.x * su[0] + p.y * su[1] + p.z * su[2], perp = Math.hypot(p.x - dot * su[0], p.y - dot * su[1], p.z - dot * su[2]);
        if (dot > 0 || perp > 6371) cur.lit = true;
      } else if (cur) { pass = cur; }
    }
    if (pass) { const se = A.Equator(A.Body.Sun, pass.start, obs, true, true), sh = A.Horizon(pass.start, obs, se.ra, se.dec, 'normal'); pass.dark = sh.altitude < -6; pass.visible = pass.dark && pass.lit; }
  }
  const set = A.SearchRiseSet(A.Body.Sun, obs, -1, now, 1), rise = A.SearchRiseSet(A.Body.Sun, obs, +1, now, 1);
  return { objs, sats, scale, sun, moon, pass, sunset: set?.date, sunrise: rise?.date, time: now };
}

function skySVG(c) {
  const R = 150, cx = 170, cy = 172, P = (az, alt) => { const r = R * (90 - alt) / 90, a = az * Math.PI / 180; return [cx - r * Math.sin(a), cy - r * Math.cos(a)]; };
  const day = c.sun.alt > -4, vis = c.objs.filter(o => o.alt > 0), byName = Object.fromEntries(vis.map(o => [o.name, o]));
  let g = `<defs><radialGradient id="skyg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${day ? '#2a5ea8' : '#0b1636'}"/><stop offset="1" stop-color="${day ? '#7fb0e8' : '#03050c'}"/></radialGradient></defs>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#skyg)" stroke="#5ce1ff44"/>
    <circle cx="${cx}" cy="${cy}" r="${R * 2 / 3}" fill="none" stroke="#ffffff14" stroke-dasharray="3 4"/><circle cx="${cx}" cy="${cy}" r="${R / 3}" fill="none" stroke="#ffffff14" stroke-dasharray="3 4"/>
    <line x1="${cx}" y1="${cy - R}" x2="${cx}" y2="${cy + R}" stroke="#ffffff0d"/><line x1="${cx - R}" y1="${cy}" x2="${cx + R}" y2="${cy}" stroke="#ffffff0d"/>`;
  for (const [a, b] of LINES) if (byName[a] && byName[b]) { const [x1, y1] = P(byName[a].az, byName[a].alt), [x2, y2] = P(byName[b].az, byName[b].alt); g += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#9fc4ff" stroke-opacity="${day ? .2 : .45}" stroke-width="1"/>`; }
  for (const o of vis) {
    const [x, y] = P(o.az, o.alt);
    if (o.kind === 'star') { const r = Math.max(1, 3.4 - o.mag * 0.9); g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff" opacity="${day ? .25 : .95}"><title>${o.name}</title></circle>`; if (o.mag < 0.6) g += `<text x="${(x + 5).toFixed(1)}" y="${(y - 4).toFixed(1)}" class="sk-lb">${o.name}</text>`; }
    else if (o.kind === 'fuzzy') g += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9" ry="5" fill="#cfe3ff" opacity="${day ? .08 : .28}"><title>${o.name}</title></ellipse>`;
    else if (o.kind === 'moon') g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="#f5f1dc" stroke="#fff" stroke-opacity=".5"/><text x="${(x + 11).toFixed(1)}" y="${(y + 4).toFixed(1)}" class="sk-lb sk-big">Luna</text>`;
    else if (o.kind === 'planet') g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${o.color}" style="filter:drop-shadow(0 0 4px ${o.color})"/><text x="${(x + 7).toFixed(1)}" y="${(y + 4).toFixed(1)}" class="sk-lb sk-big">${o.name}</text>`;
  }
  for (const o of c.sats) { const [x, y] = P(o.az, o.alt); g += o.key ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="#a6ff6b"/><text x="${(x + 6).toFixed(1)}" y="${(y - 5).toFixed(1)}" class="sk-lb" fill="#a6ff6b">${/ZARYA/.test(o.name) ? 'ISS' : /TIANHE/.test(o.name) ? 'Tiangong' : 'Hubble'}</text>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.3" fill="#5ce1ff" opacity=".8"/>`; }
  g += `<text x="${cx}" y="${cy - R - 6}" class="sk-card">N</text><text x="${cx}" y="${cy + R + 16}" class="sk-card">S</text><text x="${cx - R - 10}" y="${cy + 4}" class="sk-card">E</text><text x="${cx + R + 10}" y="${cy + 4}" class="sk-card">O</text>`;
  return `<svg class="sky-svg" viewBox="0 0 340 345" role="img" aria-label="Mapa del cielo">${g}</svg>`;
}

let skyT = null, skyBusy = false;
async function renderSky() {
  const el = $('#sky'); if (!el) return;
  if (!el.dataset.ready) {
    const ar = S.cities.filter(c => c.cc === 'AR').sort((a, b) => b.pop - a.pop), rest = S.cities.filter(c => c.cc !== 'AR').sort((a, b) => a.name.localeCompare(b.name, 'es'));
    el.innerHTML = `<div class="sky-top"><select id="sky-city" aria-label="Elegí tu ciudad"><optgroup label="Argentina">${ar.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</optgroup><optgroup label="Resto del mundo">${rest.map(c => `<option value="${esc(c.id)}">${flag(c.cc)} ${esc(c.name)}</option>`).join('')}</optgroup><option value="me">📍 Mi ubicación</option></select><button class="chip" id="sky-me">📍 Usar mi ubicación</button></div><div id="sky-body"><div class="empty">Calculando el cielo…</div></div>`;
    el.dataset.ready = 1;
    const sel = $('#sky-city'), cur = S.cities.find(c => c.name === S.sky.name && Math.abs(c.lat - S.sky.lat) < .01);
    sel.value = cur ? cur.id : S.sky.me ? 'me' : '';
    sel.onchange = () => { if (sel.value === 'me') return locateMe(); const c = S.cities.find(x => x.id === sel.value); if (c) { S.sky = { name: c.name, lat: c.lat, lng: c.lng, tz: c.tz }; store.set('cielo', S.sky); renderSky(); } };
    $('#sky-me').onclick = locateMe;
  }
  if (skyBusy) return; skyBusy = true;
  try {
    const A = await loadAstro(), c = skyCompute(A), tz = S.sky.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const vis = c.objs.filter(o => o.alt > 3), night = c.sun.alt < -12, dusk = !night && c.sun.alt < -0.5;
    const status = night ? `🌌 Es de noche en ${esc(S.sky.name)}: buen momento para mirar` : dusk ? `🌆 Está oscureciendo en ${esc(S.sky.name)}: ya aparecen las más brillantes` : `☀️ Es de día en ${esc(S.sky.name)}. Las estrellas se empiezan a ver ${c.sunset ? 'a las ' + hhmm(new Date(+c.sunset + 40 * 60e3), tz) : 'cuando baje el Sol'}`;
    // Hacia dónde mirar: lo más interesante de cada punto cardinal
    const groups = { Norte: [], Este: [], Sur: [], Oeste: [] };
    const nice = [...vis.filter(o => o.kind === 'moon' || o.kind === 'planet'), ...vis.filter(o => o.kind === 'star' && o.mag < 1.3), ...vis.filter(o => o.kind === 'fuzzy')];
    for (const o of nice) groups[quad(o.az)].push(`${o.icon || '⭐'} <b>${esc(o.name)}</b> <small>${altTxt(o.alt)}${o.note ? ' · ' + esc(o.note) : ''}</small>`);
    const crux = vis.find(o => o.name === 'Acrux'); if (crux) groups[quad(crux.az)].unshift(`✝️ <b>Cruz del Sur</b> <small>${altTxt(crux.alt)} · su eje largo apunta al sur</small>`);
    const marias = vis.find(o => o.name === 'Alnilam'); if (marias) groups[quad(marias.az)].unshift(`✨ <b>Las Tres Marías</b> <small>${altTxt(marias.alt)} · el cinturón de Orión</small>`);
    const satN = c.sats.length, satReal = Math.round(satN * c.scale);
    for (const q in groups) { const n = c.sats.filter(o => quad(o.az) === q).length; if (n) groups[q].push(`🛰️ <b>~${fmt(n * c.scale)} satélites</b> <small>pasando ahora</small>`); }
    const keyNow = c.sats.filter(o => o.key);
    const p = c.pass;
    $('#sky-body').innerHTML = `
      <div class="sky-status">${status}${c.moon ? ` · ${c.moon.icon} ${esc(c.moon.note)}` : ''}</div>
      <div class="sky-wrap">${skySVG(c)}<div class="sky-legend">Así se ve el cielo de ${esc(S.sky.name)} ahora si mirás hacia arriba: el centro es justo arriba tuyo y el borde es el horizonte. Mirá con el norte arriba. Los puntos celestes son satélites.</div></div>
      <div class="sky-big">
        <div><small>Satélites sobre vos</small><b>${fmt(satReal)}</b><small>arriba del horizonte ahora</small></div>
        <div><small>Planetas a la vista</small><b>${vis.filter(o => o.kind === 'planet').length}</b><small>${vis.filter(o => o.kind === 'planet').map(o => o.name).join(', ') || 'ninguno ahora'}</small></div>
        <div><small>Estrellas brillantes</small><b>${vis.filter(o => o.kind === 'star').length}</b><small>de las ${STARS.length} más conocidas</small></div>
      </div>
      ${keyNow.length ? `<div class="sky-alert">🛰️ ¡Ahora mismo pasa sobre vos ${keyNow.map(o => /ZARYA/.test(o.name) ? 'la Estación Espacial' : /TIANHE/.test(o.name) ? 'la estación china Tiangong' : 'el telescopio Hubble').join(' y ')}! Mirá hacia el ${dirOf(keyNow[0].az)}, ${altTxt(keyNow[0].alt)}.</div>` : ''}
      ${p ? `<div class="sky-card"><div class="sky-card-h">🛰️ Próximo paso de la Estación Espacial</div>
        <div class="sky-card-b"><b>${dayTxt(p.start, tz)} a las ${hhmm(p.start, tz)}</b> · aparece por el <b>${dirOf(p.azStart)}</b>, sube hasta ${Math.round(p.max)}° ${p.azMax != null ? '(hacia el ' + dirOf(p.azMax) + ')' : ''} y se va por el <b>${dirOf(p.azEnd)}</b> a las ${hhmm(p.end, tz)}.</div>
        <div class="sky-card-f">${p.visible ? '✅ Se va a poder ver a simple vista si está despejado: parece una estrella que se mueve rápido, sin titilar.' : p.dark ? '🌑 Va a pasar en la sombra de la Tierra: no se va a ver.' : '☀️ Pasa de día: no se va a poder ver.'}</div></div>` : ''}
      <div class="section-title" style="padding-left:2px">Hacia dónde mirar ahora</div>
      <div class="sky-dirs">${['Norte', 'Este', 'Sur', 'Oeste'].map(q => `<div class="sky-dir"><div class="sky-dir-h">${{ Norte: '⬆', Este: '➡', Sur: '⬇', Oeste: '⬅' }[q]} Al ${q.toLowerCase()}</div>${groups[q].length ? groups[q].slice(0, 6).map(x => `<div class="sky-it">${x}</div>`).join('') : '<div class="sky-it"><small>Nada muy brillante para ese lado ahora</small></div>'}</div>`).join('')}</div>
      <div class="d-text" style="font-size:12px;color:var(--muted)">${night ? '' : 'De día no se ven, pero ahí están. '}Calculado en tu celular con efemérides astronómicas y las órbitas actualizadas de los satélites (CelesTrak). Se actualiza solo cada 30 segundos.</div>`;
  } catch (e) { console.warn('cielo', e); $('#sky-body').innerHTML = '<div class="empty">No se pudo calcular el cielo. Probá de nuevo en un rato.</div>'; }
  skyBusy = false;
}
function locateMe() {
  if (!navigator.geolocation) return toast('Tu navegador no deja usar la ubicación');
  toast('📍 Buscando tu ubicación…');
  navigator.geolocation.getCurrentPosition(async pos => {
    const { latitude: lat, longitude: lng } = pos.coords;
    let name = 'tu ubicación';
    try { const d = await getJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=es`, 8000); name = d.city || d.locality || name; } catch {}
    S.sky = { name, lat, lng, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, me: true }; store.set('cielo', S.sky);
    const sel = $('#sky-city'); if (sel) sel.value = 'me';
    renderSky();
  }, () => { toast('No pudimos usar tu ubicación: elegí tu ciudad en la lista'); const sel = $('#sky-city'); const cur = S.cities.find(c => c.name === S.sky.name); if (sel && cur) sel.value = cur.id; }, { timeout: 12000, maximumAge: 600000 });
}
const skyOpen = () => $('#pane-cielo')?.classList.contains('active');

// ---------- Actualización automática ----------
// Cada fuente se vuelve a pedir sola cada tanto. Si la pestaña queda en segundo plano se pausa (ahorra
// batería y datos) y al volver se pone al día enseguida con lo que haya vencido.
const JOBS = [];
const every = (ms, fn) => JOBS.push({ ms, fn, last: 0 });
every(60e3, loadQuakes);
every(60e3, loadPlanes);
every(120e3, loadShips);
every(5e3, loadISS);
every(600e3, loadIssTrack);
every(600e3, loadEvents);
every(300e3, loadNews);
every(900e3, loadWeather);
every(1800e3, loadKp);
every(3600e3, loadWiki);
every(6 * 3600e3, loadSats);
every(30e3, () => { updateSun(); if (L.dia.on) renderHtml(); });
every(TOUCH ? 4e3 : 2e3, tickParticles);
every(60e3, () => { renderFeed(); renderTicker(); renderLayerUI(); });
every(30e3, () => { if (skyOpen()) renderSky(); });
let started = false;
function runJobs() {
  if (document.hidden) return;
  const now = Date.now();
  for (const j of JOBS) if (now - j.last >= j.ms) { j.last = now; if (started || j.fn !== tickParticles) j.fn(); }
  started = true;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { try { world.pauseAnimation(); } catch {} }
  else { try { world.resumeAnimation(); } catch {} updateSun(); runJobs(); }
});
addEventListener('online', () => { for (const j of JOBS) j.last = 0; runJobs(); });

// ---------- Arranque ----------
const sub = $('#loader-sub');
const steps = ['Conectando con satélites…', 'Leyendo sismógrafos…', 'Consultando a la NASA…', 'Siguiendo a la Estación Espacial…', 'Buscando aviones y barcos…', 'Mirando el cielo de las ciudades…'];
let si = 0; const subT = setInterval(() => { sub.textContent = steps[++si % steps.length]; }, 900);
setTimeout(() => { clearInterval(subT); $('#loader').classList.add('gone'); }, 9000);

material.uniforms.dayOnly.value = L.dia.on ? 0 : 1;
renderLayerUI(); renderFeed(); renderNews(); renderCities(); renderStats(); renderHtml();
runJobs(); setInterval(runJobs, 1000);
setInterval(tickCounters, TOUCH ? 1000 : 100); setInterval(tickClocks, 1000); tickClocks();
