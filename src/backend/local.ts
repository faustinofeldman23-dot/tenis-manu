import { createSeed } from '../seed';
import type { State } from '../types';
import { COLLS, type Backend } from './types';

const KEY = 'saque-club-v3';

/** Modo demo: datos de ejemplo guardados solo en este navegador. */
export function localBackend(): Backend {
  const load = (): State => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as State;
        if (parsed.version === 1) return parsed;
      }
    } catch {
      /* sin almacenamiento: arrancamos con la demo */
    }
    return createSeed();
  };

  return {
    kind: 'local',
    start(sink) {
      const s = load();
      sink.replace('club', [s.club as unknown as Record<string, unknown>]);
      for (const c of COLLS) sink.replace(c, s[c] as unknown as Record<string, unknown>[]);
      sink.setMe(s.meId);
      sink.ready();
      return () => {};
    },
    async write(_changes, next) {
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignorado */
      }
    },
    auth: {
      kind: 'none',
      session: async () => ({ userId: null, canWrite: true }),
      onChange: () => () => {},
    },
  };
}

export { KEY as LOCAL_KEY };
