import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pickBackend, type Backend, type Session } from './backend';
import { COLLS, type Change, type Coll } from './backend/types';
import { computeStats, todayISO, type PlayerStats } from './lib';
import { createSeed } from './seed';
import type { Booking, Club, Court, Match, OpenMatch, Player, State } from './types';
import { useToast } from './ui';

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

/** Qué documentos cambiaron entre dos estados (el reducer conserva los objetos que no cambian). */
function diff(prev: State, next: State): Change[] {
  const out: Change[] = [];
  if (prev.club !== next.club) out.push({ coll: 'club', op: 'upsert', row: { ...next.club } });
  for (const c of COLLS) {
    const before = new Map((prev[c] as { id: string }[]).map((x) => [x.id, x]));
    const after = new Set<string>();
    for (const x of next[c] as { id: string }[]) {
      after.add(x.id);
      if (before.get(x.id) !== x) out.push({ coll: c, op: 'upsert', row: { ...(x as unknown as Record<string, unknown>), id: x.id } });
    }
    for (const id of before.keys()) if (!after.has(id)) out.push({ coll: c, op: 'delete', id });
  }
  return out;
}

export const DEFAULT_CLUB: Club = { name: 'Mi club', city: '', openHour: 8, closeHour: 23, peakFrom: 18, whatsapp: '' };

const EMPTY: State = {
  version: 1,
  club: DEFAULT_CLUB,
  courts: [],
  players: [],
  bookings: [],
  matches: [],
  openMatches: [],
  meId: '',
};

const GUEST: Player = { id: '__guest', name: 'Invitado', phone: '', baseRating: 1200, joinedAt: todayISO() };

interface Ctx {
  state: State;
  dispatch: (a: Action) => void;
  stats: Map<string, PlayerStats>;
  /** Tu perfil de jugador (en modo lectura, un invitado). */
  me: Player;
  player: (id: string) => Player | undefined;
  court: (id: string) => Court | undefined;
  mode: Backend['kind'];
  auth: Backend['auth'];
  session: Session | null;
  /** null mientras se sabe si hay sesión. */
  sessionLoaded: boolean;
  ready: boolean;
  notice: string | null;
  readOnly: boolean;
  /** Inició sesión pero todavía no creó su perfil de jugador. */
  needsProfile: boolean;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const backend = useMemo(() => pickBackend(), []);
  const toast = useToast();
  const [state, setState] = useState<State>(EMPTY);
  const ref = useRef(state);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  const apply = useCallback((fn: (s: State) => State) => {
    ref.current = fn(ref.current);
    setState(ref.current);
  }, []);

  useEffect(() => {
    let alive = true;
    void backend.auth.session().then((s) => {
      if (!alive) return;
      setSession(s);
      setSessionLoaded(true);
    });
    const off = backend.auth.onChange((s) => {
      setSession(s);
      setSessionLoaded(true);
    });
    return () => {
      alive = false;
      off();
    };
  }, [backend]);

  // Con login por email, los datos se leen recién cuando hay sesión.
  const startKey = backend.auth.kind === 'password' ? (session?.userId ?? null) : sessionLoaded ? 'on' : null;

  useEffect(() => {
    if (!startKey) {
      apply(() => EMPTY);
      setReady(false);
      return;
    }
    const stop = backend.start({
      replace(coll, rows) {
        apply((s) =>
          coll === 'club'
            ? { ...s, club: rows[0] ? ({ ...DEFAULT_CLUB, ...rows[0] } as Club) : DEFAULT_CLUB }
            : { ...s, [coll]: rows },
        );
      },
      upsert(coll, row) {
        apply((s) => {
          if (coll === 'club') return { ...s, club: { ...DEFAULT_CLUB, ...row } as Club };
          const list = s[coll as Coll] as { id: string }[];
          const id = row.id as string;
          const exists = list.some((x) => x.id === id);
          return { ...s, [coll]: exists ? list.map((x) => (x.id === id ? row : x)) : [...list, row] };
        });
      },
      remove(coll, id) {
        apply((s) => ({ ...s, [coll]: (s[coll] as { id: string }[]).filter((x) => x.id !== id) }));
      },
      ready: () => setReady(true),
      notice: setNotice,
      setMe: (id) => apply((s) => ({ ...s, meId: id })),
    });
    return stop;
  }, [backend, startKey, apply]);

  const readOnly = backend.kind !== 'local' && !session?.canWrite;

  const dispatch = useCallback(
    (a: Action) => {
      if (readOnly) {
        toast(backend.kind === 'artifact' ? 'Pedile al dueño del club acceso para poder reservar y editar.' : 'Iniciá sesión para hacer cambios.', 'warn');
        return;
      }
      const prev = ref.current;
      const next = reducer(prev, a);
      if (next === prev) return;
      apply(() => next);
      const changes = diff(prev, next);
      if (!changes.length && backend.kind !== 'local') return;
      backend.write(changes, next).catch((err: Error) => {
        toast(`No se pudo guardar: ${err.message}`, 'warn');
        backend.reload?.();
      });
    },
    [backend, readOnly, apply, toast],
  );

  const value = useMemo<Ctx>(() => {
    const pMap = new Map(state.players.map((p) => [p.id, p]));
    const cMap = new Map(state.courts.map((c) => [c.id, c]));
    const mine =
      backend.kind === 'local'
        ? (pMap.get(state.meId) ?? state.players[0])
        : session?.userId
          ? state.players.find((p) => p.userId === session.userId)
          : undefined;
    return {
      state,
      dispatch,
      stats: computeStats(state.players, state.matches),
      me: mine ?? GUEST,
      player: (id) => pMap.get(id),
      court: (id) => cMap.get(id),
      mode: backend.kind,
      auth: backend.auth,
      session,
      sessionLoaded,
      ready,
      notice,
      readOnly,
      needsProfile: backend.kind !== 'local' && ready && !!session?.userId && !!session.canWrite && !mine,
    };
  }, [state, dispatch, backend, session, sessionLoaded, ready, notice, readOnly]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error('useStore fuera de StoreProvider');
  return ctx;
}
