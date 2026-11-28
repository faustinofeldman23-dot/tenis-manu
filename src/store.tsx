import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { computeStats, type PlayerStats } from './lib';
import { createSeed } from './seed';
import type { Booking, Club, Court, Match, OpenMatch, Player, State } from './types';

const KEY = 'saque-club-v1';

export type Action =
  | { type: 'book'; bookings: Booking[] }
  | { type: 'cancelBooking'; id: string }
  | { type: 'cancelSeries'; seriesId: string; fromDate: string }
  | { type: 'setPaid'; id: string; paid: boolean }
  | { type: 'addMatch'; match: Match }
  | { type: 'deleteMatch'; id: string }
  | { type: 'addPlayer'; player: Player }
  | { type: 'updatePlayer'; player: Player }
  | { type: 'addOpenMatch'; openMatch: OpenMatch }
  | { type: 'joinOpenMatch'; id: string; playerId: string }
  | { type: 'leaveOpenMatch'; id: string; playerId: string }
  | { type: 'deleteOpenMatch'; id: string }
  | { type: 'linkOpenMatch'; id: string; bookingId: string }
  | { type: 'setMe'; id: string }
  | { type: 'updateClub'; club: Partial<Club> }
  | { type: 'upsertCourt'; court: Court }
  | { type: 'removeCourt'; id: string }
  | { type: 'reset' };

const slotKey = (b: Pick<Booking, 'courtId' | 'date' | 'hour'>) => `${b.courtId}|${b.date}|${b.hour}`;

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'book': {
      const taken = new Set(s.bookings.map(slotKey));
      const fresh = a.bookings.filter((b) => !taken.has(slotKey(b)));
      return { ...s, bookings: [...s.bookings, ...fresh] };
    }
    case 'cancelBooking':
      return {
        ...s,
        bookings: s.bookings.filter((b) => b.id !== a.id),
        openMatches: s.openMatches.map((o) => (o.bookingId === a.id ? { ...o, bookingId: undefined } : o)),
      };
    case 'cancelSeries':
      return {
        ...s,
        bookings: s.bookings.filter((b) => !(b.seriesId === a.seriesId && b.date >= a.fromDate)),
      };
    case 'setPaid':
      return { ...s, bookings: s.bookings.map((b) => (b.id === a.id ? { ...b, paid: a.paid } : b)) };
    case 'addMatch':
      return { ...s, matches: [...s.matches, a.match] };
    case 'deleteMatch':
      return { ...s, matches: s.matches.filter((m) => m.id !== a.id) };
    case 'addPlayer':
      return { ...s, players: [...s.players, a.player] };
    case 'updatePlayer':
      return { ...s, players: s.players.map((p) => (p.id === a.player.id ? a.player : p)) };
    case 'addOpenMatch':
      return { ...s, openMatches: [a.openMatch, ...s.openMatches] };
    case 'joinOpenMatch':
      return {
        ...s,
        openMatches: s.openMatches.map((o) =>
          o.id === a.id && !o.joined.includes(a.playerId) ? { ...o, joined: [...o.joined, a.playerId] } : o,
        ),
      };
    case 'leaveOpenMatch':
      return {
        ...s,
        openMatches: s.openMatches.map((o) =>
          o.id === a.id ? { ...o, joined: o.joined.filter((p) => p !== a.playerId) } : o,
        ),
      };
    case 'deleteOpenMatch':
      return { ...s, openMatches: s.openMatches.filter((o) => o.id !== a.id) };
    case 'linkOpenMatch':
      return {
        ...s,
        openMatches: s.openMatches.map((o) => (o.id === a.id ? { ...o, bookingId: a.bookingId } : o)),
      };
    case 'setMe':
      return { ...s, meId: a.id };
    case 'updateClub':
      return { ...s, club: { ...s.club, ...a.club } };
    case 'upsertCourt': {
      const exists = s.courts.some((c) => c.id === a.court.id);
      return {
        ...s,
        courts: exists ? s.courts.map((c) => (c.id === a.court.id ? a.court : c)) : [...s.courts, a.court],
      };
    }
    case 'removeCourt':
      return {
        ...s,
        courts: s.courts.filter((c) => c.id !== a.id),
        bookings: s.bookings.filter((b) => b.courtId !== a.id),
      };
    case 'reset':
      return createSeed();
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (parsed.version === 1) return parsed;
    }
  } catch {
    /* almacenamiento no disponible: arrancamos con la demo */
  }
  return createSeed();
}

interface Ctx {
  state: State;
  dispatch: (a: Action) => void;
  stats: Map<string, PlayerStats>;
  me: Player;
  player: (id: string) => Player | undefined;
  court: (id: string) => Court | undefined;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignorado */
    }
  }, [state]);

  const value = useMemo<Ctx>(() => {
    const pMap = new Map(state.players.map((p) => [p.id, p]));
    const cMap = new Map(state.courts.map((c) => [c.id, c]));
    return {
      state,
      dispatch,
      stats: computeStats(state.players, state.matches),
      me: pMap.get(state.meId) ?? state.players[0],
      player: (id) => pMap.get(id),
      court: (id) => cMap.get(id),
    };
  }, [state]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error('useStore fuera de StoreProvider');
  return ctx;
}
