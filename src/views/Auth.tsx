import { useState, type FormEvent } from 'react';
import { todayISO, uid } from '../lib';
import { useStore } from '../store';
import { Avatar, useToast } from '../ui';

function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="44" height="44" aria-hidden>
      <circle cx="16" cy="16" r="14" className="logo-ball" />
      <path d="M5 9c6 3 6 11 0 14M27 9c-6 3-6 11 0 14" className="logo-seam" />
    </svg>
  );
}

/** Ingreso con email y contraseña (Supabase). */
export function AuthScreen() {
  const { auth } = useStore();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) return setError('La contraseña tiene que tener al menos 6 caracteres.');
    setBusy(true);
    try {
      if (mode === 'in') await auth.signIn!(email.trim(), password);
      else {
        const r = await auth.signUp!(email.trim(), password);
        if (r.needsConfirm) setSent(true);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-brand">
          <Logo />
          <div>
            <strong>Saque</strong>
            <span>Turnos, partidos y ranking de tu club</span>
          </div>
        </div>

        {sent ? (
          <div className="auth-sent">
            <h2>Revisá tu email 📬</h2>
            <p>
              Te mandamos un link a <b>{email}</b> para confirmar la cuenta. Abrilo y volvé a esta página.
            </p>
            <button className="btn ghost full" onClick={() => { setSent(false); setMode('in'); }}>
              Ya lo confirmé, iniciar sesión
            </button>
          </div>
        ) : (
          <>
            <div className="seg auth-tabs" role="tablist">
              <button role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>
                Iniciar sesión
              </button>
              <button role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>
                Crear cuenta
              </button>
            </div>
            <form onSubmit={submit}>
              <label className="field">
                <span>Email</span>
                <input id="auth-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="field">
                <span>Contraseña</span>
                <input
                  id="auth-password"
                  type="password"
                  required
                  autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'up' ? 'Mínimo 6 caracteres' : ''}
                />
              </label>
              {error && <p className="hint warn">{error}</p>}
              <button className="btn primary full" disabled={busy}>
                {busy ? 'Un momento…' : mode === 'in' ? 'Entrar' : 'Crear cuenta'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

/** Primer ingreso: crear el perfil de jugador o reclamar uno que cargó el club. */
export function Onboarding() {
  const { state, dispatch, session, auth } = useStore();
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [level, setLevel] = useState(1200);
  const unclaimed = state.players.filter((p) => !p.userId);
  const userId = session!.userId!;

  const create = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) return;
    dispatch({
      type: 'addPlayer',
      player: { id: uid(), name: name.trim(), phone: phone.trim(), baseRating: level, joinedAt: todayISO(), userId },
    });
    toast(`¡Bienvenido/a al club, ${name.trim().split(' ')[0]}! 🎾`);
  };

  return (
    <div className="auth">
      <div className="auth-card wide">
        <div className="auth-brand">
          <Logo />
          <div>
            <strong>Sumate a {state.club.name}</strong>
            <span>Creá tu perfil de jugador para reservar y entrar al ranking.</span>
          </div>
        </div>

        {unclaimed.length > 0 && (
          <div className="claim">
            <span className="eyebrow">¿El club ya te cargó?</span>
            <div className="claim-list">
              {unclaimed.map((p) => (
                <button
                  key={p.id}
                  className="claim-chip"
                  onClick={() => {
                    dispatch({ type: 'updatePlayer', player: { ...p, userId } });
                    toast(`Listo, ahora sos ${p.name}`);
                  }}
                >
                  <Avatar name={p.name} id={p.id} size={24} /> Soy {p.name}
                </button>
              ))}
            </div>
            <p className="muted small">Si no aparecés, creá tu perfil abajo.</p>
          </div>
        )}

        <form onSubmit={create}>
          <label className="field">
            <span>Nombre y apellido</span>
            <input id="ob-name" required minLength={3} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
          <label className="field">
            <span>WhatsApp (opcional, para que te inviten a jugar)</span>
            <input id="ob-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+54 9 11 …" inputMode="tel" />
          </label>
          <div className="field">
            <span>¿Cómo jugás?</span>
            <div className="seg">
              {(
                [
                  ['Principiante', 1000],
                  ['Intermedio', 1200],
                  ['Avanzado', 1400],
                  ['Competitivo', 1550],
                ] as const
              ).map(([l, v]) => (
                <button type="button" key={l} className={level === v ? 'on' : ''} onClick={() => setLevel(v)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <button className="btn primary full" disabled={name.trim().length < 3}>
            Crear mi perfil
          </button>
        </form>
        {auth.signOut && (
          <button className="btn ghost full" onClick={() => void auth.signOut!()}>
            Salir ({session?.email})
          </button>
        )}
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="auth">
      <div className="loading" role="status">
        <Logo />
        <span>Cargando el club…</span>
      </div>
    </div>
  );
}
