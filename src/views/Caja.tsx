import { useMemo, useState } from 'react';
import { capitalize, copyText, currentPeriod, fmtMoney, formatDay, monthLabel, periodOf, shiftPeriod, todayISO, uid } from '../lib';
import { useStore } from '../store';
import type { CashKind, State } from '../types';
import { Modal, useToast } from '../ui';

export const CATEGORIES: Record<CashKind, string[]> = {
  egreso: ['Sueldos', 'Mantenimiento', 'Servicios', 'Insumos', 'Impuestos', 'Alquiler', 'Otros'],
  ingreso: ['Buffet', 'Clases', 'Torneos', 'Sponsors', 'Alquiler de paletas', 'Otros'],
};

/** Todo lo que entró y salió en un mes: turnos y cuotas se suman solos, el resto se carga a mano. */
export function monthSummary(state: State, period: string) {
  const turnos = state.bookings.filter((b) => b.kind !== 'bloqueo' && b.paid && periodOf(b.date) === period);
  const cuotas = state.fees.filter((f) => f.period === period);
  const manual = state.cash.filter((c) => periodOf(c.date) === period);
  const byCat = (kind: CashKind) => {
    const m = new Map<string, number>();
    for (const c of manual) if (c.kind === kind) m.set(c.category, (m.get(c.category) ?? 0) + c.amount);
    return m;
  };
  const ingresosCat = byCat('ingreso');
  const turnosTotal = turnos.reduce((a, b) => a + b.price, 0);
  const cuotasTotal = cuotas.reduce((a, f) => a + f.amount, 0);
  if (turnosTotal) ingresosCat.set('Turnos cobrados', turnosTotal);
  if (cuotasTotal) ingresosCat.set('Cuotas sociales', cuotasTotal);
  const torneos = state.tournaments.filter((t) => t.entryFee > 0 && t.paid.length && periodOf(t.startDate) === period);
  const torneosTotal = torneos.reduce((a, t) => a + t.entryFee * t.paid.length, 0);
  if (torneosTotal) ingresosCat.set('Inscripciones a torneos', torneosTotal);
  const egresosCat = byCat('egreso');
  const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const ingresos = sum(ingresosCat);
  const egresos = sum(egresosCat);
  return { turnos, cuotas, manual, ingresosCat, egresosCat, ingresos, egresos, resultado: ingresos - egresos };
}

