import { useState } from 'react';
import { uid, waLink } from '../lib';
import { useStore } from '../store';
import type { Notice } from '../types';
import { Empty, Modal, useToast } from '../ui';

const ago = (ts: number) => {
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 60) return `hace ${Math.max(1, mins)} min`;
  const hs = Math.round(mins / 60);
  if (hs < 24) return `hace ${hs} h`;
  const days = Math.round(hs / 24);
  return days === 1 ? 'ayer' : `hace ${days} días`;
};

/** Avisos del club: todos los leen, los administradores los publican. */
export function Notices({ limit, compact = false }: { limit?: number; compact?: boolean }) {
  const { state, dispatch, isAdmin } = useStore();
  const toast = useToast();
  const [editing, setEditing] = useState<Notice | null>(null);
  const list = [...state.notices].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
  const shown = limit ? list.slice(0, limit) : list;

  return (
    <div className="card">
      <div className="section-bar">
        <h3>📣 Avisos del club</h3>
        {isAdmin && (
          <button
            className="btn tiny primary"
            onClick={() => setEditing({ id: uid(), title: '', body: '', pinned: false, createdAt: Date.now() })}
          >
            + Nuevo aviso
          </button>
        )}
      </div>
      {shown.length === 0 && (
        compact ? (
          <p className="muted small">No hay avisos publicados.</p>
        ) : (
          <Empty icon="📣" title="Todavía no hay avisos" text={isAdmin ? 'Publicá novedades, torneos o cierres de canchas para tus socios.' : 'Cuando el club publique novedades, las vas a ver acá.'} />
        )
      )}
      <ul className="notices">
        {shown.map((n) => (
          <li key={n.id} className={n.pinned ? 'pinned' : ''}>
            <div className="notice-head">
              <strong>
                {n.pinned && '📌 '}
                {n.title}
              </strong>
              <span className="muted small">{ago(n.createdAt)}</span>
            </div>
            {n.body && <p>{n.body}</p>}
            {isAdmin && (
              <div className="notice-actions">
                <a
                  className="link-btn"
                  target="_blank"
                  rel="noreferrer"
                  href={waLink(`📣 *${state.club.name}*\n${n.title}${n.body ? `\n\n${n.body}` : ''}`)}
                >
                  Mandar por WhatsApp
                </a>
                <button className="link-btn" onClick={() => setEditing(n)}>
                  Editar
                </button>
                <button
                  className="link-btn"
                  onClick={() => {
                    dispatch({ type: 'deleteNotice', id: n.id });
                    toast('Aviso borrado', 'warn');
                  }}
                >
                  Borrar
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {limit && list.length > limit && <p className="muted small">Y {list.length - limit} avisos más.</p>}
      {editing && <NoticeEditor notice={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function NoticeEditor({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const { state, dispatch, me } = useStore();
  const toast = useToast();
  const [n, setN] = useState(notice);
  const isNew = !state.notices.some((x) => x.id === notice.id);
  return (
    <Modal
      title={isNew ? 'Nuevo aviso' : 'Editar aviso'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={n.title.trim().length < 3}
            onClick={() => {
              dispatch({
                type: 'upsertNotice',
                notice: { ...n, title: n.title.trim(), body: n.body.trim(), authorId: n.authorId ?? (me.id !== '__guest' ? me.id : undefined) },
              });
              toast(isNew ? 'Aviso publicado 📣' : 'Aviso actualizado');
              onClose();
            }}
          >
            {isNew ? 'Publicar' : 'Guardar'}
          </button>
        </>
      }
    >
      <label className="field">
        <span>Título</span>
        <input id="notice-title" value={n.title} onChange={(e) => setN({ ...n, title: e.target.value })} placeholder="Ej: Torneo de verano, cierre por lluvia…" />
      </label>
      <label className="field">
        <span>Detalle (opcional)</span>
        <textarea id="notice-body" rows={4} value={n.body} onChange={(e) => setN({ ...n, body: e.target.value })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={n.pinned} onChange={(e) => setN({ ...n, pinned: e.target.checked })} />
        <span>Fijar arriba de todo</span>
      </label>
    </Modal>
  );
}
