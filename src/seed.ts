import { addDays, expected, slotPrice, todayISO, uid } from './lib';
import { buildBracket, propagate, roundsOf } from './bracket';
import type { Booking, CashMove, Club, Court, Fee, Match, Notice, OpenMatch, Player, State, Tournament } from './types';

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
    feeAmount: 15000,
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
    // Algunos son jugadores externos que solo alquilan cancha.
    isMember: i % 5 !== 4,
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
          const note = notes[Math.floor(rand() * notes.length)];
          bookings.push({
            id: uid(),
            courtId: court.id,
            date,
            hour: h,
            playerId: player.id,
            kind: note === 'Clase con profe' ? 'clase' : 'turno',
            note,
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
      kind: 'turno',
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

  // Mantenimiento de la Cancha 3 mañana a la mañana.
  const tomorrow = addDays(today, 1);
  for (let h = 8; h < 11; h++) {
    const i = bookings.findIndex((b) => b.courtId === 'c3' && b.date === tomorrow && b.hour === h);
    if (i >= 0) bookings.splice(i, 1);
    bookings.push({ id: uid(), courtId: 'c3', date: tomorrow, hour: h, playerId: '', kind: 'bloqueo', note: 'Mantenimiento', paid: true, price: 0, createdAt: Date.now() });
  }

  // Cuotas: los dos meses anteriores casi todos pagaron; este mes, poco más de la mitad.
  const fees: Fee[] = [];
  const period = (offset: number) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  for (const [offset, rate] of [[-2, 0.95], [-1, 0.85], [0, 0.55]] as const) {
    for (const p of players.filter((x) => x.isMember)) {
      if (rand() < rate) {
        fees.push({
          id: uid(),
          playerId: p.id,
          period: period(offset),
          amount: club.feeAmount,
          method: rand() < 0.6 ? 'Transferencia' : 'Efectivo',
          paidAt: offset === 0 ? addDays(today, -Math.floor(rand() * 10)) : `${period(offset)}-${String(1 + Math.floor(rand() * 10)).padStart(2, '0')}`,
          createdAt: Date.now(),
        });
      }
    }
  }

  // Caja: gastos fijos del club.
  const cash: CashMove[] = [];
  const egresos: [string, number, string][] = [
    ['Sueldos', 2600000, 'Encargado, canchero y secretaría'],
    ['Servicios', 540000, 'Luz (iluminación nocturna)'],
    ['Servicios', 95000, 'Agua'],
    ['Mantenimiento', 780000, 'Polvo de ladrillo y rastrillado'],
    ['Alquiler', 1800000, 'Alquiler del predio'],
    ['Insumos', 96000, 'Pelotas para clases'],
  ];
  for (const offset of [-2, -1, 0]) {
    for (const [category, amount, note] of egresos) {
      if (offset === 0 && category === 'Mantenimiento') continue;
      cash.push({ id: uid(), date: `${period(offset)}-05`, kind: 'egreso', category, amount, note, createdAt: Date.now() });
    }
    cash.push({ id: uid(), date: `${period(offset)}-20`, kind: 'ingreso', category: 'Buffet', amount: 210000 + Math.floor(rand() * 90000), note: 'Ventas del buffet', createdAt: Date.now() });
  }

  const notices: Notice[] = [
    {
      id: uid(),
      title: 'Torneo de verano: inscripciones abiertas',
      body: 'Single y dobles, todas las categorías. Arranca el 12 de diciembre. Anotate en secretaría o por WhatsApp.',
      pinned: true,
      authorId: 'p1',
      createdAt: Date.now() - 86400000,
    },
    {
      id: uid(),
      title: 'Cancha 3 cerrada mañana a la mañana',
      body: 'Hacemos mantenimiento del polvo de ladrillo de 8 a 11 h.',
      pinned: false,
      authorId: 'p1',
      createdAt: Date.now() - 3600000,
    },
  ];

  // Torneos: uno terminado, uno en curso y uno con la inscripción abierta.
  const play = (ids: string[], upTo: number) => {
    let b = buildBracket(ids);
    for (let r = 1; r <= Math.min(upTo, roundsOf(b)); r++) {
      b = propagate(
        b.map((m) =>
          m.round === r && m.a && m.b && !m.winner
            ? { ...m, winner: rand() < 0.5 ? m.a : m.b, score: rand() < 0.5 ? '6-3 6-4' : '7-5 4-6 10-7' }
            : m,
        ),
      );
    }
    return b;
  };
  const ids = players.map((p) => p.id);
  const tournaments: Tournament[] = [
    {
      id: uid(),
      name: 'Torneo Apertura',
      category: 'Single libre',
      startDate: addDays(today, -40),
      entryFee: 12000,
      status: 'terminado',
      players: ids.slice(0, 8),
      paid: ids.slice(0, 8),
      bracket: play(ids.slice(0, 8), 3),
      createdAt: Date.now() - 50 * 86400000,
    },
    {
      id: uid(),
      name: 'Copa Primavera',
      category: 'Single · Tercera',
      startDate: addDays(today, -3),
      entryFee: 15000,
      status: 'en_curso',
      players: ids.slice(2, 12),
      paid: ids.slice(2, 10),
      bracket: play(ids.slice(2, 12), 1),
      createdAt: Date.now() - 10 * 86400000,
    },
    {
      id: uid(),
      name: 'Torneo de Verano',
      category: 'Single libre',
      startDate: addDays(today, 14),
      entryFee: 18000,
      status: 'inscripcion',
      players: ['p2', 'p3', 'p5', 'p7', 'p9'],
      paid: ['p2', 'p5'],
      bracket: [],
      createdAt: Date.now() - 86400000,
    },
  ];

  return { version: 1, club, courts, players, bookings, matches, openMatches, fees, cash, notices, tournaments, meId: 'p1' };
}
