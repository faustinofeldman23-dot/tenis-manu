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
}

export interface Booking {
  id: string;
  courtId: string;
  date: string; // YYYY-MM-DD
  hour: number;
  playerId: string;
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

export interface State {
  version: 1;
  club: Club;
  courts: Court[];
  players: Player[];
  bookings: Booking[];
  matches: Match[];
  openMatches: OpenMatch[];
  meId: string;
}
