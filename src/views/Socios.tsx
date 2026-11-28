import { useMemo, useState } from 'react';
import { capitalize, copyText, currentPeriod, firstName, fmtMoney, formatDay, monthLabel, shiftPeriod, todayISO, uid, waLink } from '../lib';
import { useStore } from '../store';
import type { Fee, Player } from '../types';
import { Avatar, Empty, Modal, useToast } from '../ui';

export const METHODS = ['Efectivo', 'Transferencia', 'Mercado Pago'];

type Filter = 'todos' | 'deben' | 'aldia' | 'externos';

export default function Socios() {
  const { state, dispatch } = useStore();
  const toast = useToast();
  const { club, players, fees } = state;
  const [period, setPeriod] = useState(currentPeriod());
  const [filter, setFilter] = useState<Filter>('todos');
  const [q, setQ] = useState('');
  const [paying, setPaying] = useState<Player | null>(null);
  const [editing, setEditing] = useState<Player | null>(null);
  const [feeDraft, setFeeDraft] = useState<string | null>(null);

  const feeOf = useMemo(() => {
    const m = new Map<string, Fee>();
    for (const f of fees) if (f.period === period) m.set(f.playerId, f);
    return m;
  }, [fees, period]);

  const members = players.filter((p) => p.isMember);
  const paidCount = members.filter((p) => feeOf.has(p.id)).length;
  const collected = [...feeOf.values()].reduce((a, f) => a + f.amount, 0);
  const expected = members.length * club.feeAmount;
  const owing = members.filter((p) => !feeOf.has(p.id));

  const rows = players
    .filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()))
    .filter((p) =>
      filter === 'todos' ? true : filter === 'externos' ? !p.isMember : filter === 'deben' ? p.isMember && !feeOf.has(p.id) : feeOf.has(p.id),
    )
    .sort((a, b) => Number(b.isMember) - Number(a.isMember) || a.name.localeCompare(b.name));

  const reminder = (p: Player) =>
    waLink(
      `Hola ${firstName(p.name)}! 👋 Te recordamos que está pendiente la cuota de ${monthLabel(period, false)} de ${club.name} (${fmtMoney(club.feeAmount)}). ¡Gracias!`,
      p.phone,
    );

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>Socios y cuotas</h1>
          <p className="muted">
            {members.length} socios · {players.length - members.length} jugadores externos
          </p>
        </div>
        <button className="btn primary" onClick={() => setEditing({ id: uid(), name: '', phone: '', baseRating: 1200, joinedAt: todayISO(), isMember: true })}>
          + Agregar socio
        </button>
      </div>

      <div className="month-nav">
        <button className="icon-btn" onClick={() => setPeriod(shiftPeriod(period, -1))} aria-label="Mes anterior">
          ‹
        </button>
        <strong>{capitalize(monthLabel(period))}</strong>
        <button className="icon-btn" onClick={() => setPeriod(shiftPeriod(period, 1))} aria-label="Mes siguiente" disabled={period >= currentPeriod()}>
          ›
        </button>
      </div>

      {club.feeAmount === 0 || feeDraft !== null ? (
        <div className="card fee-setup">
          <div>
            <h3>{club.feeAmount === 0 ? 'Definí la cuota mensual' : 'Cambiar la cuota mensual'}</h3>
            <p className="muted small">Es el monto que paga cada socio por mes. Los jugadores externos no pagan cuota.</p>
          </div>
          <div className="row">
            <input
              id="fee-amount"
              type="number"
              min={0}
              step={500}
              inputMode="numeric"
              value={feeDraft ?? ''}
              placeholder="Ej: 15000"
              onChange={(e) => setFeeDraft(e.target.value)}
            />
            <button
              className="btn primary"
              disabled={!feeDraft || Number(feeDraft) <= 0}
              onClick={() => {
                dispatch({ type: 'updateClub', club: { feeAmount: Math.round(Number(feeDraft)) } });
                toast(`Cuota mensual: ${fmtMoney(Number(feeDraft))}`);
                setFeeDraft(null);
              }}
            >
              Guardar
            </button>
            {club.feeAmount > 0 && (
              <button className="btn ghost" onClick={() => setFeeDraft(null)}>
                Cancelar
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="kpis">
          <div className="kpi">
            <span>Cuota mensual</span>
            <b>{fmtMoney(club.feeAmount)}</b>
            <button className="link-btn left" onClick={() => setFeeDraft(String(club.feeAmount))}>
              Cambiar monto
            </button>
          </div>
          <div className="kpi">
            <span>Recaudado en {monthLabel(period, false)}</span>
            <b>{fmtMoney(collected)}</b>
            <small>de {fmtMoney(expected)} esperados</small>
          </div>
          <div className="kpi">
            <span>Al día</span>
            <b>
              {paidCount}/{members.length}
            </b>
            <div className="meter" aria-hidden>
              <i style={{ width: `${members.length ? (paidCount / members.length) * 100 : 0}%` }} />
            </div>
          </div>
          <div className={`kpi ${owing.length ? 'alert' : ''}`}>
            <span>Deben la cuota</span>
            <b>{owing.length}</b>
            {owing.length > 0 && (
              <button
                className="link-btn left"
                onClick={() =>
                  copyText(
                    `Cuotas pendientes de ${monthLabel(period)} — ${club.name}\n` +
                      owing.map((p) => `• ${p.name}${p.phone ? ` (${p.phone})` : ''}`).join('\n'),
                  )
                    .then(() => toast('Lista de deudores copiada'))
                    .catch(() => toast('No se pudo copiar', 'warn'))
                }
              >
                Copiar lista
              </button>
            )}
          </div>
        </div>
      )}

      <div className="filters">
        <div className="chips">
          {(
            [
              ['todos', 'Todos'],
              ['deben', `Deben (${owing.length})`],
              ['aldia', 'Al día'],
              ['externos', 'Externos'],
            ] as [Filter, string][]
          ).map(([k, l]) => (
            <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>
              {l}
            </button>
          ))}
        </div>
        <input id="socios-buscar" className="search" type="search" placeholder="Buscar por nombre…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {rows.length === 0 ? (
        <Empty icon="👥" title={players.length ? 'Nadie coincide con ese filtro' : 'Todavía no hay socios'} text={players.length ? undefined : 'Agregalos a mano o mandales el link de invitación desde la sección Club.'} />
      ) : (
        <div className="card flush">
          <ul className="member-list">
            {rows.map((p) => {
              const fee = feeOf.get(p.id);
              return (
                <li key={p.id}>
                  <button className="member-main" onClick={() => setEditing(p)} aria-label={`Editar ${p.name}`}>
                    <Avatar name={p.name} id={p.id} size={36} />
                    <div>
                      <strong>{p.name}</strong>
                      <span className="muted small">
                        {p.phone || 'Sin WhatsApp'}
                        {p.userId ? ' · tiene cuenta' : ''}
                      </span>
                    </div>
                  </button>
                  <div className="member-status">
                    {!p.isMember ? (
                      <span className="pill">Externo</span>
                    ) : fee ? (
                      <span className="pill ok" title={`${fee.method} · ${formatDay(fee.paidAt)}`}>
                        ✓ Pagó {fmtMoney(fee.amount)}
                      </span>
                    ) : (
                      <span className="pill warn">Debe {fmtMoney(club.feeAmount)}</span>
                    )}
                  </div>
                  <div className="member-actions">
                    {p.isMember && !fee && (
                      <>
                        <button className="btn tiny primary" onClick={() => setPaying(p)} disabled={club.feeAmount === 0}>
                          Cobrar
                        </button>
                        <a className="btn tiny whatsapp" href={reminder(p)} target="_blank" rel="noreferrer">
                          Recordar
                        </a>
                      </>
                    )}
                    {fee && (
                      <button
                        className="btn tiny ghost"
                        onClick={() => {
                          dispatch({ type: 'deleteFee', id: fee.id });
                          toast(`Pago de ${firstName(p.name)} anulado`, 'warn');
                        }}
                      >
                        Anular
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {paying && <PayFeeModal player={paying} period={period} onClose={() => setPaying(null)} />}
      {editing && <PlayerEditor player={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

export function PayFeeModal({ player, period, onClose }: { player: Player; period: string; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const toast = useToast();
  const [amount, setAmount] = useState(String(state.club.feeAmount));
  const [method, setMethod] = useState(METHODS[0]);
  const [date, setDate] = useState(todayISO());
  return (
    <Modal
      title={`Cobrar cuota de ${monthLabel(period, false)}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={Number(amount) <= 0}
            onClick={() => {
              dispatch({
                type: 'payFee',
                fee: { id: uid(), playerId: player.id, period, amount: Math.round(Number(amount)), method, paidAt: date, createdAt: Date.now() },
              });
              toast(`Cuota cobrada a ${firstName(player.name)} 💸`);
              onClose();
            }}
          >
            Registrar {fmtMoney(Number(amount) || 0)}
          </button>
        </>
      }
    >
      <div className="slot-summary">
        <div>
          <span className="eyebrow">Socio</span>
          <strong>{player.name}</strong>
          <span className="muted small">Cuota de {monthLabel(period)}</span>
        </div>
      </div>
      <div className="row">
        <label className="field">
          <span>Monto</span>
          <input id="pay-amount" type="number" min={0} step={500} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>Fecha de pago</span>
          <input id="pay-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <div className="field">
        <span>Medio de pago</span>
        <div className="seg">
          {METHODS.map((m) => (
            <button key={m} className={method === m ? 'on' : ''} onClick={() => setMethod(m)}>
              {m}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

const LEVELS: [string, number][] = [
  ['Principiante', 1000],
  ['Intermedio', 1200],
  ['Avanzado', 1400],
  ['Competitivo', 1550],
];

export function PlayerEditor({ player, onClose }: { player: Player; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const toast = useToast();
  const [p, setP] = useState(player);
  const isNew = !state.players.some((x) => x.id === player.id);
  const history = state.fees.filter((f) => f.playerId === player.id).sort((a, b) => (a.period < b.period ? 1 : -1));
  return (
    <Modal
      title={isNew ? 'Nuevo socio' : p.name}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={p.name.trim().length < 3}
            onClick={() => {
              const clean = { ...p, name: p.name.trim(), phone: p.phone.trim() };
              dispatch(isNew ? { type: 'addPlayer', player: clean } : { type: 'updatePlayer', player: clean });
              toast(isNew ? `${clean.name} agregado/a` : 'Datos guardados');
              onClose();
            }}
          >
            {isNew ? 'Agregar' : 'Guardar'}
          </button>
        </>
      }
    >
      <label className="field">
        <span>Nombre y apellido</span>
        <input id="pl-name" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} autoComplete="off" />
      </label>
      <label className="field">
        <span>WhatsApp</span>
        <input id="pl-phone" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} placeholder="+54 9 11 …" inputMode="tel" />
      </label>
      <div className="field">
        <span>Tipo</span>
        <div className="seg">
          <button className={p.isMember ? 'on' : ''} onClick={() => setP({ ...p, isMember: true })}>
            Socio (paga cuota)
          </button>
          <button className={!p.isMember ? 'on' : ''} onClick={() => setP({ ...p, isMember: false })}>
            Externo (solo alquila)
          </button>
        </div>
      </div>
      {isNew && (
        <div className="field">
          <span>Nivel</span>
          <div className="seg">
            {LEVELS.map(([l, v]) => (
              <button key={l} className={p.baseRating === v ? 'on' : ''} onClick={() => setP({ ...p, baseRating: v })}>
                {l}
              </button>
            ))}
          </div>
        </div>
      )}
      {!isNew && history.length > 0 && (
        <>
          <h4>Cuotas pagadas</h4>
          <ul className="fee-history">
            {history.slice(0, 6).map((f) => (
              <li key={f.id}>
                <span>{capitalize(monthLabel(f.period))}</span>
                <span className="muted small">
                  {f.method} · {formatDay(f.paidAt)}
                </span>
                <b>{fmtMoney(f.amount)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      {!isNew && !p.userId && <p className="hint">Todavía no tiene cuenta. Cuando se sume con el link de invitación, va a poder elegir este perfil.</p>}
    </Modal>
  );
}
