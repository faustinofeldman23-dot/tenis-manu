import { useMemo, useState } from 'react';
import { addDays, category, firstName, formatDay, formatHour, isPast, todayISO, uid, waLink } from '../lib';
import { useStore } from '../store';
import type { MatchFormat, OpenMatch } from '../types';
import { Avatar, CategoryBadge, Empty, Modal, useToast } from '../ui';
import { NewBookingModal } from './booking';

const capacity = (f: MatchFormat) => (f === 'single' ? 2 : 4);

export default function Partidos() {
  const { state, dispatch, stats, me, player } = useStore();
  const toast = useToast();
  const [onlyCompatible, setOnlyCompatible] = useState(true);
  const [creating, setCreating] = useState(false);
  const [bookingFor, setBookingFor] = useState<{ om: OpenMatch; courtId: string } | null>(null);

  const myRating = stats.get(me.id)?.rating ?? me.baseRating;

  const list = state.openMatches
    .filter((o) => !isPast(o.date, o.hour))
    .filter((o) => !onlyCompatible || o.joined.includes(me.id) || (myRating >= o.minRating && myRating <= o.maxRating))
    .sort((a, b) => (a.date === b.date ? a.hour - b.hour : a.date < b.date ? -1 : 1));

  // Rivales sugeridos: nivel parecido, priorizando a los que hace más tiempo no enfrentás.
  const suggestions = useMemo(() => {
    const lastPlayed = new Map<string, string>();
    for (const m of state.matches) {
      const other = m.winnerId === me.id ? m.loserId : m.loserId === me.id ? m.winnerId : null;
      if (other && (lastPlayed.get(other) ?? '') < m.date) lastPlayed.set(other, m.date);
    }
    return state.players
      .filter((p) => p.id !== me.id)
      .map((p) => {
        const r = stats.get(p.id)?.rating ?? p.baseRating;
        const gap = Math.abs(r - myRating);
        const last = lastPlayed.get(p.id);
        const daysSince = last ? (Date.parse(todayISO()) - Date.parse(last)) / 86400000 : 999;
        return { p, r, gap, last, score: gap - Math.min(daysSince, 60) };
      })
      .filter((x) => x.gap <= 140)
      .sort((a, b) => a.score - b.score)
      .slice(0, 5);
  }, [state.matches, state.players, stats, me.id, myRating]);

  const findFreeCourt = (o: OpenMatch) =>
    state.courts.find((c) => !state.bookings.some((b) => b.courtId === c.id && b.date === o.date && b.hour === o.hour));

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1>Buscar partido</h1>
          <p className="muted">
            Tu nivel: <b>{myRating}</b> pts · <CategoryBadge rating={myRating} />
          </p>
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}>
          + Publicar partido
        </button>
      </div>

      <div className="two-col">
        <div>
          <div className="section-bar">
            <h3>Partidos abiertos</h3>
            <label className="toggle">
              <input type="checkbox" checked={onlyCompatible} onChange={(e) => setOnlyCompatible(e.target.checked)} />
              <span>Solo de mi nivel</span>
            </label>
          </div>

          {list.length === 0 && (
            <Empty
              icon="🎾"
              title="No hay partidos abiertos para tu nivel"
              text="Publicá uno y te avisamos cuando alguien se sume."
            />
          )}

          <div className="cards">
            {list.map((o) => {
              const author = player(o.authorId);
              const cap = capacity(o.format);
              const full = o.joined.length >= cap;
              const joined = o.joined.includes(me.id);
              const fits = myRating >= o.minRating && myRating <= o.maxRating;
              const isAuthor = o.authorId === me.id;
              const booking = o.bookingId ? state.bookings.find((b) => b.id === o.bookingId) : undefined;
              return (
                <article key={o.id} className={`card match-card ${full ? 'full' : ''}`}>
                  <header>
                    {author && <Avatar name={author.name} id={author.id} />}
                    <div>
                      <strong>{author?.name ?? '—'}</strong>
                      <span className="muted small">
                        {o.format === 'single' ? 'Single' : 'Dobles'} · {category(o.minRating)}–{category(o.maxRating)} ({o.minRating}–{o.maxRating})
                      </span>
                    </div>
                    <span className={`spots ${full ? 'done' : ''}`}>
                      {o.joined.length}/{cap}
                    </span>
                  </header>
                  <div className="match-when">
                    📅 <b>{formatDay(o.date)}</b> · {formatHour(o.hour)}
                  </div>
                  {o.note && <p className="match-note">“{o.note}”</p>}
                  <div className="joined">
                    {o.joined.map((id) => {
                      const p = player(id);
                      return p ? (
                        <span key={id} className="joined-chip">
                          <Avatar name={p.name} id={p.id} size={22} /> {id === me.id ? 'Vos' : firstName(p.name)}
                        </span>
                      ) : null;
                    })}
                    {Array.from({ length: Math.max(0, cap - o.joined.length) }, (_, i) => (
                      <span key={i} className="joined-chip empty-chip">Lugar libre</span>
                    ))}
                  </div>
                  <footer>
                    {booking ? (
                      <span className="booked-ok">
                        ✅ Cancha reservada: {state.courts.find((c) => c.id === booking.courtId)?.name}
                      </span>
                    ) : full && (joined || isAuthor) ? (
                      <button
                        className="btn primary"
                        onClick={() => {
                          const c = findFreeCourt(o);
                          if (!c) return toast('No hay canchas libres a esa hora. Probá otro horario.', 'warn');
                          setBookingFor({ om: o, courtId: c.id });
                        }}
                      >
                        Reservar cancha
                      </button>
                    ) : null}
                    {!joined && !full && (
                      <button
                        className="btn primary"
                        disabled={!fits}
                        title={fits ? '' : 'Está fuera de tu rango de nivel'}
                        onClick={() => {
                          dispatch({ type: 'joinOpenMatch', id: o.id, playerId: me.id });
                          toast(o.joined.length + 1 >= cap ? '¡Partido completo! Ya pueden reservar cancha 🎉' : 'Te sumaste al partido');
                        }}
                      >
                        {fits ? 'Sumarme' : 'Fuera de tu nivel'}
                      </button>
                    )}
                    {joined && !isAuthor && !booking && (
                      <button className="btn ghost" onClick={() => dispatch({ type: 'leaveOpenMatch', id: o.id, playerId: me.id })}>
                        Bajarme
                      </button>
                    )}
                    {isAuthor && (
                      <button
                        className="btn ghost"
                        onClick={() => {
                          dispatch({ type: 'deleteOpenMatch', id: o.id });
                          toast('Publicación eliminada', 'warn');
                        }}
                      >
                        Eliminar
                      </button>
                    )}
                    <a
                      className="btn ghost"
                      target="_blank"
                      rel="noreferrer"
                      href={waLink(
                        `🎾 Falta${cap - o.joined.length === 1 ? '' : 'n'} ${cap - o.joined.length} para ${o.format} en ${state.club.name}\n📅 ${formatDay(o.date)} ${formatHour(o.hour)}\nNivel ${category(o.minRating)}–${category(o.maxRating)}. ¿Te sumás?`,
                      )}
                    >
                      Invitar
                    </a>
                  </footer>
                </article>
              );
            })}
          </div>
        </div>

        <aside>
          <div className="card">
            <h3>Rivales para vos</h3>
            <p className="muted small">Jugadores de nivel parecido que hace rato no enfrentás.</p>
            <ul className="suggest">
              {suggestions.map(({ p, r, last }) => (
                <li key={p.id}>
                  <Avatar name={p.name} id={p.id} size={32} />
                  <div>
                    <strong>{p.name}</strong>
                    <span className="muted small">
                      {r} pts · {last ? `último partido ${formatDay(last).toLowerCase()}` : 'nunca jugaron'}
                    </span>
                  </div>
                  <a
                    className="btn tiny whatsapp"
                    target="_blank"
                    rel="noreferrer"
                    href={waLink(`¡Hola ${firstName(p.name)}! ¿Jugamos un single esta semana en ${state.club.name}? 🎾`, p.phone)}
                  >
                    Invitar
                  </a>
                </li>
              ))}
              {suggestions.length === 0 && <li className="muted small">Cargá más resultados para mejorar las sugerencias.</li>}
            </ul>
          </div>
        </aside>
      </div>

      {creating && <CreateOpenMatch myRating={myRating} onClose={() => setCreating(false)} />}
      {bookingFor && (
        <NewBookingModal
          courtId={bookingFor.courtId}
          date={bookingFor.om.date}
          hour={bookingFor.om.hour}
          defaultNote={`${bookingFor.om.format === 'single' ? 'Single' : 'Dobles'}: ${bookingFor.om.joined
            .map((id) => firstName(player(id)?.name ?? ''))
            .join(', ')}`}
          onClose={() => setBookingFor(null)}
          onBooked={(b) => dispatch({ type: 'linkOpenMatch', id: bookingFor.om.id, bookingId: b.id })}
        />
      )}
    </section>
  );
}

