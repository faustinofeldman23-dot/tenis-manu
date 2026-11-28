import { artifactBackend } from './artifact';
import { localBackend } from './local';
import { supabaseBackend } from './supabase';
import type { Backend } from './types';

/**
 * Elige dónde se guardan los datos según VITE_BACKEND:
 * - "supabase": login con email y base de datos Postgres (producción).
 * - "artifact": base compartida del link de claude.ai, con la cuenta de Claude.
 * - "local" (por defecto): demo con datos de ejemplo en este navegador.
 */
export function pickBackend(): Backend {
  const env = import.meta.env;
  const kind = env.VITE_BACKEND as string | undefined;
  if (kind === 'supabase' && env.VITE_SUPABASE_URL && env.VITE_SUPABASE_KEY) {
    return supabaseBackend(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_KEY);
  }
  if (kind === 'artifact') return artifactBackend();
  return localBackend();
}

export type { Backend, Session } from './types';
