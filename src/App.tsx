import { useEffect, useState } from 'react';
import { useStore } from './store';
import { Avatar } from './ui';
import { AuthScreen, ClubSetup, InviteScreen, Loading, Onboarding } from './views/Auth';
import Caja from './views/Caja';
import Club from './views/Club';
import Hoy from './views/Hoy';
import MiClub from './views/MiClub';
import Partidos from './views/Partidos';
import Ranking from './views/Ranking';
import Socios from './views/Socios';
import Turnos from './views/Turnos';

type Tab = 'hoy' | 'turnos' | 'socios' | 'caja' | 'partidos' | 'ranking' | 'club' | 'mi-club';

const ADMIN_TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'hoy', label: 'Hoy', icon: '☀️' },
  { id: 'turnos', label: 'Turnos', icon: '📅' },
  { id: 'socios', label: 'Socios', icon: '👥' },
  { id: 'caja', label: 'Caja', icon: '💰' },
  { id: 'partidos', label: 'Partidos', icon: '🤝' },
  { id: 'ranking', label: 'Ranking', icon: '🏆' },
  { id: 'club', label: 'Club', icon: '⚙️' },
];

const PLAYER_TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'turnos', label: 'Turnos', icon: '📅' },
  { id: 'partidos', label: 'Partidos', icon: '🤝' },
  { id: 'ranking', label: 'Ranking', icon: '🏆' },
  { id: 'mi-club', label: 'Mi club', icon: '🏠' },
];

const readHash = (): Tab | null => {
  const h = location.hash.replace('#', '') as Tab;
  return [...ADMIN_TABS, ...PLAYER_TABS].some((t) => t.id === h) ? h : null;
};

function Account() {
  const { state, dispatch, me, mode, auth, session, readOnly, clubs, isAdmin } = useStore();
  if (mode === 'local') {
    return (
      <label className="whoami">
        <Avatar name={me.name} id={me.id} size={32} />
        <div>
          <span className="muted small">Demo · jugando como</span>
          <select value={me.id} onChange={(e) => dispatch({ type: 'setMe', id: e.target.value })} aria-label="Cambiar de jugador">
            {state.players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </label>
    );
  }
  return (
    <div className="whoami">
      <Avatar name={me.name} id={me.id} size={32} />
      <div>
        <span className="muted small">
          {readOnly ? 'Solo lectura' : mode === 'artifact' ? 'Con tu cuenta de Claude' : session?.email}
          {isAdmin ? ' · Admin' : ''}
        </span>
        <strong className="whoami-name">{me.name}</strong>
        <span className="account-links">
          {clubs && (
            <button className="link-btn" onClick={() => clubs.choose(null)}>
              Cambiar de club
            </button>
          )}
          {auth.signOut && session?.userId && (
            <button className="link-btn" onClick={() => void auth.signOut!()}>
              Cerrar sesión
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

export default function App() {
  const { state, mode, session, sessionLoaded, ready, needsProfile, notice, readOnly, clubs, isAdmin } = useStore();
  const [hashTab, setTab] = useState<Tab | null>(readHash);
  const TABS = isAdmin ? ADMIN_TABS : PLAYER_TABS;
  const tab: Tab = hashTab && TABS.some((t) => t.id === hashTab) ? hashTab : TABS[0].id;

  useEffect(() => {
    const onHash = () => setTab(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title = `${state.club.name} · Saque`;
  }, [state.club.name]);

  if (!sessionLoaded) return <Loading />;
  if (mode === 'supabase' && !session?.userId) return <AuthScreen />;
  if (clubs && clubs.list === null) return <Loading />;
  if (clubs?.invite) return <InviteScreen />;
  if (clubs && !clubs.current) return <ClubSetup />;
  if (!ready) return <Loading />;
  if (needsProfile) return <Onboarding />;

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
        <Account />
      </aside>

      <main className="main">
        <div className="mobile-account">
          <Account />
        </div>
        {mode === 'local' && (
          <div className="banner demo">
            Estás viendo una demo con datos de ejemplo.{' '}
            <a href="https://saque-club.vercel.app" target="_blank" rel="noreferrer">
              Creá tu club gratis en saque-club.vercel.app →
            </a>
          </div>
        )}
        {notice && <div className="banner warn">{notice}</div>}
        {readOnly && !notice && (
          <div className="banner">
            {mode === 'artifact'
              ? 'Estás viendo el club en modo lectura. Para reservar y editar, pedile al dueño que te comparta el link como Colaborador.'
              : 'Iniciá sesión para reservar y editar.'}
          </div>
        )}
        {tab === 'hoy' && <Hoy />}
        {tab === 'turnos' && <Turnos />}
        {tab === 'socios' && <Socios />}
        {tab === 'caja' && <Caja />}
        {tab === 'partidos' && <Partidos />}
        {tab === 'ranking' && <Ranking />}
        {tab === 'club' && <Club />}
        {tab === 'mi-club' && <MiClub />}
      </main>
    </div>
  );
}
