import type { State } from '../types';

/** Colecciones que se sincronizan con la base de datos. */
export const COLLS = ['courts', 'players', 'bookings', 'matches', 'openMatches', 'fees', 'cash', 'notices', 'tournaments'] as const;
export type Coll = (typeof COLLS)[number];

export type Row = { id: string } & Record<string, unknown>;

export type Change =
  | { coll: Coll; op: 'upsert'; row: Row }
  | { coll: Coll; op: 'delete'; id: string }
  | { coll: 'club'; op: 'upsert'; row: Record<string, unknown> };

/** Lo que el backend le avisa al store. */
export interface Sink {
  replace(coll: Coll | 'club', rows: Record<string, unknown>[]): void;
  upsert(coll: Coll | 'club', row: Record<string, unknown>): void;
  remove(coll: Coll, id: string): void;
  ready(): void;
  notice(msg: string | null): void;
  /** Solo en la demo local: con qué jugador se estaba usando la app. */
  setMe(id: string): void;
}

export interface Session {
  userId: string | null;
  email?: string;
  canWrite: boolean;
}

export interface Backend {
  kind: 'local' | 'supabase' | 'artifact';
  /** Empieza a escuchar los datos; devuelve la función para cortar. */
  start(sink: Sink): () => void;
  write(changes: Change[], next: State): Promise<void>;
  /** Vuelve a leer todo desde la base (después de un error al guardar). */
  reload?(): void;
  /** Solo con cuentas: los clubes del usuario. */
  clubs?: ClubsApi;
  auth: {
    kind: 'none' | 'password' | 'claude';
    session(): Promise<Session>;
    onChange(cb: (s: Session) => void): () => void;
    signIn?(email: string, password: string): Promise<void>;
    signUp?(email: string, password: string): Promise<{ needsConfirm: boolean }>;
    signOut?(): Promise<void>;
  };
}

export interface MyClub {
  id: string;
  name: string;
  city: string;
  role: 'admin' | 'socio';
}

export interface ClubsApi {
  mine(): Promise<MyClub[]>;
  create(name: string, city: string): Promise<string>;
  join(code: string): Promise<string>;
  preview(code: string): Promise<{ name: string; city: string } | null>;
  /** Elige con qué club trabaja start()/write(). */
  select(id: string): void;
  leave(id: string): Promise<void>;
  /** Cuentas del club y su rol. */
  members(): Promise<{ userId: string; role: 'admin' | 'socio' }[]>;
  setRole(userId: string, role: 'admin' | 'socio'): Promise<void>;
  /** Un socio se inscribe o se baja de un torneo. */
  joinTournament(id: string, leave: boolean): Promise<void>;
}
