import { useMemo, useState } from 'react';
import { addDays, dayNum, firstName, formatDay, formatHour, isPast, monthShort, todayISO, weekdayShort } from '../lib';
import { useStore } from '../store';
import type { Booking } from '../types';
import { Empty } from '../ui';
import { BlockModal, BookingDetailModal, NewBookingModal } from './booking';

export default function Turnos() {
  const { state, player, me, isAdmin } = useStore();
  const [blocking, setBlocking] = useState(false);
  const { club, courts, bookings } = state;
  const [date, setDate] = useState(todayISO());
  const [onlyFree, setOnlyFree] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [newSlot, setNewSlot] = useState<{ courtId: string; hour: number } | null>(null);
  const [detail, setDetail] = useState<Booking | null>(null);

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(todayISO(), i)), []);
  const hours = useMemo(
    () => Array.from({ length: club.closeHour - club.openHour }, (_, i) => club.openHour + i),
    [club.openHour, club.closeHour],
  );

  const byDate = useMemo(() => {
    const m = new Map<string, Booking>();
    for (const b of bookings) if (b.date === date) m.set(`${b.courtId}|${b.hour}`, b);
    return m;
  }, [bookings, date]);

  const occupancyFor = (d: string) => {
    const n = bookings.filter((b) => b.date === d).length;
    return n / (courts.length * hours.length || 1);
  };

  const freeCount = courts.length * hours.filter((h) => !isPast(date, h)).length -
    [...byDate.values()].filter((b) => !isPast(b.date, b.hour)).length;

  const myUpcoming = bookings
    .filter((b) => b.playerId === me.id && !isPast(b.date, b.hour))
    .sort((a, b) => (a.date === b.date ? a.hour - b.hour : a.date < b.date ? -1 : 1))
    .slice(0, 3);

  const pastHours = hours.filter((h) => isPast(date, h)).length;
  const visibleHours = hours.filter((h) => {
    if (isPast(date, h)) return showPast && !onlyFree;
    return !onlyFree || courts.some((c) => !byDate.has(`${c.id}|${h}`));
  });

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>Reservas</h1>
          <p className="muted">
            {formatDay(date)} · <b>{Math.max(0, freeCount)}</b> turnos libres
          </p>
        </div>
        <div className="head-actions">
        {isAdmin && (
          <button className="btn ghost" onClick={() => setBlocking(true)}>
            🚧 Cerrar canchas
          </button>
        )}
        <label className="toggle">
          <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
          <span>Solo libres</span>
        </label>
        </div>
      </div>

      {myUpcoming.length > 0 && (
        <div className="my-strip">
          <span className="eyebrow">Tus próximas reservas</span>
          <div className="my-strip-list">
            {myUpcoming.map((b) => (
              <button key={b.id} className="my-chip" onClick={() => { setDate(b.date); setDetail(b); }}>
                <b>{formatDay(b.date)}</b> {formatHour(b.hour)} · {state.courts.find((c) => c.id === b.courtId)?.name}
                {!b.paid && <span className="dot-warn" title="Pago pendiente" />}
              </button>
            ))}
          </div>
        </div>
      )}

      <NowBoard />

      <div className="days" role="tablist" aria-label="Elegí el día">
        {days.map((d) => {
          const occ = occupancyFor(d);
          return (
            <button
              key={d}
              role="tab"
              aria-selected={d === date}
              className={`day ${d === date ? 'on' : ''}`}
              onClick={() => setDate(d)}
            >
              <span className="day-wd">{d === todayISO() ? 'hoy' : weekdayShort(d)}</span>
              <span className="day-n">{dayNum(d)}</span>
              <span className="day-m">{monthShort(d)}</span>
              <span className="day-occ" aria-label={`${Math.round(occ * 100)}% ocupado`}>
                <i style={{ width: `${Math.min(100, occ * 100)}%` }} />
              </span>
            </button>
          );
        })}
      </div>

      {pastHours > 0 && !onlyFree && (
        <button className="btn ghost tiny past-toggle" onClick={() => setShowPast((v) => !v)}>
          {showPast ? 'Ocultar horarios pasados' : `Ver ${pastHours} horarios que ya pasaron`}
        </button>
      )}

      {courts.length === 0 && (
        <Empty icon="🎾" title="Todavía no hay canchas cargadas" text="Agregalas desde la sección Club, con su superficie y sus precios." />
      )}

      <div className="grid-wrap" hidden={courts.length === 0}>
        <div className="grid" style={{ gridTemplateColumns: `56px repeat(${courts.length}, minmax(112px, 1fr))` }}>
          <div className="grid-corner" />
          {courts.map((c) => (
            <div key={c.id} className="grid-court">
              <strong>{c.name}</strong>
              <span>
                {c.surface}
                {c.indoor ? ' · techada' : ''}
              </span>
            </div>
          ))}
          {visibleHours.map((h) => (
            <Row key={h} hour={h}>
              {courts.map((c) => {
                const b = byDate.get(`${c.id}|${h}`);
                const past = isPast(date, h);
                if (b && b.kind === 'bloqueo') {
                  return (
                    <button key={c.id} className={`slot blocked ${past ? 'past' : ''}`} onClick={() => setDetail(b)}>
                      <span className="slot-name">Cerrada</span>
                      <span className="slot-meta">{b.note}</span>
                    </button>
                  );
                }
                if (b) {
                  const p = player(b.playerId);
                  const mine = b.playerId === me.id;
                  return (
                    <button
                      key={c.id}
                      className={`slot booked ${b.kind === 'clase' ? 'clase' : ''} ${mine ? 'mine' : ''} ${past ? 'past' : ''}`}
                      onClick={() => setDetail(b)}
                    >
                      <span className="slot-name">
                        {b.kind === 'clase' && '🎓 '}
                        {mine ? 'Vos' : p ? firstName(p.name) : '—'}
                      </span>
                      <span className="slot-meta">
                        {b.seriesId && <span title="Turno fijo">🔁</span>}
                        {b.note && !b.seriesId ? b.note : ''}
                        {isAdmin && <span className={`pay ${b.paid ? 'ok' : 'warn'}`}>{b.paid ? '✓' : '$'}</span>}
                      </span>
                    </button>
                  );
                }
                if (past) return <div key={c.id} className="slot past-free" aria-hidden />;
                return (
                  <button
                    key={c.id}
                    className="slot free"
                    onClick={() => setNewSlot({ courtId: c.id, hour: h })}
                    aria-label={`Reservar ${c.name} a las ${formatHour(h)}`}
                  >
                    <span className="slot-plus">+</span>
                    <span className="slot-price">Libre</span>
                  </button>
                );
              })}
            </Row>
          ))}
        </div>
        {visibleHours.length === 0 && <p className="muted center pad">No quedan turnos libres este día. Probá con otro 👆</p>}
      </div>

      <div className="legend">
        <span><i className="lg free" /> Libre</span>
        <span><i className="lg mine" /> Tuyo</span>
        <span><i className="lg booked" /> Ocupado</span>
        <span><i className="lg clase" /> Clase</span>
        <span><i className="lg blocked" /> Cerrada</span>
      </div>

      {blocking && <BlockModal date={date} onClose={() => setBlocking(false)} />}
      {newSlot && (
        <NewBookingModal courtId={newSlot.courtId} date={date} hour={newSlot.hour} onClose={() => setNewSlot(null)} />
      )}
      {detail && <BookingDetailModal booking={detail} onClose={() => setDetail(null)} />}
    </section>
  );
}

