import { useState } from 'react';
import { addDays, fmtMoney, formatDay, formatHour, slotPrice, uid, waLink } from '../lib';
import { useStore } from '../store';
import type { Booking } from '../types';
import { Modal, useToast } from '../ui';

/** Modal para reservar un turno libre (con opción de turno fijo semanal). */
export function NewBookingModal({
  courtId,
  date,
  hour,
  defaultNote = '',
  onClose,
  onBooked,
}: {
  courtId: string;
  date: string;
  hour: number;
  defaultNote?: string;
  onClose: () => void;
  onBooked?: (b: Booking) => void;
}) {
  const { state, dispatch, court, me } = useStore();
  const toast = useToast();
  const c = court(courtId)!;
  const [playerId, setPlayerId] = useState(me.id);
  const [note, setNote] = useState(defaultNote);
  const [weeks, setWeeks] = useState(1);
  const [paid, setPaid] = useState(false);
  const price = slotPrice(c, hour, state.club);

  const taken = new Set(state.bookings.map((b) => `${b.courtId}|${b.date}|${b.hour}`));
  const dates = Array.from({ length: weeks }, (_, i) => addDays(date, i * 7));
  const free = dates.filter((d) => !taken.has(`${courtId}|${d}|${hour}`));
  const skipped = dates.length - free.length;

  const confirm = () => {
    const seriesId = weeks > 1 ? uid() : undefined;
    const list: Booking[] = free.map((d, i) => ({
      id: uid(),
      courtId,
      date: d,
      hour,
      playerId,
      note: note.trim() || (weeks > 1 ? 'Turno fijo' : ''),
      paid: paid && i === 0,
      price,
      seriesId,
      createdAt: Date.now(),
    }));
    if (!list.length) return;
    dispatch({ type: 'book', bookings: list });
    toast(
      weeks > 1
        ? `Turno fijo reservado: ${list.length} semanas${skipped ? ` (${skipped} ocupadas se saltearon)` : ''}`
        : 'Turno reservado ✓',
    );
    onBooked?.(list[0]);
    onClose();
  };

  return (
    <Modal
      title="Reservar turno"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" onClick={confirm} disabled={!free.length}>
            Confirmar · {fmtMoney(price * free.length)}
          </button>
        </>
      }
    >
      <div className="slot-summary">
        <div>
          <span className="eyebrow">{c.name}</span>
          <strong>
            {formatDay(date)} · {formatHour(hour)}
          </strong>
          <span className="muted small">
            {c.surface}
            {c.indoor ? ' · techada' : ''}
          </span>
        </div>
        <div className="price-tag">
          {fmtMoney(price)}
          {hour >= state.club.peakFrom && <small>hora pico</small>}
        </div>
      </div>

      <label className="field">
        <span>¿A nombre de quién?</span>
        <select value={playerId} onChange={(e) => setPlayerId(e.target.value)}>
          {state.players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === me.id ? ' (vos)' : ''}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Nota (opcional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: single con Tomi, dobles…" />
      </label>

      <div className="field">
        <span>Repetir</span>
        <div className="seg">
          {[1, 4, 8, 12].map((w) => (
            <button key={w} className={weeks === w ? 'on' : ''} onClick={() => setWeeks(w)}>
              {w === 1 ? 'Solo esta vez' : `${w} semanas`}
            </button>
          ))}
        </div>
        {weeks > 1 && (
          <p className="hint">
            Turno fijo todos los {formatDay(date).split(' ')[0].toLowerCase()} a las {formatHour(hour)}.{' '}
            {skipped > 0 && <b>{skipped} fecha(s) ya están ocupadas y se saltean.</b>}
          </p>
        )}
      </div>

      <label className="check">
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
        <span>Ya está pagado{weeks > 1 ? ' (solo el primer turno)' : ''}</span>
      </label>
    </Modal>
  );
}

/** Detalle de un turno reservado: cobrar, compartir o cancelar. */
export function BookingDetailModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { state, dispatch, court, player, me } = useStore();
  const toast = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const c = court(booking.courtId);
  const p = player(booking.playerId);
  const futureInSeries = booking.seriesId
    ? state.bookings.filter((b) => b.seriesId === booking.seriesId && b.date >= booking.date).length
    : 0;

  const share = waLink(
    `🎾 Reservé cancha en ${state.club.name}\n📅 ${formatDay(booking.date)} a las ${formatHour(booking.hour)}\n📍 ${c?.name} (${c?.surface})${booking.note ? `\n📝 ${booking.note}` : ''}\n¿Te prendés?`,
  );

  return (
    <Modal title="Turno reservado" onClose={onClose}>
      <div className="slot-summary">
        <div>
          <span className="eyebrow">{c?.name}</span>
          <strong>
            {formatDay(booking.date)} · {formatHour(booking.hour)}
          </strong>
          <span className="muted small">
            A nombre de <b>{p?.name ?? 'Jugador eliminado'}</b>
            {p?.id === me.id && ' (vos)'}
          </span>
          {booking.note && <span className="note-pill">{booking.note}</span>}
        </div>
        <div className="price-tag">
          {fmtMoney(booking.price)}
          <small className={booking.paid ? 'ok' : 'warn'}>{booking.paid ? 'Pagado' : 'Pendiente'}</small>
        </div>
      </div>

      {booking.seriesId && <p className="hint">🔁 Es parte de un turno fijo semanal ({futureInSeries} turnos desde esta fecha).</p>}

      <div className="actions-grid">
        <button
          className={`btn ${booking.paid ? 'ghost' : 'primary'}`}
          onClick={() => {
            dispatch({ type: 'setPaid', id: booking.id, paid: !booking.paid });
            toast(booking.paid ? 'Marcado como pendiente' : 'Cobro registrado 💸');
            onClose();
          }}
        >
          {booking.paid ? 'Marcar como impago' : 'Registrar cobro'}
        </button>
        <a className="btn whatsapp" href={share} target="_blank" rel="noreferrer">
          Compartir por WhatsApp
        </a>
      </div>

      {!confirmCancel ? (
        <button className="btn danger-ghost full" onClick={() => setConfirmCancel(true)}>
          Cancelar turno…
        </button>
      ) : (
        <div className="confirm-box">
          <p>¿Seguro? El turno se libera para otro jugador.</p>
          <div className="row">
            <button
              className="btn danger"
              onClick={() => {
                dispatch({ type: 'cancelBooking', id: booking.id });
                toast('Turno cancelado', 'warn');
                onClose();
              }}
            >
              Cancelar este turno
            </button>
            {booking.seriesId && futureInSeries > 1 && (
              <button
                className="btn danger-ghost"
                onClick={() => {
                  dispatch({ type: 'cancelSeries', seriesId: booking.seriesId!, fromDate: booking.date });
                  toast(`Turno fijo cancelado (${futureInSeries} turnos)`, 'warn');
                  onClose();
                }}
              >
                Cancelar turno fijo ({futureInSeries})
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
