import { useState } from 'react';
import { capitalize, currentPeriod, fmtMoney, formatDay, formatHour, isPast, monthLabel, shiftPeriod, waLink } from '../lib';
import { useStore } from '../store';
import { useToast } from '../ui';
import { Notices } from './notices';

/** Lo que ve un socio: avisos, su cuota, sus turnos y el contacto del club. */
export default function MiClub() {
  const { state, me, dispatch, court, readOnly } = useStore();
  const toast = useToast();
  const { club } = state;
  const [phone, setPhone] = useState<string | null>(null);
  const isGuest = me.id === '__guest';

  const mine = state.bookings
    .filter((b) => b.playerId === me.id && b.kind !== 'bloqueo' && !isPast(b.date, b.hour))
    .sort((a, b) => (a.date === b.date ? a.hour - b.hour : a.date < b.date ? -1 : 1))
    .slice(0, 5);
  const periods = Array.from({ length: 6 }, (_, i) => shiftPeriod(currentPeriod(), i - 5));
  const myFees = new Map(state.fees.filter((f) => f.playerId === me.id).map((f) => [f.period, f]));
  const thisMonth = myFees.get(currentPeriod());

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>{club.name}</h1>
          <p className="muted">{club.city || 'Tu club'}</p>
        </div>
        {club.whatsapp && (
          <a className="btn whatsapp" href={waLink(`Hola! Les escribo desde Saque.`, club.whatsapp)} target="_blank" rel="noreferrer">
            Escribirle al club
          </a>
        )}
      </div>

      <div className="two-col">
        <Notices />
        <aside>
          {!isGuest && me.isMember && club.feeAmount > 0 && (
            <div className={`card ${thisMonth ? '' : 'fee-due'}`}>
              <h3>Mi cuota</h3>
              {thisMonth ? (
                <p className="up">✓ {capitalize(monthLabel(currentPeriod(), false))} pagada</p>
              ) : (
                <p>
                  <b className="down">Pendiente {capitalize(monthLabel(currentPeriod(), false))}: {fmtMoney(club.feeAmount)}</b>
                  <br />
                  <span className="muted small">Pagala en secretaría o como te indique el club.</span>
                </p>
              )}
              <div className="fee-months">
                {periods.map((p) => (
                  <span key={p} className={`fee-month ${myFees.has(p) ? 'ok' : ''}`} title={myFees.has(p) ? 'Pagada' : 'Sin registrar'}>
                    {monthLabel(p, false).slice(0, 3)}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="card">
            <h3>Mis próximas reservas</h3>
            {mine.length === 0 ? (
              <p className="muted small">No tenés canchas reservadas.</p>
            ) : (
              <ul className="results">
                {mine.map((b) => (
                  <li key={b.id}>
                    <b>
                      {formatDay(b.date)} · {formatHour(b.hour)}
                    </b>
                    <span className="muted small">
                      {court(b.courtId)?.name}
                      {b.note ? ` · ${b.note}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!isGuest && !readOnly && (
            <div className="card">
              <h3>Mis datos</h3>
              <label className="field">
                <span>Mi WhatsApp (para que me inviten a jugar)</span>
                <input id="my-phone" value={phone ?? me.phone} onChange={(e) => setPhone(e.target.value)} placeholder="+54 9 11 …" inputMode="tel" />
              </label>
              <button
                className="btn primary"
                disabled={phone === null || phone.trim() === me.phone}
                onClick={() => {
                  dispatch({ type: 'updatePlayer', player: { ...me, phone: (phone ?? '').trim() } });
                  setPhone(null);
                  toast('Datos guardados');
                }}
              >
                Guardar
              </button>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
