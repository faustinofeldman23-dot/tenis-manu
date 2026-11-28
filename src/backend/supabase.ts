import { createClient, type RealtimeChannel, type Session as SbSession } from '@supabase/supabase-js';
import { addDays, todayISO } from '../lib';
import { COLLS, type Backend, type Coll, type MyClub, type Session, type Sink } from './types';

const TABLE: Record<Coll, string> = {
  courts: 'courts',
  players: 'players',
  bookings: 'bookings',
  matches: 'matches',
  openMatches: 'open_matches',
  fees: 'fees',
  cash: 'cash',
  notices: 'notices',
  tournaments: 'tournaments',
};
const COLL_OF: Record<string, Coll> = Object.fromEntries(Object.entries(TABLE).map(([k, v]) => [v, k as Coll]));

/** Campos opcionales que hay que mandar como null para poder borrarlos. */
const NULLABLE: Partial<Record<Coll, string[]>> = {
  players: ['userId'],
  bookings: ['seriesId'],
  openMatches: ['bookingId'],
  notices: ['authorId'],
};
/** Columnas del club que la app puede modificar. */
const CLUB_FIELDS = ['name', 'city', 'openHour', 'closeHour', 'peakFrom', 'whatsapp', 'feeAmount'];
/** Columnas que existen solo en la base. */
const HIDDEN = new Set(['club_id', 'created_by', 'id']);

const snake = (k: string) => k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function toRow(coll: Coll, obj: Record<string, unknown>, clubId: string) {
  const out: Record<string, unknown> = { club_id: clubId };
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[snake(k)] = v;
  for (const k of NULLABLE[coll] ?? []) if (obj[k] === undefined) out[snake(k)] = null;
  if (coll === 'bookings' && !obj.playerId) out.player_id = null;
  return out;
}

function fromRow(row: Record<string, unknown>, keepId = true) {
  const out: Record<string, unknown> = {};
  if ('player_id' in row && 'court_id' in row && row.player_id === null) out.playerId = '';
  for (const [k, v] of Object.entries(row)) {
    if (v === null) continue;
    if (HIDDEN.has(k) && !(k === 'id' && keepId)) continue;
    out[camel(k)] = v;
  }
  return out;
}

const friendly = (msg: string) => {
  if (msg.includes('Invalid login credentials')) return 'El email o la contraseña no coinciden.';
  if (msg.includes('Email not confirmed')) return 'Todavía no confirmaste tu email. Revisá tu casilla (y el correo no deseado).';
  if (msg.includes('already registered')) return 'Ese email ya tiene cuenta. Iniciá sesión.';
  if (msg.includes('rate limit')) return 'Hubo muchos intentos seguidos. Esperá un rato y probá de nuevo.';
  if (msg.includes('Failed to fetch')) return 'No hay conexión. Revisá internet y probá de nuevo.';
  return msg;
};

