import { generateCorrelationId } from '@complihub360/types/src/observability';
import { getAccessToken, isMockApi } from '../lib/supabase';
import { reportUnauthorized } from '../lib/sessionExpiry';

// ─── API client ───────────────────────────────────────────────────────────────
// Shared fetch wrapper for the compliance-api (services/compliance-api): base
// URL (VITE_API_URL or Vite dev-proxy), Supabase bearer token, x-api-key dev
// escape hatch, correlation id. All api/* modules go through this.

export class ApiError extends Error {
  /** Wann der Fehler bemerkt wurde, ISO 8601 in UTC. Steht zusammen mit der
   *  Referenz-ID unter "Technical details" — der Support sucht mit beidem. */
  public readonly at: string;

  /** Der Fehlerkoerper des Servers, sofern es einen gab — etwa `errorCode`
   *  und `findings` einer 422 (Identitaets-Scan, Phase 3). */
  public readonly body: Record<string, unknown>;

  constructor(message: string, public status: number, public correlationId: string, at?: string, body?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.at = at ?? new Date().toISOString();
    this.body = body ?? {};
  }
}

/** Referenz fuer "Technical details": ID und Zeitpunkt eines gescheiterten
 *  API-Aufrufs, oder null, wenn der Fehler nicht aus `apiFetch` kommt. Eine
 *  Flaeche zeigt die Details nur, wenn es eine Referenz gibt — eine erfundene
 *  ID fuehrt den Support ins Leere. */
export function referenceOf(err: unknown): { id: string; at: string } | null {
  return err instanceof ApiError ? { id: err.correlationId, at: err.at } : null;
}

// ─── TEMP-DEMO-DATEN (2026-10-01) ────────────────────────────────────────────
// Nutzer-Wunsch: der stimmige Demo-Datensatz (Acme GmbH ↔ Schmidt & Partner,
// PR #229) soll auch auf Staging zu sehen sein. Der Demo-Login dort hat keine
// Supabase-Sitzung, der Server antwortet ihm auf alles Geschuetzte mit 401 —
// also beantwortet der Browser seine Aufrufe aus demselben Datensatz wie der
// lokale Mock (`src/mock/demoApi.ts`). Echte Logins und anonyme Besucher
// bleiben beim echten Server. Greift NUR im Staging-Build (VITE_DEMO_LOGIN=1,
// gesetzt allein in deploy-staging.yml); in Produktion faellt der Zweig samt
// Chunk beim Build weg. Wieder entfernen: diesen Block und die eine Zeile in
// apiFetch (Suche nach "TEMP-DEMO-DATEN").
const DEMO_DATEN_AKTIV = import.meta.env.VITE_DEMO_LOGIN === '1' && !isMockApi;

function demoLoginAktiv(): boolean {
  try { return localStorage.getItem('demo_is_logged_in') === 'true'; } catch { return false; }
}

