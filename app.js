import Globe from 'https://esm.sh/globe.gl@2.46.2?deps=three@0.187.0';
import { ShaderMaterial, TextureLoader, Vector2, SphereGeometry, Mesh, SRGBColorSpace } from 'https://esm.sh/three@0.187.0';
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
const TF = new Map();
const cityTime = (tz, o = {}) => { const k = tz + (o.second ? 's' : ''); let f = TF.get(k); if (!f) TF.set(k, f = new Intl.DateTimeFormat('es-AR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false, ...o })); return f.format(new Date()); };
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
  cohetes: { on: true, name: 'Lanzamientos de cohetes', short: 'Cohetes', icon: '🚀', color: '#ff8fd1' },
  auroras: { on: true, name: 'Auroras en vivo', short: 'Auroras', icon: '🌌', color: '#4dff9a' },
  nubes: { on: true, name: 'Nubes en vivo', short: 'Nubes', icon: '☁️', color: '#dfe8ff' },
  viento: { on: true, name: 'Viento del planeta', short: 'Viento', icon: '🌬️', color: '#9fd8ff' },
  noticias: { on: true, name: 'Noticias', short: 'Noticias', icon: '📰', color: '#b48cff' },
  iss: { on: true, name: 'Estación Espacial', short: 'ISS', icon: '🛰️', color: '#a6ff6b' },
  sats: { on: !TOUCH, name: 'Satélites activos', short: 'Satélites', icon: '📡', color: '#5ce1ff' },
  ciudades: { on: true, name: 'Ciudades', short: 'Ciudades', icon: '🏙️', color: '#7fd8ff' },
  dia: { on: true, name: 'Día y noche', short: 'Día/noche', icon: '🌗', color: '#ffd76a' },
};
// Recordar qué capas dejó prendidas cada uno
const saved = store.get('capas', null);
if (saved) for (const k in saved) if (L[k]) L[k].on = !!saved[k];
const LAYER_DESC = {"nubes": "Nubes reales vistas por satélites meteorológicos, actualizadas cada 3 horas. Del lado de la noche se ven oscuras.", "vuelos": "Cada puntito es un avión volando ahora. Naranja: despegando o aterrizando · amarillo: subiendo · blanco: en lo alto. Tocá uno para ver el vuelo.", "barcos": "Barcos con transmisor (AIS) en el mar Báltico, al norte de Europa. Es la única zona con datos abiertos y gratis.", "sismos": "Columnas donde tembló en la última semana. Más alta y violeta = más fuerte. Los anillos son los sismos de las últimas horas.", "eventos": "Puntos naranjas = incendios. 🌀 tormentas y huracanes (la línea es su recorrido), 🌋 volcanes activos. Datos de la NASA.", "cohetes": "Bases desde donde va a despegar un cohete, con la cuenta regresiva. Tocá el cohete para ver la misión y la transmisión.", "auroras": "Anillo verde en los polos: donde hay chances de ver auroras ahora. Más brillante = más chances.", "viento": "Las líneas que fluyen muestran hacia dónde sopla el viento. Celeste: suave · blanco: fuerte · amarillo/naranja: muy fuerte.", "noticias": "Puntos violetas en los países que aparecen en las noticias de las últimas horas.", "iss": "La Estación Espacial, donde viven astronautas. Da una vuelta a la Tierra cada 93 minutos. La línea punteada es su órbita.", "sats": "Satélites funcionando ahora (Starlink, GPS, del clima…). Se mueven en tiempo real.", "ciudades": "Las grandes ciudades con su hora, clima y calidad del aire. Tocá una para ver todo.", "dia": "La sombra muestra dónde es de noche ahora. Las luces son las ciudades vistas desde el espacio. ☀️ marca dónde el Sol está justo arriba."};
const saveLayers = () => store.set('capas', Object.fromEntries(Object.entries(L).map(([k, l]) => [k, l.on])));

const EV = { wildfires: ['🔥', 'Incendio'], severeStorms: ['🌀', 'Tormenta'], volcanoes: ['🌋', 'Volcán'], seaLakeIce: ['🧊', 'Hielo marino'], floods: ['🌊', 'Inundación'], drought: ['🏜️', 'Sequía'], dustHaze: ['🌫️', 'Polvo y humo'], earthquakes: ['〰️', 'Sismo'], landslides: ['⛰️', 'Deslizamiento'], manmade: ['🏭', 'Origen humano'], snow: ['❄️', 'Nevada'], tempExtremes: ['🌡️', 'Temperatura extrema'], waterColor: ['💧', 'Color del agua'] };
const WX = { 0: ['☀️', 'Despejado'], 1: ['🌤️', 'Mayormente despejado'], 2: ['⛅', 'Parcialmente nublado'], 3: ['☁️', 'Nublado'], 45: ['🌫️', 'Niebla'], 48: ['🌫️', 'Niebla con escarcha'], 51: ['🌦️', 'Llovizna leve'], 53: ['🌦️', 'Llovizna'], 55: ['🌧️', 'Llovizna intensa'], 61: ['🌧️', 'Lluvia leve'], 63: ['🌧️', 'Lluvia'], 65: ['🌧️', 'Lluvia fuerte'], 66: ['🌧️', 'Lluvia helada'], 67: ['🌧️', 'Lluvia helada fuerte'], 71: ['🌨️', 'Nevada leve'], 73: ['🌨️', 'Nevada'], 75: ['❄️', 'Nevada fuerte'], 77: ['🌨️', 'Granizo fino'], 80: ['🌦️', 'Chaparrones'], 81: ['🌧️', 'Chaparrones fuertes'], 82: ['⛈️', 'Chaparrones violentos'], 85: ['🌨️', 'Chubascos de nieve'], 86: ['❄️', 'Chubascos de nieve fuertes'], 95: ['⛈️', 'Tormenta eléctrica'], 96: ['⛈️', 'Tormenta con granizo'], 99: ['⛈️', 'Tormenta fuerte con granizo'] };
const wx = (c, day = 1) => { const w = WX[c] || ['🌡️', '—']; return [!day && c <= 2 ? '🌙' : w[0], w[1]]; };
const aqiInfo = a => a == null ? ['—', '#8b97b5'] : a <= 50 ? ['Bueno', '#4ade80'] : a <= 100 ? ['Moderado', '#facc15'] : a <= 150 ? ['Malo p/ sensibles', '#fb923c'] : a <= 200 ? ['Malo', '#f87171'] : a <= 300 ? ['Muy malo', '#c084fc'] : ['Peligroso', '#be123c'];

const STOPS = [[1, [255, 224, 102]], [3, [255, 159, 67]], [5, [255, 77, 77]], [6, [214, 36, 122]], [7, [142, 27, 255]]];
const magRGB = m => { m = Math.max(1, Math.min(7, m)); for (let i = 1; i < STOPS.length; i++) if (m <= STOPS[i][0]) { const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i], t = (m - a) / (b - a); return ca.map((v, k) => Math.round(v + (cb[k] - v) * t)); } return STOPS[4][1]; };
const magColor = (m, al = 1) => `rgba(${magRGB(m).join(',')},${al})`;
// Lugares de los sismos (USGS) al español: direcciones, regiones y países
const CARD = { N: 'norte', S: 'sur', E: 'este', W: 'oeste', NE: 'noreste', NW: 'noroeste', SE: 'sureste', SW: 'suroeste', NNE: 'nor-noreste', NNW: 'nor-noroeste', ENE: 'este-noreste', ESE: 'este-sureste', SSE: 'sur-sureste', SSW: 'sur-suroeste', WSW: 'oeste-suroeste', WNW: 'oeste-noroeste' };
const ADJ = { central: 'centro', northern: 'norte', southern: 'sur', eastern: 'este', western: 'oeste' };
const PLACE_ES = [
  [/\bthe /gi, ''],
  [/\bMid-Atlantic Ridge\b/g, 'Dorsal Mesoatlántica'], [/\bEast Pacific Rise\b/g, 'Dorsal del Pacífico Oriental'], [/\bSouthwest Indian Ridge\b/g, 'Dorsal Índica Suroccidental'], [/\bCentral Indian Ridge\b/g, 'Dorsal Índica Central'], [/\bPacific-Antarctic Ridge\b/g, 'Dorsal Pacífico-Antártica'], [/\bReykjanes Ridge\b/g, 'Dorsal de Reykjanes'],
  [/\bnear (?:north |south |east |west )?coast of\b/gi, 'cerca de la costa de'], [/\boff (?:north |south |east |west )?coast of\b/gi, 'frente a la costa de'], [/\b(north|south|east|west)(?:ern)? of\b/gi, (m, d) => 'al ' + { north: 'norte', south: 'sur', east: 'este', west: 'oeste' }[d.toLowerCase()] + ' de'],
  [/\b((?:[A-Z][\w'-]*\s)+)Islands\b/g, (m, x) => 'Islas ' + x.trim()], [/\b((?:[A-Z][\w'-]*\s)+)Island\b/g, (m, x) => 'Isla ' + x.trim()], [/\b((?:[A-Z][\w'-]*\s)+)Peninsula\b/g, (m, x) => 'Península de ' + x.trim()], [/\b((?:[A-Z][\w'-]*\s)+)Sea\b/g, (m, x) => 'Mar de ' + x.trim()], [/\b((?:[A-Z][\w'-]*\s)+)Trench\b/g, (m, x) => 'Fosa de ' + x.trim()],
  [/\bGulf of\b/g, 'Golfo de'], [/\bIslands\b/g, 'Islas'],
  [/\bFiji\b/g, 'Fiyi'], [/\bJapan\b/g, 'Japón'], [/\bPhilippines\b/g, 'Filipinas'], [/\bPeru\b/g, 'Perú'], [/\bMexico\b/g, 'México'], [/\bTurkey\b|\bTürkiye\b/g, 'Turquía'], [/\bGreece\b/g, 'Grecia'], [/\bIran\b/g, 'Irán'], [/\bPapua New Guinea\b/g, 'Papúa Nueva Guinea'], [/\bNew Zealand\b/g, 'Nueva Zelanda'], [/\bSolomon\b/g, 'Salomón'], [/\bRussia\b/g, 'Rusia'], [/\bTaiwan\b/g, 'Taiwán'], [/\bAfghanistan\b/g, 'Afganistán'], [/\bPakistan\b/g, 'Pakistán'], [/\bTajikistan\b/g, 'Tayikistán'], [/\bKyrgyzstan\b/g, 'Kirguistán'], [/\bKazakhstan\b/g, 'Kazajistán'], [/\bItaly\b/g, 'Italia'], [/\bSpain\b/g, 'España'], [/\bIceland\b/g, 'Islandia'], [/\bGreenland\b/g, 'Groenlandia'], [/\bNorway\b/g, 'Noruega'], [/\bAlgeria\b/g, 'Argelia'], [/\bMorocco\b/g, 'Marruecos'], [/\bEthiopia\b/g, 'Etiopía'], [/\bKenya\b/g, 'Kenia'], [/\bDominican Republic\b/g, 'República Dominicana'], [/\bHaiti\b/g, 'Haití'], [/\bPanama\b/g, 'Panamá'], [/\bBrazil\b/g, 'Brasil'], [/\bMalaysia\b/g, 'Malasia'], [/\bNew Caledonia\b/g, 'Nueva Caledonia'], [/\bFrench Polynesia\b/g, 'Polinesia Francesa'], [/\bSouth Sandwich\b/g, 'Sandwich del Sur'], [/\bSouth Georgia\b/g, 'Georgia del Sur'], [/\bNorthern Mariana\b/g, 'Marianas del Norte'], [/\bMariana\b/g, 'Marianas'], [/\bAleutian\b/g, 'Aleutianas'], [/\bKuril\b/g, 'Kuriles'], [/\bCaribbean\b/g, 'Caribe'], [/\bAtlantic Ocean\b/g, 'océano Atlántico'], [/\bPacific Ocean\b/g, 'océano Pacífico'], [/\bIndian Ocean\b/g, 'océano Índico'], [/\bHawaii\b/g, 'Hawái'], [/\bSouth Africa\b/g, 'Sudáfrica'], [/\bEgypt\b/g, 'Egipto'], [/\bSaudi Arabia\b/g, 'Arabia Saudita'], [/\bIraq\b/g, 'Irak'], [/\bSyria\b/g, 'Siria'], [/\bLebanon\b/g, 'Líbano'], [/\bCyprus\b/g, 'Chipre'], [/\bCroatia\b/g, 'Croacia'], [/\bRomania\b/g, 'Rumania'], [/\bGermany\b/g, 'Alemania'], [/\bFrance\b/g, 'Francia'], [/\bSwitzerland\b/g, 'Suiza'], [/\bAntarctica\b/g, 'Antártida'], [/\bOregon\b/g, 'Oregón'],
  [/, CA$/, ', California'], [/, AK$/, ', Alaska'], [/, NV$/, ', Nevada'], [/, HI$/, ', Hawái'], [/, WA$/, ', Washington'], [/, OR$/, ', Oregón'], [/, UT$/, ', Utah'], [/, MT$/, ', Montana'], [/, ID$/, ', Idaho'], [/, WY$/, ', Wyoming'], [/, OK$/, ', Oklahoma'], [/, TX$/, ', Texas'], [/, NM$/, ', Nuevo México'], [/, PR$/, ', Puerto Rico'], [/, B\.C\., MX$/, ', Baja California, México'], [/, MX$/, ', México'], [/, KS$/, ', Kansas'], [/, CO$/, ', Colorado'], [/, AZ$/, ', Arizona'], [/, TN$/, ', Tennessee'], [/, MO$/, ', Misuri'], [/, AR$/, ', Arkansas'], [/, SC$/, ', Carolina del Sur'], [/, NC$/, ', Carolina del Norte'], [/, NY$/, ', Nueva York'], [/, ME$/, ', Maine'], [/, IL$/, ', Illinois'], [/, KY$/, ', Kentucky'], [/, CAN$|, Canada$/, ', Canadá'],
  [/^(.+) region$/, (m, x) => 'región de ' + x],
  [/\bde Islas\b/g, 'de las Islas'], [/\bde Isla\b/g, 'de la Isla'],
];
const dirES = s => {
  if (!s) return s;
  let t = s.replace(/^(\d+(?:\.\d+)?) km ([NSEW]{1,3}) of /, (_, k, d) => `${k} km al ${CARD[d] || d} de `), adj = '';
  t = t.replace(/^(central|northern|southern|eastern|western) /i, (m, a) => { adj = ADJ[a.toLowerCase()]; return ''; });
  for (const [re, to] of PLACE_ES) t = t.replace(re, to);
  return adj ? `${t} (${adj})` : t;
};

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
  .pointResolution(TOUCH ? 6 : 8).pointsMerge(TOUCH).pointsTransitionDuration(0)
  .pointLabel(d => d.kind === 'quake' ? tipBox(`<b>M ${d.mag.toFixed(1)}</b> · ${esc(dirES(d.place))}<br><span style="color:#8b97b5">${ago(d.time)}</span>`) : tipBox(esc(d.tip)))
  // Ruta del avión elegido (origen → destino)
  .arcStartLat('sLat').arcStartLng('sLng').arcEndLat('eLat').arcEndLng('eLng').arcColor(() => ['rgba(255,210,122,.95)', 'rgba(92,225,255,.95)'])
  .arcStroke(.6).arcDashLength(.35).arcDashGap(.15).arcDashAnimateTime(2600).arcAltitudeAutoScale(.35).arcsTransitionDuration(0)
  // Ondas de sismos recientes y huella de la ISS
  .ringLat('lat').ringLng('lng').ringColor(d => d.ring).ringMaxRadius('r').ringPropagationSpeed('speed').ringRepeatPeriod('period')
  // Trayectorias: tormentas y órbita de la ISS
  .pathPoints('pts').pathPointLat(p => p[0]).pathPointLng(p => p[1]).pathPointAlt(p => p[2] ?? .002).pathColor('color').pathStroke('stroke')
  .pathDashLength(d => d.wind ? .28 : d.dash ? .03 : 1).pathDashGap(d => d.wind ? .72 : d.dash ? .015 : 0).pathDashAnimateTime(d => d.wind ? d.t : d.dash ? 60000 : 0).pathDashInitialGap(d => d.wind ? d.g : 0).pathTransitionDuration(0)
  // Aviones, satélites y barcos
  .particlesList(d => d).particleLat('lat').particleLng('lng').particleAltitude('alt').particlesSize(s => s.size).particlesSizeAttenuation(false).particlesColor(s => s.color)
  // Marcadores HTML
  .htmlLat('lat').htmlLng('lng').htmlAltitude(d => d.alt || 0).htmlElement(d => d._el || (d._el = makeMarker(d))).htmlTransitionDuration(0)
  .htmlElementVisibilityModifier((el, v) => { el.style.opacity = v ? 1 : 0; if (!TOUCH) el.style.pointerEvents = v ? 'auto' : 'none'; });

// En el celu los toques los detectamos nosotros: apagar el «raycasting» de la librería ahorra mucho trabajo por cuadro
if (TOUCH) world.enablePointerInteraction(false);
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
// Detector propio de "toque": solo cuenta si apoyás y levantás rápido sin mover el dedo y con un solo dedo.
// Así arrastrar o pellizcar el globo nunca abre nada por accidente.
const ptrs = new Set(); let tap = null;
g.addEventListener('pointerdown', e => { ptrs.add(e.pointerId); tap = ptrs.size === 1 && !e.target.closest('.mk') ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
g.addEventListener('pointermove', e => { if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) tap = null; });
addEventListener('pointerup', e => { const had = ptrs.delete(e.pointerId); if (had && tap && ptrs.size === 0 && performance.now() - tap.t < 450) onGlobeTap(e); if (!ptrs.size) tap = null; });
addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); tap = null; });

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
// ---------- Nubes en vivo ----------
// Una esfera apenas más grande que la Tierra con la foto satelital de las nubes. Usa la misma
// posición del Sol que el globo: de día son blancas y de noche se oscurecen.
const cloudMat = new ShaderMaterial({
  uniforms: { tex: { value: null }, sunPosition: material.uniforms.sunPosition, globeRotation: material.uniforms.globeRotation, dayOnly: material.uniforms.dayOnly, opacity: { value: 0 } },
  vertexShader: shader.vertexShader,
  fragmentShader: `#define PI 3.141592653589793
    uniform sampler2D tex; uniform vec2 sunPosition; uniform vec2 globeRotation; uniform float dayOnly; uniform float opacity;
    varying vec3 vNormal; varying vec2 vUv;
    float toRad(in float a){ return a * PI / 180.0; }
    vec3 P2C(in vec2 c){ float th = toRad(90.0 - c.x); float ph = toRad(90.0 - c.y); return vec3(sin(ph)*cos(th), cos(ph), sin(ph)*sin(th)); }
    void main(){
      float iLon = toRad(globeRotation.x); float iLat = -toRad(globeRotation.y);
      mat3 rX = mat3(1,0,0, 0,cos(iLat),-sin(iLat), 0,sin(iLat),cos(iLat));
      mat3 rY = mat3(cos(iLon),0,sin(iLon), 0,1,0, -sin(iLon),0,cos(iLon));
      float k = dot(normalize(vNormal), normalize(rX * rY * P2C(sunPosition)));
      float day = max(smoothstep(-0.15, 0.25, k), dayOnly);
      float a = smoothstep(0.08, 0.75, texture2D(tex, vUv).r);
      gl_FragColor = vec4(mix(vec3(0.05, 0.07, 0.13), vec3(1.0), day), a * opacity * (0.28 + 0.72 * day));
    }`,
  transparent: true, depthWrite: false,
});
const clouds = new Mesh(new SphereGeometry(world.getGlobeRadius() * 1.007, 96, 64), cloudMat);
clouds.rotation.y = -Math.PI / 2; clouds.visible = false;
world.scene().add(clouds);
let cloudFade = 0;
async function loadClouds() {
  try {
    const t = await new TextureLoader().loadAsync('/api/clouds?size=' + (TOUCH ? 2048 : 4096));
    const old = cloudMat.uniforms.tex.value; cloudMat.uniforms.tex.value = t; old?.dispose?.();
    S.upd.nubes = Date.now(); renderClouds();
    if (!cloudFade) { cloudFade = 1; const t0 = performance.now(); const f = n => { const k = Math.min(1, (n - t0) / 1500); cloudMat.uniforms.opacity.value = .88 * k; if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
  } catch (e) { console.warn('nubes', e); }
}
const renderClouds = () => { clouds.visible = L.nubes.on && !!cloudMat.uniforms.tex.value; };

const updateSun = () => { material.uniforms.sunPosition.value.set(...sunPosAt(Date.now())); };
updateSun();

// ---------- Marcadores ----------
function makeMarker(d) {
  const el = document.createElement('div');
  el.className = 'mk';
  if (d.kind === 'event') el.innerHTML = `<span class="mk-emoji">${d.icon}</span>`;
  else if (d.kind === 'newsPin') el.innerHTML = `<i class="mk-news"></i>`;
  else if (d.kind === 'launch') el.innerHTML = `<div class="mk-rocket">🚀<span data-cd="${esc(d.net)}" data-cds="1"></span></div>`;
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
  if (L.cohetes.on) h.push(...(S.launchPins || []));
  if (L.iss.on && S.iss) h.push(S.iss);
  world.htmlElementsData(h);
}
function renderQuakes() {
  if (RP.on) return;
  world.pointsData([...(L.sismos.on ? S.quakes : []), ...(L.eventos.on ? S.fires : [])]);
  renderRings();
}
function renderRings() {
  if (RP.on) return;
  const now = Date.now(), rings = [];
  if (L.sismos.on) for (const q of S.quakes) if ((q.mag >= 4.5 && now - q.time < 864e5) || (!TOUCH && q.mag >= 2.5 && now - q.time < 2 * 3600e3)) {
    if (TOUCH && rings.length >= 14) break;
    const c = magRGB(q.mag).join(','); rings.push({ lat: q.lat, lng: q.lng, r: 1.5 + q.mag * 1.1, speed: 1.6 + q.mag * .3, period: 2600 - q.mag * 180, ring: t => `rgba(${c},${((1 - t) * .9).toFixed(2)})` });
  }
  if (L.iss.on && S.iss) rings.push({ lat: S.iss.lat, lng: S.iss.lng, r: 9, speed: 3, period: 3000, ring: t => `rgba(166,255,107,${(1 - t) * .5})` });
  if (L.vuelos.on) for (const p of S.emerg || []) rings.push({ lat: p.lat, lng: p.lng, r: 4, speed: 3, period: 900, ring: t => `rgba(255,59,92,${1 - t})` });
  if (selPlane) rings.push({ lat: selPlane.lat, lng: selPlane.lng, r: 2.2, speed: 1.4, period: 1100, ring: t => `rgba(255,236,170,${1 - t})` });
  world.ringsData(rings);
}
function renderPaths() {
  const p = [];
  if (L.viento.on && S.windPaths) p.push(...S.windPaths);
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
const renderAll = () => { renderClouds(); renderHtml(); renderQuakes(); renderPaths(); renderParticles(true); material.uniforms.dayOnly.value = L.dia.on ? 0 : 1; renderLayerUI(); };

// Toques en el globo: en el celu los marcadores no capturan el dedo (para que arrastrar no se trabe),
// así que el toque busca el marcador más cercano en pantalla.
function onGlobeTap(ev) {
  if (ev && tapNear(ev)) return;
  if (detailItem) closeDetail();
  else if (SMALL() && document.body.classList.contains('panel-open')) setPanel(false);
}
function tapNear(ev) {
  const pov = world.pointOfView(), r = TOUCH ? 30 : 20, cand = [...world.htmlElementsData(), ...world.pointsData(), ...(L.vuelos.on ? S.planes : [])];
  let best = null, bd = r * r;
  for (const d of cand) {
    if (d.lat == null || km(pov.lat, pov.lng, d.lat, d.lng) > 7500) continue;
    const s = world.getScreenCoords(d.lat, d.lng, d.alt || 0); if (!s) continue;
    const w = d.kind === 'plane' ? 1.9 : 1, dx = (s.x - ev.clientX) * w, dy = (s.y - ev.clientY) * w, dd = dx * dx + dy * dy;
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
    const d = await getJSON('/api/events', 40000);
    S.events = d.events.map(e => {
      const g = e.geometry, last = g[g.length - 1], cat = e.categories[0]?.id;
      let [lng, lat] = last.type === 'Point' ? last.coordinates : avg(last.coordinates[0]);
      const [icon, name] = EV[cat] || ['📍', e.categories[0]?.title || 'Evento'];
      const track = cat === 'severeStorms' && g.length > 1 ? g.filter(x => x.type === 'Point').map(x => [x.coordinates[1], x.coordinates[0], .004]) : null;
      return { kind: 'event', id: e.id, cat, icon, catName: name, title: e.title, lat, lng, time: Date.parse(last.date), start: Date.parse(g[0].date), mag: last.magnitudeValue, magUnit: ({ kts: 'nudos', acres: 'acres', hectares: 'hectáreas', 'NM^2': 'millas náuticas²' })[last.magnitudeUnit] || last.magnitudeUnit, url: e.sources?.[0]?.url, source: e.sources?.[0]?.id, track, tip: `${name}: ${e.title}` };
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
  try {
    const d = await getJSON('/api/wiki', 40000);
    S.wiki = d.news || []; S.otd = d.otd || []; S.mostread = d.mostread || [];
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
    if (!planeTipShown && L.vuelos.on) { planeTipShown = true; store.set('tipAvion', true); setTimeout(() => $('#guide').hidden && toast('✈️ Tip: tocá cualquier avión para ver qué vuelo es, de dónde viene y a dónde va'), 2500); }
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
  const au = L.auroras.on && S.auroraSets ? S.auroraSets : [];
  world.particlesData([...au, ...(L.vuelos.on ? ps : []), L.sats.on && SATS.pts, L.barcos.on && SHIPS].filter(a => a && a.length));
}
function tickParticles() {
  movePlanes(); moveSats(); renderParticles();
  if (selPlane || S.emerg?.length) { renderRings(); if (selPlane) renderPaths(); }
  if (detailItem?.kind === 'plane' && !dragging) {
    const tmp = document.createElement('div'); tmp.innerHTML = planeHTML(detailItem);
    for (const sel of ['.d-grid', '.pl-bar', '.d-sub']) { const a = $('#detail-body ' + sel), b = tmp.querySelector(sel); if (a && b) a.innerHTML = b.innerHTML; }
  }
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

// ---------- Espacio: cohetes, astronautas y asteroides ----------
const cdText = net => {
  const ms = Date.parse(net) - Date.now(), a = Math.abs(ms), d = Math.floor(a / 864e5), h = Math.floor(a / 36e5) % 24, m = Math.floor(a / 6e4) % 60, sec = Math.floor(a / 1e3) % 60, p = n => String(n).padStart(2, '0');
  if (ms < 0) return a < 3 * 3600e3 ? `¡Despegó hace ${a < 36e5 ? m + ' min' : h + ' h ' + m + ' min'}!` : 'ya despegó';
  return `T–${d ? ' ' + d + ' d' : ''} ${p(h)}:${p(m)}:${p(sec)}`;
};
const cdShort = net => { const ms = Date.parse(net) - Date.now(); if (ms < 0) return '¡ya!'; if (ms > 864e5) return Math.floor(ms / 864e5) + ' d'; const h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60; return h ? `${h} h ${m} min` : `${m} min`; };
async function loadSpace() {
  try {
    const d = await getJSON('/api/space', 40000);
    S.launches = (d.launches || []).filter(l => Date.parse(l.net) > Date.now() - 3 * 3600e3).map(l => ({ ...l, kind: 'launch', id: 'l-' + l.id, title: l.name, tip: `🚀 ${l.name}` }));
    const seen = new Set(); S.launchPins = S.launches.filter(l => { const k = l.lat.toFixed(2) + l.lng.toFixed(2); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 10);
    S.people = d.people || []; S.asteroids = d.asteroids || []; S.upd.cohetes = Date.now();
    renderHtml(); afterData();
  } catch (e) { console.warn('espacio', e); }
}
function launchHTML(l) {
  const st = { Go: '✅ Confirmado', TBD: '⏳ Fecha a confirmar', TBC: '⏳ A confirmar', Hold: '⏸️ En espera', Success: '🎉 Éxito', Failure: '💥 Falló', 'In Flight': '🛫 En vuelo' }[l.status] || l.statusName || '';
  const when = new Date(l.net);
  return `<div class="d-kicker" style="color:#ff8fd1">🚀 Lanzamiento de cohete</div>
    <div class="d-title">${esc(l.mission || l.name)}</div>
    <div class="d-sub">${esc(l.rocket)}${l.provider ? ' · ' + esc(l.provider) : ''}</div>
    <div class="ln-cd"><span data-cd="${esc(l.net)}">${cdText(l.net)}</span><small>${when.toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} (tu hora)</small></div>
    ${l.img ? `<img class="d-img" src="${esc(l.img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
    <div class="d-grid"><div><small>Estado</small><b style="font-size:13px">${esc(st)}</b></div><div><small>Órbita</small><b style="font-size:13px">${esc(l.orbit || '—')}</b></div><div><small>Clima apto</small><b>${l.prob != null && l.prob >= 0 ? l.prob + '%' : '—'}</b></div></div>
    <div class="d-text">📍 ${esc(l.pad)}${l.place ? ', ' + esc(l.place) : ''} ${l.cc ? flag(l.cc) : ''}</div>
    ${l.desc ? `<div class="d-text">${esc(l.desc)}</div>` : ''}
    ${l.video ? `<a class="d-link" href="${esc(l.video)}" target="_blank" rel="noopener">▶ Ver la transmisión en vivo ↗</a>` : ''}
    <div class="d-text" style="color:var(--muted);font-size:12px">Datos de The Space Devs, traducidos al español. Los horarios de lanzamiento cambian seguido.</div>`;
}
function spaceHTML() {
  let h = '';
  const ls = (S.launches || []).slice(0, 5);
  if (ls.length) h += `<div class="section-title">🚀 Próximos lanzamientos de cohetes</div><div class="explain">Cohetes que van a despegar pronto, con la <b>cuenta regresiva</b> («T–» es el tiempo que falta). Llevan satélites, carga o astronautas al espacio. Tocá uno para ver la misión; también están marcados con 🚀 en el globo.</div>` + ls.map(l => `<button class="item" data-id="${esc(l.id)}"><span class="ic" style="background:#ff8fd11c">🚀</span><span class="tx"><span class="t1">${esc(l.mission || l.name)}</span><span class="t2"><span>${esc(l.rocket)} · ${l.cc ? flag(l.cc) : ''} ${esc(l.place.split(',')[0] || l.pad)}</span><b class="mono" style="color:#ff8fd1" data-cd="${esc(l.net)}">${cdText(l.net)}</b></span></span></button>`).join('');
  const pp = S.people || [];
  if (pp.length) h += `<div class="section-title">👨‍🚀 Ahora hay ${pp.length} personas en el espacio</div><div class="explain">Astronautas que en este momento están fuera de la Tierra, en la Estación Espacial Internacional o en la estación china Tiangong, dando una vuelta al planeta cada hora y media.</div><div class="astros">${pp.map(a => `<div class="astro">${a.img ? `<img src="${esc(a.img)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'👨‍🚀'}))">` : '<span>👨‍🚀</span>'}<b>${esc(a.name)}</b><small>${esc([a.agency, a.nat].filter(Boolean).join(' · '))}</small></div>`).join('')}</div>`;
  const as = (S.asteroids || []).slice(0, 6);
  if (as.length) h += `<div class="section-title">☄️ Asteroides que pasan cerca de la Tierra</div><div class="explain">Rocas del espacio que van a pasar cerca en los próximos dos meses, según la NASA. Una <b>distancia lunar</b> es lo que hay de acá a la Luna (384.400 km). Todos pasan de largo: el más cercano pasa a ${String(as[0].lunar).replace('.', ',')} veces esa distancia. La barrita muestra qué tan cerca pasa.</div>` + as.map(a => { const dt = new Date(a.date.replace(/-(\w{3})-/, (m, mo) => '-' + ({ Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' }[mo]) + '-').replace(' ', 'T') + 'Z');
    return `<div class="item"><span class="ic" style="background:#ffb3471a">☄️</span><span class="tx"><span class="t1">${esc(a.name)}${a.size ? ` · ~${a.size >= 1000 ? (a.size / 1000).toFixed(1).replace('.', ',') + ' km' : fmt(a.size) + ' m'}` : ''}</span><span class="t2"><span>${isNaN(dt) ? esc(a.date) : dt.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}</span><span>a ${String(a.lunar).replace('.', ',')} veces la distancia a la Luna</span><span>${fmt(a.kms * 3600)} km/h</span></span><span class="ast-bar"><i style="width:${Math.max(3, Math.min(100, 100 - a.lunar * 4))}%"></i></span></span></div>`; }).join('');
  return h;
}

// ---------- Auroras en vivo (NOAA) ----------
async function loadAurora() {
  try {
    const d = await getJSON('/api/aurora', 30000);
    if (!d.pts?.length) throw new Error('vacío');
    const sets = [[], [], []];
    for (const [lat, lng, p] of d.pts) sets[p < 20 ? 0 : p < 45 ? 1 : 2].push({ lat, lng, alt: .012 + p / 3000 });
    ['#1f8f5a', '#2bff88', '#b6ffd6'].forEach((c, k) => { sets[k].color = c; sets[k].size = TOUCH ? (k + 1.6) : (k + 2); });
    S.auroraSets = sets; S.aurora = d; S.upd.auroras = Date.now();
    renderParticles(true); afterData();
  } catch (e) { console.warn('auroras', e); }
}

// ---------- Viento del planeta (Open-Meteo, grilla de 10°) ----------
const windColor = v => v < 10 ? '#6fa8ff' : v < 20 ? '#8fe3ff' : v < 35 ? '#e8f6ff' : v < 55 ? '#ffe08a' : '#ff8f6b';
function windAt(W, lat, lng) {
  const r = Math.max(0, Math.min(W.rows - 1.001, (lat - W.lat0) / W.step)), c = (((lng - W.lng0) / W.step) % W.cols + W.cols) % W.cols;
  const r0 = Math.floor(r), c0 = Math.floor(c), fr = r - r0, fc = c - c0, c1 = (c0 + 1) % W.cols, r1 = Math.min(W.rows - 1, r0 + 1);
  const uv = (ri, ci) => { const [sp, dir] = W.g[ri * W.cols + ci], t = (dir + 180) * Math.PI / 180; return [sp * Math.sin(t), sp * Math.cos(t)]; };
  const a = uv(r0, c0), b = uv(r0, c1), cc = uv(r1, c0), d = uv(r1, c1);
  const u = (a[0] * (1 - fc) + b[0] * fc) * (1 - fr) + (cc[0] * (1 - fc) + d[0] * fc) * fr, v = (a[1] * (1 - fc) + b[1] * fc) * (1 - fr) + (cc[1] * (1 - fc) + d[1] * fc) * fr;
  return [u, v];
}
async function loadWind() {
  try {
    const W = await getJSON('/api/wind', 40000);
    if (!W.g?.length) throw new Error('vacío');
    S.wind = W; S.upd.viento = Date.now();
    const paths = [], n = TOUCH ? 130 : 320;
    for (let i = 0; i < n; i++) {
      let lat = (Math.random() * 2 - 1) * 66, lng = Math.random() * 360 - 180, pts = [[lat, lng, .007]], sum = 0;
      for (let k = 0; k < 18; k++) {
        const [u, v] = windAt(W, lat, lng), sp = Math.hypot(u, v); if (sp < 2) break; sum += sp;
        lat += v * .03; lng += u * .03 / Math.max(.25, Math.cos(lat * Math.PI / 180));
        if (Math.abs(lat) > 72) break; if (lng > 180) lng -= 360; if (lng < -180) lng += 360;
        if (Math.abs(lng - pts[pts.length - 1][1]) > 90) break;
        pts.push([lat, lng, .007]);
      }
      if (pts.length < 5) continue;
      const c = windColor(sum / (pts.length - 1));
      paths.push({ pts, color: ['rgba(255,255,255,0)', c], stroke: null, wind: true, t: 2600 + Math.random() * 2600, g: Math.random() });
    }
    S.windPaths = paths;
    // Récords del planeta según la grilla
    let mx = null, hot = null, cold = null;
    W.g.forEach((x, i) => { const la = W.lat0 + Math.floor(i / W.cols) * W.step, lo = W.lng0 + (i % W.cols) * W.step; if (!mx || x[0] > mx.v) mx = { v: x[0], lat: la, lng: lo }; if (!hot || x[2] > hot.v) hot = { v: x[2], lat: la, lng: lo }; if (!cold || x[2] < cold.v) cold = { v: x[2], lat: la, lng: lo }; });
    S.windRec = { mx, hot, cold };
    renderPaths(); afterData();
  } catch (e) { console.warn('viento', e); }
}
const placeName = (lat, lng) => { const c = S.cities.map(c => [c, km(lat, lng, c.lat, c.lng)]).sort((a, b) => a[1] - b[1])[0]; return c && c[1] < 1200 ? `cerca de ${c[0].name}` : regionOf(lat, lng)?.[0] ? `sobre ${regionOf(lat, lng)[0]}` : Math.abs(lat) > 55 ? (lat < 0 ? 'sobre el océano Austral' : 'cerca del Ártico') : 'en medio del océano'; };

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
  // Elegir algo no hace zoom: el globo solo gira hasta ahí y mantiene la distancia que tenías
  const cur = world.pointOfView().altitude, alt = d.kind === 'iss' ? Math.max(cur, 1.6) : Math.min(Math.max(cur, .45), 2.8);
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
      <div class="explain">💡 <b>¿Qué tan fuerte es?</b> ${magTxt(d.mag)} Fue a ${Math.round(d.depth)} km bajo tierra: ${d.depth < 70 ? 'es poco profundo, por eso se siente más' : d.depth < 300 ? 'profundidad intermedia' : 'muy profundo, por eso se siente menos en la superficie'}. Cada punto de magnitud libera unas 32 veces más energía.</div>
      ${d.tsunami ? '<div class="d-text" style="color:#ff8a8a">⚠️ El USGS marcó este sismo con posible alerta de tsunami. Revisá las fuentes oficiales locales.</div>' : ''}
      ${nearCity(d)}<a class="d-link" href="${esc(d.url)}" target="_blank" rel="noopener">Ver en USGS ↗</a>`;
  } else if (d.kind === 'event') {
    h = `<div class="d-kicker" style="color:var(--event)">${d.icon} ${esc(d.catName)} · NASA EONET</div>
      <div class="d-title">${esc(d.title)}</div><div class="d-sub">Activo desde ${new Date(d.start).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })} · último dato ${ago(d.time)}</div>
      <div class="d-grid"><div><small>Latitud</small><b>${d.lat.toFixed(2)}°</b></div><div><small>Longitud</small><b>${d.lng.toFixed(2)}°</b></div><div><small>${d.mag ? esc(d.magUnit) : 'Fuente'}</small><b>${d.mag ? fmt(d.mag) : esc(d.source || '—')}</b></div></div>
      ${d.track ? `<div class="d-text">La línea naranja en el globo muestra el recorrido de la tormenta (${d.track.length} posiciones).</div>` : ''}
      <div class="explain">💡 ${({ wildfires: 'Un incendio forestal activo detectado por satélites y agencias. «Quema controlada» es un fuego hecho a propósito para limpiar el terreno y evitar incendios peores.', severeStorms: 'Una tormenta tropical, huracán o tifón: un remolino gigante de viento y lluvia que se forma sobre el mar caliente.', volcanoes: 'Un volcán con actividad reciente: erupciones, ceniza o temblores.', seaLakeIce: 'Un iceberg gigante que se separó de la Antártida o de Groenlandia y que siguen los satélites.', floods: 'Inundaciones grandes por lluvias o desbordes de ríos.' })[d.cat] || 'Un evento natural seguido por la NASA en tiempo real.'}</div>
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
  } else if (d.kind === 'launch') {
    h = launchHTML(d);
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

const magTxt = m => m < 3 ? 'Muy leve: casi nadie lo siente.' : m < 4 ? 'Leve: se siente adentro de las casas pero no hace daño.' : m < 5 ? 'Moderado: lo siente todo el mundo cerca; se mueven objetos.' : m < 6 ? 'Fuerte: puede romper vidrios y paredes cerca del epicentro.' : m < 7 ? 'Muy fuerte: puede causar daños serios en una zona grande.' : 'Gran terremoto: puede causar destrucción y tsunamis.';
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
const findItem = id => id === 'iss' ? S.iss : id === 'sun' ? sunMarker : [...allItems(), ...S.quakes, ...S.cities, ...S.newsPins, ...(S.launches || [])].find(x => x.id === id);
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
  if (S.wiki.length) h += `<div class="section-title">Titulares del mundo · Wikipedia</div>` + S.wiki.map(w => `<a class="item" href="${esc(w.link)}" target="_blank" rel="noopener">${w.img ? `<img class="th" src="${esc(w.img)}" alt="" loading="lazy">` : '<span class="ic">🌐</span>'}<span class="tx"><span class="t1" style="-webkit-line-clamp:4">${esc(w.text)}</span></span></a>`).join('');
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
$('#stats').addEventListener('click', e => { const it = e.target.closest('[data-id]'); if (it) { select(findItem(it.dataset.id)); return; } const b = e.target.closest('[data-plane]'); if (b) { const p = S.planes.find(x => x.id === b.dataset.plane); if (p) { if (!L.vuelos.on) toggleLayer('vuelos', true); select(p); } } });
$('.sortbar').onclick = e => { const s = e.target.dataset.sort; if (!s) return; S.citySort = s; document.querySelectorAll('.sortbar button').forEach(b => b.classList.toggle('active', b === e.target)); renderCities(); };

function renderStats() {
  const now = Date.now(), q24 = S.quakes.filter(q => now - q.time < 864e5), top = [...q24].sort((a, b) => b.mag - a.mag)[0], wk = S.quakes.filter(q => q.mag >= 4.5);
  const cats = {}; for (const e of S.events) cats[e.catName] = (cats[e.catName] || 0) + 1;
  const byCountry = false, ctry = {}; for (const p of planesRaw) { const k = TYPES[p[7]] || p[7]; if (k) ctry[k] = (ctry[k] || 0) + 1; }
  const bars = (o, n = 6) => { const e = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n), m = e[0]?.[1] || 1; return e.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><i style="width:${(v / m * 100).toFixed(0)}%"></i><span>${fmt(v)}</span></div>`).join(''); };
  const night = S.cities.filter(c => c.isDay === 0).length, hot = [...S.cities].filter(c => c.temp != null).sort((a, b) => b.temp - a.temp), dirty = [...S.cities].filter(c => c.aqi != null).sort((a, b) => b.aqi - a.aqi)[0];
  const kp = S.kp?.kp, aur = kp == null ? '—' : kp >= 7 ? 'Tormenta geomagnética fuerte: auroras visibles lejos de los polos' : kp >= 5 ? 'Tormenta geomagnética: buenas auroras en latitudes altas' : kp >= 4 ? 'Actividad alta: auroras posibles cerca de los polos' : 'Tranquilo: auroras solo en zonas polares';
  const reg = planeRegions();
  const wr = S.windRec;
  $('#stats').innerHTML = `${spaceHTML()}
    ${wr ? `<div class="section-title">🌍 Récords del planeta ahora</div><div class="explain" style="margin:0 4px 8px">Medidos en una grilla de puntos que cubre todo el mundo, incluidos océanos y desiertos donde no hay ciudades. Las auroras dicen qué chance hay de verlas cerca de cada polo.</div><div class="stat-grid">
      <div class="stat"><div class="k">🌬️ Viento más fuerte</div><div class="v">${wr.mx.v} km/h</div><div class="s">${esc(placeName(wr.mx.lat, wr.mx.lng))}</div></div>
      <div class="stat"><div class="k">🔥 Lo más caliente</div><div class="v">${wr.hot.v}°</div><div class="s">${esc(placeName(wr.hot.lat, wr.hot.lng))}</div></div>
      <div class="stat"><div class="k">🥶 Lo más frío</div><div class="v">${wr.cold.v}°</div><div class="s">${esc(placeName(wr.cold.lat, wr.cold.lng))}</div></div>
      ${S.aurora ? `<div class="stat"><div class="k">🌌 Chance de aurora</div><div class="v">${S.aurora.north}% / ${S.aurora.south}%</div><div class="s">polo norte / polo sur</div></div>` : ''}
    </div>` : ''}
    <div class="section-title">📊 La Tierra en números</div>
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
    case 'cohetes': {
      const nl = (S.launches || []).find(l => Date.parse(l.net) > Date.now());
      return { n: (S.launches || []).length, label: 'próximos', where: nl ? `El próximo: ${nl.rocket} desde ${nl.place.split(',')[0] || nl.pad} · ${cdText(nl.net)}` : 'Buscando lanzamientos…', go: nl ? 'Ir' : '', act: () => select(nl) };
    }
    case 'auroras': {
      const a = S.aurora;
      const best = a ? a.pts.reduce((m, p) => p[2] > m[2] ? p : m, a.pts[0]) : null;
      return { n: null, where: a ? `Chance máxima ahora: ${a.north}% en el norte · ${a.south}% en el sur${Math.max(a.north, a.south) >= 50 ? ' · ¡hay tormenta solar!' : ''}` : 'Mirando el Sol…', go: best ? 'Ir' : '', act: () => { closeDetail(); fly(best[0], best[1], 1.6); toast(`🌌 Auroras: el verde más brillante es donde hay más chances de verlas ahora (${best[2]}%)`); } };
    }
    case 'viento': {
      const w = S.windRec;
      return { n: null, where: w ? `Lo más fuerte ahora: ${w.mx.v} km/h ${placeName(w.mx.lat, w.mx.lng)}` : 'Midiendo el viento…', go: w ? 'Ir' : '', act: () => { closeDetail(); fly(w.mx.lat, w.mx.lng, 1.5); toast(`🌬️ ${w.mx.v} km/h de viento ${placeName(w.mx.lat, w.mx.lng)}`); } };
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
const UPD_KEY = { cohetes: 'cohetes', auroras: 'auroras', viento: 'viento', vuelos: 'vuelos', barcos: 'barcos', sismos: 'sismos', eventos: 'eventos', noticias: 'noticias', iss: 'iss', sats: 'sats', ciudades: 'ciudades' };

// ---------- Capas: panel izquierdo, botones rápidos y menú de 3 puntitos ----------
function renderLayerUI() {
  const counts = { cohetes: (S.launches || []).length, sismos: S.quakes.length, eventos: S.events.length, noticias: S.news.filter(n => n.country).length, vuelos: planesRaw.length, iss: S.iss ? 1 : 0, sats: SATS.rec.length, barcos: SHIPS.length, ciudades: S.cities.length };
  $('#layers').innerHTML = Object.entries(L).map(([k, l]) => `<button class="layer ${l.on ? 'on' : ''}" data-l="${k}" style="color:${l.color}"><span class="sw"></span><span style="color:var(--text)">${l.name}</span><span class="cnt">${counts[k] != null ? fmt(counts[k]) : ''}</span><span class="tg"></span></button>`).join('');
  $('#quick').innerHTML = Object.entries(L).filter(([k]) => k !== 'dia').map(([k, l]) => `<button class="qchip ${l.on ? 'on' : ''}" data-l="${k}" style="--c:${l.color}">${l.icon} ${l.short}${counts[k] ? ` <b>${counts[k] > 999 ? (counts[k] / 1000).toFixed(1).replace('.0', '') + 'k' : counts[k]}</b>` : ''}</button>`).join('') + `<button class="qchip sky" data-sky="1">⭐ Cielo</button><button class="qchip sky" data-ar="1">🔭 Apuntar</button><button class="qchip sky" data-met="1">☄️ Fugaces</button><button class="qchip more" data-more="1">⋯ Más</button>`;
  if (!$('#sheet').hidden) renderSheet();
}
function renderSheet() {
  $('#sheet-list').innerHTML = Object.entries(L).map(([k, l]) => {
    const i = layerInfo(k), u = UPD_KEY[k] ? upd(UPD_KEY[k]) : '';
    return `<div class="ly ${l.on ? 'on' : ''}" data-l="${k}" style="--c:${l.color}" role="button" aria-pressed="${l.on}">
      <span class="ly-ic">${l.icon}</span>
      <span class="ly-tx"><span class="ly-name">${l.name}${i.n ? ` <b>${fmt(i.n)}${i.label ? ' ' + i.label : ''}</b>` : ''}</span><span class="ly-desc">${esc(LAYER_DESC[k] || '')}</span><span class="ly-where">${esc(i.where)}</span>${u ? `<span class="ly-upd">${u}</span>` : ''}</span>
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
$('#quick').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.more) return openSheet(); if (b.dataset.sky) return openTab('cielo'); if (b.dataset.ar) return openAR(); if (b.dataset.met) return openMeteors(); toggleLayer(b.dataset.l); };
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
addEventListener('keydown', e => { if (e.key === 'Escape') { if (RP.on) replayStop(); else if (!$('#guide').hidden) closeGuide(); else if (!$('#ar').hidden) closeAR(); else if (!$('#compass').hidden) closeCompass(); else if (!$('#sheet').hidden) openSheet(false); else if (detailItem) closeDetail(); } });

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
  const nl = (S.launches || []).find(l => Date.parse(l.net) > Date.now()); if (nl) t.unshift(`<button data-id="${esc(nl.id)}"><b style="color:#ff8fd1">🚀</b> ${esc(nl.rocket)} despega en <span data-cd="${esc(nl.net)}">${cdText(nl.net)}</span></button>`);
  if (S.people?.length) t.push(`<button><b>👨‍🚀</b> Ahora hay ${S.people.length} personas en el espacio</button>`);
  if (S.asteroids?.[0]) t.push(`<button><b>☄️</b> El asteroide ${esc(S.asteroids[0].name)} pasa a ${String(S.asteroids[0].lunar).replace('.', ',')} distancias lunares</button>`);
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
let launchWarned = store.get('avisoCohete', '');
function tickClocks() {
  const d = new Date();
  document.querySelectorAll('[data-cd]').forEach(el => { el.textContent = el.dataset.cds ? cdShort(el.dataset.cd) : cdText(el.dataset.cd); });
  const nx = (S.launches || []).find(l => { const ms = Date.parse(l.net) - Date.now(); return ms > 0 && ms < 15 * 6e4; });
  if (nx && launchWarned !== nx.id) { launchWarned = nx.id; store.set('avisoCohete', nx.id); toast(`🚀 ¡En menos de 15 minutos despega ${nx.rocket}! Tocá el cohete en el globo para ver la transmisión`); }
  $('#clock-utc').textContent = d.toLocaleTimeString('es-AR', { timeZone: 'UTC', hour12: false });
  $('#clock-local').textContent = d.toLocaleTimeString('es-AR', { hour12: false });
  if ($('#pane-ciudades').classList.contains('active') && (!SMALL() || $('#right').classList.contains('open'))) document.querySelectorAll('#cities .tm[data-tz]').forEach(el => { el.firstChild.textContent = cityTime(el.dataset.tz); });
}

let afterT;
function afterData() { clearTimeout(afterT); afterT = setTimeout(() => { renderSummary(); renderFeed(); renderNews(); renderStats(); renderTicker(); renderLayerUI(); }, 200); }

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
const PLANETS = [['Moon', 'Luna', '🌙', '#f5f1dc', ''], ['Venus', 'Venus', '✨', '#fff4c2', 'el planeta más brillante: el «lucero»'], ['Jupiter', 'Júpiter', '🟠', '#ffd9a0', 'el planeta más grande'], ['Mars', 'Marte', '🔴', '#ff7a59', 'el planeta rojo'], ['Saturn', 'Saturno', '🪐', '#f3dc9b', 'el de los anillos'], ['Mercury', 'Mercurio', '⚪', '#d9d9d9', 'el más cercano al Sol; difícil de ver'], ['Uranus', 'Urano', '🔵', '#9fe3ff', 'casi invisible a simple vista; con binoculares'], ['Neptune', 'Neptuno', '🔵', '#7f9cff', 'solo con binoculares o telescopio'], ['Pluto', 'Plutón', '⚫', '#c8b8a8', 'planeta enano; solo con telescopio grande']];
// Catálogo completo: 1.627 estrellas a simple vista y las 88 constelaciones (datos de d3-celestial)
let SKYDATA = null;
const loadSkyData = () => SKYDATA ? Promise.resolve(SKYDATA) : fetch('sky.json').then(r => r.json()).then(d => {
  const sp = t => String(t || '').replace(/\s/g, ' ');
  const cons = Object.fromEntries(d.c.map(c => [c[0], { id: c[0], name: sp(c[1]), ra: c[2], dec: c[3], rank: c[4], lines: c[5] }]));
  const stars = d.s.map(x => ({ ra: x[0], dec: x[1], mag: x[2], bv: x[3], name: sp(x[4]), con: x[5], desig: x[6] }));
  return (SKYDATA = { cons, stars, dsos: d.d.map(x => ({ ra: x[0], dec: x[1], mag: x[2], type: x[3], name: x[4], note: x[5] })) });
}).catch(() => null);
// Posición rápida en el cielo (acimut desde el norte hacia el este, altura sobre el horizonte)
function hzFast(lstH, latR, ra, dec) {
  const ha = (lstH - ra) * Math.PI / 12, dr = dec * Math.PI / 180, sd = Math.sin(dr), cd = Math.cos(dr), sl = Math.sin(latR), cl = Math.cos(latR), ch = Math.cos(ha);
  const alt = Math.asin(sd * sl + cd * cl * ch), az = Math.atan2(-cd * Math.sin(ha), sd * cl - cd * sl * ch);
  return [((az * 180 / Math.PI) + 360) % 360, alt * 180 / Math.PI];
}
const bvColor = bv => bv < 0 ? '#aac8ff' : bv < .3 ? '#dfe8ff' : bv < .6 ? '#fffaf0' : bv < 1 ? '#ffe7b8' : bv < 1.4 ? '#ffc98f' : '#ffab7a';
const STAR_NOTES = { 'Sirio': 'la estrella más brillante del cielo', 'Canopus': 'la segunda más brillante', 'Rigil Kentaurus': 'Alfa Centauri: la estrella más cercana que se ve', 'Betelgeuse': 'gigante roja de Orión', 'Rigel': 'el pie de Orión', 'Antares': 'el corazón del Escorpión', 'Acrux': 'pie de la Cruz del Sur', 'Aldebarán': 'el ojo del Toro', 'Polaris': 'la estrella polar: marca el norte', 'Achernar': 'el final del río Erídano', 'Vega': '', 'Arturo': '' };
const altTxt = a => a > 70 ? 'casi arriba de tu cabeza' : a > 40 ? 'alto en el cielo' : a > 15 ? 'a media altura' : 'bajito, cerca del horizonte';
const quad = az => ['Norte', 'Este', 'Sur', 'Oeste'][Math.round((((az % 360) + 360) % 360) / 90) % 4];
const moonName = ph => ph < 22.5 || ph >= 337.5 ? 'Luna nueva' : ph < 67.5 ? 'Luna creciente' : ph < 112.5 ? 'Cuarto creciente' : ph < 157.5 ? 'Creciente gibosa' : ph < 202.5 ? 'Luna llena' : ph < 247.5 ? 'Menguante gibosa' : ph < 292.5 ? 'Cuarto menguante' : 'Luna menguante';
const hhmm = (d, tz) => d ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }) : '—';
const dayTxt = (d, tz) => { const k = x => x.toLocaleDateString('en-CA', { timeZone: tz }); const t = new Date(); return k(d) === k(t) ? 'hoy' : k(d) === k(new Date(+t + 864e5)) ? 'mañana' : d.toLocaleDateString('es-AR', { weekday: 'long', timeZone: tz }); };
S.sky = store.get('cielo', null) || { name: 'Buenos Aires', lat: -34.6, lng: -58.38, tz: 'America/Argentina/Buenos_Aires' };

function skyCompute(A, opt = {}) {
  const now = new Date(), o = S.sky, obs = new A.Observer(o.lat, o.lng, 0), objs = [];
  const hz = (ra, dec) => A.Horizon(now, obs, ra, dec, 'normal');
  const sunEq = A.Equator(A.Body.Sun, now, obs, true, true), sunH = hz(sunEq.ra, sunEq.dec), sun = { az: sunH.azimuth, alt: sunH.altitude };
  for (const [n, ra, dec, mag, note] of STARS) { const h = hz(ra, dec); objs.push({ kind: 'star', name: n, note, mag, az: h.azimuth, alt: h.altitude }); }
  for (const [n, ra, dec, icon, note] of FUZZY) { const h = hz(ra, dec); objs.push({ kind: 'fuzzy', name: n, note, icon, mag: 1, az: h.azimuth, alt: h.altitude }); }
  let moon = null;
  for (const [b, n, icon, color] of PLANETS) {
    if (b === 'Pluto' && !A.Body.Pluto) continue;
    const eq = A.Equator(A.Body[b], now, obs, true, true), h = hz(eq.ra, eq.dec), il = A.Illumination(A.Body[b], now);
    const gv = A.GeoVector(A.Body[b], now, true), dist = Math.hypot(gv.x, gv.y, gv.z) * 149597870.7;
    const x = { kind: b === 'Moon' ? 'moon' : 'planet', name: n, icon, color, note: PLANETS.find(q => q[0] === b)[4], mag: il.mag, dist, az: h.azimuth, alt: h.altitude };
    if (b === 'Moon') { const ph = A.MoonPhase(now); x.phase = ph; x.frac = il.phase_fraction; x.note = `${moonName(ph)} · ${Math.round(il.phase_fraction * 100)}% iluminada`; moon = x; }
    objs.push(x);
  }
  if (S.meteors) for (const m of S.meteors) if (m.active || (m.days >= 0 && m.days <= 5)) { const lst0 = ((A.SiderealTime(now) + o.lng / 15) % 24 + 24) % 24, [az, alt] = hzFast(lst0, o.lat * Math.PI / 180, m.ra, m.dec); objs.push({ kind: 'shower', name: m.name, icon: '☄️', mag: 1, az, alt, note: `de acá salen las estrellas fugaces (${m.active ? 'lluvia activa ahora' : 'empieza en ' + m.days + ' días'})` }); }
  objs.push({ kind: 'sun', name: 'Sol', icon: '☀️', mag: -26.7, az: sun.az, alt: sun.alt, note: '¡nunca lo mires directo!' });
  // Catálogo completo de estrellas y constelaciones
  let cat = null;
  if (SKYDATA) {
    const lst = ((A.SiderealTime(now) + o.lng / 15) % 24 + 24) % 24, la = o.lat * Math.PI / 180;
    const stars = SKYDATA.stars.map(st => { const [az, alt] = hzFast(lst, la, st.ra, st.dec); return { ...st, az, alt }; });
    const cons = Object.values(SKYDATA.cons).map(c => { const [az, alt] = hzFast(lst, la, c.ra, c.dec); return { ...c, az, alt, seg: c.lines.map(l => l.map(([ra, dec]) => hzFast(lst, la, ra, dec))) }; });
    const dsos = SKYDATA.dsos.map(x => { const [az, alt] = hzFast(lst, la, x.ra, x.dec); return { ...x, az, alt }; });
    cat = { stars, cons, dsos };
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
  if (iss && !opt.noPass && S.passCache && S.passCache.key === o.lat + ',' + o.lng && Date.now() - S.passCache.at < 600e3 && (!S.passCache.pass || S.passCache.pass.end > now)) pass = S.passCache.pass;
  else if (iss && !opt.noPass) {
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
    S.passCache = { key: o.lat + ',' + o.lng, at: Date.now(), pass };
  }
  const set = A.SearchRiseSet(A.Body.Sun, obs, -1, now, 1), rise = A.SearchRiseSet(A.Body.Sun, obs, +1, now, 1);
  return { objs, sats, scale, sun, moon, pass, cat, sunset: set?.date, sunrise: rise?.date, time: now };
}

function skySVG(c) {
  const R = 150, cx = 170, cy = 172, P = (az, alt) => { const r = R * (90 - alt) / 90, a = az * Math.PI / 180; return [cx - r * Math.sin(a), cy - r * Math.cos(a)]; };
  const day = c.sun.alt > -4, vis = c.objs.filter(o => o.alt > 0), byName = Object.fromEntries(vis.map(o => [o.name, o]));
  let g = `<defs><radialGradient id="skyg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${day ? '#2a5ea8' : '#0b1636'}"/><stop offset="1" stop-color="${day ? '#7fb0e8' : '#03050c'}"/></radialGradient></defs>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#skyg)" stroke="#5ce1ff44"/>
    <circle cx="${cx}" cy="${cy}" r="${R * 2 / 3}" fill="none" stroke="#ffffff14" stroke-dasharray="3 4"/><circle cx="${cx}" cy="${cy}" r="${R / 3}" fill="none" stroke="#ffffff14" stroke-dasharray="3 4"/>
    <line x1="${cx}" y1="${cy - R}" x2="${cx}" y2="${cy + R}" stroke="#ffffff0d"/><line x1="${cx - R}" y1="${cy}" x2="${cx + R}" y2="${cy}" stroke="#ffffff0d"/>`;
  if (c.cat) {
    for (const k of c.cat.cons) for (const l of k.seg) { let d = '', pen = false; for (const [az, alt] of l) { if (alt < -2) { pen = false; continue; } const [x, y] = P(az, Math.max(alt, 0)); d += (pen ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1); pen = true; } if (d.includes('L')) g += `<path d="${d}" fill="none" stroke="#9fc4ff" stroke-opacity="${day ? .15 : .35}" stroke-width=".8"/>`; }
    for (const st of c.cat.stars) if (st.alt > 0 && st.mag < 4.6) { const [x, y] = P(st.az, st.alt), r = Math.max(.5, 3.2 - st.mag * .62); g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${bvColor(st.bv)}" opacity="${day ? .25 : .95}"/>`; if (st.mag < .9 && st.name) g += `<text x="${(x + 5).toFixed(1)}" y="${(y - 4).toFixed(1)}" class="sk-lb">${esc(st.name)}</text>`; }
    for (const k of c.cat.cons) if (k.rank === 1 && k.alt > 8) { const [x, y] = P(k.az, k.alt); g += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="sk-con">${esc(k.name.toUpperCase())}</text>`; }
  }
  for (const [a, b] of (c.cat ? [] : LINES)) if (byName[a] && byName[b]) { const [x1, y1] = P(byName[a].az, byName[a].alt), [x2, y2] = P(byName[b].az, byName[b].alt); g += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#9fc4ff" stroke-opacity="${day ? .2 : .45}" stroke-width="1"/>`; }
  for (const o of vis) {
    const [x, y] = P(o.az, o.alt);
    if (o.kind === 'shower') { g += `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1="0" y1="0" x2="${(Math.sin(a * Math.PI / 180) * 11).toFixed(1)}" y2="${(-Math.cos(a * Math.PI / 180) * 11).toFixed(1)}" stroke="#ff8fd1" stroke-width="1.4"/>`).join('')}<circle r="2.5" fill="#fff"/></g><text x="${(x + 12).toFixed(1)}" y="${(y + 4).toFixed(1)}" class="sk-lb sk-big" fill="#ff8fd1">${esc(o.name)}</text>`; continue; }
    if (o.kind === 'sun') { g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#ffd34d" style="filter:drop-shadow(0 0 8px #ffb000)"/>`; continue; }
    if (o.kind === 'star' && c.cat) continue;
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
    el.innerHTML = `<div class="sky-top"><select id="sky-city" aria-label="Elegí tu ciudad"><optgroup label="Argentina">${ar.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</optgroup><optgroup label="Resto del mundo">${rest.map(c => `<option value="${esc(c.id)}">${flag(c.cc)} ${esc(c.name)}</option>`).join('')}</optgroup><option value="me">📍 Mi ubicación</option></select><button class="chip" id="sky-me">📍 Usar mi ubicación</button><button class="chip" id="sky-compass">🧭 Brújula</button></div><div id="sky-body"><div class="empty">Calculando el cielo…</div></div>`;
    el.dataset.ready = 1;
    const sel = $('#sky-city'), cur = S.cities.find(c => c.name === S.sky.name && Math.abs(c.lat - S.sky.lat) < .01);
    sel.value = cur ? cur.id : S.sky.me ? 'me' : '';
    sel.onchange = () => { if (sel.value === 'me') return locateMe(); const c = S.cities.find(x => x.id === sel.value); if (c) { S.sky = { name: c.name, lat: c.lat, lng: c.lng, tz: c.tz }; store.set('cielo', S.sky); renderSky(); } };
    $('#sky-me').onclick = locateMe;
    $('#sky-compass').onclick = openCompass;
    el.addEventListener('click', e => {
      if (e.target.closest('#sky-ar')) return openAR();
      if (e.target.closest('[data-met-ar]')) { toast('☄️ Buscá el símbolo rosa: de ahí salen las estrellas fugaces'); return openAR(); }
      const m = e.target.closest('.met-h'); if (m) m.parentElement.classList.toggle('open');
    });
  }
  if (skyBusy) return; skyBusy = true;
  try {
    const [A] = await Promise.all([loadAstro(), loadSkyData()]); S.meteors = getMeteors(A); const c = skyCompute(A), tz = S.sky.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const vis = c.objs.filter(o => o.alt > 3), night = c.sun.alt < -12, dusk = !night && c.sun.alt < -0.5;
    const status = night ? `🌌 Es de noche en ${esc(S.sky.name)}: buen momento para mirar` : dusk ? `🌆 Está oscureciendo en ${esc(S.sky.name)}: ya aparecen las más brillantes` : `☀️ Es de día en ${esc(S.sky.name)}. Las estrellas se empiezan a ver ${c.sunset ? 'a las ' + hhmm(new Date(+c.sunset + 40 * 60e3), tz) : 'cuando baje el Sol'}`;
    // Hacia dónde mirar: lo más interesante de cada punto cardinal
    const groups = { Norte: [], Este: [], Sur: [], Oeste: [] };
    const nice = [...vis.filter(o => o.kind === 'shower'), ...vis.filter(o => o.kind === 'moon' || (o.kind === 'planet' && o.mag < 6.5)), ...vis.filter(o => o.kind === 'star' && o.mag < 1.3), ...vis.filter(o => o.kind === 'fuzzy')];
    if (c.cat) for (const k of c.cat.cons.filter(k => k.rank === 1 && k.alt > 20).sort((a, b) => b.alt - a.alt).slice(0, 10)) groups[quad(k.az)].push(`🔷 <b>${esc(k.name)}</b> <small>constelación · ${altTxt(k.alt)}</small>`);
    for (const o of nice) groups[quad(o.az)].push(`${o.icon || '⭐'} <b>${esc(o.name)}</b> <small>${altTxt(o.alt)}${o.note ? ' · ' + esc(o.note) : ''}</small>`);
    const crux = vis.find(o => o.name === 'Acrux'); if (crux) groups[quad(crux.az)].unshift(`✝️ <b>Cruz del Sur</b> <small>${altTxt(crux.alt)} · su eje largo apunta al sur</small>`);
    const marias = vis.find(o => o.name === 'Alnilam'); if (marias) groups[quad(marias.az)].unshift(`✨ <b>Las Tres Marías</b> <small>${altTxt(marias.alt)} · el cinturón de Orión</small>`);
    const satN = c.sats.length, satReal = Math.round(satN * c.scale);
    for (const q in groups) { const n = c.sats.filter(o => quad(o.az) === q).length; if (n) groups[q].push(`🛰️ <b>~${fmt(n * c.scale)} satélites</b> <small>pasando ahora</small>`); }
    const keyNow = c.sats.filter(o => o.key);
    const p = c.pass;
    $('#sky-body').innerHTML = `
      <button class="sky-ar-btn" id="sky-ar"><span>🔭</span><span><b>Apuntá el celu al cielo</b><small>Movelo y te decimos qué estrella, constelación o planeta estás mirando</small></span></button>
      <div class="sky-status">${status}${c.moon ? ` · ${c.moon.icon} ${esc(c.moon.note)}` : ''}</div>
      <div class="sky-wrap">${skySVG(c)}<div class="sky-legend">Así se ve el cielo de ${esc(S.sky.name)} ahora si mirás hacia arriba: el centro es justo arriba tuyo y el borde es el horizonte. Mirá con el norte arriba. Los puntos celestes son satélites.</div></div>
      <div class="sky-big">
        <div><small>Satélites sobre vos</small><b>${fmt(satReal)}</b><small>arriba del horizonte ahora</small></div>
        <div><small>Planetas arriba</small><b>${vis.filter(o => o.kind === 'planet').length}</b><small>${vis.filter(o => o.kind === 'planet').map(o => o.name).join(', ') || 'ninguno ahora'}</small></div>
        <div><small>${c.cat ? 'Estrellas a la vista' : 'Estrellas brillantes'}</small><b>${fmt(c.cat ? c.cat.stars.filter(x => x.alt > 0).length : vis.filter(o => o.kind === 'star').length)}</b><small>${c.cat ? fmt(c.cat.cons.filter(k => k.alt > 10).length) + ' constelaciones arriba' : 'de las más conocidas'}</small></div>
      </div>
      ${keyNow.length ? `<div class="sky-alert">🛰️ ¡Ahora mismo pasa sobre vos ${keyNow.map(o => /ZARYA/.test(o.name) ? 'la Estación Espacial' : /TIANHE/.test(o.name) ? 'la estación china Tiangong' : 'el telescopio Hubble').join(' y ')}! Mirá hacia el ${dirOf(keyNow[0].az)}, ${altTxt(keyNow[0].alt)}.</div>` : ''}
      ${p ? `<div class="sky-card"><div class="sky-card-h">🛰️ Próximo paso de la Estación Espacial</div>
        <div class="sky-card-b"><b>${dayTxt(p.start, tz)} a las ${hhmm(p.start, tz)}</b> · aparece por el <b>${dirOf(p.azStart)}</b>, sube hasta ${Math.round(p.max)}° ${p.azMax != null ? '(hacia el ' + dirOf(p.azMax) + ')' : ''} y se va por el <b>${dirOf(p.azEnd)}</b> a las ${hhmm(p.end, tz)}.</div>
        <div class="sky-card-f">${p.visible ? '✅ Se va a poder ver a simple vista si está despejado: parece una estrella que se mueve rápido, sin titilar.' : p.dark ? '🌑 Va a pasar en la sombra de la Tierra: no se va a ver.' : '☀️ Pasa de día: no se va a poder ver.'}</div></div>` : ''}
      <div class="section-title" style="padding-left:2px">Hacia dónde mirar ahora</div>
      <div class="explain">Imaginate parado mirando al cielo: te decimos qué hay para cada lado. «Alto en el cielo» es casi arriba de tu cabeza; «cerca del horizonte» es bajito, donde se juntan el cielo y la tierra.</div>
      <div class="sky-dirs">${['Norte', 'Este', 'Sur', 'Oeste'].map(q => `<div class="sky-dir"><div class="sky-dir-h">${{ Norte: '⬆', Este: '➡', Sur: '⬇', Oeste: '⬅' }[q]} Al ${q.toLowerCase()}</div>${groups[q].length ? groups[q].slice(0, 6).map(x => `<div class="sky-it">${x}</div>`).join('') : '<div class="sky-it"><small>Nada muy brillante para ese lado ahora</small></div>'}</div>`).join('')}</div>
      ${meteorHTML(A)}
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
async function openMeteors() { openTab('cielo'); await renderSky(); setTimeout(() => { const el = $('#meteoros'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150); }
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
every(1800e3, loadSpace);
every(600e3, loadAurora);
every(3600e3, loadWind);
every(3 * 3600e3, loadClouds);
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

// ---------- Lluvias de estrellas (estrellas fugaces) ----------
// Datos de la Organización Internacional de Meteoros (IMO). El pico se calcula cada año con la
// posición del Sol (longitud solar), así las fechas siempre son correctas.
// [código, nombre, longitud solar del pico, días antes, días después, radiante AR (°), Dec (°), velocidad km/s, THZ, constelación, origen]
const METEORS = [
  ['QUA', 'Cuadrántidas', 283.15, 6, 9, 230, 49, 41, 80, 'Boyero', 'el asteroide 2003 EH1'],
  ['ACE', 'Alfa Centáuridas', 319.2, 8, 12, 210, -59, 56, 6, 'Centauro', 'un cometa desconocido'],
  ['GNO', 'Gamma Nórmidas', 354, 17, 14, 239, -50, 56, 6, 'Escuadra', 'un cometa desconocido'],
  ['LYR', 'Líridas', 32.32, 8, 8, 271, 34, 49, 18, 'Lira', 'el cometa Thatcher (pasa cada 415 años)'],
  ['ETA', 'Eta Acuáridas', 45.5, 16, 23, 338, -1, 66, 50, 'Acuario', 'el cometa Halley'],
  ['SDA', 'Delta Acuáridas del Sur', 127, 18, 24, 340, -16, 41, 25, 'Acuario', 'el cometa 96P/Machholz'],
  ['CAP', 'Alfa Capricórnidas', 127, 27, 16, 307, -10, 23, 5, 'Capricornio', 'el cometa 169P/NEAT (dejan bólidos lentos y brillantes)'],
  ['PER', 'Perseidas', 140.0, 26, 12, 48, 58, 59, 100, 'Perseo', 'el cometa Swift-Tuttle'],
  ['DRA', 'Dracónidas', 195.4, 2, 2, 262, 54, 20, 10, 'Dragón', 'el cometa Giacobini-Zinner'],
  ['STA', 'Táuridas del Sur', 197, 30, 41, 32, 9, 27, 5, 'Ballena', 'el cometa Encke'],
  ['ORI', 'Oriónidas', 208, 19, 17, 95, 16, 66, 20, 'Orión', 'el cometa Halley'],
  ['NTA', 'Táuridas del Norte', 230, 23, 28, 58, 22, 29, 5, 'Tauro', 'el cometa Encke'],
  ['LEO', 'Leónidas', 235.27, 11, 13, 152, 22, 71, 15, 'Leo', 'el cometa Tempel-Tuttle'],
  ['PHO', 'Fenícidas', 250, 4, 7, 18, -53, 18, 3, 'Fénix', 'el cometa Blanpain'],
  ['GEM', 'Gemínidas', 262.2, 10, 6, 112, 33, 35, 150, 'Géminis', 'el asteroide Faetón'],
  ['URS', 'Úrsidas', 270.7, 5, 4, 217, 76, 33, 10, 'Osa Menor', 'el cometa Tuttle'],
].map(([code, name, lam, before, after, ra, dec, v, zhr, con, parent]) => ({ code, name, lam, before, after, ra: ra / 15, dec, v, zhr, con, parent }));

function getMeteors(A) {
  const k = S.sky.lat + ',' + S.sky.lng;
  if (S.meteorCache && S.meteorCache.k === k && Date.now() - S.meteorCache.at < 1800e3) return S.meteorCache.v;
  const v = meteorCalc(A); S.meteorCache = { k, at: Date.now(), v }; return v;
}
// Fecha en que el Sol llega a una longitud (con unas iteraciones de ajuste; precisa al minuto)
function sunLonDate(A, lam, from) {
  const el = t => A.SunPosition(new Date(t)).elon;
  let t = from + ((lam - el(from) + 360) % 360) / 0.98565 * 864e5;
  for (let i = 0; i < 6; i++) t += ((((lam - el(t)) % 360) + 540) % 360 - 180) / 0.98565 * 864e5;
  return new Date(t);
}
function meteorCalc(A) {
  const now = new Date(), o = S.sky, obs = new A.Observer(o.lat, o.lng, 0), la = o.lat * Math.PI / 180, tz = o.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
  return METEORS.map(m => {
    const pk = sunLonDate(A, m.lam, +now - m.after * 864e5);
    const start = new Date(+pk - m.before * 864e5), end = new Date(+pk + m.after * 864e5), active = now >= start && now <= end;
    // Mejor momento la noche del pico: radiante lo más alto posible con el cielo bien oscuro
    let best = null;
    for (let h = -14; h <= 14; h += .5) {
      const t = new Date(+pk + h * 36e5), se = A.Equator(A.Body.Sun, t, obs, true, true), sa = A.Horizon(t, obs, se.ra, se.dec, 'normal').altitude;
      if (sa > -12) continue;
      const lst = ((A.SiderealTime(t) + o.lng / 15) % 24 + 24) % 24, [az, alt] = hzFast(lst, la, m.ra, m.dec);
      if (!best || alt > best.alt) best = { t, az, alt };
    }
    const maxAlt = 90 - Math.abs(o.lat - m.dec);
    let moon = null;
    if (best) { const me = A.Equator(A.Body.Moon, best.t, obs, true, true), mh = A.Horizon(best.t, obs, me.ra, me.dec, 'normal'), fr = A.Illumination(A.Body.Moon, best.t).phase_fraction; moon = { up: mh.altitude > 0, frac: fr }; }
    const moonF = moon && moon.up ? (moon.frac > .75 ? .35 : moon.frac > .4 ? .6 : .85) : 1;
    const rate = best && best.alt > 5 ? Math.max(1, Math.round(m.zhr * Math.sin(best.alt * Math.PI / 180) * moonF)) : 0;
    const days = Math.round((+pk - +now) / 864e5);
    const hemi = m.dec > 25 ? 'norte' : m.dec < -25 ? 'sur' : 'ambos';
    return { ...m, peak: pk, start, end, active, best, rate, maxAlt, moon, days, hemi, tz };
  }).filter(Boolean).sort((a, b) => (b.active - a.active) || (a.peak - b.peak));
}
const fmtDay = (d, tz) => d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz });
function meteorHTML(A) {
  const list = getMeteors(A).filter(m => m.active || m.days <= 200).slice(0, 8);
  const city = esc(S.sky.name);
  return `<div class="section-title" style="padding-left:2px" id="meteoros">☄️ Lluvias de estrellas</div>
    <div class="explain">Las <b>estrellas fugaces</b> son pedacitos de polvo de un cometa que entran a la atmósfera a más de 100.000 km/h y se queman. Varias veces por año la Tierra cruza esas nubes de polvo y hay una <b>«lluvia de estrellas»</b>: parecen salir todas de un mismo punto del cielo, el <b>radiante</b>.</div>
    ${list.map((m, idx) => {
      const see = m.maxAlt > 10 && m.rate > 0;
      const when = m.active ? (m.days > 0 ? `¡Activa ahora! El máximo es en ${m.days} día${m.days === 1 ? '' : 's'}` : m.days === 0 ? '¡Hoy es el máximo!' : `¡Activa ahora! (el máximo fue hace ${-m.days} día${m.days === -1 ? '' : 's'})`) : `Faltan ${m.days} días`;
      const bestTxt = m.best ? `${m.best.t.getHours() < 7 || m.best.t.getHours() > 20 ? '' : ''}${m.best.t.toLocaleString('es-AR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: m.tz })}` : '';
      return `<div class="met ${m.active ? 'on' : ''} ${idx === 0 ? 'open' : ''}" data-met="${m.code}">
        <div class="met-h"><span class="met-ic">☄️</span><span><b>${m.name}</b><small>${when}</small></span><span class="met-zhr">${see ? '~' + m.rate + '<small>por hora ▾</small>' : '—<small>no se ve ▾</small>'}</span></div>
        <div class="met-b">
          <div>📅 <b>Máximo:</b> ${fmtDay(m.peak, m.tz)} · activa del ${m.start.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })} al ${m.end.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}</div>
          <div>📍 <b>¿Se ve desde ${city}?</b> ${see ? `Sí. Podrías ver unas <b>${m.rate} por hora</b> con cielo oscuro y despejado.` : `Casi no: el radiante ${m.maxAlt < 0 ? 'nunca sale' : 'queda muy bajo'} desde acá. Se ve mejor desde el hemisferio ${m.hemi === 'norte' ? 'norte' : 'sur'}.`}</div>
          ${see && m.best ? `<div>⏰ <b>Mejor momento:</b> ${bestTxt}, lejos de las luces de la ciudad.</div>
          <div>🧭 <b>Hacia dónde mirar:</b> salen desde el <b>${dirOf(m.best.az)}</b> (constelación de ${m.con}), ${altTxt(m.best.alt)}. Pero cruzan todo el cielo: acostate y mirá hacia arriba, a lo ancho.</div>` : ''}
          ${m.moon ? `<div>🌙 <b>La Luna:</b> ${m.moon.up && m.moon.frac > .4 ? `va a estar ${Math.round(m.moon.frac * 100)}% iluminada y arriba: tapa las más débiles.` : 'no molesta: el cielo va a estar oscuro.'}</div>` : ''}
          <div>☄️ <b>De dónde vienen:</b> son restos de ${m.parent}. Entran a ${fmt(m.v * 3600)} km/h.</div>
          <div class="met-zhrtxt">En el mejor caso (cielo perfecto y radiante justo arriba) serían unas ${m.zhr} por hora.</div>
          ${see ? `<button class="chip" data-met-ar="${m.code}">🔭 Mostrame dónde está el radiante</button>` : ''}
        </div></div>`;
    }).join('')}`;
}
// ---------- Brújula ----------
// Usa el sensor del celular. En iPhone hay que pedir permiso con un toque; en Android viene en
// "deviceorientationabsolute". La aguja dorada de arriba es hacia donde apunta el celu.
const CP = { on: false, h: null, shown: null, got: false, sky: null, skyAt: 0, raf: 0 };
const DIR16 = ['Norte', 'Norte-noreste', 'Noreste', 'Este-noreste', 'Este', 'Este-sureste', 'Sureste', 'Sur-sureste', 'Sur', 'Sur-suroeste', 'Suroeste', 'Oeste-suroeste', 'Oeste', 'Oeste-noroeste', 'Noroeste', 'Norte-noroeste'];
(function drawRose() {
  let g = '<circle r="104" fill="#0a1226" stroke="#5ce1ff55" stroke-width="2"/><circle r="78" fill="none" stroke="#ffffff10"/>';
  for (let a = 0; a < 360; a += 5) { const big = a % 45 === 0, mid = a % 15 === 0, r1 = 102, r2 = big ? 86 : mid ? 92 : 97, t = a * Math.PI / 180; g += `<line x1="${(Math.sin(t) * r1).toFixed(1)}" y1="${(-Math.cos(t) * r1).toFixed(1)}" x2="${(Math.sin(t) * r2).toFixed(1)}" y2="${(-Math.cos(t) * r2).toFixed(1)}" stroke="${a === 0 ? '#ff4d6d' : big ? '#e8eefc' : '#ffffff55'}" stroke-width="${big ? 2 : 1}"/>`; }
  const lab = [['N', 0, 'cp-n'], ['NE', 45, 'cp-i'], ['E', 90, 'cp-c'], ['SE', 135, 'cp-i'], ['S', 180, 'cp-c'], ['SO', 225, 'cp-i'], ['O', 270, 'cp-c'], ['NO', 315, 'cp-i']];
  for (const [t, a, c] of lab) { const r = c === 'cp-i' ? 70 : 66, x = Math.sin(a * Math.PI / 180) * r, y = -Math.cos(a * Math.PI / 180) * r; g += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${c}" text-anchor="middle" dominant-baseline="central" transform="rotate(${a} ${x.toFixed(1)} ${y.toFixed(1)})">${t}</text>`; }
  g += '<polygon points="0,-52 9,0 0,6 -9,0" fill="#ff4d6d"/><polygon points="0,52 9,0 0,-6 -9,0" fill="#cfd8f0"/><circle r="6" fill="#0a1226" stroke="#e8eefc" stroke-width="2"/>';
  $('#cp-rose').innerHTML = g;
})();
function cpRender() {
  CP.raf = 0;
  if (CP.h == null) return;
  // Suavizado para que la aguja no tiemble (con cuidado al cruzar 0°/360°)
  if (CP.shown == null) CP.shown = CP.h; else { let d = ((CP.h - CP.shown + 540) % 360) - 180; CP.shown = (CP.shown + d * 0.25 + 360) % 360; }
  const h = CP.shown;
  $('#cp-rose').style.transform = `rotate(${-h}deg)`;
  $('#cp-deg').textContent = Math.round(h) + '°';
  $('#cp-dir').textContent = 'Mirando al ' + DIR16[Math.round(h / 22.5) % 16].toLowerCase();
  if (CP.sky && Date.now() - (CP.aheadAt || 0) > 400) { CP.aheadAt = Date.now(); cpAhead(h); }
  if (Math.abs(((CP.h - CP.shown + 540) % 360) - 180) > .5) CP.raf = requestAnimationFrame(cpRender);
}
function onOrientation(e) {
  let h = null;
  if (e.webkitCompassHeading != null && !isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;
  else if (e.absolute && e.alpha != null) h = 360 - e.alpha;
  if (h == null) return;
  CP.got = true;
  CP.h = (h + (screen.orientation?.angle || window.orientation || 0) + 360) % 360;
  if (!CP.raf) CP.raf = requestAnimationFrame(cpRender);
}
function cpStart() {
  const go = () => {
    CP.on = true; $('#cp-start').hidden = true; $('#cp-sub').textContent = 'Sostené el celu acostado, como una brújula';
    addEventListener('deviceorientationabsolute', onOrientation, true); addEventListener('deviceorientation', onOrientation, true);
    setTimeout(() => { if (!CP.got) { $('#cp-dir').textContent = 'Este dispositivo no tiene brújula'; $('#cp-sub').textContent = 'Abrí la página desde el celular para usarla. Igual te dejamos el norte arriba.'; } }, 2500);
  };
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === 'function') D.requestPermission().then(r => r === 'granted' ? go() : ($('#cp-dir').textContent = 'Sin permiso para usar la brújula')).catch(() => { $('#cp-dir').textContent = 'No se pudo activar la brújula'; });
  else if (D) go();
  else $('#cp-dir').textContent = 'Este dispositivo no tiene brújula';
}
function cpStop() { CP.on = false; removeEventListener('deviceorientationabsolute', onOrientation, true); removeEventListener('deviceorientation', onOrientation, true); }
// Qué hay en el cielo hacia donde apuntás
async function cpLoadSky() {
  try { const A = await loadAstro(); CP.sky = skyCompute(A, { noPass: true }); CP.skyAt = Date.now(); if (CP.shown != null) cpAhead(CP.shown); else cpAhead(0); } catch {}
}
function cpAhead(h) {
  if (!CP.sky) return;
  const diff = az => Math.abs(((az - h + 540) % 360) - 180), c = CP.sky;
  const items = [...c.objs.filter(o => o.alt > 3 && (o.kind !== 'star' || o.mag < 1.6)), ...c.sats.filter(o => o.key)].filter(o => diff(o.az) < 35).sort((a, b) => (a.mag ?? 0) - (b.mag ?? 0)).slice(0, 5);
  const nsat = Math.round(c.sats.filter(o => diff(o.az) < 35).length * c.scale);
  const nm = o => o.kind === 'sat' ? (/ZARYA/.test(o.name) ? '🛰️ Estación Espacial' : /TIANHE/.test(o.name) ? '🛰️ Tiangong' : '🛰️ Hubble') : `${o.icon || '⭐'} ${o.name}`;
  const night = c.sun.alt < -6;
  $('#cp-ahead').innerHTML = `<div class="cp-ahead-h">En el cielo, para ese lado (${esc(S.sky.name)})${night ? '' : ' · de día no se ve, pero está'}</div>`
    + (items.length ? items.map(o => `<div class="sky-it"><b>${esc(nm(o))}</b> <small>${altTxt(o.alt)}${o.note ? ' · ' + esc(o.note) : ''}</small></div>`).join('') : '<div class="sky-it"><small>Nada muy brillante para ese lado. Girá despacio.</small></div>')
    + (nsat ? `<div class="sky-it"><b>🛰️ ~${fmt(nsat)} satélites</b> <small>pasando para ese lado ahora</small></div>` : '');
}
function openCompass() {
  $('#compass').hidden = false; CP.shown = null; cpLoadSky();
  const D = window.DeviceOrientationEvent;
  if (!(D && typeof D.requestPermission === 'function')) cpStart(); // en iPhone espera al toque en «Activar»
  else { $('#cp-start').hidden = false; }
}
function closeCompass() { $('#compass').hidden = true; cpStop(); }
$('#btn-compass').onclick = openCompass;
$('#cp-start').onclick = cpStart;
$('#cp-close').onclick = closeCompass;
$('#compass').addEventListener('click', e => { if (e.target.id === 'compass') closeCompass(); });
every(10e3, () => { if (!$('#compass').hidden) cpLoadSky(); });

// ---------- Apuntá al cielo (realidad aumentada) ----------
// Con los sensores del celu sabemos hacia dónde apunta la cámara de atrás (acimut y altura) y dibujamos
// encima las estrellas, constelaciones, planetas y satélites que hay en esa dirección.
const AR = { on: false, R: null, got: false, abs: false, off: null, manual: null, cam: null, camOn: true, c: null, cAt: 0, raf: 0, W: 0, H: 0, dpr: 1, info: '', infoAt: 0 };
const D2R = Math.PI / 180;
function rotM(a, b, g) {
  a *= D2R; b *= D2R; g *= D2R;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  return [ca * cg - sa * sb * sg, -cb * sa, ca * sg + cg * sa * sb, cg * sa + ca * sb * sg, ca * cb, sa * sg - ca * cg * sb, -cb * sg, sb, cb * cg];
}
const angLerp = (a, b, k) => a + ((((b - a) % 360) + 540) % 360 - 180) * k;
function arOri(e) {
  if (e.alpha == null) return;
  let alpha = e.alpha;
  const ios = e.webkitCompassHeading != null && !isNaN(e.webkitCompassHeading);
  if (!ios) {
    if (e.type === 'deviceorientationabsolute' || e.absolute) AR.abs = true;
    else if (AR.abs) return; // si hay eventos absolutos, ignoramos los relativos
  }
  if (ios) {
    // iPhone: el ángulo viene relativo; lo corregimos con la brújula
    const target = (360 - e.webkitCompassHeading) - e.alpha;
    AR.off = AR.off == null ? target : angLerp(AR.off, target, .06);
    alpha = e.alpha + AR.off; AR.abs = true;
  }
  const R = rotM(alpha, e.beta, e.gamma);
  AR.R = AR.R ? AR.R.map((v, i) => v + (R[i] - v) * .35) : R;
  AR.got = true; AR.manual = null;
}
// Sin sensores (compu): se mira arrastrando
function arManualR() { const m = AR.manual; return rotM(360 - m.az, 90 + m.alt, 0); }
async function arLoad() {
  try { const [A] = await Promise.all([loadAstro(), loadSkyData()]); S.meteors = getMeteors(A); AR.c = skyCompute(A, { noPass: true }); AR.cAt = Date.now(); } catch (e) { console.warn('ar', e); }
}
function arResize() {
  const cv = $('#ar-cv'); AR.dpr = Math.min(devicePixelRatio || 1, 2); AR.W = innerWidth; AR.H = innerHeight;
  cv.width = AR.W * AR.dpr; cv.height = AR.H * AR.dpr;
}
async function arCamera(on) {
  AR.camOn = on; $('#ar-camtoggle').classList.toggle('off', !on);
  const v = $('#ar-cam');
  if (!on) { AR.cam?.getTracks().forEach(t => t.stop()); AR.cam = null; v.hidden = true; return; }
  try {
    AR.cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    v.srcObject = AR.cam; v.hidden = false; await v.play().catch(() => {});
  } catch { AR.camOn = false; v.hidden = true; $('#ar-camtoggle').classList.add('off'); }
}
function openAR() {
  $('#ar').hidden = false; $('#ar-startbox').hidden = false; $('#ar-info').innerHTML = '';
  arResize(); arLoad();
}
async function arGo() {
  $('#ar-startbox').hidden = true; AR.on = true; AR.got = false; AR.abs = false; AR.off = null; AR.R = null;
  const D = window.DeviceOrientationEvent;
  try { if (D && typeof D.requestPermission === 'function') await D.requestPermission(); } catch {}
  addEventListener('deviceorientationabsolute', arOri, true); addEventListener('deviceorientation', arOri, true);
  arCamera(TOUCH);
  setTimeout(() => { if (AR.on && !AR.got) { AR.manual = { az: 180, alt: 30 }; $('#ar-head').textContent = 'Sin sensores: arrastrá para mirar el cielo'; } }, 1800);
  try { screen.orientation?.lock?.('portrait').catch(() => {}); } catch {}
  cancelAnimationFrame(AR.raf); AR.raf = requestAnimationFrame(arFrame);
}
function closeAR() {
  AR.on = false; $('#ar').hidden = true; cancelAnimationFrame(AR.raf);
  removeEventListener('deviceorientationabsolute', arOri, true); removeEventListener('deviceorientation', arOri, true);
  arCamera(false); AR.camOn = true; $('#ar-camtoggle').classList.remove('off');
}
function arFrame() {
  if (!AR.on) return;
  AR.raf = requestAnimationFrame(arFrame);
  if (!AR.c || Date.now() - AR.cAt > 8000) { if (Date.now() - AR.cAt > 8000) { AR.cAt = Date.now(); arLoad(); } if (!AR.c) return; }
  const R = AR.manual ? arManualR() : AR.R; if (!R) return;
  const cv = $('#ar-cv'), x = cv.getContext('2d'), W = AR.W, H = AR.H, dpr = AR.dpr;
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  const th = ((screen.orientation?.angle ?? window.orientation ?? 0) * D2R), ct = Math.cos(th), st = Math.sin(th);
  const f = (Math.max(W, H) / 2) / Math.tan(32 * D2R);
  // Proyección: vector del cielo → coordenadas del celu → pantalla
  const proj = (az, alt) => {
    const a = az * D2R, h = alt * D2R, vx = Math.cos(h) * Math.sin(a), vy = Math.cos(h) * Math.cos(a), vz = Math.sin(h);
    const dx = R[0] * vx + R[3] * vy + R[6] * vz, dy = R[1] * vx + R[4] * vy + R[7] * vz, dz = R[2] * vx + R[5] * vy + R[8] * vz;
    if (dz > -0.08) return null;
    const sx = dx * ct + dy * st, sy = -dx * st + dy * ct;
    return [W / 2 + f * sx / -dz, H / 2 - f * sy / -dz];
  };
  const on = p => p && p[0] > -60 && p[0] < W + 60 && p[1] > -60 && p[1] < H + 60;
  const c = AR.c, cat = c.cat;
  // Hacia dónde apunta la cámara
  const px = -R[2], py = -R[5], pz = -R[8], pAz = ((Math.atan2(px, py) / D2R) + 360) % 360, pAlt = Math.asin(Math.max(-1, Math.min(1, pz))) / D2R;
  // Horizonte y puntos cardinales
  x.lineWidth = 1.5; x.strokeStyle = 'rgba(166,255,107,.7)'; x.beginPath(); let pen = false;
  for (let a = 0; a <= 360; a += 3) { const p = proj(a, 0); if (p) { pen ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); pen = true; } else pen = false; }
  x.stroke();
  x.font = '700 15px "JetBrains Mono",monospace'; x.textAlign = 'center';
  for (const [t, a] of [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SO', 225], ['O', 270], ['NO', 315]]) { const p = proj(a, 3); if (on(p)) { x.fillStyle = t === 'N' ? '#ff4d6d' : '#a6ff6b'; x.fillText(t, p[0], p[1]); } }
  const dim = alt => alt < 0 ? .35 : 1;
  // Líneas de constelaciones
  if (cat) {
    x.lineWidth = 1; x.strokeStyle = 'rgba(159,196,255,.5)';
    for (const k of cat.cons) for (const l of k.seg) { x.beginPath(); let pen = false; for (const [az, alt] of l) { const p = proj(az, alt); if (p) { pen ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); pen = true; } else pen = false; } x.stroke(); }
    x.font = '600 12px "Space Grotesk",sans-serif'; x.fillStyle = 'rgba(200,170,255,.9)';
    for (const k of cat.cons) { const p = proj(k.az, k.alt); if (on(p)) x.fillText(k.name.toUpperCase(), p[0], p[1]); }
    for (const s2 of cat.stars) { const p = proj(s2.az, s2.alt); if (!on(p)) continue; const r = Math.max(.7, 4.2 - s2.mag * .75); x.globalAlpha = dim(s2.alt); x.fillStyle = bvColor(s2.bv); x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fill(); if (s2.name && s2.mag < 2.2) { x.font = '11px "Space Grotesk",sans-serif'; x.fillStyle = '#e8eefc'; x.textAlign = 'left'; x.fillText(s2.name, p[0] + r + 3, p[1] - 3); x.textAlign = 'center'; } }
    x.globalAlpha = 1;
    for (const d of cat.dsos) { const p = proj(d.az, d.alt); if (!on(p)) continue; x.globalAlpha = dim(d.alt) * .8; x.strokeStyle = '#cfe3ff'; x.setLineDash([3, 3]); x.beginPath(); x.ellipse(p[0], p[1], 14, 9, 0, 0, 7); x.stroke(); x.setLineDash([]); x.fillStyle = '#cfe3ff'; x.font = '10px "Space Grotesk",sans-serif'; x.fillText(d.name, p[0], p[1] + 22); }
    x.globalAlpha = 1;
  }
  // Planetas, Luna, Sol
  for (const o of c.objs) {
    if (o.kind === 'star' && cat) continue;
    const p = proj(o.az, o.alt); if (!on(p)) continue;
    x.globalAlpha = dim(o.alt);
    if (o.kind === 'sun') { x.fillStyle = '#ffd34d'; x.shadowColor = '#ffb000'; x.shadowBlur = 30; x.beginPath(); x.arc(p[0], p[1], 18, 0, 7); x.fill(); x.shadowBlur = 0; }
    else if (o.kind === 'moon') { x.fillStyle = '#f5f1dc'; x.shadowColor = '#fff'; x.shadowBlur = 16; x.beginPath(); x.arc(p[0], p[1], 14, 0, 7); x.fill(); x.shadowBlur = 0; }
    else if (o.kind === 'planet') { x.fillStyle = o.color; x.shadowColor = o.color; x.shadowBlur = 12; x.beginPath(); x.arc(p[0], p[1], 6, 0, 7); x.fill(); x.shadowBlur = 0; }
    else if (o.kind === 'fuzzy') continue;
    else if (o.kind === 'shower') { x.strokeStyle = '#ff8fd1'; x.lineWidth = 2; for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4; x.beginPath(); x.moveTo(p[0] + Math.cos(t) * 6, p[1] + Math.sin(t) * 6); x.lineTo(p[0] + Math.cos(t) * 26, p[1] + Math.sin(t) * 26); x.stroke(); } }
    else { x.fillStyle = '#fff'; x.beginPath(); x.arc(p[0], p[1], 2.5, 0, 7); x.fill(); }
    if (o.kind !== 'star') { x.font = '700 13px "Space Grotesk",sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(o.name, p[0] + 12, p[1] + 4); x.textAlign = 'center'; }
  }
  x.globalAlpha = 1;
  // Satélites
  for (const o of c.sats) { const p = proj(o.az, o.alt); if (!on(p)) continue; if (o.key) { x.fillStyle = '#a6ff6b'; x.beginPath(); x.arc(p[0], p[1], 5, 0, 7); x.fill(); x.font = '700 12px "Space Grotesk",sans-serif'; x.fillText(/ZARYA/.test(o.name) ? 'Estación Espacial' : /TIANHE/.test(o.name) ? 'Tiangong' : 'Hubble', p[0], p[1] - 9); } else { x.fillStyle = 'rgba(92,225,255,.8)'; x.fillRect(p[0] - 1, p[1] - 1, 2.2, 2.2); } }
  // Qué hay en el centro de la pantalla
  if (Date.now() - AR.infoAt > 250) { AR.infoAt = Date.now(); arIdentify(pAz, pAlt); }
  $('#ar-head').textContent = `${ARROWS[dirIdx(pAz)]} ${DIR16[Math.round(pAz / 22.5) % 16]} ${Math.round(pAz)}° · ${pAlt >= 0 ? 'altura' : 'abajo'} ${Math.round(Math.abs(pAlt))}°`;
}
function angSep(az1, alt1, az2, alt2) {
  const a = alt1 * D2R, b = alt2 * D2R, d = (az1 - az2) * D2R;
  return Math.acos(Math.max(-1, Math.min(1, Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(d)))) / D2R;
}
function arIdentify(az, alt) {
  const c = AR.c, cat = c.cat, cand = [];
  for (const o of c.objs) if (!(o.kind === 'star' && cat)) cand.push({ o, type: o.kind, bonus: o.kind === 'moon' || o.kind === 'sun' ? 4 : o.kind === 'shower' ? 3 : o.kind === 'planet' ? 2.5 : 0 });
  if (cat) { for (const s2 of cat.stars) if (s2.mag < 3.5 || s2.name) cand.push({ o: s2, type: 'star', bonus: s2.name ? 1 - s2.mag * .3 : -s2.mag * .3 }); for (const d of cat.dsos) cand.push({ o: d, type: 'dso', bonus: .5 }); }
  for (const o of c.sats) if (o.key) cand.push({ o, type: 'sat', bonus: 2 });
  let best = null, bs = 7;
  for (const k of cand) { const sep = angSep(az, alt, k.o.az, k.o.alt), sc = sep - k.bonus; if (sep < 7 && sc < bs) { bs = sc; best = k; } }
  // Constelación: la de la estrella más cercana al centro
  let con = null;
  if (cat) { let md = 14; for (const s2 of cat.stars) { if (!s2.con) continue; const sep = angSep(az, alt, s2.az, s2.alt); if (sep < md) { md = sep; con = SKYDATA.cons[s2.con]; } } }
  const below = alt < 0 ? '<div class="ar-s">⬇ Estás mirando para abajo: esto está del otro lado de la Tierra, no se ve ahora.</div>' : '';
  let h = '';
  if (best) {
    const o = best.o, t = best.type;
    const kind = t === 'shower' ? 'Lluvia de estrellas · radiante' : t === 'planet' ? 'Planeta' : t === 'moon' ? 'Luna' : t === 'sun' ? 'Sol' : t === 'sat' ? 'Satélite' : t === 'dso' ? ({ gal: 'Galaxia', oc: 'Cúmulo de estrellas', gc: 'Cúmulo globular', neb: 'Nebulosa', dn: 'Nebulosa oscura' }[o.type] || 'Objeto del cielo profundo') : 'Estrella';
    const name = t === 'sat' ? (/ZARYA/.test(o.name) ? 'Estación Espacial (ISS)' : /TIANHE/.test(o.name) ? 'Estación china Tiangong' : 'Telescopio Hubble') : (o.name || (o.desig ? `${o.desig} ${SKYDATA?.cons[o.con]?.name ? 'de ' + SKYDATA.cons[o.con].name : ''}` : 'Estrella sin nombre'));
    const note = o.note || STAR_NOTES[o.name] || (t === 'star' ? (o.mag < 1 ? 'una de las más brillantes del cielo' : o.mag < 2.5 ? 'bien visible a simple vista' : 'se ve en cielos oscuros') : '');
    const dist = o.dist ? ` · a ${o.dist > 1e9 ? (o.dist / 1e9).toFixed(1).replace('.', ',') + ' mil millones' : o.dist > 1e6 ? fmt(o.dist / 1e6) + ' millones' : fmt(o.dist)} de km` : '';
    h = `<div class="ar-k">${t === 'sun' ? '⚠️ ' : ''}${kind}</div><div class="ar-n">${esc(t === 'star' ? '⭐ ' : (o.icon ? o.icon + ' ' : ''))}${esc(name)}</div><div class="ar-s">${esc(note)}${dist}</div>${con ? `<div class="ar-c">🔷 En la constelación de ${esc(con.name)}</div>` : ''}${below}`;
  } else if (con) {
    h = `<div class="ar-k">Constelación</div><div class="ar-n">🔷 ${esc(con.name)}</div><div class="ar-s">Mové el celu hacia una estrella brillante para saber cuál es.</div>${below}`;
  } else h = `<div class="ar-s">Apuntá a una estrella, un planeta o la Luna y te decimos qué es.</div>${below}`;
  if (h !== AR.info) { AR.info = h; $('#ar-info').innerHTML = h; }
}
$('#ar-go').onclick = arGo;
$('#cp-ar').onclick = () => { closeCompass(); openAR(); };
$('#ar-close').onclick = closeAR;
$('#ar-camtoggle').onclick = () => arCamera(!AR.camOn);
addEventListener('resize', () => { if (!$('#ar').hidden) arResize(); });
(() => { let last = null; const el = $('#ar'); el.addEventListener('pointerdown', e => { if (AR.manual) last = [e.clientX, e.clientY]; }); el.addEventListener('pointermove', e => { if (!last || !AR.manual) return; AR.manual.az = (AR.manual.az - (e.clientX - last[0]) * .15 + 360) % 360; AR.manual.alt = Math.max(-20, Math.min(89, AR.manual.alt + (e.clientY - last[1]) * .15)); last = [e.clientX, e.clientY]; }); addEventListener('pointerup', () => { last = null; }); })();

// ---------- Guía de bienvenida ----------
const GD = { i: 0 };
function guideShow(i) {
  const sl = document.querySelectorAll('.gd-s'); GD.i = Math.max(0, Math.min(sl.length - 1, i));
  sl.forEach((x, k) => x.classList.toggle('on', k === GD.i));
  $('#gd-dots').innerHTML = [...sl].map((_, k) => `<i class="${k === GD.i ? 'on' : ''}"></i>`).join('');
  $('#gd-next').textContent = GD.i === sl.length - 1 ? '¡Empezar!' : 'Siguiente';
}
function openGuide() { openSheet(false); $('#guide').hidden = false; guideShow(0); }
function closeGuide() { $('#guide').hidden = true; store.set('guiaVista', true); }
$('#gd-next').onclick = () => GD.i >= document.querySelectorAll('.gd-s').length - 1 ? closeGuide() : guideShow(GD.i + 1);
$('#gd-skip').onclick = closeGuide;
$('#btn-help').onclick = openGuide;
$('#sheet-help').onclick = openGuide;
(() => { let x0 = null; const el = $('#guide'); el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true }); el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (dx < -50) guideShow(GD.i + 1); else if (dx > 50) guideShow(GD.i - 1); }, { passive: true }); })();
if (!store.get('guiaVista', false)) setTimeout(() => { if ($('#loader').classList.contains('gone')) openGuide(); else setTimeout(openGuide, 2500); }, 3000);

// ---------- Resumen: el planeta ahora en 30 segundos ----------
function summaryHTML() {
  const now = Date.now(), it = [];
  const q24 = S.quakes.filter(q => now - q.time < 864e5), top = [...q24].sort((a, b) => b.mag - a.mag)[0];
  if (q24.length) it.push(['🌍', `En las últimas 24 horas hubo <b>${fmt(q24.length)} sismos</b>${top ? `; el más fuerte fue de <b>magnitud ${top.mag.toFixed(1).replace('.', ',')}</b>, ${esc(dirES(top.place))}, ${ago(top.time)}` : ''}.`, top?.id]);
  const st = S.events.filter(e => e.cat === 'severeStorms'), vo = S.events.filter(e => e.cat === 'volcanoes');
  const nat = [st.length && `<b>${st.length} ${st.length > 1 ? 'tormentas o huracanes' : 'tormenta o huracán'}</b>`, vo.length && `<b>${vo.length} volcán${vo.length > 1 ? 'es' : ''}</b> en actividad`, S.fires.length && `<b>${S.fires.length} incendios</b>`].filter(Boolean);
  if (nat.length) it.push(['🌀', `La NASA sigue ahora ${nat.join(', ').replace(/, ([^,]*)$/, ' y $1')}.`, (st[0] || vo[0])?.id]);
  if (planesRaw.length) { const r = planeRegions(); it.push(['✈️', `Ahora vuelan <b>${fmt(planesRaw.length)} aviones</b> de los que seguimos${r[0] ? `, la mayoría sobre ${r[0].name}` : ''}. Tocá cualquiera para ver su vuelo.`, null]); }
  const nl = (S.launches || []).find(l => Date.parse(l.net) > now);
  if (nl) it.push(['🚀', `El próximo cohete, un <b>${esc(nl.rocket)}</b>, despega en <b data-cd="${esc(nl.net)}">${cdText(nl.net)}</b> desde ${esc(nl.place.split(',')[0] || nl.pad)}.`, nl.id]);
  if (S.people?.length) it.push(['👨‍🚀', `Hay <b>${S.people.length} personas en el espacio</b>.${S.iss && S.issOver ? ` La Estación Espacial pasa ahora sobre <b>${esc(S.issOver)}</b>.` : ''}`, 'iss']);
  if (S.windRec) it.push(['🌡️', `Lo más caliente del planeta: <b>${S.windRec.hot.v}°</b> ${esc(placeName(S.windRec.hot.lat, S.windRec.hot.lng))}. Lo más frío: <b>${S.windRec.cold.v}°</b> ${esc(placeName(S.windRec.cold.lat, S.windRec.cold.lng))}.`, null]);
  if (S.aurora) { const m = Math.max(S.aurora.north, S.aurora.south); it.push(['🌌', m >= 50 ? `<b>¡Hay tormenta solar!</b> Chance de auroras de hasta ${m}% cerca de los polos.` : `Chance de ver auroras: ${S.aurora.north}% cerca del polo norte y ${S.aurora.south}% cerca del polo sur.`, null]); }
  const nm = (S.meteors || []).find(m => m.days >= 0) || (S.meteors || [])[0];
  if (nm) it.push(['☄️', nm.active ? `<b>Lluvia de estrellas activa:</b> ${nm.name}${nm.days > 0 ? `, con el máximo en ${nm.days} días` : ''}.` : `Próxima lluvia de estrellas: <b>${nm.name}</b>, en ${nm.days} días.`, 'met']);
  if (S.asteroids?.[0]) { const a = S.asteroids[0]; it.push(['☄️', `El asteroide <b>${esc(a.name)}</b> pasa a ${String(a.lunar).replace('.', ',')} veces la distancia a la Luna, a ${fmt(a.kms * 3600)} km/h. Pasa de largo.`, null]); }
  if (!it.length) return '';
  return `<div class="sm-h">📰 El planeta ahora, en 30 segundos <span>se actualiza solo</span></div>${it.map(([ic, t, id]) => `<button class="sm-it" ${id ? `data-sm="${esc(id)}"` : ''}><span>${ic}</span><span>${t}</span></button>`).join('')}`;
}
function renderSummary() { const h = summaryHTML(); const el = $('#summary'); if (el.innerHTML !== h) el.innerHTML = h; }
$('#summary').addEventListener('click', e => {
  const b = e.target.closest('[data-sm]'); if (!b) return;
  const id = b.dataset.sm;
  if (id === 'met') return openMeteors();
  const it = findItem(id); if (it) select(it);
});
// Las lluvias de estrellas para el resumen se calculan en segundo plano
setTimeout(() => loadAstro().then(A => { S.meteors = getMeteors(A); renderSummary(); }).catch(() => {}), 7000);

// ---------- Repetir la semana de sismos ----------
const RP = { on: false, paused: false, t0: 0, t1: 0, pos: 0, last: 0, raf: 0, dur: 32000 };
function replayStart() {
  if (!S.quakes.length) return toast('Todavía estamos cargando los sismos…');
  closeDetail(); openSheet(false); if (SMALL()) setPanel(false);
  if (tour.on) toggleTour(false);
  RP.t1 = Date.now(); RP.t0 = RP.t1 - 7 * 864e5; RP.pos = 0; RP.on = true; RP.paused = false; RP.last = performance.now();
  $('#replay').hidden = false; document.body.classList.add('replaying'); $('#rp-play').textContent = '❚❚ Pausa';
  rotateWanted = true; ctr.autoRotate = true; ctr.autoRotateSpeed = 1.2;
  world.pointOfView({ lat: 10, lng: 160, altitude: SMALL() ? 3 : 2.3 }, 1200);
  cancelAnimationFrame(RP.raf); RP.raf = requestAnimationFrame(replayFrame);
}
function replayFrame(n) {
  if (!RP.on) return;
  RP.raf = requestAnimationFrame(replayFrame);
  const dt = n - RP.last; RP.last = n;
  if (!RP.paused) RP.pos = Math.min(1, RP.pos + dt / RP.dur);
  if (n - (RP.drawn || 0) < 90 && RP.pos < 1) return; RP.drawn = n;
  const t = RP.t0 + (RP.t1 - RP.t0) * RP.pos;
  // Toda la semana tiene los de M4.5+; el último día también los chicos
  const shown = S.quakes.filter(q => q.time <= t && q.time >= RP.t0 && (q.mag >= 4.5 || q.time > RP.t1 - 864e5));
  world.pointsData(shown);
  world.ringsData(shown.filter(q => t - q.time < 8 * 3600e3).map(q => { const c = magRGB(q.mag).join(','); return { lat: q.lat, lng: q.lng, r: 2 + q.mag * 1.3, speed: 2 + q.mag * .4, period: 1500, ring: k => `rgba(${c},${((1 - k) * .95).toFixed(2)})` }; }));
  const big = shown.reduce((m, q) => !m || q.mag > m.mag ? q : m, null);
  $('#rp-date').textContent = new Date(t).toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  $('#rp-prog').style.width = (RP.pos * 100).toFixed(1) + '%';
  $('#rp-count').innerHTML = `<b>${fmt(shown.length)}</b> sismos`;
  $('#rp-big').innerHTML = big ? `Más fuerte: <b style="color:${magColor(big.mag)}">M${big.mag.toFixed(1)}</b> ${esc(dirES(big.place)).slice(0, 40)}` : '—';
  if (RP.pos >= 1 && !RP.doneShown) { RP.doneShown = true; $('#rp-play').textContent = '↺ Otra vez'; RP.paused = true; }
}
function replayStop() {
  RP.on = false; RP.doneShown = false; cancelAnimationFrame(RP.raf);
  $('#replay').hidden = true; document.body.classList.remove('replaying');
  ctr.autoRotateSpeed = 0.35; renderQuakes();
}
$('#btn-replay').onclick = () => RP.on ? replayStop() : replayStart();
$('#rp-close').onclick = replayStop;
$('#rp-play').onclick = () => { if (RP.pos >= 1) { RP.pos = 0; RP.doneShown = false; RP.paused = false; $('#rp-play').textContent = '❚❚ Pausa'; return; } RP.paused = !RP.paused; $('#rp-play').textContent = RP.paused ? '▶ Seguir' : '❚❚ Pausa'; };

// ---------- Compu: pantalla completa y atajos de teclado ----------
const toggleFull = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch {} };
$('#btn-full').onclick = toggleFull;
addEventListener('keydown', e => {
  if (e.target.closest('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); toggleTour(); }
  else if (k === 'f') toggleFull();
  else if (k === '/') { e.preventDefault(); $('#search').focus(); }
  else if (k === 'h') $('#btn-home').click();
  else if (k === 'r') $('#btn-rotate').click();
  else if (k === 's') $('#btn-replay').click();
  else if (k === 'c') openTab('cielo');
  else if (k === '?') openGuide();
});

// ---------- Arranque ----------
const sub = $('#loader-sub');
const steps = ['Conectando con satélites…', 'Leyendo sismógrafos…', 'Consultando a la NASA…', 'Siguiendo a la Estación Espacial…', 'Buscando aviones y barcos…', 'Mirando el cielo de las ciudades…'];
let si = 0; const subT = setInterval(() => { sub.textContent = steps[++si % steps.length]; }, 900);
setTimeout(() => { clearInterval(subT); $('#loader').classList.add('gone'); }, 9000);

material.uniforms.dayOnly.value = L.dia.on ? 0 : 1;
renderLayerUI(); renderFeed(); renderNews(); renderCities(); renderStats(); renderHtml();
runJobs(); setInterval(runJobs, 1000);
setInterval(tickCounters, TOUCH ? 1000 : 100); setInterval(tickClocks, 1000); tickClocks();
