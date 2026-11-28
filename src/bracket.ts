import type { BracketMatch } from './types';

const shuffle = <T,>(arr: T[]) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Cantidad de rondas de un cuadro. */
export const roundsOf = (bracket: BracketMatch[]) => Math.max(0, ...bracket.map((m) => m.round));

export const roundName = (round: number, total: number) => {
  const left = total - round;
  if (left === 0) return 'Final';
  if (left === 1) return 'Semifinal';
  if (left === 2) return 'Cuartos de final';
  if (left === 3) return 'Octavos de final';
  return `Ronda ${round}`;
};

/** Arma un cuadro de eliminación directa con sorteo; los libres (byes) pasan solos. */
export function buildBracket(players: string[]): BracketMatch[] {
  const list = shuffle(players);
  let size = 2;
  while (size < list.length) size *= 2;
  const rounds = Math.log2(size);
  const half = size / 2;
  const out: BracketMatch[] = [];
  for (let r = 1; r <= rounds; r++) {
    const count = size / 2 ** r;
    for (let s = 0; s < count; s++) out.push({ id: `r${r}s${s}`, round: r, slot: s });
  }
  // Primera ronda: los primeros "half" jugadores son cabeza de cada llave; el resto completa, y los que faltan son libres.
  for (let s = 0; s < half; s++) {
    const m = out.find((x) => x.round === 1 && x.slot === s)!;
    m.a = list[s];
    m.b = list[half + s];
  }
  return propagate(out);
}

/** Pasa los ganadores a la ronda siguiente (y resuelve los libres). */
export function propagate(bracket: BracketMatch[]): BracketMatch[] {
  const rounds = roundsOf(bracket);
  const byId = new Map(bracket.map((m) => [`${m.round}-${m.slot}`, { ...m }]));
  for (let r = 1; r <= rounds; r++) {
    for (const m of [...byId.values()].filter((x) => x.round === r)) {
      if (r > 1) {
        const fa = byId.get(`${r - 1}-${m.slot * 2}`);
        const fb = byId.get(`${r - 1}-${m.slot * 2 + 1}`);
        const a = fa?.winner;
        const b = fb?.winner;
        if (a !== m.a || b !== m.b) {
          m.a = a;
          m.b = b;
          if (m.winner && m.winner !== a && m.winner !== b) {
            m.winner = undefined;
            m.score = undefined;
          }
        }
      }
      // Libre: si en primera ronda falta un rival, pasa directo.
      if (r === 1 && m.a && !m.b) m.winner = m.a;
      if (r === 1 && m.b && !m.a) m.winner = m.b;
    }
  }
  return [...byId.values()].sort((x, y) => x.round - y.round || x.slot - y.slot);
}

export const championOf = (bracket: BracketMatch[]) => {
  const rounds = roundsOf(bracket);
  return bracket.find((m) => m.round === rounds)?.winner;
};

/** Partido jugable: tiene los dos rivales (no es un libre). */
export const isPlayable = (m: BracketMatch) => !!m.a && !!m.b;
