// Traducción inglés → español para los textos que llegan en inglés de las fuentes.
// Se usa el traductor público de Google, en lotes, y se guarda en memoria para no repetir.
// Si falla, se devuelve el texto original (nunca rompe la respuesta).
const MEM = new Map();
async function gtx(texts) {
  const q = texts.join('\n');
  const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=es&dt=t', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'User-Agent': 'Mozilla/5.0' },
    body: 'q=' + encodeURIComponent(q), signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error(r.status);
  const d = await r.json(), out = (d[0] || []).map(s => s[0] || '').join('').split('\n');
  if (out.length !== texts.length) throw new Error('lote desparejo');
  return out.map(s => s.trim());
}
// Segundo servidor (el de la extensión de Chrome): acepta varios textos por separado
async function dict(texts) {
  const body = texts.map(t => 'q=' + encodeURIComponent(t)).join('&');
  const r = await fetch('https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=es', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'User-Agent': 'Mozilla/5.0' },
    body, signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error(r.status);
  const d = await r.json();
  const out = d.map(x => Array.isArray(x) ? x[0] : x);
  if (out.length !== texts.length) throw new Error('lote desparejo');
  return out.map(s => String(s).trim());
}
async function batch(texts) {
  try { return await gtx(texts); } catch {}
  try { return await dict(texts); } catch {}
  // Último intento: de a uno
  const out = [];
  for (const t of texts) { try { out.push((await gtx([t]))[0]); } catch { try { out.push((await dict([t]))[0]); } catch { throw new Error('sin traductor'); } } }
  return out;
}
export async function tr(list) {
  const key = t => typeof t === 'string' ? t.replace(/\s*\n\s*/g, ' ').trim() : t;
  const uniq = [...new Set(list.map(key).filter(t => t && typeof t === 'string' && !MEM.has(t)))];
  const chunks = []; let cur = [], len = 0;
  for (const c of uniq) { if (len + c.length > 3000 && cur.length) { chunks.push(cur); cur = []; len = 0; } cur.push(c); len += c.length + 1; }
  if (cur.length) chunks.push(cur);
  let failed = 0;
  await Promise.all(chunks.map(async ch => { try { const r = await batch(ch); ch.forEach((t, i) => MEM.set(t, r[i] || t)); } catch { failed += ch.length; } }));
  if (MEM.size > 5000) MEM.clear();
  const out = list.map(t => (t && MEM.get(key(t))) || t);
  out.failed = failed;
  return out;
}
// ¿Quedó algo sin traducir? Sirve para guardar la respuesta poco tiempo y reintentar pronto.
export const anyFailed = (...arrs) => arrs.some(a => a && a.failed);
export const ORBITS = { 'Low Earth Orbit': 'Órbita baja', 'Sun-Synchronous Orbit': 'Órbita heliosincrónica', 'Geostationary Transfer Orbit': 'Transferencia geoestacionaria', 'Geostationary Orbit': 'Órbita geoestacionaria', 'Medium Earth Orbit': 'Órbita media', 'Polar Orbit': 'Órbita polar', 'Suborbital': 'Suborbital', 'Unknown': 'Desconocida', 'Lunar Orbit': 'Órbita lunar', 'Heliocentric N/A': 'Alrededor del Sol', 'Elliptical Orbit': 'Órbita elíptica', 'Very Low Earth Orbit': 'Órbita muy baja', 'Highly Elliptical Orbit': 'Órbita muy elíptica', 'Direct-GEO': 'Geoestacionaria directa', 'Geosynchronous Orbit': 'Órbita geosíncrona', 'Low Lunar Orbit': 'Órbita lunar baja', 'Lunar flyby': 'Sobrevuelo lunar', 'Mars Orbit': 'Órbita de Marte' };
export const NATS = { American: 'Estados Unidos', Russian: 'Rusia', Chinese: 'China', Canadian: 'Canadá', Japanese: 'Japón', Pakistani: 'Pakistán', Indian: 'India', German: 'Alemania', French: 'Francia', Italian: 'Italia', British: 'Reino Unido', 'United Arab Emirates': 'Emiratos Árabes', Emirati: 'Emiratos Árabes', Saudi: 'Arabia Saudita', Turkish: 'Turquía', Swedish: 'Suecia', Danish: 'Dinamarca', Spanish: 'España', Polish: 'Polonia', Hungarian: 'Hungría', Belarusian: 'Bielorrusia', Kazakh: 'Kazajistán', Brazilian: 'Brasil', Mexican: 'México', Argentine: 'Argentina', Australian: 'Australia', Israeli: 'Israel', Korean: 'Corea del Sur', Dutch: 'Países Bajos', Belgian: 'Bélgica', Swiss: 'Suiza', Norwegian: 'Noruega', Finnish: 'Finlandia', Ukrainian: 'Ucrania' };
