import { useMemo, useState } from 'react';
import { CATEGORIES, category, eloDelta, formatDay, todayISO, uid } from '../lib';
import { useStore } from '../store';
import type { Player } from '../types';
import { Avatar, CategoryBadge, Modal, Sparkline, useToast } from '../ui';

export default function Ranking() {
  const { state, stats, me } = useStore();
  const [cat, setCat] = useState<string>('Todas');
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<Player | null>(null);

  const rows = useMemo(
    () =>
      state.players
        .map((p) => ({ p, s: stats.get(p.id)! }))
        .sort((a, b) => b.s.rating - a.s.rating)
        .map((r, i) => ({ ...r, pos: i + 1 })),
    [state.players, stats],
  );
  const mine = rows.find((r) => r.p.id === me.id);
  const filtered = cat === 'Todas' ? rows : rows.filter((r) => category(r.s.rating) === cat);

  const recent = [...state.matches]
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
    .slice(0, 6);

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>Ranking del club</h1>
          <p className="muted">Puntaje tipo ELO: ganarle a alguien mejor rankeado suma más.</p>
        </div>
        <button className="btn primary" onClick={() => setLoading(true)}>
          + Cargar resultado
        </button>
      </div>

      {mine && (
        <button className="me-card" onClick={() => setProfile(mine.p)}>
          <div className="me-pos">#{mine.pos}</div>
          <div className="me-main">
            <span className="eyebrow">Tu posición</span>
            <strong>
              {mine.s.rating} pts <CategoryBadge rating={mine.s.rating} />
            </strong>
            <span className="muted small">
              {mine.s.wins}G · {mine.s.losses}P ·{' '}
              <span className={mine.s.last30 >= 0 ? 'up' : 'down'}>
                {mine.s.last30 >= 0 ? '▲' : '▼'} {Math.abs(mine.s.last30)} en 30 días
              </span>
            </span>
          </div>
          <div className="me-spark">
            <Sparkline values={mine.s.history.map((h) => h.rating)} height={48} />
          </div>
        </button>
      )}

      <div className="two-col">
        <div>
          <div className="chips">
            {['Todas', ...CATEGORIES.map((c) => c.name)].map((c) => (
              <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="card flush">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Jugador</th>
                  <th className="num">Pts</th>
                  <th className="num hide-sm">G–P</th>
                  <th className="hide-sm">Racha</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ p, s, pos }) => (
                  <tr key={p.id} className={p.id === me.id ? 'me-row' : ''} onClick={() => setProfile(p)}>
                    <td className="pos">{pos <= 3 ? ['🥇', '🥈', '🥉'][pos - 1] : pos}</td>
                    <td>
                      <div className="player-cell">
                        <Avatar name={p.name} id={p.id} size={30} />
                        <div>
                          <strong>{p.name}</strong>
                          <CategoryBadge rating={s.rating} />
                        </div>
                      </div>
                    </td>
                    <td className="num">
                      <b>{s.rating}</b>
                      {s.last30 !== 0 && (
                        <span className={`delta ${s.last30 > 0 ? 'up' : 'down'}`}>
                          {s.last30 > 0 ? '+' : ''}
                          {s.last30}
                        </span>
                      )}
                    </td>
                    <td className="num hide-sm">
                      {s.wins}–{s.losses}
                    </td>
                    <td className="hide-sm">
                      <span className="form">
                        {s.form.map((f, i) => (
                          <i key={i} className={f === 'G' ? 'w' : 'l'}>
                            {f}
                          </i>
                        ))}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <aside>
          <div className="card">
            <h3>Últimos resultados</h3>
            <ul className="results">
              {recent.map((m) => {
                const w = state.players.find((p) => p.id === m.winnerId);
                const l = state.players.find((p) => p.id === m.loserId);
                return (
                  <li key={m.id}>
                    <div>
                      <b>{w?.name}</b> le ganó a {l?.name}
                    </div>
                    <span className="muted small">
                      {m.score} · {formatDay(m.date)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="card">
            <h3>Categorías</h3>
            <ul className="cat-list">
              {CATEGORIES.map((c, i) => (
                <li key={c.name}>
                  <span className={`cat cat-${c.name.toLowerCase()}`}>{c.name}</span>
                  <span className="muted small">
                    {i === 0 ? `${c.min}+ pts` : `${c.min}–${CATEGORIES[i - 1].min - 1} pts`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {loading && <LoadResult onClose={() => setLoading(false)} />}
      {profile && <PlayerProfile player={profile} onClose={() => setProfile(null)} />}
    </section>
  );
}

function LoadResult({ onClose }: { onClose: () => void }) {
  const { state, dispatch, stats, me } = useStore();
  const toast = useToast();
  const [a, setA] = useState(me.id);
  const [b, setB] = useState(state.players.find((p) => p.id !== me.id)?.id ?? '');
  const [winner, setWinner] = useState<'a' | 'b'>('a');
  const [score, setScore] = useState('');
  const [date, setDate] = useState(todayISO());

  const ra = stats.get(a)?.rating ?? 1200;
  const rb = stats.get(b)?.rating ?? 1200;
  const delta = winner === 'a' ? eloDelta(ra, rb) : eloDelta(rb, ra);
  const valid = a && b && a !== b && /^\s*\d+-\d+(\s+\d+-\d+){0,4}\s*$/.test(score);
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '';

  return (
    <Modal
      title="Cargar resultado"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={!valid}
            onClick={() => {
              dispatch({
                type: 'addMatch',
                match: {
                  id: uid(),
                  date,
                  winnerId: winner === 'a' ? a : b,
                  loserId: winner === 'a' ? b : a,
                  score: score.trim().replace(/\s+/g, ' '),
                  createdAt: Date.now(),
                },
              });
              toast(`Resultado cargado: ${name(winner === 'a' ? a : b)} +${delta} pts`);
              onClose();
            }}
          >
            Guardar resultado
          </button>
        </>
      }
    >
      <div className="versus">
        {(['a', 'b'] as const).map((side) => {
          const val = side === 'a' ? a : b;
          const set = side === 'a' ? setA : setB;
          const r = side === 'a' ? ra : rb;
          const won = winner === side;
          return (
            <div key={side} className={`vs-side ${won ? 'won' : ''}`}>
              <select value={val} onChange={(e) => set(e.target.value)}>
                {state.players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="muted small">{r} pts</span>
              <button className={`btn ${won ? 'primary' : 'ghost'} tiny`} onClick={() => setWinner(side)}>
                {won ? '🏆 Ganó' : 'Ganó este'}
              </button>
              {valid && (
                <span className={won ? 'up' : 'down'}>
                  {won ? '+' : '−'}
                  {delta} pts
                </span>
              )}
            </div>
          );
        })}
      </div>
      {a === b && <p className="hint warn">Elegí dos jugadores distintos.</p>}
      <div className="row">
        <label className="field">
          <span>Resultado (del ganador)</span>
          <input value={score} onChange={(e) => setScore(e.target.value)} placeholder="6-4 3-6 10-7" />
        </label>
        <label className="field">
          <span>Fecha</span>
          <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
    </Modal>
  );
}

function PlayerProfile({ player, onClose }: { player: Player; onClose: () => void }) {
  const { state, stats, me, dispatch, mode } = useStore();
  const toast = useToast();
  const s = stats.get(player.id)!;
  const matches = state.matches
    .filter((m) => m.winnerId === player.id || m.loserId === player.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const h2h =
    player.id !== me.id
      ? matches.reduce(
          (acc, m) => {
            if (m.winnerId === me.id) acc.me++;
            else if (m.loserId === me.id) acc.them++;
            return acc;
          },
          { me: 0, them: 0 },
        )
      : null;
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—';
  const winRate = s.wins + s.losses ? Math.round((s.wins / (s.wins + s.losses)) * 100) : 0;

  return (
    <Modal
      title={
        <span className="profile-title">
          <Avatar name={player.name} id={player.id} size={40} /> {player.name}
        </span>
      }
      onClose={onClose}
    >
      <div className="kpis small-kpis">
        <div className="kpi">
          <span>Puntaje</span>
          <b>{s.rating}</b>
          <CategoryBadge rating={s.rating} />
        </div>
        <div className="kpi">
          <span>Partidos</span>
          <b>{s.wins + s.losses}</b>
          <small>
            {s.wins}G · {s.losses}P
          </small>
        </div>
        <div className="kpi">
          <span>Efectividad</span>
          <b>{winRate}%</b>
        </div>
      </div>
      <Sparkline values={s.history.map((h) => h.rating)} height={70} />
      {h2h && (h2h.me || h2h.them) ? (
        <p className="h2h">
          Mano a mano con vos: <b>{h2h.me}</b> – <b>{h2h.them}</b>
        </p>
      ) : null}
      <h4>Historial</h4>
      <ul className="results">
        {matches.slice(0, 8).map((m) => {
          const won = m.winnerId === player.id;
          return (
            <li key={m.id}>
              <div>
                <span className={`wl ${won ? 'w' : 'l'}`}>{won ? 'G' : 'P'}</span> vs {name(won ? m.loserId : m.winnerId)}
              </div>
              <span className="muted small">
                {m.score} · {formatDay(m.date)}
              </span>
            </li>
          );
        })}
        {matches.length === 0 && <li className="muted small">Sin partidos todavía.</li>}
      </ul>
      {mode === 'local' && player.id !== me.id && (
        <button
          className="btn ghost full"
          onClick={() => {
            dispatch({ type: 'setMe', id: player.id });
            toast(`Ahora estás usando la app como ${player.name}`);
            onClose();
          }}
        >
          Usar la app como {player.name.split(' ')[0]} (demo)
        </button>
      )}
    </Modal>
  );
}
