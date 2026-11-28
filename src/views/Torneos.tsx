import { useState } from 'react';
import { buildBracket, championOf, isPlayable, propagate, roundName, roundsOf } from '../bracket';
import { firstName, fmtMoney, formatDay, todayISO, uid, waLink } from '../lib';
import { useStore } from '../store';
import type { BracketMatch, Tournament } from '../types';
import { Avatar, Empty, Modal, useToast } from '../ui';

const STATUS: Record<Tournament['status'], { label: string; cls: string }> = {
  inscripcion: { label: 'Inscripción abierta', cls: 'warn' },
  en_curso: { label: 'En juego', cls: 'ok' },
  terminado: { label: 'Terminado', cls: '' },
};

export default function Torneos() {
  const { state, isAdmin } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const list = [...state.tournaments].sort((a, b) => {
    const order = { en_curso: 0, inscripcion: 1, terminado: 2 };
    return order[a.status] - order[b.status] || (a.startDate < b.startDate ? 1 : -1);
  });
  const open = state.tournaments.find((t) => t.id === openId);

  if (open) return <TournamentDetail t={open} onBack={() => setOpenId(null)} />;

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>Torneos</h1>
          <p className="muted">Inscripción, cuadro y resultados de los torneos del club.</p>
        </div>
        {isAdmin && (
          <button className="btn primary" onClick={() => setCreating(true)}>
            + Nuevo torneo
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <Empty
          icon="🏆"
          title="Todavía no hay torneos"
          text={isAdmin ? 'Creá el primero: los socios se anotan desde la app y vos armás el cuadro con un toque.' : 'Cuando el club organice un torneo, te vas a poder anotar acá.'}
        />
      ) : (
        <div className="tour-grid">
          {list.map((t) => {
            const champ = championOf(t.bracket);
            const champName = champ && state.players.find((p) => p.id === champ)?.name;
            return (
              <button key={t.id} className="card tour-card" onClick={() => setOpenId(t.id)}>
                <div className="tour-card-top">
                  <span className={`pill ${STATUS[t.status].cls}`}>{STATUS[t.status].label}</span>
                  <span className="muted small">{formatDay(t.startDate)}</span>
                </div>
                <strong className="tour-name">{t.name}</strong>
                <span className="muted small">
                  {t.category || 'Sin categoría'} · {t.players.length} inscriptos
                  {t.entryFee ? ` · ${fmtMoney(t.entryFee)}` : ' · gratis'}
                </span>
                {t.status === 'terminado' && champName && <span className="champ">🏆 Campeón: {champName}</span>}
              </button>
            );
          })}
        </div>
      )}

      {creating && (
        <TournamentEditor
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setOpenId(id);
          }}
        />
      )}
    </section>
  );
}