function CreateOpenMatch({ myRating, onClose }: { myRating: number; onClose: () => void }) {
  const { state, dispatch, me } = useStore();
  const toast = useToast();
  const [date, setDate] = useState(addDays(todayISO(), 1));
  const [hour, setHour] = useState(19);
  const [format, setFormat] = useState<MatchFormat>('single');
  const [range, setRange] = useState(120);
  const [note, setNote] = useState('');
  const hours = Array.from({ length: state.club.closeHour - state.club.openHour }, (_, i) => state.club.openHour + i);
  const invalid = isPast(date, hour);

  return (
    <Modal
      title="Publicar partido"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={invalid}
            onClick={() => {
              dispatch({
                type: 'addOpenMatch',
                openMatch: {
                  id: uid(),
                  authorId: me.id,
                  date,
                  hour,
                  format,
                  minRating: myRating - range,
                  maxRating: myRating + range,
                  note: note.trim(),
                  joined: [me.id],
                  createdAt: Date.now(),
                },
              });
              toast('Partido publicado 📣');
              onClose();
            }}
          >
            Publicar
          </button>
        </>
      }
    >
      <div className="field">
        <span>Formato</span>
        <div className="seg">
          <button className={format === 'single' ? 'on' : ''} onClick={() => setFormat('single')}>
            Single (2)
          </button>
          <button className={format === 'dobles' ? 'on' : ''} onClick={() => setFormat('dobles')}>
            Dobles (4)
          </button>
        </div>
      </div>
      <div className="row">
        <label className="field">
          <span>Día</span>
          <input type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Hora</span>
          <select value={hour} onChange={(e) => setHour(Number(e.target.value))}>
            {hours.map((h) => (
              <option key={h} value={h}>
                {formatHour(h)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {invalid && <p className="hint warn">Ese horario ya pasó.</p>}
      <label className="field">
        <span>
          Nivel de rivales: {myRating - range}–{myRating + range} pts ({category(myRating - range)} a {category(myRating + range)})
        </span>
        <input type="range" min={40} max={300} step={20} value={range} onChange={(e) => setRange(Number(e.target.value))} />
      </label>
      <label className="field">
        <span>Mensaje</span>
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: juego de fondo, pongo pelotas…" />
      </label>
    </Modal>
  );
}
