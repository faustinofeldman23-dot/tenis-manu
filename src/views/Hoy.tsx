import { useState } from 'react';
import { capitalize, currentPeriod, firstName, fmtMoney, formatHour, isPast, monthLabel, todayISO, waLink } from '../lib';
import { useStore } from '../store';
import type { Player } from '../types';
import { Avatar, useToast } from '../ui';
import { BlockModal } from './booking';
import { CashModal, monthSummary } from './Caja';
import { Notices } from './notices';
import { PayFeeModal } from './Socios';

const go = (tab: string) => {
  location.hash = tab;
  window.scrollTo({ top: 0 });
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
};

export default function Hoy() {
  const { state, dispatch, me, player, court } = useStore();
  const toast = useToast();
  const { club, bookings, players, fees, courts } = state;
  const today = todayISO();
  const period = currentPeriod();
  const [blocking, setBlocking] = useState(false);
  const [spending, setSpending] = useState(false);
  const [paying, setPaying] = useState<Player | null>(null);
  const [showPast, setShowPast] = useState(false);

  const todays = bookings.filter((b) => b.date === today).sort((a, b) => a.hour - b.hour || a.courtId.localeCompare(b.courtId));
  const games = todays.filter((b) => b.kind !== 'bloqueo');
  const blocked = todays.filter((b) => b.kind === 'bloqueo');
  const unpaidToday = games.filter((b) => !b.paid);
  const collectedToday = games.filter((b) => b.paid).reduce((a, b) => a + b.price, 0);
  const pendingToday = unpaidToday.reduce((a, b) => a + b.price, 0);
  const totalSlots = courts.length * (club.closeHour - club.openHour);
  const occupancy = totalSlots ? games.length / totalSlots : 0;

  const members = players.filter((p) => p.isMember);
  const paidIds = new Set(fees.filter((f) => f.period === period).map((f) => f.playerId));
  const owing = members.filter((p) => !paidIds.has(p.id));
  const month = monthSummary(state, period);
  const upcoming = games.filter((b) => !isPast(b.date, b.hour));
  const now = upcoming[0];

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>
            {greeting()}
            {me.id !== '__guest' ? `, ${firstName(me.name)}` : ''} 👋
          </h1>
          <p className="muted">
            {capitalize(new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }))} · {club.name}
          </p>
        </div>
      </div>

      <div className="quick">
        <button onClick={() => go('reservas')}>
          <span aria-hidden>📅</span>Ver reservas
        </button>
        <button onClick={() => setBlocking(true)}>
          <span aria-hidden>🚧</span>Cerrar canchas
        </button>
        <button onClick={() => setSpending(true)}>
          <span aria-hidden>🧾</span>Cargar gasto
        </button>
        <button onClick={() => go('socios')}>
          <span aria-hidden>💳</span>Cobrar cuotas
        </button>
        <button onClick={() => go('torneos')}>
          <span aria-hidden>🏆</span>Torneos
        </button>
      </div>

      <div className="kpis">
        <div className="kpi">
          <span>Turnos hoy</span>
          <b>{games.length}</b>
          <small>
            {Math.round(occupancy * 100)}% de ocupación
            {blocked.length ? ` · ${blocked.length} horarios cerrados` : ''}
          </small>
        </div>
        <div className="kpi">
          <span>Cobrado hoy</span>
          <b>{fmtMoney(collectedToday)}</b>
        </div>
        <div className={`kpi ${pendingToday ? 'alert' : ''}`}>
          <span>Falta cobrar hoy</span>
          <b>{fmtMoney(pendingToday)}</b>
          <small>{unpaidToday.length} turnos</small>
        </div>
        <div className={`kpi ${month.resultado < 0 ? 'alert' : ''}`}>
          <span>Resultado de {monthLabel(period, false)}</span>
          <b>{fmtMoney(month.resultado)}</b>
          <button className="link-btn left" onClick={() => go('caja')}>
            Ver caja
          </button>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="section-bar">
            <h3>Agenda de hoy</h3>
            {now && (
              <span className="pill ok">
                Próximo: {formatHour(now.hour)} · {court(now.courtId)?.name}
              </span>
            )}
          </div>
          {todays.some((b) => isPast(b.date, b.hour)) && (
            <button className="link-btn" onClick={() => setShowPast((v) => !v)}>
              {showPast
                ? 'Ocultar los que ya pasaron'
                : `Ver ${todays.filter((b) => isPast(b.date, b.hour)).length} turnos que ya pasaron${
                    todays.some((b) => isPast(b.date, b.hour) && !b.paid && b.kind !== 'bloqueo') ? ' (hay cobros pendientes)' : ''
                  }`}
            </button>
          )}
          {todays.length === 0 ? (
            <p className="muted small">No hay nada reservado para hoy todavía.</p>
          ) : (
            <ul className="agenda">
              {todays.filter((b) => showPast || !isPast(b.date, b.hour)).map((b) => {
                const p = player(b.playerId);
                const past = isPast(b.date, b.hour);
                return (
                  <li key={b.id} className={`${past ? 'past' : ''} ${b.kind}`}>
                    <span className="agenda-hour">{formatHour(b.hour)}</span>
                    <div className="agenda-main">
                      <strong>
                        {b.kind === 'bloqueo' ? `Cerrada · ${b.note}` : (b.kind === 'clase' ? '🎓 ' : '') + (p?.name ?? '—')}
                      </strong>
                      <span className="muted small">
                        {court(b.courtId)?.name}
                        {b.kind !== 'bloqueo' && b.note ? ` · ${b.note}` : ''}
                      </span>
                    </div>
                    {b.kind !== 'bloqueo' &&
                      (b.paid ? (
                        <span className="pill ok">✓ {fmtMoney(b.price)}</span>
                      ) : (
                        <button
                          className="btn tiny primary"
                          onClick={() => {
                            dispatch({ type: 'setPaid', id: b.id, paid: true });
                            toast(`Cobrado ${fmtMoney(b.price)}${p ? ` a ${firstName(p.name)}` : ''}`);
                          }}
                        >
                          Cobrar {fmtMoney(b.price)}
                        </button>
                      ))}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside>
          <div className="card">
            <div className="section-bar">
              <h3>Cuotas de {monthLabel(period, false)}</h3>
              <span className="muted small">
                {members.length - owing.length}/{members.length} al día
              </span>
            </div>
            {club.feeAmount === 0 ? (
              <p className="muted small">
                Todavía no definiste la cuota mensual.{' '}
                <button className="link-btn" onClick={() => go('socios')}>
                  Definirla
                </button>
              </p>
            ) : owing.length === 0 ? (
              <p className="muted small">Todos los socios pagaron este mes 🎉</p>
            ) : (
              <ul className="suggest">
                {owing.slice(0, 5).map((p) => (
                  <li key={p.id}>
                    <Avatar name={p.name} id={p.id} size={30} />
                    <div>
                      <strong>{p.name}</strong>
                      <span className="muted small">Debe {fmtMoney(club.feeAmount)}</span>
                    </div>
                    <button className="btn tiny primary" onClick={() => setPaying(p)}>
                      Cobrar
                    </button>
                    <a
                      className="btn tiny whatsapp"
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Recordarle a ${p.name}`}
                      href={waLink(
                        `Hola ${firstName(p.name)}! 👋 Te recordamos la cuota de ${monthLabel(period, false)} de ${club.name} (${fmtMoney(club.feeAmount)}). ¡Gracias!`,
                        p.phone,
                      )}
                    >
                      💬
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {owing.length > 5 && (
              <button className="link-btn" onClick={() => go('socios')}>
                Ver los {owing.length} que deben
              </button>
            )}
          </div>
          {state.tournaments.some((t) => t.status !== 'terminado') && (
            <div className="card">
              <div className="section-bar">
                <h3>🏆 Torneos activos</h3>
                <button className="link-btn" onClick={() => go('torneos')}>
                  Ver
                </button>
              </div>
              <ul className="results">
                {state.tournaments
                  .filter((t) => t.status !== 'terminado')
                  .map((t) => (
                    <li key={t.id}>
                      <b>{t.name}</b>
                      <span className="muted small">
                        {t.status === 'inscripcion' ? 'Inscripción abierta' : 'En juego'} · {t.players.length} inscriptos
                        {t.entryFee ? ` · ${t.players.length - t.paid.length} sin pagar` : ''}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          <Notices limit={3} compact />
        </aside>
      </div>

      {blocking && <BlockModal date={today} onClose={() => setBlocking(false)} />}
      {spending && <CashModal kind="egreso" onClose={() => setSpending(false)} />}
      {paying && <PayFeeModal player={paying} period={period} onClose={() => setPaying(null)} />}
    </section>
  );
}
