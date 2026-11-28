import { createClient, type Session as SbSession } from '@supabase/supabase-js';
import { addDays, todayISO } from '../lib';
import { COLLS, type Backend, type Coll, type Session } from './types';

const TABLE: Record<Coll | 'club', string> = {
  club: 'club',
  courts: 'courts',
  players: 'players',
  bookings: 'bookings',
  matches: 'matches',
  openMatches: 'open_matches',
};
const COLL_OF: Record<string, Coll | 'club'> = Object.fromEntries(Object.entries(TABLE).map(([k, v]) => [v, k as Coll | 'club']));

/** Campos opcionales que hay que mandar como null para poder borrarlos. */
const NULLABLE: Partial<Record<Coll, string[]>> = {
  players: ['userId'],
  bookings: ['seriesId'],
  openMatches: ['bookingId'],
};
/** Columnas que existen solo en la base y no en la app. */
const DB_ONLY = new Set(['created_at']);

const snake = (k: string) => k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function toRow(coll: Coll | 'club', obj: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[snake(k)] = v;
  for (const k of (coll !== 'club' && NULLABLE[coll]) || []) if (obj[k] === undefined) out[snake(k)] = null;
  if (coll === 'club') out.id = 1;
  return out;
}

function fromRow(coll: Coll | 'club', row: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null) continue;
    if (DB_ONLY.has(k) && coll === 'courts') continue;
    out[camel(k)] = v;
  }
  if (coll === 'club') delete out.id;
  return out;
}

export function supabaseBackend(url: string, key: string): Backend {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });
  let sink: Parameters<Backend['start']>[0] | null = null;

  const toSession = (s: SbSession | null): Session => ({
    userId: s?.user.id ?? null,
    email: s?.user.email,
    canWrite: !!s,
  });

  const fetchAll = async () => {
    if (!sink) return;
    // Turnos: alcanza con los últimos 90 días y todos los futuros.
    const since = addDays(todayISO(), -90);
    const queries = await Promise.all([
      sb.from('club').select('*').limit(1),
      sb.from('courts').select('*').order('created_at'),
      sb.from('players').select('*'),
      sb.from('bookings').select('*').gte('date', since),
      sb.from('matches').select('*'),
      sb.from('open_matches').select('*').gte('date', addDays(todayISO(), -1)),
    ]);
    const failed = queries.find((q) => q.error);
    if (failed?.error) {
      sink.notice(`No se pudieron leer los datos: ${failed.error.message}`);
      return;
    }
    const [club, ...rest] = queries;
    sink.replace('club', (club.data ?? []).map((r) => fromRow('club', r)));
    COLLS.forEach((c, i) => sink!.replace(c, (rest[i].data ?? []).map((r) => fromRow(c, r))));
    sink.notice(null);
    sink.ready();
  };

  return {
    kind: 'supabase',
    start(s) {
      sink = s;
      let first = true;
      const channel = sb
        .channel('club-cambios')
        .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => {
          const coll = COLL_OF[payload.table];
          if (!coll || !sink) return;
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id?: string }).id;
            if (id && coll !== 'club') sink.remove(coll, id);
          } else {
            sink.upsert(coll, fromRow(coll, payload.new as Record<string, unknown>));
          }
        })
        .subscribe((status) => {
          // Al reconectar volvemos a leer todo para no perder cambios.
          if (status === 'SUBSCRIBED' && !first) void fetchAll();
          first = false;
        });
      void fetchAll();
      return () => {
        sink = null;
        void sb.removeChannel(channel);
      };
    },
    async write(changes) {
      // Primero altas/cambios (en orden de dependencias) y después bajas (al revés).
      const order: (Coll | 'club')[] = ['club', ...COLLS];
      for (const coll of order) {
        const rows = changes.filter((c) => c.coll === coll && c.op === 'upsert').map((c) => toRow(coll, (c as { row: Record<string, unknown> }).row));
        if (!rows.length) continue;
        const { error } = await sb.from(TABLE[coll]).upsert(rows);
        if (error) throw new Error(error.code === '23505' ? 'Ese turno lo acaba de reservar otra persona.' : error.message);
      }
      for (const coll of [...COLLS].reverse()) {
        const ids = changes.filter((c) => c.coll === coll && c.op === 'delete').map((c) => (c as { id: string }).id);
        if (!ids.length) continue;
        const { error } = await sb.from(TABLE[coll]).delete().in('id', ids);
        if (error) throw new Error(error.message);
      }
    },
    reload: () => void fetchAll(),
    auth: {
      kind: 'password',
      session: async () => toSession((await sb.auth.getSession()).data.session),
      onChange(cb) {
        const { data } = sb.auth.onAuthStateChange((_e, s) => cb(toSession(s)));
        return () => data.subscription.unsubscribe();
      },
      async signIn(email, password) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message === 'Invalid login credentials' ? 'El email o la contraseña no coinciden.' : error.message === 'Email not confirmed' ? 'Todavía no confirmaste tu email. Revisá tu casilla.' : error.message);
      },
      async signUp(email, password) {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
        if (error) throw new Error(error.message.includes('already registered') ? 'Ese email ya tiene cuenta. Iniciá sesión.' : error.message);
        return { needsConfirm: !data.session };
      },
      async signOut() {
        await sb.auth.signOut();
      },
    },
  };
}