export function supabaseBackend(url: string, key: string): Backend {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });
  let sink: Sink | null = null;
  let clubId: string | null = null;

  const toSession = (s: SbSession | null): Session => ({
    userId: s?.user.id ?? null,
    email: s?.user.email,
    canWrite: !!s,
  });

  const fetchAll = async () => {
    if (!sink || !clubId) return;
    const id = clubId;
    // Turnos: alcanza con los últimos 90 días y todos los futuros.
    const since = addDays(todayISO(), -90);
    const [club, ...rest] = await Promise.all([
      sb.from('clubs').select('*').eq('id', id).maybeSingle(),
      sb.from('courts').select('*').eq('club_id', id).order('created_at'),
      sb.from('players').select('*').eq('club_id', id),
      sb.from('bookings').select('*').eq('club_id', id).gte('date', since),
      sb.from('matches').select('*').eq('club_id', id),
      sb.from('open_matches').select('*').eq('club_id', id).gte('date', addDays(todayISO(), -1)),
      sb.from('fees').select('*').eq('club_id', id).gte('period', addDays(todayISO(), -400).slice(0, 7)),
      sb.from('cash').select('*').eq('club_id', id).gte('date', addDays(todayISO(), -400)),
      sb.from('notices').select('*').eq('club_id', id).order('created_at', { ascending: false }).limit(50),
      sb.from('tournaments').select('*').eq('club_id', id).order('start_date', { ascending: false }).limit(100),
    ]);
    if (id !== clubId || !sink) return;
    const failed = [club, ...rest].find((q) => q.error);
    if (failed?.error) {
      sink.notice(`No se pudieron leer los datos: ${friendly(failed.error.message)}`);
      sink.ready();
      return;
    }
    sink.replace('club', club.data ? [fromRow(club.data as Record<string, unknown>, false)] : []);
    COLLS.forEach((c, i) => sink!.replace(c, ((rest[i].data ?? []) as Record<string, unknown>[]).map((r) => fromRow(r))));
    sink.notice(null);
    sink.ready();
  };

  return {
    kind: 'supabase',
    start(s) {
      sink = s;
      const id = clubId;
      if (!id) return () => {};
      let first = true;
      const channel: RealtimeChannel = sb.channel(`club-${id}`);
      channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'clubs', filter: `id=eq.${id}` }, (p) =>
        sink?.upsert('club', fromRow(p.new as Record<string, unknown>, false)),
      );
      for (const coll of COLLS) {
        const table = TABLE[coll];
        const onRow = (p: { new: Record<string, unknown> }) => sink?.upsert(coll, fromRow(p.new));
        channel
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `club_id=eq.${id}` }, onRow)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `club_id=eq.${id}` }, onRow)
          // Los borrados no se pueden filtrar: llega solo el id y lo sacamos si lo tenemos.
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, (p) => {
            const rid = (p.old as { id?: string }).id;
            if (rid) sink?.remove(COLL_OF[table], rid);
          });
      }
      channel.subscribe((status) => {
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
      const id = clubId;
      if (!id) throw new Error('No hay un club elegido.');
      const club = changes.find((c) => c.coll === 'club');
      if (club && club.op === 'upsert') {
        const patch: Record<string, unknown> = {};
        for (const k of CLUB_FIELDS) if (club.row[k] !== undefined) patch[snake(k)] = club.row[k];
        const { error } = await sb.from('clubs').update(patch).eq('id', id);
        if (error) throw new Error(friendly(error.message));
      }
      // Primero altas/cambios (en orden de dependencias) y después bajas (al revés).
      for (const coll of COLLS) {
        const rows = changes
          .filter((c) => c.coll === coll && c.op === 'upsert')
          .map((c) => toRow(coll, (c as { row: Record<string, unknown> }).row, id));
        if (!rows.length) continue;
        const { error } = await sb.from(TABLE[coll]).upsert(rows);
        if (error) throw new Error(error.code === '23505' ? 'Ese turno lo acaba de reservar otra persona.' : friendly(error.message));
      }
      for (const coll of [...COLLS].reverse()) {
        const ids = changes.filter((c) => c.coll === coll && c.op === 'delete').map((c) => (c as { id: string }).id);
        if (!ids.length) continue;
        const { error } = await sb.from(TABLE[coll]).delete().in('id', ids);
        if (error) throw new Error(friendly(error.message));
      }
    },
    reload: () => void fetchAll(),
    clubs: {
      async mine() {
        const { data: u } = await sb.auth.getUser();
        if (!u.user) return [];
        const { data, error } = await sb
          .from('club_members')
          .select('role, clubs(id, name, city)')
          .eq('user_id', u.user.id);
        if (error) throw new Error(friendly(error.message));
        type R = { role: 'admin' | 'socio'; clubs: { id: string; name: string; city: string } | null };
        return ((data ?? []) as unknown as R[])
          .filter((r) => r.clubs)
          .map((r): MyClub => ({ id: r.clubs!.id, name: r.clubs!.name, city: r.clubs!.city, role: r.role }))
          .sort((a, b) => a.name.localeCompare(b.name));
      },
      async create(name, city) {
        const { data, error } = await sb.rpc('create_club', { p_name: name, p_city: city });
        if (error) throw new Error(friendly(error.message));
        return data as string;
      },
      async join(code) {
        const { data, error } = await sb.rpc('join_club', { p_code: code });
        if (error) throw new Error(friendly(error.message));
        return data as string;
      },
      async preview(code) {
        const { data } = await sb.rpc('club_preview', { p_code: code });
        const row = (data as { name: string; city: string }[] | null)?.[0];
        return row ?? null;
      },
      select(id) {
        clubId = id;
      },
      async members() {
        const { data, error } = await sb.from('club_members').select('user_id, role').eq('club_id', clubId ?? '');
        if (error) throw new Error(friendly(error.message));
        return (data ?? []).map((r) => ({ userId: r.user_id as string, role: r.role as 'admin' | 'socio' }));
      },
      async setRole(userId, role) {
        const { error } = await sb.from('club_members').update({ role }).eq('club_id', clubId ?? '').eq('user_id', userId);
        if (error) throw new Error(friendly(error.message));
      },
      async joinTournament(tid, leave) {
        const { error } = await sb.rpc('join_tournament', { p_id: tid, p_leave: leave });
        if (error) throw new Error(friendly(error.message));
      },
      async leave(id) {
        const { data: u } = await sb.auth.getUser();
        const { error } = await sb.from('club_members').delete().eq('club_id', id).eq('user_id', u.user?.id ?? '');
        if (error) throw new Error(friendly(error.message));
      },
    },
    auth: {
      kind: 'password',
      session: async () => toSession((await sb.auth.getSession()).data.session),
      onChange(cb) {
        const { data } = sb.auth.onAuthStateChange((_e, s) => cb(toSession(s)));
        return () => data.subscription.unsubscribe();
      },
      async signIn(email, password) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error(friendly(error.message));
      },
      async signUp(email, password) {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw new Error(friendly(error.message));
        // Supabase no avisa si el email ya existía (por seguridad): en ese caso no trae identidades.
        if (data.user && !data.user.identities?.length) throw new Error('Ese email ya tiene cuenta. Iniciá sesión.');
        return { needsConfirm: !data.session };
      },
      async signOut() {
        await sb.auth.signOut();
      },
    },
  };
}