function Row({ hour, children }: { hour: number; children: React.ReactNode }) {
  return (
    <>
      <div className="grid-hour">{formatHour(hour)}</div>
      {children}
    </>
  );
}

/** Cómo están las canchas en este momento. */
function NowBoard() {
  const { state, player } = useStore();
  const today = todayISO();
  const hour = new Date().getHours();
  const open = hour >= state.club.openHour && hour < state.club.closeHour;
  if (!state.courts.length) return null;
  return (
    <div className="now-board">
      <div className="section-bar">
        <h3>Ahora · {formatHour(hour)}</h3>
        {!open && <span className="muted small">El club está cerrado en este horario</span>}
      </div>
      <div className="now-grid">
        {state.courts.map((c) => {
          const b = state.bookings.find((x) => x.courtId === c.id && x.date === today && x.hour === hour);
          // Próxima reserva del día en esta cancha
          const next = state.bookings
            .filter((x) => x.courtId === c.id && x.date === today && x.hour > hour && x.kind !== 'bloqueo')
            .sort((x, y) => x.hour - y.hour)[0];
          let freeUntil = state.club.closeHour;
          for (let h = hour + 1; h < state.club.closeHour; h++) {
            if (state.bookings.some((x) => x.courtId === c.id && x.date === today && x.hour === h)) {
              freeUntil = h;
              break;
            }
          }
          const status = !open ? 'closed' : !b ? 'free' : b.kind === 'bloqueo' ? 'blocked' : 'busy';
          return (
            <div key={c.id} className={`now-court ${status}`}>
              <span className="now-name">{c.name}</span>
              <strong>
                {status === 'free' ? 'Libre' : status === 'blocked' ? 'Cerrada' : status === 'closed' ? '—' : b?.kind === 'clase' ? 'Clase' : 'Reservada'}
              </strong>
              <span className="small">
                {status === 'busy' && `${player(b!.playerId)?.name ?? '—'} · hasta ${formatHour(hour + 1)}`}
                {status === 'blocked' && b!.note}
                {status === 'free' && (freeUntil < state.club.closeHour ? `Libre hasta las ${formatHour(freeUntil)}` : 'Libre el resto del día')}
                {status === 'closed' && 'Fuera de horario'}
              </span>
              {status !== 'closed' && next && status !== 'free' && (
                <span className="small muted">Después: {formatHour(next.hour)} {firstName(player(next.playerId)?.name ?? '')}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