function TournamentDetail({ t, onBack }: { t: Tournament; onBack: () => void }) {
  const { state, dispatch, isAdmin, me, player } = useStore();
  const toast = useToast();
  const [adding, setAdding] = useState('');
  const [result, setResult] = useState<BracketMatch | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const save = (patch: Partial<Tournament>) => dispatch({ type: 'upsertTournament', tournament: { ...t, ...patch } });
  const name = (id?: string) => (id ? (player(id)?.name ?? 'Jugador eliminado') : '');
  const iAmIn = t.players.includes(me.id);
  const canJoin = me.id !== '__guest' && t.status === 'inscripcion';
  const rounds = roundsOf(t.bracket);
  const champ = championOf(t.bracket);
  const notInscribed = state.players.filter((p) => !t.players.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  const collected = t.paid.length * t.entryFee;

  return (
    <section className="view">
      <button className="link-btn back" onClick={onBack}>
        ‹ Todos los torneos
      </button>
      <div className="view-head">
        <div>
          <span className={`pill ${STATUS[t.status].cls}`}>{STATUS[t.status].label}</span>
          <h1>{t.name}</h1>
          <p className="muted">
            {t.category || 'Sin categoría'} · empieza el {formatDay(t.startDate).toLowerCase()} · inscripción {t.entryFee ? fmtMoney(t.entryFee) : 'gratis'}
          </p>
        </div>
        <div className="head-actions">
          <a
            className="btn whatsapp"
            target="_blank"
            rel="noreferrer"
            href={waLink(
              t.status === 'inscripcion'
                ? `🏆 *${t.name}* en ${state.club.name}\n${t.category ? t.category + ' · ' : ''}Arranca el ${formatDay(t.startDate).toLowerCase()}.\nInscripción: ${t.entryFee ? fmtMoney(t.entryFee) : 'gratis'}. ¡Anotate desde la app!`
                : `🏆 *${t.name}* — ${state.club.name}\n${champ ? `¡Campeón: ${name(champ)}! 🎉` : 'Mirá el cuadro y los resultados en la app.'}`,
            )}
          >
            Compartir
          </a>
          {isAdmin && (
            <button className="btn ghost" onClick={() => setEditing(true)}>
              Editar
            </button>
          )}
        </div>
      </div>

      {champ && (
        <div className="champ-banner">
          <span aria-hidden>🏆</span>
          <div>
            <span className="eyebrow">Campeón</span>
            <strong>{name(champ)}</strong>
          </div>
        </div>
      )}

      {t.status === 'inscripcion' && (
        <div className="two-col">
          <div className="card">
            <div className="section-bar">
              <h3>Inscriptos ({t.players.length})</h3>
              {isAdmin && t.entryFee > 0 && (
                <span className="muted small">
                  Cobrado {fmtMoney(collected)} de {fmtMoney(t.players.length * t.entryFee)}
                </span>
              )}
            </div>
            {t.players.length === 0 ? (
              <p className="muted small">Nadie se anotó todavía.</p>
            ) : (
              <ul className="suggest">
                {t.players.map((pid) => {
                  const paid = t.paid.includes(pid);
                  return (
                    <li key={pid}>
                      <Avatar name={name(pid)} id={pid} size={30} />
                      <div>
                        <strong>
                          {name(pid)}
                          {pid === me.id ? ' (vos)' : ''}
                        </strong>
                        {t.entryFee > 0 && <span className={`small ${paid ? 'up' : 'muted'}`}>{paid ? '✓ Inscripción paga' : 'Falta pagar'}</span>}
                      </div>
                      {isAdmin && t.entryFee > 0 && (
                        <button
                          className={`btn tiny ${paid ? 'ghost' : 'primary'}`}
                          onClick={() => {
                            save({ paid: paid ? t.paid.filter((x) => x !== pid) : [...t.paid, pid] });
                            if (!paid) toast(`Inscripción cobrada a ${firstName(name(pid))}`);
                          }}
                        >
                          {paid ? 'Anular' : 'Cobrar'}
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          className="icon-btn"
                          aria-label={`Sacar a ${name(pid)}`}
                          onClick={() => save({ players: t.players.filter((x) => x !== pid), paid: t.paid.filter((x) => x !== pid) })}
                        >
                          ✕
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <aside>
            {canJoin && (
              <div className="card">
                <h3>{iAmIn ? 'Ya estás anotado/a ✅' : '¿Jugás?'}</h3>
                {iAmIn ? (
                  <button className="btn ghost full" onClick={() => dispatch({ type: 'joinTournament', id: t.id, playerId: me.id, leave: true })}>
                    Darme de baja
                  </button>
                ) : (
                  <button
                    className="btn primary full"
                    onClick={() => {
                      dispatch({ type: 'joinTournament', id: t.id, playerId: me.id, leave: false });
                      toast('¡Te anotaste! 🎾');
                    }}
                  >
                    Inscribirme
                  </button>
                )}
              </div>
            )}
            {isAdmin && (
              <div className="card">
                <h3>Inscribir a un socio</h3>
                <div className="row">
                  <select id="tour-add" value={adding} onChange={(e) => setAdding(e.target.value)}>
                    <option value="">Elegí un jugador…</option>
                    {notInscribed.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn primary"
                    disabled={!adding}
                    onClick={() => {
                      save({ players: [...t.players, adding] });
                      setAdding('');
                    }}
                  >
                    Agregar
                  </button>
                </div>
                <hr />
                <h3>Cerrar inscripción</h3>
                <p className="muted small">Se sortea el cuadro de eliminación directa. Si no son potencia de 2, algunos pasan libres a la segunda ronda.</p>
                <button
                  className="btn primary full"
                  disabled={t.players.length < 2}
                  onClick={() => {
                    save({ status: 'en_curso', bracket: buildBracket(t.players) });
                    toast('Cuadro sorteado. ¡A jugar! 🎾');
                  }}
                >
                  Sortear cuadro y empezar
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {t.status !== 'inscripcion' && (
        <div className="bracket-wrap">
          <div className="bracket" style={{ gridTemplateColumns: `repeat(${rounds}, minmax(190px, 1fr))` }}>
            {Array.from({ length: rounds }, (_, i) => i + 1).map((r) => (
              <div key={r} className="bracket-round">
                <h4>{roundName(r, rounds)}</h4>
                <div className="bracket-matches">
                  {t.bracket
                    .filter((m) => m.round === r)
                    .map((m) => {
                      const playable = isPlayable(m);
                      const bye = r === 1 && !!m.winner && !playable;
                      return (
                        <button
                          key={m.id}
                          className={`bmatch ${m.winner ? 'done' : ''} ${playable && !m.winner ? 'pending' : ''}`}
                          disabled={!isAdmin || !playable || t.status === 'terminado'}
                          onClick={() => setResult(m)}
                        >
                          {[m.a, m.b].map((pid, k) => (
                            <span key={k} className={`bplayer ${pid && m.winner === pid ? 'win' : ''} ${pid && m.winner && m.winner !== pid ? 'lose' : ''}`}>
                              {pid ? name(pid) : bye ? 'Libre' : '—'}
                            </span>
                          ))}
                          {m.score && <span className="bscore">{m.score}</span>}
                          {isAdmin && playable && !m.winner && t.status !== 'terminado' && <span className="bcta">Cargar resultado</span>}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isAdmin && t.status !== 'inscripcion' && t.entryFee > 0 && (
        <p className="muted small">
          Inscripciones cobradas: {t.paid.length}/{t.players.length} ({fmtMoney(collected)}). Se suman solas a la Caja del mes del torneo.
        </p>
      )}

      {isAdmin && (
        <div className="row wrap">
          {t.status === 'en_curso' && (
            <button
              className="btn ghost"
              onClick={() => {
                save({ status: 'inscripcion', bracket: [] });
                toast('Volviste a abrir la inscripción', 'warn');
              }}
            >
              Volver a inscripción (borra el cuadro)
            </button>
          )}
          {!confirmDelete ? (
            <button className="btn danger-ghost" onClick={() => setConfirmDelete(true)}>
              Borrar torneo
            </button>
          ) : (
            <button
              className="btn danger"
              onClick={() => {
                dispatch({ type: 'deleteTournament', id: t.id });
                toast('Torneo borrado', 'warn');
                onBack();
              }}
            >
              Sí, borrar {t.name}
            </button>
          )}
        </div>
      )}

      {result && (
        <ResultModal
          match={result}
          name={name}
          onClose={() => setResult(null)}
          onSave={(winner, score) => {
            const bracket = propagate(t.bracket.map((m) => (m.id === result.id ? { ...m, winner, score } : m)));
            const finished = !!championOf(bracket);
            save({ bracket, status: finished ? 'terminado' : 'en_curso' });
            toast(finished ? `🏆 ¡${name(winner)} es campeón/a!` : `Ganó ${firstName(name(winner))}`);
            setResult(null);
          }}
        />
      )}
      {editing && <TournamentEditor tournament={t} onClose={() => setEditing(false)} />}
    </section>
  );
}

function ResultModal({
  match,
  name,
  onClose,
  onSave,
}: {
  match: BracketMatch;
  name: (id?: string) => string;
  onClose: () => void;
  onSave: (winner: string, score: string) => void;
}) {
  const [winner, setWinner] = useState<string | undefined>(match.winner);
  const [score, setScore] = useState(match.score ?? '');
  return (
    <Modal
      title="Resultado del partido"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={!winner} onClick={() => onSave(winner!, score.trim())}>
            Guardar
          </button>
        </>
      }
    >
      <p className="muted small">¿Quién ganó?</p>
      <div className="versus">
        {[match.a!, match.b!].map((pid) => (
          <button key={pid} className={`vs-side ${winner === pid ? 'won' : ''}`} onClick={() => setWinner(pid)}>
            <Avatar name={name(pid)} id={pid} size={40} />
            <strong>{name(pid)}</strong>
            <span className="small">{winner === pid ? '🏆 Ganó' : 'Elegir'}</span>
          </button>
        ))}
      </div>
      <label className="field">
        <span>Resultado (opcional)</span>
        <input id="result-score" value={score} onChange={(e) => setScore(e.target.value)} placeholder="Ej: 6-4 3-6 10-7" />
      </label>
    </Modal>
  );
}

function TournamentEditor({ tournament, onClose, onCreated }: { tournament?: Tournament; onClose: () => void; onCreated?: (id: string) => void }) {
  const { dispatch } = useStore();
  const toast = useToast();
  const [t, setT] = useState<Tournament>(
    tournament ?? {
      id: uid(),
      name: '',
      category: '',
      startDate: todayISO(),
      entryFee: 0,
      status: 'inscripcion',
      players: [],
      paid: [],
      bracket: [],
      createdAt: Date.now(),
    },
  );
  return (
    <Modal
      title={tournament ? 'Editar torneo' : 'Nuevo torneo'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={t.name.trim().length < 3}
            onClick={() => {
              dispatch({ type: 'upsertTournament', tournament: { ...t, name: t.name.trim(), category: t.category.trim() } });
              toast(tournament ? 'Torneo actualizado' : 'Torneo creado: ya se pueden anotar 🏆');
              if (onCreated) onCreated(t.id);
              else onClose();
            }}
          >
            {tournament ? 'Guardar' : 'Crear torneo'}
          </button>
        </>
      }
    >
      <label className="field">
        <span>Nombre</span>
        <input id="tour-name" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} placeholder="Ej: Torneo de Verano" />
      </label>
      <label className="field">
        <span>Categoría (opcional)</span>
        <input id="tour-cat" value={t.category} onChange={(e) => setT({ ...t, category: e.target.value })} placeholder="Ej: Single · Tercera, Dobles mixto…" />
      </label>
      <div className="row">
        <label className="field">
          <span>Fecha de inicio</span>
          <input id="tour-date" type="date" value={t.startDate} onChange={(e) => setT({ ...t, startDate: e.target.value })} />
        </label>
        <label className="field">
          <span>Inscripción ($)</span>
          <input
            id="tour-fee"
            type="number"
            min={0}
            step={500}
            inputMode="numeric"
            value={t.entryFee || ''}
            placeholder="0 = gratis"
            onChange={(e) => setT({ ...t, entryFee: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
          />
        </label>
      </div>
    </Modal>
  );
}