async function demoAntwort<T>(path: string, init: RequestInit, correlationId: string): Promise<T> {
  const { route } = await import('../mock/demoApi');
  let body: Record<string, unknown> = {};
  try { body = typeof init.body === 'string' && init.body ? JSON.parse(init.body) : {}; } catch { /* kein JSON */ }
  let role = '';
  try { role = localStorage.getItem('demo_user_role') ?? ''; } catch { /* kein Storage */ }
  const [pathname, search] = path.split('?');
  const result = route(init.method ?? 'GET', pathname, body, role, new URLSearchParams(search ?? ''));
  const { __status, ...payload } = (result ?? {}) as { __status?: number } & Record<string, unknown>;
  if (__status && __status >= 400) {
    throw new ApiError(String(payload.message ?? `HTTP ${__status}`), __status, correlationId, undefined, payload);
  }
  return payload as T;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const correlationId = generateCorrelationId();
  // Im Mock-Modus bleiben alle Aufrufe relativ, damit sie die Vite-Middleware
  // treffen — eine lokale .env mit VITE_API_URL=https://staging… schickte sie
  // sonst am Mock vorbei an die echte API (Befund 2026-09-05: "die Task-
  // Badges sind immer noch nicht da").
  const baseUrl = isMockApi ? '' : (import.meta.env.VITE_API_URL || '');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-correlation-id': correlationId,
    ...(init.headers as Record<string, string> | undefined),
  };

  const token = await getAccessToken();
  // TEMP-DEMO-DATEN: Demo-Login auf Staging ohne echte Sitzung → Demo-Datensatz.
  if (DEMO_DATEN_AKTIV && !token && demoLoginAktiv()) return demoAntwort<T>(path, init, correlationId);
  if (token) headers['Authorization'] = `Bearer ${token}`;
  // Zeitzone des Browsers: Terminbestaetigungen per Mail nennen die Zeit so,
  // wie der Nutzer sie beim Buchen gesehen hat (Fachpruefung 23.12.2026).
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) headers['x-client-timezone'] = tz;
  } catch { /* ohne Zone schreibt die Mail UTC */ }
  const devKey = import.meta.env.VITE_DEV_API_KEY as string | undefined;
  if (devKey) headers['x-api-key'] = devKey;
  // Nur im lokalen Mock (DEV + VITE_MOCK_API): der echte Server trennt die
  // Rollen ueber den Login, der Mock-Login hat keinen. Mit der Demo-Rolle
  // antwortet der Mock auf /requests je nach Sicht (Nutzer oder Partner).
  if (isMockApi) {
    try { headers['x-demo-role'] = localStorage.getItem('demo_user_role') ?? ''; } catch { /* kein Storage */ }
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  } catch {
    // Keine Antwort: Netz weg, Server nicht erreichbar, CORS. Gerade hier
    // braucht der Nutzer die Referenz — und nur der Browser hat sie. Bis
    // 2026-09-22 ging die ID an dieser Stelle verloren (roher TypeError).
    // Status 0 wie bisher: die Aufrufer lesen ihn schon als "kein HTTP-Fehler".
    throw new ApiError('Network error', 0, correlationId);
  }
  // Die ID, unter der der Server geloggt hat. Er uebernimmt die gesendete,
  // ersetzt sie aber, wenn sie nicht wie eine ID aussieht — dann zaehlt seine.
  const loggedAs = res.headers.get('x-correlation-id') || correlationId;
  if (!res.ok) {
    // G2: eine 401 auf einen Aufruf MIT Token heisst, die Sitzung gilt nicht
    // mehr. Ohne Token (Gast, Demo-Login) ist sie kein Ablauf.
    if (res.status === 401 && token) reportUnauthorized();
    const data = await res.json().catch(() => ({} as { message?: string; correlationId?: string }));
    throw new ApiError(data.message || `HTTP ${res.status}`, res.status, data.correlationId || loggedAs, undefined, data as Record<string, unknown>);
  }
  try {
    return (await res.json()) as T;
  } catch {
    // 200 mit kaputtem Koerper (Proxy-Fehlerseite o. ae.) ist ein Fehler wie jeder andere.
    throw new ApiError('Invalid response body', res.status, loggedAs);
  }
}

/** Ein Fund des Identitaets-Scans (Phase 3, 422 `IDENTITY_IN_TEXT`). */
export interface IdentityFinding { field: string; type: string; match: string; index: number }

/** Die Funde einer 422 `IDENTITY_IN_TEXT`, sonst null. */
export function identityFindingsOf(err: unknown): IdentityFinding[] | null {
  if (!(err instanceof ApiError) || err.status !== 422 || err.body.errorCode !== 'IDENTITY_IN_TEXT') return null;
  const f = err.body.findings;
  return Array.isArray(f) ? (f as IdentityFinding[]) : [];
}

/** Ein Satz fuer den Anbieter: welcher Fund, in welchem Feld — sachlich, ohne
 *  Verstoss-Sprache. `t` ist der providerws-Uebersetzer. */
export function identityHintFrom(err: unknown, t: (key: string, opts?: Record<string, unknown>) => string): string | null {
  const findings = identityFindingsOf(err);
  if (!findings) return null;
  const f = findings[0];
  if (!f) return t('identity.hintGeneric');
  return t('identity.hint', { match: f.match, field: f.field, kind: t(`identity.kind.${f.type}`, { defaultValue: f.type }) });
}
