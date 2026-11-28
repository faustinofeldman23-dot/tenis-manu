import { Fragment, useEffect, useMemo, useState } from 'react';
import { waLink, addDays, dayNum, fmtMoney, formatDay, formatHour, fromISO, todayISO, toCSV, uid, weekdayShort } from '../lib';
import { useStore } from '../store';
import type { Court, Surface } from '../types';
import { Avatar, Modal, useToast } from '../ui';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function Club() {
  const { state, dispatch, player, court, mode, clubs } = useStore();
  const toast = useToast();
  const { courts, club } = state;
  const bookings = useMemo(() => state.bookings.filter((b) => b.kind !== 'bloqueo'), [state.bookings]);
  const today = todayISO();
  const [editCourt, setEditCourt] = useState<Court | null>(null);
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [csvText, setCsvText] = useState<string | null>(null);

  const hours = useMemo(
    () => Array.from({ length: club.closeHour - club.openHour }, (_, i) => club.openHour + i),
    [club.openHour, club.closeHour],
  );

  const k = useMemo(() => {
    const monthStart = today.slice(0, 8) + '01';
    const weekAgo = addDays(today, -6);
    const sum = (f: (d: string) => boolean, paidOnly = true) =>
      bookings.filter((b) => f(b.date) && (!paidOnly || b.paid)).reduce((a, b) => a + b.price, 0);
    const weekBookings = bookings.filter((b) => b.date >= weekAgo && b.date <= today).length;
    const weekCapacity = 7 * courts.length * hours.length;
    const prevWeek = bookings.filter((b) => b.date >= addDays(weekAgo, -7) && b.date < weekAgo).length;
    const pending = bookings.filter((b) => !b.paid && b.date <= today);
    return {
      todayRev: sum((d) => d === today),
      todayCount: bookings.filter((b) => b.date === today).length,
      monthRev: sum((d) => d >= monthStart && d <= today),
      weekOcc: weekCapacity ? weekBookings / weekCapacity : 0,
      weekTrend: prevWeek ? (weekBookings - prevWeek) / prevWeek : 0,
      pendingTotal: pending.reduce((a, b) => a + b.price, 0),
      pending: pending.sort((a, b) => (a.date < b.date ? 1 : -1)),
    };
  }, [bookings, courts.length, hours.length, today]);

  // Ingresos de los últimos 14 días (cobrado vs. pendiente)
  const revenue = useMemo(() => {
    const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
    const rows = days.map((d) => {
      const list = bookings.filter((b) => b.date === d);
      return {
        d,
        paid: list.filter((b) => b.paid).reduce((a, b) => a + b.price, 0),
        pending: list.filter((b) => !b.paid).reduce((a, b) => a + b.price, 0),
      };
    });
    const max = Math.max(1, ...rows.map((r) => r.paid + r.pending));
    return { rows, max };
  }, [bookings, today]);

  // Mapa de calor: ocupación por día de semana y hora (últimas 4 semanas)
  const heat = useMemo(() => {
    const from = addDays(today, -27);
    const counts = new Map<string, number>();
    for (const b of bookings) {
      if (b.date < from || b.date > today) continue;
      const wd = (fromISO(b.date).getDay() + 6) % 7;
      const key = `${wd}|${b.hour}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const cap = 4 * courts.length || 1;
    return (wd: number, h: number) => Math.min(1, (counts.get(`${wd}|${h}`) ?? 0) / cap);
  }, [bookings, courts.length, today]);

  const topPlayers = useMemo(() => {
    const from = addDays(today, -29);
    const m = new Map<string, { n: number; spent: number }>();
    for (const b of bookings) {
      if (b.date < from || b.date > today) continue;
      const cur = m.get(b.playerId) ?? { n: 0, spent: 0 };
      cur.n++;
      cur.spent += b.price;
      m.set(b.playerId, cur);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 5);
  }, [bookings, today]);

  const exportCSV = () => {
    const rows = [...bookings]
      .sort((a, b) => (a.date === b.date ? a.hour - b.hour : a.date < b.date ? -1 : 1))
      .map((b) => [b.date, formatHour(b.hour), court(b.courtId)?.name ?? '', player(b.playerId)?.name ?? '', b.price, b.paid ? 'Pagado' : 'Pendiente', b.note]);
    const csv = toCSV([['Fecha', 'Hora', 'Cancha', 'Jugador', 'Precio', 'Estado', 'Nota'], ...rows]);
    navigator.clipboard
      .writeText(csv)
      .then(() => toast(`${rows.length} turnos copiados: pegalos en Excel o Google Sheets`))
      .catch(() => setCsvText(csv));
  };

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>Panel del club</h1>
          <p className="muted">Cómo viene {club.name} esta semana.</p>
        </div>
        <button className="btn ghost" onClick={exportCSV}>
          Copiar turnos (CSV)
        </button>
      </div>

      {clubs && club.inviteCode && <InviteCard name={club.name} code={club.inviteCode} />}

      <div className="kpis">
        <div className="kpi">
          <span>Cobrado hoy</span>
          <b>{fmtMoney(k.todayRev)}</b>
          <small>{k.todayCount} turnos reservados</small>
        </div>
        <div className="kpi">
          <span>Cobrado en el mes</span>
          <b>{fmtMoney(k.monthRev)}</b>
        </div>
        <div className="kpi">
          <span>Ocupación 7 días</span>
          <b>{Math.round(k.weekOcc * 100)}%</b>
          <small className={k.weekTrend >= 0 ? 'up' : 'down'}>
            {k.weekTrend >= 0 ? '▲' : '▼'} {Math.abs(Math.round(k.weekTrend * 100))}% vs. semana anterior
          </small>
        </div>
        <div className="kpi alert">
          <span>Por cobrar</span>
          <b>{fmtMoney(k.pendingTotal)}</b>
          <small>{k.pending.length} turnos ya jugados</small>
        </div>
      </div>

      <div className="two-col wide-left">
        <div className="card">
          <div className="section-bar">
            <h3>Ingresos · últimos 14 días</h3>
            <div className="legend inline">
              <span><i className="lg paid" /> Cobrado</span>
              <span><i className="lg pend" /> Pendiente</span>
            </div>
          </div>
          <div className="bars" role="img" aria-label="Ingresos diarios de los últimos 14 días">
            {revenue.rows.map((r) => (
              <div key={r.d} className="bar-col" title={`${formatDay(r.d)}: ${fmtMoney(r.paid)} cobrado, ${fmtMoney(r.pending)} pendiente`}>
                <div className="bar-stack">
                  <i className="bar pend" style={{ height: `${(r.pending / revenue.max) * 100}%` }} />
                  <i className="bar paid" style={{ height: `${(r.paid / revenue.max) * 100}%` }} />
                </div>
                <span className={`bar-label ${r.d === today ? 'today' : ''}`}>
                  {weekdayShort(r.d)[0].toUpperCase()}
                  <br />
                  {dayNum(r.d)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3>Mejores clientes · 30 días</h3>
          <ul className="suggest">
            {topPlayers.map(([id, v]) => {
              const p = player(id);
              if (!p) return null;
              return (
                <li key={id}>
                  <Avatar name={p.name} id={p.id} size={30} />
                  <div>
                    <strong>{p.name}</strong>
                    <span className="muted small">{v.n} turnos</span>
                  </div>
                  <b className="small">{fmtMoney(v.spent)}</b>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="card">
        <div className="section-bar">
          <h3>¿Cuándo se llena el club?</h3>
          <span className="muted small">Ocupación promedio · últimas 4 semanas</span>
        </div>
        <div className="heat-wrap">
          <div className="heat" style={{ gridTemplateColumns: `40px repeat(${hours.length}, minmax(22px, 1fr))` }}>
            <span />
            {hours.map((h) => (
              <span key={h} className="heat-h">{h}</span>
            ))}
            {WEEKDAYS.map((wd, i) => (
              <Fragment key={wd}>
                <span className="heat-d">{wd}</span>
                {hours.map((h) => {
                  const v = heat(i, h);
                  return (
                    <i
                      key={h}
                      className="heat-cell"
                      style={{ ['--v' as string]: v }}
                      title={`${wd} ${formatHour(h)}: ${Math.round(v * 100)}% ocupado`}
                    />
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
        <p className="hint">💡 Las franjas claras son ideales para promos: “mañanas a mitad de precio” o clases grupales.</p>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="section-bar">
            <h3>Cobros pendientes</h3>
            <span className="muted small">{k.pending.length} turnos</span>
          </div>
          <ul className="pending">
            {k.pending.slice(0, 8).map((b) => {
              const p = player(b.playerId);
              return (
                <li key={b.id}>
                  <div>
                    <strong>{p?.name ?? '—'}</strong>
                    <span className="muted small">
                      {formatDay(b.date)} {formatHour(b.hour)} · {court(b.courtId)?.name}
                    </span>
                  </div>
                  <b>{fmtMoney(b.price)}</b>
                  <button
                    className="btn tiny primary"
                    onClick={() => {
                      dispatch({ type: 'setPaid', id: b.id, paid: true });
                      toast(`Cobrado ${fmtMoney(b.price)} a ${p?.name ?? ''}`);
                    }}
                  >
                    Cobrar
                  </button>
                </li>
              );
            })}
            {k.pending.length === 0 && <li className="muted small">Todo cobrado 🎉</li>}
          </ul>
        </div>

        <div className="card">
          <div className="section-bar">
            <h3>Canchas y precios</h3>
            <button
              className="btn tiny ghost"
              onClick={() =>
                setEditCourt({ id: uid(), name: `Cancha ${courts.length + 1}`, surface: 'Polvo de ladrillo', indoor: false, price: 26000, peakPrice: 34000 })
              }
            >
              + Cancha
            </button>
          </div>
          <ul className="courts-list">
            {courts.map((c) => (
              <li key={c.id} onClick={() => setEditCourt(c)}>
                <div>
                  <strong>{c.name}</strong>
                  <span className="muted small">
                    {c.surface}
                    {c.indoor ? ' · techada' : ''}
                  </span>
                </div>
                <span className="small">
                  {fmtMoney(c.price)} <span className="muted">/ pico {fmtMoney(c.peakPrice)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card">
        <h3>Configuración</h3>
        <div className="settings">
          <label className="field">
            <span>Nombre del club</span>
            <ClubNameInput
              value={club.name}
              onCommit={(name) => {
                dispatch({ type: 'updateClub', club: { name } });
                toast('Nombre del club actualizado');
              }}
            />
          </label>
          <label className="field">
            <span>Abre</span>
            <select value={club.openHour} onChange={(e) => dispatch({ type: 'updateClub', club: { openHour: Number(e.target.value) } })}>
              {Array.from({ length: 12 }, (_, i) => i + 5).map((h) => (
                <option key={h} value={h}>{formatHour(h)}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Cierra</span>
            <select value={club.closeHour} onChange={(e) => dispatch({ type: 'updateClub', club: { closeHour: Number(e.target.value) } })}>
              {Array.from({ length: 10 }, (_, i) => i + 15).filter((h) => h > club.openHour).map((h) => (
                <option key={h} value={h}>{formatHour(h % 24)}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Hora pico desde</span>
            <select value={club.peakFrom} onChange={(e) => dispatch({ type: 'updateClub', club: { peakFrom: Number(e.target.value) } })}>
              {hours.map((h) => (
                <option key={h} value={h}>{formatHour(h)}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>WhatsApp del club</span>
            <WhatsappInput value={club.whatsapp} onCommit={(whatsapp) => dispatch({ type: 'updateClub', club: { whatsapp } })} />
          </label>
        </div>
        <div className="row wrap">
          <button className="btn ghost" onClick={() => setAddingPlayer(true)}>
            + Agregar socio/jugador
          </button>
          {clubs?.current && (
            <LeaveClub onLeave={() => clubs.leave(clubs.current!)} name={club.name} />
          )}
          {mode === 'local' && (!confirmReset ? (
            <button className="btn danger-ghost" onClick={() => setConfirmReset(true)}>
              Restaurar datos de demo
            </button>
          ) : (
            <button
              className="btn danger"
              onClick={() => {
                dispatch({ type: 'reset' });
                setConfirmReset(false);
                toast('Datos de demo restaurados', 'warn');
              }}
            >
              Sí, borrar todo y restaurar
            </button>
          ))}
        </div>
      </div>

      {clubs && <Admins />}

      {editCourt && <CourtEditor court={editCourt} onClose={() => setEditCourt(null)} />}
      {addingPlayer && <AddPlayer onClose={() => setAddingPlayer(false)} />}
      {csvText !== null && (
        <Modal title="Turnos en CSV" onClose={() => setCsvText(null)}>
          <p className="hint">Seleccioná todo, copialo y pegalo en Excel o Google Sheets.</p>
          <textarea className="csv-box" readOnly rows={12} value={csvText} onFocus={(e) => e.currentTarget.select()} />
        </Modal>
      )}
    </section>
  );
}


function CourtEditor({ court, onClose }: { court: Court; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const toast = useToast();
  const [c, setC] = useState(court);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const exists = state.courts.some((x) => x.id === court.id);
  const futureBookings = state.bookings.filter((b) => b.courtId === court.id && b.date >= todayISO()).length;

  return (
    <Modal
      title={exists ? `Editar ${court.name}` : 'Nueva cancha'}
      onClose={onClose}
      footer={
        <>
          {exists && state.courts.length > 1 && (
            <button
              className="btn danger-ghost"
              onClick={() => {
                if (futureBookings && !confirmDelete) return setConfirmDelete(true);
                dispatch({ type: 'removeCourt', id: court.id });
                toast('Cancha eliminada', 'warn');
                onClose();
              }}
            >
              {confirmDelete ? `Sí, eliminar y cancelar ${futureBookings} turnos` : 'Eliminar'}
            </button>
          )}
          <button
            className="btn primary"
            disabled={!c.name.trim() || c.price <= 0 || c.peakPrice <= 0}
            onClick={() => {
              dispatch({ type: 'upsertCourt', court: { ...c, name: c.name.trim() } });
              toast(exists ? 'Cancha actualizada' : 'Cancha agregada');
              onClose();
            }}
          >
            Guardar
          </button>
        </>
      }
    >
      <label className="field">
        <span>Nombre</span>
        <input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} />
      </label>
      <div className="row">
        <label className="field">
          <span>Superficie</span>
          <select value={c.surface} onChange={(e) => setC({ ...c, surface: e.target.value as Surface })}>
            {(['Polvo de ladrillo', 'Cemento', 'Sintético'] as Surface[]).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="check" style={{ alignSelf: 'end' }}>
          <input type="checkbox" checked={c.indoor} onChange={(e) => setC({ ...c, indoor: e.target.checked })} />
          <span>Techada</span>
        </label>
      </div>
      <div className="row">
        <label className="field">
          <span>Precio normal</span>
          <input type="number" min={0} step={500} value={c.price} onChange={(e) => setC({ ...c, price: Number(e.target.value) })} />
        </label>
        <label className="field">
          <span>Precio hora pico</span>
          <input type="number" min={0} step={500} value={c.peakPrice} onChange={(e) => setC({ ...c, peakPrice: Number(e.target.value) })} />
        </label>
      </div>
      <p className="hint">Los cambios de precio aplican a las reservas nuevas.</p>
    </Modal>
  );
}

function AddPlayer({ onClose }: { onClose: () => void }) {
  const { dispatch } = useStore();
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [level, setLevel] = useState(1200);
  return (
    <Modal
      title="Nuevo jugador"
      onClose={onClose}
      footer={
        <button
          className="btn primary"
          disabled={name.trim().length < 3}
          onClick={() => {
            dispatch({ type: 'addPlayer', player: { id: uid(), name: name.trim(), phone: phone.trim(), baseRating: level, joinedAt: todayISO(), isMember: true } });
            toast(`${name.trim()} se sumó al club 👋`);
            onClose();
          }}
        >
          Agregar
        </button>
      }
    >
      <label className="field">
        <span>Nombre y apellido</span>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>WhatsApp (opcional)</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+54 9 11 …" inputMode="tel" />
      </label>
      <div className="field">
        <span>Nivel inicial</span>
        <div className="seg">
          {[
            ['Principiante', 1000],
            ['Intermedio', 1200],
            ['Avanzado', 1400],
            ['Competitivo', 1550],
          ].map(([l, v]) => (
            <button key={l} className={level === v ? 'on' : ''} onClick={() => setLevel(v as number)}>
              {l}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/** Guarda el nombre al salir del campo o con Enter (no en cada tecla). */
function ClubNameInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const shown = focused ? draft : value;
  const commit = () => {
    setFocused(false);
    const v = draft.trim();
    if (v && v !== value) onCommit(v);
  };
  return (
    <input
      id="club-name"
      value={shown}
      onFocus={() => {
        setDraft(value);
        setFocused(true);
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
    />
  );
}

/** Link y código para que los socios se sumen al club. */
function InviteCard({ name, code }: { name: string; code: string }) {
  const toast = useToast();
  const link = `${location.origin}${location.pathname}?club=${code}`;
  const copy = () =>
    navigator.clipboard
      .writeText(link)
      .then(() => toast('Link copiado: mandáselo a tus socios'))
      .catch(() => toast('No se pudo copiar. Seleccioná el link y copialo a mano.', 'warn'));
  return (
    <div className="card invite-card">
      <div className="invite-code" aria-label={`Código ${code.split('').join(' ')}`}>
        {code}
      </div>
      <div>
        <h3>Invitá a los socios</h3>
        <p className="muted small" style={{ margin: 0 }}>
          Quien abra este link crea su cuenta y entra directo a {name}. También pueden poner el código a mano.
        </p>
        <p className="invite-link">{link}</p>
        <div className="row">
          <button className="btn primary tiny" onClick={copy}>
            Copiar link
          </button>
          <a
            className="btn whatsapp tiny"
            target="_blank"
            rel="noreferrer"
            href={waLink(`🎾 Sumate a ${name} en Saque para reservar canchas y armar partidos: ${link}`)}
          >
            Mandar por WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

function LeaveClub({ name, onLeave }: { name: string; onLeave: () => Promise<void> }) {
  const [sure, setSure] = useState(false);
  const toast = useToast();
  return sure ? (
    <button
      className="btn danger"
      onClick={() =>
        onLeave()
          .then(() => toast(`Saliste de ${name}`, 'warn'))
          .catch((e: Error) => toast(e.message, 'warn'))
      }
    >
      Sí, salir de {name}
    </button>
  ) : (
    <button className="btn danger-ghost" onClick={() => setSure(true)}>
      Salir de este club
    </button>
  );
}

function WhatsappInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      id="club-whatsapp"
      value={draft ?? value}
      placeholder="+54 9 11 …"
      inputMode="tel"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft.trim() !== value) onCommit(draft.trim());
        setDraft(null);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
    />
  );
}

/** Quiénes administran el club (ven la caja, cobran cuotas, cambian canchas y precios). */
function Admins() {
  const { state, clubs, session } = useStore();
  const toast = useToast();
  const [roles, setRoles] = useState<{ userId: string; role: 'admin' | 'socio' }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    clubs
      ?.members()
      .then((r) => alive && setRoles(r))
      .catch(() => alive && setRoles([]));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubs?.current]);

  if (!clubs) return null;
  const withAccount = state.players.filter((p) => p.userId);
  return (
    <div className="card">
      <div className="section-bar">
        <h3>Administradores</h3>
        <span className="muted small">Ven la caja, cobran cuotas y cambian canchas y precios.</span>
      </div>
      {roles === null ? (
        <p className="muted small">Cargando…</p>
      ) : withAccount.length === 0 ? (
        <p className="muted small">Cuando los socios se sumen con su cuenta, vas a poder nombrar a otros administradores.</p>
      ) : (
        <ul className="suggest">
          {withAccount.map((p) => {
            const role = roles.find((r) => r.userId === p.userId)?.role ?? 'socio';
            const isMe = p.userId === session?.userId;
            return (
              <li key={p.id}>
                <Avatar name={p.name} id={p.id} size={30} />
                <div>
                  <strong>
                    {p.name}
                    {isMe ? ' (vos)' : ''}
                  </strong>
                  <span className="muted small">{role === 'admin' ? 'Administrador' : 'Socio'}</span>
                </div>
                {!isMe && (
                  <button
                    className={`btn tiny ${role === 'admin' ? 'ghost' : 'primary'}`}
                    disabled={busy === p.userId}
                    onClick={async () => {
                      const next = role === 'admin' ? 'socio' : 'admin';
                      setBusy(p.userId!);
                      try {
                        await clubs.setRole(p.userId!, next);
                        setRoles(await clubs.members());
                        toast(next === 'admin' ? `${p.name} ahora es administrador` : `${p.name} ya no es administrador`);
                      } catch (e) {
                        toast((e as Error).message, 'warn');
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {role === 'admin' ? 'Quitar admin' : 'Hacer admin'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
