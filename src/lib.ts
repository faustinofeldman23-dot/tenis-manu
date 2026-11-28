import type { Club, Court, Match, Player } from './types';

/* ---------- ids ---------- */
export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 14);

/* ---------- fechas (siempre en hora local) ---------- */
const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromISO = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const todayISO = (): string => toISO(new Date());

export const addDays = (iso: string, n: number): string => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const weekdayShort = (iso: string) => DIAS[fromISO(iso).getDay()];
export const dayNum = (iso: string) => fromISO(iso).getDate();
export const monthShort = (iso: string) => MESES[fromISO(iso).getMonth()];

export const formatDay = (iso: string): string => {
  const t = todayISO();
  if (iso === t) return 'Hoy';
  if (iso === addDays(t, 1)) return 'Mañana';
  if (iso === addDays(t, -1)) return 'Ayer';
  const d = fromISO(iso);
  return `${DIAS_LARGOS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
};

export const formatHour = (h: number) => `${pad(h)}:00`;

export const isPast = (date: string, hour: number): boolean => {
  const now = new Date();
  const slot = fromISO(date);
  slot.setHours(hour + 1, 0, 0, 0); // el turno se puede reservar hasta que termina
  return slot.getTime() <= now.getTime();
};

/* ---------- plata ---------- */
const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});
export const fmtMoney = (n: number) => money.format(n);

export const slotPrice = (court: Court, hour: number, club: Club) =>
  hour >= club.peakFrom ? court.peakPrice : court.price;

/* ---------- ranking ELO ---------- */
export const K = 32;

export const expected = (ra: number, rb: number) => 1 / (1 + Math.pow(10, (rb - ra) / 400));

export const eloDelta = (winner: number, loser: number) =>
  Math.round(K * (1 - expected(winner, loser)));

export interface PlayerStats {
  rating: number;
  wins: number;
  losses: number;
  form: ('G' | 'P')[]; // últimos 5, más reciente primero
  history: { date: string; rating: number }[];
  last30: number; // variación de puntos en los últimos 30 días
}

/** Recalcula todos los ratings re-jugando los partidos en orden cronológico. */
export function computeStats(players: Player[], matches: Match[]): Map<string, PlayerStats> {
  const stats = new Map<string, PlayerStats>();
  for (const p of players) {
    stats.set(p.id, {
      rating: p.baseRating,
      wins: 0,
      losses: 0,
      form: [],
      history: [{ date: p.joinedAt, rating: p.baseRating }],
      last30: 0,
    });
  }
  const cutoff = addDays(todayISO(), -30);
  const sorted = [...matches].sort((a, b) =>
    a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1,
  );
  for (const m of sorted) {
    const w = stats.get(m.winnerId);
    const l = stats.get(m.loserId);
    if (!w || !l) continue;
    const d = eloDelta(w.rating, l.rating);
    w.rating += d;
    l.rating -= d;
    w.wins++;
    l.losses++;
    w.form.unshift('G');
    l.form.unshift('P');
    w.history.push({ date: m.date, rating: w.rating });
    l.history.push({ date: m.date, rating: l.rating });
    if (m.date >= cutoff) {
      w.last30 += d;
      l.last30 -= d;
    }
  }
  for (const s of stats.values()) s.form = s.form.slice(0, 5);
  return stats;
}

export const category = (rating: number): string => {
  if (rating >= 1500) return 'Primera';
  if (rating >= 1350) return 'Segunda';
  if (rating >= 1200) return 'Tercera';
  if (rating >= 1050) return 'Cuarta';
  return 'Quinta';
};

export const CATEGORIES = [
  { name: 'Primera', min: 1500 },
  { name: 'Segunda', min: 1350 },
  { name: 'Tercera', min: 1200 },
  { name: 'Cuarta', min: 1050 },
  { name: 'Quinta', min: 0 },
];

/* ---------- misc ---------- */
export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join('');

export const firstName = (name: string) => name.split(' ')[0];

export const waLink = (text: string, phone?: string) =>
  `https://wa.me/${phone ? phone.replace(/\D/g, '') : ''}?text=${encodeURIComponent(text)}`;

export const toCSV = (rows: (string | number)[][]) =>
  rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');

/* ---------- meses (cuotas y caja) ---------- */
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** 'YYYY-MM' de una fecha ISO. */
export const periodOf = (iso: string) => iso.slice(0, 7);
export const currentPeriod = () => periodOf(todayISO());

export const shiftPeriod = (period: string, n: number) => {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const monthLabel = (period: string, withYear = true) => {
  const [y, m] = period.split('-').map(Number);
  return withYear ? `${MESES_LARGOS[m - 1]} ${y}` : MESES_LARGOS[m - 1];
};

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const copyText = (text: string) => navigator.clipboard.writeText(text);
