export type Surface = 'Polvo de ladrillo' | 'Cemento' | 'Sintético';

export interface Club {
  name: string;
  city: string;
  openHour: number; // primer turno
  closeHour: number; // hora de cierre (último turno empieza closeHour - 1)
  peakFrom: number; // desde qué hora rige la tarifa pico
  whatsapp: string;
  /** Código para invitar socios (solo en la versión con cuentas). */
  inviteCode?: string;
  /** Cuota social mensual; 0 = el club no cobra cuota. */
  feeAmount: number;
}

export interface Court {
  id: string;
  name: string;
  surface: Surface;
  indoor: boolean;
  price: number;
  peakPrice: number;
}

export interface Player {
  id: string;
  name: string;
  phone: string;
  baseRating: number;
  joinedAt: string;
  /** Cuenta que inició sesión y es dueña de este perfil. */
  userId?: string;
  /** Socio que paga cuota (false = jugador externo que solo alquila). */
  isMember: boolean;
}

export type BookingKind = 'turno' | 'clase' | 'bloqueo';

export interface Booking {
  id: string;
  courtId: string;
  date: string; // YYYY-MM-DD
  hour: number;
  /** Vacío en una cancha bloqueada. */
  playerId: string;
  kind: BookingKind;
  note: string;
  paid: boolean;
  price: number;
  seriesId?: string;
  createdAt: number;
}

export interface Match {
  id: string;
  date: string;
  winnerId: string;
  loserId: string;
  score: string;
  createdAt: number;
}

export type MatchFormat = 'single' | 'dobles';

export interface OpenMatch {
  id: string;
  authorId: string;
  date: string;
  hour: number;
  format: MatchFormat;
  minRating: number;
  maxRating: number;
  note: string;
  joined: string[]; // incluye al autor
  bookingId?: string;
  createdAt: number;
}

export interface Fee {
  id: string;
  playerId: string;
  period: string; // YYYY-MM
  amount: number;
  method: string;
  paidAt: string;
  createdAt: number;
}

export type CashKind = 'ingreso' | 'egreso';

export interface CashMove {
  id: string;
  date: string;
  kind: CashKind;
  category: string;
  amount: number;
  note: string;
  createdAt: number;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  authorId?: string;
  createdAt: number;
}

export type TournamentStatus = 'inscripcion' | 'en_curso' | 'terminado';

export interface BracketMatch {
  id: string;
  round: number; // 1 = primera ronda
  slot: number;
  a?: string; // playerId
  b?: string;
  winner?: string;
  score?: string;
}

export interface Tournament {
  id: string;
  name: string;
  category: string;
  startDate: string;
  entryFee: number;
  status: TournamentStatus;
  players: string[];
  paid: string[];
  bracket: BracketMatch[];
  createdAt: number;
}

export interface State {
  version: 1;
  club: Club;
  courts: Court[];
  players: Player[];
  bookings: Booking[];
  matches: Match[];
  openMatches: OpenMatch[];
  fees: Fee[];
  cash: CashMove[];
  notices: Notice[];
  tournaments: Tournament[];
  meId: string;
}