export default function Caja() {
  const { state, dispatch } = useStore();
  const toast = useToast();
  const [period, setPeriod] = useState(currentPeriod());
  const [adding, setAdding] = useState<CashKind | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const sum = useMemo(() => monthSummary(state, period), [state, period]);
  const prev = useMemo(() => monthSummary(state, shiftPeriod(period, -1)), [state, period]);
  const trend = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const p = shiftPeriod(period, i - 5);
        const s = monthSummary(state, p);
        return { p, ingresos: s.ingresos, egresos: s.egresos };
      }),
    [state, period],
  );
  const trendMax = Math.max(1, ...trend.flatMap((t) => [t.ingresos, t.egresos]));
  const maxCat = Math.max(1, ...sum.ingresosCat.values(), ...sum.egresosCat.values());
  const moves = [...sum.manual].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));

  const copySummary = () => {
    const lines = [
      `Caja de ${state.club.name} — ${capitalize(monthLabel(period))}`,
      '',
      'INGRESOS',
      ...[...sum.ingresosCat].map(([k, v]) => `  ${k}: ${fmtMoney(v)}`),
      `  Total: ${fmtMoney(sum.ingresos)}`,
      '',
      'EGRESOS',
      ...[...sum.egresosCat].map(([k, v]) => `  ${k}: ${fmtMoney(v)}`),
      `  Total: ${fmtMoney(sum.egresos)}`,
      '',
      `RESULTADO: ${fmtMoney(sum.resultado)}`,
    ];
    copyText(lines.join('\n'))
      .then(() => toast('Resumen copiado: pegalo en WhatsApp o en un mail'))
      .catch(() => toast('No se pudo copiar', 'warn'));
  };

  const pct = (a: number, b: number) => (b ? Math.round(((a - b) / Math.abs(b)) * 100) : null);
  const delta = pct(sum.resultado, prev.resultado);

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>Caja</h1>
          <p className="muted">Los turnos cobrados y las cuotas se suman solos. Gastos y otros ingresos se cargan acá.</p>
        </div>
        <div className="head-actions">
          <button className="btn ghost" onClick={copySummary}>
            Copiar resumen
          </button>
          <button className="btn ghost" onClick={() => setAdding('ingreso')}>
            + Ingreso
          </button>
          <button className="btn primary" onClick={() => setAdding('egreso')}>
            + Gasto
          </button>
        </div>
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

      <div className="kpis three">
        <div className="kpi">
          <span>Ingresos</span>
          <b className="up">{fmtMoney(sum.ingresos)}</b>
          <small>
            {sum.turnos.length} turnos · {sum.cuotas.length} cuotas
          </small>
        </div>
        <div className="kpi">
          <span>Gastos</span>
          <b className="down">{fmtMoney(sum.egresos)}</b>
          <small>{[...sum.manual].filter((m) => m.kind === 'egreso').length} movimientos</small>
        </div>
        <div className={`kpi ${sum.resultado < 0 ? 'alert' : 'good'}`}>
          <span>Resultado del mes</span>
          <b>{fmtMoney(sum.resultado)}</b>
          {delta !== null && Math.abs(delta) <= 300 && (
            <small className={delta >= 0 ? 'up' : 'down'}>
              {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}% vs. {monthLabel(shiftPeriod(period, -1), false)}
            </small>
          )}
        </div>
      </div>

      <div className="two-col wide-left">
        <div className="card">
          <h3>¿De dónde viene y a dónde va la plata?</h3>
          <div className="cat-cols">
            {(
              [
                ['Ingresos', sum.ingresosCat, 'in'],
                ['Gastos', sum.egresosCat, 'out'],
              ] as const
            ).map(([title, map, cls]) => (
              <div key={title}>
                <h4>{title}</h4>
                {map.size === 0 && <p className="muted small">Sin movimientos.</p>}
                <ul className="cat-bars">
                  {[...map]
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <li key={k}>
                        <div className="cat-bar-label">
                          <span>{k}</span>
                          <b>{fmtMoney(v)}</b>
                        </div>
                        <div className="cat-bar">
                          <i className={cls} style={{ width: `${(v / maxCat) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3>Últimos 6 meses</h3>
          <div className="trend" role="img" aria-label="Ingresos y gastos de los últimos 6 meses">
            {trend.map((t) => (
              <button key={t.p} className={`trend-col ${t.p === period ? 'on' : ''}`} onClick={() => setPeriod(t.p)} title={`${monthLabel(t.p)}: ingresos ${fmtMoney(t.ingresos)}, gastos ${fmtMoney(t.egresos)}`}>
                <div className="trend-bars">
                  <i className="in" style={{ height: `${(t.ingresos / trendMax) * 100}%` }} />
                  <i className="out" style={{ height: `${(t.egresos / trendMax) * 100}%` }} />
                </div>
                <span>{monthLabel(t.p, false).slice(0, 3)}</span>
              </button>
            ))}
          </div>
          <div className="legend inline">
            <span>
              <i className="lg paid" /> Ingresos
            </span>
            <span>
              <i className="lg out" /> Gastos
            </span>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-bar">
          <h3>Movimientos cargados a mano</h3>
          <span className="muted small">{moves.length} en {monthLabel(period, false)}</span>
        </div>
        {moves.length === 0 ? (
          <p className="muted small">Cargá sueldos, luz, mantenimiento o lo que vende el buffet con los botones de arriba.</p>
        ) : (
          <ul className="moves">
            {moves.map((m) => (
              <li key={m.id}>
                <span className={`move-dot ${m.kind}`} aria-hidden />
                <div>
                  <strong>{m.category}</strong>
                  <span className="muted small">
                    {formatDay(m.date)}
                    {m.note ? ` · ${m.note}` : ''}
                  </span>
                </div>
                <b className={m.kind === 'ingreso' ? 'up' : 'down'}>
                  {m.kind === 'ingreso' ? '+' : '−'}
                  {fmtMoney(m.amount)}
                </b>
                {confirmDel === m.id ? (
                  <button
                    className="btn tiny danger"
                    onClick={() => {
                      dispatch({ type: 'deleteCash', id: m.id });
                      setConfirmDel(null);
                      toast('Movimiento borrado', 'warn');
                    }}
                  >
                    Borrar
                  </button>
                ) : (
                  <button className="icon-btn" aria-label="Borrar movimiento" onClick={() => setConfirmDel(m.id)}>
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {adding && <CashModal kind={adding} onClose={() => setAdding(null)} />}
    </section>
  );
}

export function CashModal({ kind: initial, onClose }: { kind: CashKind; onClose: () => void }) {
  const { dispatch } = useStore();
  const toast = useToast();
  const [kind, setKind] = useState<CashKind>(initial);
  const [category, setCategory] = useState(CATEGORIES[initial][0]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  return (
    <Modal
      title={kind === 'egreso' ? 'Cargar gasto' : 'Cargar ingreso'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={!(Number(amount) > 0)}
            onClick={() => {
              dispatch({
                type: 'addCash',
                move: { id: uid(), date, kind, category, amount: Math.round(Number(amount)), note: note.trim(), createdAt: Date.now() },
              });
              toast(`${kind === 'egreso' ? 'Gasto' : 'Ingreso'} de ${fmtMoney(Number(amount))} cargado`);
              onClose();
            }}
          >
            Guardar {Number(amount) > 0 ? fmtMoney(Number(amount)) : ''}
          </button>
        </>
      }
    >
      <div className="seg">
        <button
          className={kind === 'egreso' ? 'on' : ''}
          onClick={() => {
            setKind('egreso');
            setCategory(CATEGORIES.egreso[0]);
          }}
        >
          Gasto
        </button>
        <button
          className={kind === 'ingreso' ? 'on' : ''}
          onClick={() => {
            setKind('ingreso');
            setCategory(CATEGORIES.ingreso[0]);
          }}
        >
          Ingreso
        </button>
      </div>
      <div className="field" style={{ marginTop: '0.9rem' }}>
        <span>Categoría</span>
        <div className="seg">
          {CATEGORIES[kind].map((c) => (
            <button key={c} className={category === c ? 'on' : ''} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <label className="field">
          <span>Monto</span>
          <input id="cash-amount" type="number" min={0} step={500} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        </label>
        <label className="field">
          <span>Fecha</span>
          <input id="cash-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>Detalle (opcional)</span>
        <input id="cash-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'egreso' ? 'Ej: factura de luz de octubre' : 'Ej: venta del buffet del sábado'} />
      </label>
    </Modal>
  );
}
