import { useEffect, useState } from 'react';
import { useStore } from './store';
import { Avatar } from './ui';
import Club from './views/Club';
import Partidos from './views/Partidos';
import Ranking from './views/Ranking';
import Turnos from './views/Turnos';

type Tab = 'turnos' | 'partidos' | 'ranking' | 'club';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'turnos', label: 'Turnos', icon: '📅' },
  { id: 'partidos', label: 'Partidos', icon: '🤝' },
  { id: 'ranking', label: 'Ranking', icon: '🏆' },
  { id: 'club', label: 'Club', icon: '📊' },
];

const readHash = (): Tab => {
  const h = location.hash.replace('#', '') as Tab;
  return TABS.some((t) => t.id === h) ? h : 'turnos';
};

export default function App() {
  const { state, dispatch, me } = useStore();
  const [tab, setTab] = useState<Tab>(readHash);

  useEffect(() => {
    const onHash = () => setTab(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title = `${state.club.name} · Saque`;
  }, [state.club.name]);

  const go = (t: Tab) => {
    location.hash = t;
    setTab(t);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="logo" aria-hidden>
            <svg viewBox="0 0 32 32" width="30" height="30">
              <circle cx="16" cy="16" r="14" className="logo-ball" />
              <path d="M5 9c6 3 6 11 0 14M27 9c-6 3-6 11 0 14" className="logo-seam" />
            </svg>
          </span>
          <div>
            <strong>Saque</strong>
            <span>{state.club.name}</span>
          </div>
        </div>
        <nav className="nav">
          {TABS.map((t) => (
            <a
              key={t.id}
              href={`#${t.id}`}
              className={tab === t.id ? 'on' : ''}
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                go(t.id);
              }}
            >
              <span className="nav-icon" aria-hidden>
                {t.icon}
              </span>
              {t.label}
            </a>
          ))}
        </nav>
        <label className="whoami">
          <Avatar name={me.name} id={me.id} size={32} />
          <div>
            <span className="muted small">Jugando como</span>
            <select value={me.id} onChange={(e) => dispatch({ type: 'setMe', id: e.target.value })} aria-label="Cambiar de jugador">
              {state.players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </label>
      </aside>

      <main className="main">
        {tab === 'turnos' && <Turnos />}
        {tab === 'partidos' && <Partidos />}
        {tab === 'ranking' && <Ranking />}
        {tab === 'club' && <Club />}
      </main>
    </div>
  );
}
