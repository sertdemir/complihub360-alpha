import { create } from 'zustand';

// ─── Schreibschutz auf Live ──────────────────────────────────────────────────
// Jede ändernde Anfrage an die API wartet auf Live, bis der Admin "LIVE"
// getippt hat. Der Schutz sitzt am Netzwerk, nicht an den Knöpfen: so gilt er
// auch für eine Aktion, die im Web später dazukommt.

interface Pending { method: string; path: string; answer: (ok: boolean) => void }
export const useLiveGuard = create<{ pending: Pending[]; ask: (method: string, path: string) => Promise<boolean>; answer: (ok: boolean) => void }>((set, get) => ({
  pending: [],
  ask: (method, path) => new Promise<boolean>((resolve) => { set({ pending: [...get().pending, { method, path, answer: resolve }] }); }),
  answer: (ok) => { const [first, ...rest] = get().pending; set({ pending: rest }); first?.answer(ok); },
}));

/** Kein Admin-Vorgang, sondern eine Folge der Anmeldung (adoption.ts). */
const SIGN_IN_FOLLOW_UP = '/api/v1/auth/adopt';
const READ = new Set(['GET', 'HEAD', 'OPTIONS']);

export function guardFetch(inner: typeof fetch, message: () => string): typeof fetch {
  return async (input, init) => {
    const req = typeof input === 'string' || input instanceof URL ? null : input;
    const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
    const { pathname } = new URL(req?.url ?? String(input), globalThis.location?.href ?? 'http://localhost');
    if (READ.has(method) || !pathname.startsWith('/api/v1/') || pathname === SIGN_IN_FOLLOW_UP) return inner(input, init);
    if (await useLiveGuard.getState().ask(method, pathname)) return inner(input, init);
    return new Response(JSON.stringify({ errorCode: 'CANCELLED', message: message() }), { status: 409, headers: { 'Content-Type': 'application/json' } });
  };
}
