import { COLLS, type Backend, type Coll, type Session } from './types';

/* Tipos mínimos del runtime de Artifacts de claude.ai (window.claude). */
type Snap = { id: string; exists: boolean; data(): Record<string, unknown> | undefined };
type QSnap = { docs: Snap[]; docChanges(): { type: 'added' | 'modified' | 'removed'; doc: Snap }[]; metadata: { fromCache: boolean } };
type DocRef = {
  set(d: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
  onSnapshot(n: (s: Snap & { metadata: { fromCache: boolean } }) => void, e?: (err: { code: string; message: string }) => void): () => void;
};
type ColRef = { doc(id: string): DocRef; onSnapshot(n: (s: QSnap) => void, e?: (err: { code: string; message: string }) => void): () => void };
type DB = { doc(p: string): DocRef; collection(p: string): ColRef };
type User = { id(): Promise<string | null>; can(n: string): Promise<boolean | null> };
type ClaudeRT = { use(name: string): Promise<unknown> };

const rt = () => (window as unknown as { claude?: ClaudeRT }).claude;

export const hasArtifactRuntime = () => typeof window !== 'undefined' && !!rt();

const clean = (o: Record<string, unknown>) => JSON.parse(JSON.stringify(o)) as Record<string, unknown>;

/** Base compartida del Artifact: cada persona entra con su cuenta de Claude. */
export function artifactBackend(): Backend {
  let db: DB | null = null;
  let session: Session | null = null;
  const dbReady = (async () => {
    db = ((await rt()?.use('db')) as DB | null) ?? null;
    return db;
  })();

  const getSession = async (): Promise<Session> => {
    if (session) return session;
    const user = (await rt()?.use('user')) as User | null;
    const userId = (await user?.id()) ?? null;
    const can = (await user?.can('data.write')) ?? null;
    session = { userId, canWrite: !!userId && can !== false };
    return session;
  };

  return {
    kind: 'artifact',
    start(sink) {
      const unsubs: (() => void)[] = [];
      let stopped = false;
      const pending = new Set<string>(['club', ...COLLS]);
      const settle = (name: string) => {
        pending.delete(name);
        if (!pending.size) {
          clearTimeout(timer);
          sink.notice(null);
          sink.ready();
        }
      };
      // Si la base no responde en 10 s, mostramos lo que haya y avisamos.
      const timer = setTimeout(() => {
        sink.notice('Todavía no pudimos leer los datos del club. Puede que lo que ves no esté al día.');
        sink.ready();
      }, 10000);

      void dbReady.then((d) => {
        if (stopped) return;
        if (!d) {
          clearTimeout(timer);
          sink.notice('Iniciá sesión en Claude para ver y usar el club.');
          sink.ready();
          return;
        }
        const onErr = (e: { code: string; message: string }) => {
          sink.notice(e.code === 'revoked' ? 'Ya no tenés acceso a este club.' : `No se pudieron leer los datos (${e.code}).`);
          sink.ready();
        };
        unsubs.push(
          d.doc('club/main').onSnapshot((s) => {
            sink.replace('club', s.exists ? [s.data()!] : []);
            if (!s.metadata.fromCache) settle('club');
          }, onErr),
        );
        for (const coll of COLLS) {
          let first = true;
          unsubs.push(
            d.collection(coll).onSnapshot((snap) => {
              if (first) {
                sink.replace(coll, snap.docs.map((x) => ({ ...x.data(), id: x.id })));
                first = false;
              } else {
                for (const ch of snap.docChanges()) {
                  if (ch.type === 'removed') sink.remove(coll as Coll, ch.doc.id);
                  else sink.upsert(coll, { ...ch.doc.data(), id: ch.doc.id });
                }
              }
              if (!snap.metadata.fromCache) settle(coll);
            }, onErr),
          );
        }
      });
      return () => {
        stopped = true;
        clearTimeout(timer);
        unsubs.forEach((u) => u());
      };
    },
    async write(changes) {
      const d = db ?? (await dbReady);
      if (!d) throw new Error('No hay conexión con la base del club.');
      // Una escritura por documento, en orden.
      for (const c of changes) {
        if (c.coll === 'club') await d.doc('club/main').set(clean(c.row));
        else if (c.op === 'upsert') await d.collection(c.coll).doc(c.row.id).set(clean(c.row));
        else await d.collection(c.coll).doc(c.id).delete();
      }
    },
    auth: {
      kind: 'claude',
      session: getSession,
      onChange: () => () => {},
    },
  };
}
