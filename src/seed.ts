import { addDays, expected, slotPrice, todayISO, uid } from './lib';
import type { Booking, Club, Court, Match, OpenMatch, Player, State } from './types';

/** Generador pseudoaleatorio con semilla para que la demo sea estable. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const NAMES: [string, number][] = [
  ['Manu Ferreyra', 1290],
  ['Sofía Giménez', 1460],
  ['Tomás Aguirre', 1380],
  ['Valentina Paz', 1210],
  ['Joaquín Romero', 1530],
  ['Lucía Benítez', 1150],
  ['Martín Sosa', 1320],
  ['Camila Ortiz', 1260],
  ['Nicolás Herrera', 1100],
  ['Agustina Ríos', 1400],
  ['Facundo Medina', 1180],
  ['Julieta Castro', 1050],
  ['Santiago Luna', 1340],
  ['Florencia Vega', 1230],
];

export function createSeed(): State {
  const rand = rng(20261128);
  const today = todayISO();

  const club: Club = {
    name: 'Club Manu Tenis',
    city: 'Buenos Aires',
    openHour: 8,
    closeHour: 23,
    peakFrom: 18,
    whatsapp: '',
  };

  const courts: Court[] = [
    { id: 'c1', name: 'Cancha 1', surface: 'Polvo de ladrillo', indoor: false, price: 26000, peakPrice: 34000 },
    { id: 'c2', name: 'Cancha 2', surface: 'Polvo de ladrillo', indoor: false, price: 26000, peakPrice: 34000 },
    { id: 'c3', name: 'Cancha 3', surface: 'Cemento', indoor: false, price: 22000, peakPrice: 30000 },
    { id: 'c4', name: 'Cubierta', surface: 'Sintético', indoor: true, price: 32000, peakPrice: 42000 },
  ];

  const players: Player[] = NAMES.map(([name, baseRating], i) => ({
    id: `p${i + 1}`,
    name,
    phone: '',
    baseRating,
    joinedAt: addDays(today, -120),
  }));

  // Partidos de los últimos 75 días: gana el de más nivel "real" con más probabilidad.
  const matches: Match[] = [];
  for (let i = 0; i < 70; i++) {
    const a = players[Math.floor(rand() * players.length)];
    let b = players[Math.floor(rand() * players.length)];
    while (b.id === a.id) b = players[Math.floor(rand() * players.length)];
    const aWins = rand() < expected(a.baseRating, b.baseRating);
    const tight = rand() < 0.4;
    const score = tight
      ? `${rand() < 0.5 ? '7-5' : '7-6'} ${rand() < 0.5 ? '4-6' : '3-6'} ${rand() < 0.5 ? '6-4' : '10-8'}`
      : `6-${Math.floor(rand() * 5)} 6-${Math.floor(rand() * 5)}`;
    matches.push({
      id: uid(),
      date: addDays(today, -Math.floor(rand() * 75) - 1),
      winnerId: aWins ? a.id : b.id,
      loserId: aWins ? b.id : a.id,
      score,
      createdAt: i,
    });
  }

  // Reservas: 28 días para atrás y 6 para adelante, con más demanda a la tarde/noche.
  const bookings: Booking[] = [];
  const notes = ['', '', '', 'Single', 'Dobles', 'Clase con profe', 'Peloteo'];
  for (let d = -28; d <= 6; d++) {
    const date = addDays(today, d);
    const futureFactor = d > 0 ? 0.65 - d * 0.07 : 1;
    for (const court of courts) {
      for (let h = club.openHour; h < club.closeHour; h++) {
        const base = h >= 18 ? 0.78 : h >= 8 && h <= 10 ? 0.45 : h >= 12 && h <= 14 ? 0.3 : 0.2;
        const indoorBoost = court.indoor ? 0.08 : 0;
        if (rand() < (base + indoorBoost) * futureFactor) {
          const player = players[Math.floor(rand() * players.length)];
          bookings.push({
            id: uid(),
            courtId: court.id,
            date,
            hour: h,
            playerId: player.id,
            note: notes[Math.floor(rand() * notes.length)],
            paid: d < -2 ? rand() < 0.94 : d <= 0 ? rand() < 0.6 : rand() < 0.25,
            price: slotPrice(court, h, club),
            createdAt: Date.now(),
          });
        }
      }
    }
  }

  // Turno fijo semanal de Manu (el usuario de la demo), martes 19 h en la Cancha 1.
  const seriesId = uid();
  for (let w = -3; w <= 4; w++) {
    let date = addDays(today, w * 7);
    while (new Date(date + 'T12:00').getDay() !== 2) date = addDays(date, 1);
    const i = bookings.findIndex((b) => b.courtId === 'c1' && b.date === date && b.hour === 19);
    if (i >= 0) bookings.splice(i, 1);
    bookings.push({
      id: uid(),
      courtId: 'c1',
      date,
      hour: 19,
      playerId: 'p1',
      note: 'Turno fijo',
      paid: date < today,
      price: 34000,
      seriesId,
      createdAt: Date.now(),
    });
  }

  const openMatches: OpenMatch[] = [
    {
      id: uid(),
      authorId: 'p7',
      date: addDays(today, 1),
      hour: 19,
      format: 'single',
      minRating: 1200,
      maxRating: 1450,
      note: 'Busco single tranqui, juego desde fondo. Pongo pelotas nuevas 🎾',
      joined: ['p7'],
      createdAt: Date.now() - 3600_000,
    },
    {
      id: uid(),
      authorId: 'p10',
      date: addDays(today, 2),
      hour: 20,
      format: 'dobles',
      minRating: 1250,
      maxRating: 1550,
      note: 'Nos falta una pareja para dobles mixto.',
      joined: ['p10', 'p3'],
      createdAt: Date.now() - 7200_000,
    },
    {
      id: uid(),
      authorId: 'p12',
      date: addDays(today, 3),
      hour: 9,
      format: 'single',
      minRating: 950,
      maxRating: 1250,
      note: 'Arrancando hace poco, ¿alguien para pelotear y jugar un set?',
      joined: ['p12'],
      createdAt: Date.now() - 600_000,
    },
  ];

  return { version: 1, club, courts, players, bookings, matches, openMatches, meId: 'p1' };
}
