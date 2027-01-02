import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { LEAD_FEE_POLICY_VERSION } from '../billing.js';
import { createHash, createHmac, randomUUID, generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';

/** Leak-Guards pruefen Feldnamen, nicht Zufall: UUIDs bestehen aus Hex und koennen "fee", "bad", "ace" enthalten. */
const ohneIds = (text: string) => text.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>');

// ─── API integration tests (13-layer audit P1 #7) ────────────────────────────
// The real HTTP server runs in-process on a test port; only supabaseApi is
// replaced by an in-memory table store. This pins the manually-verified flows:
// auth gate, /search (slug mapping + anonymization + engine resilience),
// scheduling create/reschedule guards, reviews aggregate, watcher tick smoke.

// In-memory "database" — one array per table, equality-filtered like PostgREST.
const { db, resetDb } = vi.hoisted(() => {
    const db: Record<string, any[]> = {};
    return { db, resetDb: () => { for (const k of Object.keys(db)) delete db[k]; } };
});

vi.mock('../supabase.js', () => ({
    supabaseApi: {
        async select(table: string, match: Record<string, any> = {}, opts: { order?: string; limit?: number } = {}) {
            // `spalte->>schluessel` ist der PostgREST-Weg in ein jsonb-Feld.
            // Ohne das hier haette der Test den Filter still ignoriert — die
            // Abfrage haette alles geliefert und die Pruefung nichts bewiesen.
            let rows = (db[table] ?? []).filter((r) => Object.entries(match).every(([k, v]) => {
                const json = /^([a-z_]+)->>(.+)$/.exec(k);
                if (json) return (r[json[1]] ?? {})[json[2]] === v;
                return r[k] === v;
            }));
            if (opts.order) {
                const [col, dir] = opts.order.split('.');
                rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : 1) * (dir === 'desc' ? -1 : 1));
            }
            if (opts.limit) rows = rows.slice(0, opts.limit);
            return rows;
        },
        // Spiegelt supabaseApi.selectWhere fuer die Ausdruecke, die gebraucht
        // werden ('eq.', 'gte.', 'not.like.*x', 'in.("a","b")'); alles andere
        // wirft — sonst haette der Test den Filter still ignoriert.
        async selectWhere(table: string, filters: Record<string, string>, opts: { order?: string; limit?: number } = {}) {
            // `select` ist die Spaltenauswahl, kein Filter. Der Store liefert die
            // ganze Zeile; dass der Server nur Spalten liest, prueft der Aufrufer.
            const passt = (r: any) => Object.entries(filters).filter(([k]) => k !== 'select').every(([k, expr]) => {
                const v = r[k];
                if (expr.startsWith('eq.')) return String(v) === expr.slice(3);
                if (expr === 'is.null') return v === null || v === undefined;
                if (expr === 'not.is.null') return v !== null && v !== undefined;
                if (expr === 'is.false') return v === false;
                if (expr.startsWith('neq.')) return String(v) !== expr.slice(4);
                if (expr.startsWith('lt.')) return v !== undefined && v !== null && String(v) < expr.slice(3);
                if (expr.startsWith('gte.')) return v !== undefined && v !== null && String(v) >= expr.slice(4);
                if (expr.startsWith('not.like.*')) return !String(v ?? '').endsWith(expr.slice(10));
                if (expr.startsWith('in.(')) return expr.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(v));
                throw new Error(`unsupported filter in test store: ${expr}`);
            });
            let rows = (db[table] ?? []).filter(passt);
            if (opts.order) {
                const [col, dir] = opts.order.split('.');
                rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : 1) * (dir === 'desc' ? -1 : 1));
            }
            if (opts.limit) rows = rows.slice(0, opts.limit);
            return rows;
        },
        async insert(table: string, data: any) {
            const rows = (Array.isArray(data) ? data : [data]).map((r) => ({ id: randomUUID(), ...r }));
            (db[table] ??= []).push(...rows);
            return rows;
        },
        async update(table: string, match: Record<string, any>, data: any) {
            const rows = (db[table] ?? []).filter((r) => Object.entries(match).every(([k, v]) => r[k] === v));
            rows.forEach((r) => Object.assign(r, data));
            return rows;
        },
        // Spiegelt supabaseApi.updateWhere: der Aufrufer schreibt den
        // PostgREST-Ausdruck selbst. Hier gebraucht werden 'eq.<wert>' und
        // 'is.null'; alles andere waere im Test eine stille Falschannahme,
        // deshalb wirft es.
        async updateWhere(table: string, filters: Record<string, string>, data: any) {
            const passt = (r: any) => Object.entries(filters).every(([k, expr]) => {
                if (expr === 'is.null') return r[k] === null || r[k] === undefined;
                if (expr.startsWith('eq.')) return String(r[k]) === expr.slice(3);
                if (expr.startsWith('neq.')) return String(r[k]) !== expr.slice(4);
                throw new Error(`unsupported filter in test store: ${expr}`);
            });
            const rows = (db[table] ?? []).filter(passt);
            rows.forEach((r) => Object.assign(r, data));
            return rows;
        },
        async upsert(table: string, onConflict: string, data: any) {
            const keys = onConflict.split(',').map((k) => k.trim()).filter(Boolean);
            const rows = Array.isArray(data) ? data : [data];
            const store = (db[table] ??= []);
            for (const r of rows) {
                const hit = keys.length
                    ? store.find((x) => keys.every((k) => x[k] === r[k]))
                    : undefined;
                if (hit) Object.assign(hit, r);
                else store.push({ id: randomUUID(), ...r });
            }
            return rows;
        },
        async remove(table: string, match: Record<string, any> = {}) {
            const store = (db[table] ??= []);
            const gone = store.filter((r) => Object.entries(match).every(([k, v]) => r[k] === v));
            db[table] = store.filter((r) => !gone.includes(r));
            return gone;
        },
        // `auth.users` liegt in PostgREST nicht offen; die API fragt die
        // Adresse deshalb ueber die Funktion aus 20260922010000 nach. Der
        // Speicher hier bildet `auth.users` als eigene Tabelle ab — bewusst
        // getrennt von `db.users` (public.users), weil genau deren
        // Verwechslung der Fehler war, den diese Aenderung behebt.
        async rpc(fn: string, params: Record<string, any> = {}) {
            if (fn === 'auth_user_id_by_email') {
                const gesucht = String(params.p_email ?? '').trim().toLowerCase();
                const treffer = (db.auth_users ?? []).filter(
                    (u) => String(u.email).toLowerCase() === gesucht && !u.deleted_at);
                // Genau eine, oder keine — wie die SQL-Funktion.
                return treffer.length === 1 ? treffer[0].id : null;
            }
            // Gegenstueck aus 20261001184141: nur bestaetigte, lebende Logins.
            if (fn === 'auth_user_email_by_id') {
                const u = (db.auth_users ?? []).find((x) => x.id === params.p_user_id && !x.deleted_at && x.email_confirmed_at);
                return u ? u.email : null;
            }
            // B9: der atomare Zaehler aus 20261018000300.
            if (fn === 'increment_discount_counter') {
                if (rpcFail.has(fn)) { rpcFail.delete(fn); throw new Error('rpc unavailable'); }
                const store = (db.provider_discount_counter ??= []);
                const step = Math.max(0, Number(params.p_increment ?? 1));
                const hit = store.find((r) => r.provider_key === params.p_provider_key && r.cycle_start === params.p_cycle_start);
                if (hit) { hit.used = Number(hit.used ?? 0) + step; hit.updated_at = new Date().toISOString(); return hit.used; }
                store.push({ provider_key: params.p_provider_key, cycle_start: params.p_cycle_start, used: step, updated_at: new Date().toISOString() });
                return step;
            }
            throw new Error(`unmocked rpc in test store: ${fn}`);
        },
    },
}));

// Storage (Phase 2 Onboarding): kein Netz im Test. `uploaded` sagt, welche
// Objektpfade "im Bucket liegen" — objectInfo() antwortet danach.
const { uploaded } = vi.hoisted(() => ({ uploaded: new Set<string>() }));
// Stripe (Phase 4): kein Netz im Test. Alles, was api.stripe.com erreichen
// koennte, geht durch stripe.ts — und das hier ersetzt es als Ganzes. Nicht
// globalThis.fetch: darueber spricht die Suite mit dem eigenen Server.
/** B9/B10/B13-Tests: ein RPC-Name hier drin scheitert beim naechsten Aufruf einmal. */
const { rpcFail } = vi.hoisted(() => ({ rpcFail: new Set<string>() }));
const { stripeMock } = vi.hoisted(() => ({
    stripeMock: {
        configured: true,
        getCustomerBilling: vi.fn(),
        createPaymentIntent: vi.fn(),
        refundPaymentIntent: vi.fn(),
        verifyPaymentMethod: vi.fn(),
        findPaymentIntentForLedger: vi.fn(),
        stripeRequest: vi.fn(),
    },
}));
vi.mock('../stripe.js', async (importOriginal) => {
    const real = await importOriginal<typeof import('../stripe.js')>();
    return {
        ...real,
        isStripeConfigured: () => stripeMock.configured,
        getCustomerBilling: (...a: any[]) => stripeMock.getCustomerBilling(...a),
        createPaymentIntent: (...a: any[]) => stripeMock.createPaymentIntent(...a),
        refundPaymentIntent: (...a: any[]) => stripeMock.refundPaymentIntent(...a),
        verifyPaymentMethod: (...a: any[]) => stripeMock.verifyPaymentMethod(...a),
        findPaymentIntentForLedger: (...a: any[]) => stripeMock.findPaymentIntentForLedger(...a),
        stripeRequest: (...a: any[]) => stripeMock.stripeRequest(...a),
        ensureStripeCustomer: async (key: string) => `cus_${key}`,
    };
});
function resetStripe() {
    stripeMock.configured = true;
    stripeMock.getCustomerBilling.mockReset().mockResolvedValue({ defaultPaymentMethodId: 'pm_test_1', paymentMethodLabel: 'visa ····4242', email: 'geheim@testkanzlei.example', billingInfoComplete: true, delinquent: false });
    stripeMock.createPaymentIntent.mockReset().mockResolvedValue({ ok: true, paymentIntentId: 'pi_test_1', status: 'succeeded' });
    stripeMock.refundPaymentIntent.mockReset().mockResolvedValue({ refundId: 're_test_1' });
    stripeMock.verifyPaymentMethod.mockReset().mockResolvedValue({ ok: true, setupIntentId: 'seti_test_1' });
    stripeMock.findPaymentIntentForLedger.mockReset().mockResolvedValue(null);
    stripeMock.stripeRequest.mockReset().mockImplementation(async (_m: string, path: string) => { throw new Error(`unmocked stripe call: ${path}`); });
}
// Nylas Hosted Auth: kein Netz im Test. Nur Tausch und Widerruf sprechen mit
// Nylas; state und URLs bleiben echt.
const { nylasAuthMock } = vi.hoisted(() => ({ nylasAuthMock: { exchangeCode: vi.fn(), revokeGrant: vi.fn() } }));
vi.mock('../nylasAuth.js', async (importOriginal) => {
    const real = await importOriginal<typeof import('../nylasAuth.js')>();
    return { ...real, exchangeCode: (...a: any[]) => nylasAuthMock.exchangeCode(...a), revokeGrant: (...a: any[]) => nylasAuthMock.revokeGrant(...a) };
});
// Kalender-Belegung: echt, ausser ein Test schaltet `nylasMock.on` ein — dann
// gilt Nylas als eingerichtet und `fetchBusy` antwortet aus dem Test. Der Key
// wird in nylas.ts beim Laden gelesen; ohne diesen Schalter liesse sich der
// Weg "Kalender verbunden" in der Slot-Route gar nicht betreten.
const { nylasMock } = vi.hoisted(() => ({ nylasMock: { on: false, fetchBusy: vi.fn() } }));
vi.mock('../nylas.js', async (importOriginal) => {
    const real = await importOriginal<typeof import('../nylas.js')>();
    return {
        ...real,
        nylasConfigured: () => nylasMock.on || real.nylasConfigured(),
        fetchBusy: (...a: Parameters<typeof real.fetchBusy>) => (nylasMock.on ? nylasMock.fetchBusy(...a) : real.fetchBusy(...a)),
    };
});
// Engine: echt, ausser ein Test setzt `engineFault.error` — dann wirft sie,
// wie bei einem Fehler im Laenderprofil.
const { engineFault } = vi.hoisted(() => ({ engineFault: { error: null as Error | null } }));
vi.mock('@complihub/compliance-engine', async (importOriginal) => {
    const real = await importOriginal<typeof import('@complihub/compliance-engine')>();
    return {
        ...real,
        generateRelevantSubdomains: (...a: Parameters<typeof real.generateRelevantSubdomains>) => {
            if (engineFault.error) throw engineFault.error;
            return real.generateRelevantSubdomains(...a);
        },
    };
});
vi.mock('../storage.js', async (importOriginal) => {
    const real = await importOriginal<typeof import('../storage.js')>();
    return {
        ...real,
        async signedUploadUrl(_bucket: string, path: string) {
            return { url: `https://storage.test/upload/${path}`, token: 'tok', method: 'PUT', expiresAt: new Date(Date.now() + 7200_000).toISOString() };
        },
        async signedDownloadUrl(_bucket: string, path: string) { return `https://storage.test/signed/${path}?token=x`; },
        async objectInfo(_bucket: string, path: string) { return uploaded.has(path) ? { size: 4321, mimeType: 'application/pdf' } : null; },
    };
});
// VIES: 'DE' + 9 Ziffern gilt, alles andere ist ungueltig — deterministisch.
vi.mock('../vies.js', () => ({
    normaliseVatId: (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, ''),
    async checkVatId(raw: string) {
        const vatId = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const valid = /^DE\d{9}$/.test(vatId);
        // Wie das echte Modul: falscher Aufbau wird abgelehnt, ohne VIES zu fragen.
        const checkedBy = /^[A-Z]{2}[A-Z0-9]{2,}$/.test(vatId) ? 'vies' : 'format';
        return { status: valid ? 'valid' : 'invalid', vatId, countryCode: vatId.slice(0, 2), name: valid ? 'Testkanzlei' : null, checkedAt: new Date().toISOString(), checkedBy };
    },
}));

const PORT = 3611;
const BASE = `http://127.0.0.1:${PORT}`;
const API_KEY = 'test-api-key';
const JWT_SECRET = 'test-jwt-secret';

function signJwt(payload: Record<string, any>): string {
    const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const head = b64({ alg: 'HS256', typ: 'JWT' });
    const body = b64({ role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, ...payload });
    const sig = createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url');
    return `${head}.${body}.${sig}`;
}

const USER_ID = randomUUID();
const USER_JWT = signJwt({ sub: USER_ID, email: 'test@complihub.test' });

// ES256: what migrated Supabase projects issue — the public key is served
// via the project's JWKS endpoint, mocked below on JWKS_PORT.
const JWKS_PORT = 3612;
const ES_KID = 'test-es256-kid';
const esKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });

function signEs256Jwt(payload: Record<string, any>, kid: string = ES_KID): string {
    const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const head = b64({ alg: 'ES256', typ: 'JWT', kid });
    const body = b64({ role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, ...payload });
    const sig = cryptoSign('sha256', Buffer.from(`${head}.${body}`), { key: esKeys.privateKey, dsaEncoding: 'ieee-p1363' })
        .toString('base64url');
    return `${head}.${body}.${sig}`;
}

async function api(path: string, init: RequestInit & { auth?: 'key' | 'jwt' | 'none' } = {}) {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...(init.headers as any) };
    if (init.auth === 'key' || init.auth === undefined) headers['x-api-key'] = API_KEY;
    if (init.auth === 'jwt') headers['authorization'] = `Bearer ${USER_JWT}`;
    const res = await fetch(`${BASE}${path}`, { ...init, headers });
    return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** Der opake Ref eines Test-Anbieters — deterministisch aus dem Schluessel, damit Tests ihn nachschlagen koennen. */
const refOf = (key: string) => createHash('md5').update(`ref:${key}`).digest('hex').slice(0, 12);

function seedProvider(over: Record<string, any> = {}) {
    const key = over.provider_key ?? 'test-kanzlei';
    const row = {
        provider_key: 'test-kanzlei',
        public_ref: refOf(key),
        name: 'Testkanzlei Schmidt GmbH',
        contact_email: 'geheim@testkanzlei.example',
        website_url: 'https://testkanzlei-schmidt.example',
        pseudonym_label: 'Verifizierte Steuerkanzlei · Norddeutschland',
        region: 'Norddeutschland',
        active_since: 2015,
        categories: ['vat', 'vat_oss'],
        languages: ['de', 'en'],
        countries_supported: ['DE'],
        rating: 4.8,
        completed_count: 120,
        avg_response_hours: 4,
        billing_model: 'project',
        pricing_table: [{ service: 'VAT-Registrierung', price: 'ab 900 €' }],
        is_verified: true,
        availability: 'available',
        partner_status: 'active',
        ...over,
    };
    (db.providers ??= []).push(row);

    // Matchbarkeit haengt ab jetzt an `matchable_provider_services`, nicht an
    // `partner_status`. Das Fixture bildet nach, was die Migration aus dem
    // Bestand macht: eine freigegebene Leistung je Bereich, freigegeben in
    // jedem angegebenen Markt — und nur fuer Anbieter, deren Lifecycle das
    // erlaubt (active und downgraded werden beide zu 'active' uebernommen).
    //
    // `areas` traegt die Bereichs-Slugs des Wizards; `categories` oben bleibt
    // die Selbstauskunft, die auf dem Draht nichts mehr entscheidet.
    const areas: string[] = over.areas ?? ['tax-vat'];
    delete (row as any).areas;
    // Zahlungsbereit (Spec §21.1) — entscheidet die Buchung, nie das Matching.
    const bookable: boolean = over.bookable ?? true;
    delete (row as any).bookable;
    // Nachweise fuer die Verifikationstiefe (Phase 3): 'independent' | 'reviewed' | 'none'.
    const depth: 'independent' | 'reviewed' | 'none' = over.depth ?? 'none';
    delete (row as any).depth;
    if (depth !== 'none') {
        const result = depth === 'independent' ? 'independently_verified' : 'reviewed';
        for (const t of ['incorporation', 'vat_id', 'insurance', 'representative_identity']) {
            (db.provider_evidence ??= []).push({
                id: randomUUID(), provider_key: row.provider_key, evidence_type: t, source: t === 'vat_id' ? 'registry_check' : 'document',
                result, upload_confirmed: true,
            });
        }
        // Regulierte Bereiche verlangen eine Zulassung je Land (verificationRules).
        for (const area of areas) if (area === 'tax-vat' || area === 'legal-advisory') for (const land of row.countries_supported ?? []) {
            (db.provider_evidence ??= []).push({
                id: randomUUID(), provider_key: row.provider_key, evidence_type: 'professional_licence', source: 'document',
                result, upload_confirmed: true, supports_service_codes: [area], supports_countries: [land],
            });
        }
    }
    // Bereichsnamen fuer die Beschreibung ("Tax and VAT · Region") — einmal je Test.
    for (const area of areas) {
        if (!(db.service_categories ??= []).some((c) => c.code === area)) {
            db.service_categories.push({ code: area, parent_code: null, label_en: area === 'tax-vat' ? 'Tax and VAT' : area === 'legal-advisory' ? 'Legal Support' : area, active: true });
        }
    }
    const matchbar = row.partner_status === 'active' || row.partner_status === 'downgraded';
    if (matchbar) {
        const view = (db.matchable_provider_services ??= []);
        for (const area of areas) {
            for (const land of row.countries_supported ?? []) {
                view.push({
                    service_id: randomUUID(),
                    provider_key: row.provider_key,
                    service_code: area,
                    service_name: area === 'tax-vat' ? 'Tax and VAT' : area,
                    area_code: area,
                    country_code: land,
                    provider_availability: row.availability,
                    bookable_chargeable: bookable,
                    provider_lifecycle_status: 'active',
                });
            }
        }
    }
    return row;
}

beforeAll(async () => {
    // Mock JWKS endpoint — supabaseJwt.ts derives its URL from SUPABASE_URL.
    const jwk = esKeys.publicKey.export({ format: 'jwk' });
    await new Promise<void>((resolve) => {
        createHttpServer((_req, res) => {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ keys: [{ ...jwk, kid: ES_KID, alg: 'ES256', use: 'sig' }] }));
        }).listen(JWKS_PORT, resolve);
    });
    process.env.SUPABASE_URL = `http://127.0.0.1:${JWKS_PORT}`;

    process.env.PORT = String(PORT);
    process.env.API_KEY = API_KEY;
    process.env.SUPABASE_JWT_SECRET = JWT_SECRET;
    process.env.WATCHERS_ENABLED = 'false';
    process.env.RATE_LIMIT_MAX = '10000'; // die Suite laeuft komplett von 127.0.0.1
    process.env.NODE_ENV = 'development';
    delete process.env.RESEND_API_KEY; // mailer → email_outbox events, no network
    await import('../index.js');
    // The listen callback fires async — poll /health until the server answers.
    for (let i = 0; i < 50; i++) {
        try { if ((await fetch(`${BASE}/health`)).ok) return; } catch { /* not up yet */ }
        await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('test server did not come up');
});

beforeEach(() => { resetDb(); uploaded.clear(); resetStripe(); });

describe('auth gate', () => {
    it('lets /health through without credentials', async () => {
        const r = await api('/health', { auth: 'none' });
        expect(r.status).toBe(200);
        expect(r.body.ok).toBe(true);
    });

    it('401s protected routes without credentials', async () => {
        const r = await api('/api/v1/bookings', { auth: 'none' });
        expect(r.status).toBe(401);
        expect(r.body.errorCode).toBe('UNAUTHORIZED');
    });

    // Audit P1 #4: the frontend ships NO shared api key — the guest funnel
    // runs on explicitly public routes, everything else stays gated.
    it('serves the guest funnel without any credentials (public routes)', async () => {
        seedProvider();
        const search = await api('/api/v1/search', {
            method: 'POST', auth: 'none',
            body: JSON.stringify({ country: 'DE', structured_answers: { domains: ['tax-vat'] } }),
        });
        expect(search.status).toBe(200);
        expect(search.body.providers).toHaveLength(1);

        const save = await api('/api/v1/session', {
            method: 'POST', auth: 'none',
            body: JSON.stringify({ guest_key: 'guest-abc', country: 'DE', categories: ['tax-vat'] }),
        });
        expect([200, 201]).toContain(save.status);
    });

    // Wizard-Audit F3 (23.10.2026): der Eigentuemer einer Sitzung kommt aus
    // dem JWT, nie aus dem Body.
    it('owns a session saved with a JWT by that user, so the account sees it', async () => {
        const save = await api('/api/v1/session', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ guest_key: 'guest-eigen', country: 'DE', categories: ['tax-vat'] }),
        });
        expect(save.status).toBe(201);
        expect(db.sessions.find((s: any) => s.id === save.body.id)?.user_id).toBe(USER_ID);

        const list = await api('/api/v1/sessions', { auth: 'jwt' });
        expect(list.body.sessions.map((s: any) => s.id)).toContain(save.body.id);
    });

    it('ignores a user_id in the body — nobody can place a session in another account', async () => {
        const fremd = randomUUID();
        const guest = await api('/api/v1/session', {
            method: 'POST', auth: 'none',
            body: JSON.stringify({ guest_key: 'guest-xyz', user_id: fremd, country: 'DE' }),
        });
        expect(guest.status).toBe(201);
        expect(db.sessions.find((s: any) => s.id === guest.body.id)?.user_id).toBeNull();

        const signedIn = await api('/api/v1/session', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ user_id: fremd, country: 'DE' }),
        });
        expect(db.sessions.find((s: any) => s.id === signedIn.body.id)?.user_id).toBe(USER_ID);

        const noAnchor = await api('/api/v1/session', {
            method: 'POST', auth: 'none',
            body: JSON.stringify({ user_id: fremd, country: 'DE' }),
        });
        expect(noAnchor.status).toBe(400);
        expect(noAnchor.body.errorCode).toBe('VALIDATION_ERROR');
    });

    // Beta-Nachtest 04.12.2026 (Build bf04b522): ein neues Konto zeigte nach
    // EINER Gastbewertung 22 Risk Maps — alle aelteren Gastbewertungen aus
    // demselben Browserprofil gingen beim Signup mit an das Konto.
    describe('signup adoption', () => {
        const save = (guest_key: string, market: string) => api('/api/v1/session', { method: 'POST', auth: 'none', body: JSON.stringify({ guest_key, country: 'US', markets: [market], categories: ['tax-vat'], answers: { country: 'US', markets: [market] } }) });
        const owned = (guest_key: string) => db.sessions.filter((s: any) => s.guest_key === guest_key && s.user_id === USER_ID).map((s: any) => s.id);

        it('claims the assessment just made, not the older ones from the same browser', async () => {
            const old1 = await save('guest-adopt-01', 'DE');
            const old2 = await save('guest-adopt-01', 'FR');
            db.sessions.find((s: any) => s.id === old1.body.id).created_at = '2026-12-03T22:45:00Z';
            db.sessions.find((s: any) => s.id === old2.body.id).created_at = '2026-12-03T22:46:00Z';
            const fresh = await save('guest-adopt-01', 'IT');
            db.sessions.find((s: any) => s.id === fresh.body.id).created_at = '2026-12-04T18:11:00Z';
            const res = await api('/api/v1/auth/adopt', { method: 'POST', auth: 'jwt', body: JSON.stringify({ guest_key: 'guest-adopt-01' }) });
            expect(res.status).toBe(200);
            expect(res.body.adopted).toBe(1);
            expect(owned('guest-adopt-01')).toEqual([fresh.body.id]);
        });

        it('leaves a session of another account and an archived one alone', async () => {
            const fremd = randomUUID();
            const other = await save('guest-adopt-02', 'DE');
            const archived = await save('guest-adopt-02', 'FR');
            Object.assign(db.sessions.find((s: any) => s.id === other.body.id), { user_id: fremd, created_at: '2026-12-04T10:00:00Z' });
            Object.assign(db.sessions.find((s: any) => s.id === archived.body.id), { status: 'archived', created_at: '2026-12-04T11:00:00Z' });
            const res = await api('/api/v1/auth/adopt', { method: 'POST', auth: 'jwt', body: JSON.stringify({ guest_key: 'guest-adopt-02' }) });
            expect(res.body.adopted).toBe(0);
            expect(owned('guest-adopt-02')).toEqual([]);
            expect(db.sessions.find((s: any) => s.id === other.body.id).user_id).toBe(fremd);
        });
    });

    // Beta-Nachtest 03.12.2026 (Build f3a32afe): ein neues Konto hatte nach
    // EINER Gastbewertung zwei bis drei gleiche Risk Maps. Die Ergebnisseite
    // speichert bei jedem Aufruf ohne `?session=`.
    describe('saving the same answers again', () => {
        const answers = { country: 'US', markets: ['US'], details: { plannedMarkets: ['DE'], stock: ['US'], ruleInputs: { a: 'planned' } } };
        const body = (guest_key: string, over: Record<string, unknown> = {}) => JSON.stringify({ guest_key, country: 'US', markets: ['US'], categories: ['tax-vat'], answers, ...over });
        const count = (guest_key: string) => db.sessions.filter((s: any) => s.guest_key === guest_key).length;

        it('guest → signup → reload: one assessment, now owned by the account', async () => {
            const guest = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-1') });
            expect(guest.status).toBe(201);
            const afterSignup = await api('/api/v1/session', { method: 'POST', auth: 'jwt', body: body('guest-dup-1') });
            expect(afterSignup.status).toBe(200);
            expect(afterSignup.body).toMatchObject({ id: guest.body.id, existing: true });
            const reload = await api('/api/v1/session', { method: 'POST', auth: 'jwt', body: body('guest-dup-1') });
            expect(reload.body.id).toBe(guest.body.id);
            expect(count('guest-dup-1')).toBe(1);
            expect(db.sessions.find((s: any) => s.id === guest.body.id)?.user_id).toBe(USER_ID);
        });

        it('the order of keys in the answers does not make it a new assessment', async () => {
            const first = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-2') });
            const reordered = { details: { ruleInputs: { a: 'planned' }, stock: ['US'], plannedMarkets: ['DE'] }, markets: ['US'], country: 'US' };
            const again = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-2', { answers: reordered }) });
            expect(again.body.id).toBe(first.body.id);
            expect(count('guest-dup-2')).toBe(1);
        });

        it('changed answers are a new assessment', async () => {
            const first = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-3') });
            const changed = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-3', { answers: { ...answers, details: { ...answers.details, plannedMarkets: ['FR'] } } }) });
            expect(changed.status).toBe(201);
            expect(changed.body.id).not.toBe(first.body.id);
            expect(count('guest-dup-3')).toBe(2);
        });

        it('never hands out a session that belongs to another account under the same guest key', async () => {
            const fremd = randomUUID();
            const other = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-4') });
            db.sessions.find((s: any) => s.id === other.body.id).user_id = fremd;
            const mine = await api('/api/v1/session', { method: 'POST', auth: 'jwt', body: body('guest-dup-4') });
            expect(mine.status).toBe(201);
            expect(mine.body.id).not.toBe(other.body.id);
            expect(db.sessions.find((s: any) => s.id === other.body.id).user_id).toBe(fremd);
            // Und als Gast unter demselben Schluessel ebenfalls nicht.
            const guest = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-4') });
            expect(guest.body.id).not.toBe(other.body.id);
        });

        it('an archived assessment is not reused', async () => {
            const first = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-5') });
            db.sessions.find((s: any) => s.id === first.body.id).status = 'archived';
            const again = await api('/api/v1/session', { method: 'POST', auth: 'none', body: body('guest-dup-5') });
            expect(again.status).toBe(201);
            expect(again.body.id).not.toBe(first.body.id);
        });
    });

    it('keeps admin + booking routes closed for guests', async () => {
        const tick = await api('/api/v1/admin/watchers/tick', { method: 'POST', body: '{}', auth: 'none' });
        expect(tick.status).toBe(401);
        const book = await api('/api/v1/scheduling', { method: 'POST', body: '{}', auth: 'none' });
        expect(book.status).toBe(401);
        const patch = await api(`/api/v1/scheduling/${randomUUID()}`, { method: 'PATCH', body: '{}', auth: 'none' });
        expect(patch.status).toBe(401);
    });

    it('still verifies and attaches a JWT sent on a public route', async () => {
        seedProvider();
        const r = await api('/api/v1/search', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ country: 'DE', structured_answers: { domains: ['tax-vat'] } }),
        });
        expect(r.status).toBe(200);
    });

    // Supabase "JWT signing keys" migration: tokens arrive ES256-signed with
    // a kid resolved against the project JWKS (staging regression 2026-09-01:
    // the HS256-only gate 401ed every logged-in user).
    it('accepts an ES256 token signed with the published JWKS key', async () => {
        const token = signEs256Jwt({ sub: USER_ID, email: 'test@complihub.test' });
        const res = await fetch(`${BASE}/api/v1/bookings`, { headers: { authorization: `Bearer ${token}` } });
        expect(res.status).toBe(200);
    });

    it('rejects an ES256 token with an unknown kid', async () => {
        const token = signEs256Jwt({ sub: USER_ID }, 'kid-not-in-jwks');
        const res = await fetch(`${BASE}/api/v1/bookings`, { headers: { authorization: `Bearer ${token}` } });
        expect(res.status).toBe(401);
    });

    it('rejects a tampered ES256 token', async () => {
        const token = signEs256Jwt({ sub: USER_ID });
        const [head, , sig] = token.split('.');
        const forgedBody = Buffer.from(JSON.stringify({ role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, sub: randomUUID() })).toString('base64url');
        const res = await fetch(`${BASE}/api/v1/bookings`, { headers: { authorization: `Bearer ${head}.${forgedBody}.${sig}` } });
        expect(res.status).toBe(401);
    });
});

describe('POST /api/v1/search', () => {
    // Core Wizard Handover v1.1 (18.11.2026): heutige und geplante Maerkte
    // bleiben bis in die Risk Map getrennt.
    it('US seller expanding to DE and FR: US is current, DE and FR are planned — not US-only', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({
                country: 'US',
                structured_answers: { markets: ['US'], domains: ['tax-vat'], details: { plannedMarkets: ['DE', 'FR'] } },
            }),
        });
        expect(r.status).toBe(200);
        expect(r.body.market_phase).toEqual({ US: 'current', DE: 'planned', FR: 'planned' });
        // Die Engine hat die geplanten Laender ausgewertet …
        const assessed = new Set<string>(r.body.laws.flatMap((l: any) => l.markets));
        expect(assessed.has('DE') || assessed.has('FR')).toBe(true);
        // … und die Abdeckung fragt nach allen drei, statt US fuer DE/FR einzusetzen.
        expect([...r.body.coverage.markets].sort()).toEqual(['DE', 'FR', 'US']);
    });

    it('undecided expansion stays unresolved: no planned country, and no invented one', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'US', structured_answers: { markets: ['US'], domains: ['tax-vat'], details: { plannedMarkets: ['undecided'] } } }),
        });
        expect(r.body.market_phase).toEqual({ US: 'current' });
    });

    it('no current market yet: the planned country is assessed as planned, never as current', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: [], domains: ['tax-vat'], details: { marketsStatus: 'not-yet', plannedMarkets: ['DE'] } } }),
        });
        expect(r.body.market_phase).toEqual({ DE: 'planned' });
    });

    // Feedback CW-F05 (19.11.2026): ein Gruender ohne Verkaeufe.
    it('a planned establishment country is assessed as planned, without an invented expansion', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: [], domains: ['corporate-structure'], details: { marketsStatus: 'not-yet', establishment: ['not-yet'], plannedEstablishment: ['DE'], plannedMarkets: [] } } }),
        });
        expect(r.status).toBe(200);
        expect(r.body.market_phase).toEqual({ DE: 'planned' });
        expect(r.body.laws.length).toBeGreaterThan(0);
    });

    // Feedback CW-F02 (19.11.2026): S09 "alle heutigen" gegen S10 "nur US".
    it('the check scope narrows today: "only US" does not assess DE, France stays planned', async () => {
        const run = (checkScope: unknown) => api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'US', structured_answers: { markets: ['US', 'DE'], domains: ['tax-vat'], details: { goals: ['check', 'expansion'], plannedMarkets: ['FR'], checkScope } } }),
        });
        const s09 = await run({ mode: 'all-current', countries: [] });
        const s10 = await run({ mode: 'countries', countries: ['US'] });
        expect(s09.body.market_phase).toEqual({ US: 'current', DE: 'current', FR: 'planned' });
        expect(s10.body.market_phase).toEqual({ US: 'current', FR: 'planned' });
        expect(s09.body.assessment.check).toEqual({ mode: 'all-current', countries: [], outside: [], current_markets_known: true });
        expect(s10.body.assessment.check).toEqual({ mode: 'countries', countries: ['US'], outside: ['DE'], current_markets_known: true });
        const markets = (r: any) => new Set<string>(r.body.laws.flatMap((l: any) => l.markets));
        expect(markets(s09).has('DE')).toBe(true);
        expect(markets(s10).has('DE')).toBe(false);
        expect(markets(s10).has('FR')).toBe(true);
        expect([...s10.body.coverage.markets].sort()).toEqual(['FR', 'US']);
    });

    it('"all current markets" with unknown markets is not a complete, empty check', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'FR', structured_answers: { markets: [], domains: ['tax-vat'], details: { marketsStatus: 'not-sure', plannedMarkets: ['FR'], checkScope: { mode: 'all-current', countries: [] } } } }),
        });
        expect(r.body.assessment.check).toEqual({ mode: 'all-current', countries: [], outside: [], current_markets_known: false });
        expect(r.body.market_phase).toEqual({ FR: 'planned' });
    });

    // Folgeauftrag Lagerung (20.11.2026), Kontrollen 2 und 3.
    it('a named, unconfirmed storage country is kept; a storage-only country never becomes a market', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'US', structured_answers: { markets: ['US'], domains: ['tax-vat'], details: {
                offering: ['physical'], customers: 'consumers', channels: ['marketplaces'], plannedMarkets: ['DE', 'FR'],
                stock: ['US', 'NL'], stockStatus: { US: 'confirmed', NL: 'confirmed' }, plannedStock: ['DE'], plannedStockStatus: { DE: 'unconfirmed' } } } }),
        });
        expect(r.body.market_phase).toEqual({ US: 'current', DE: 'planned', FR: 'planned' });
        expect(r.body.assessment.storage.locations.map((l: any) => [l.country, l.phase, l.confirmation, l.also_market, l.assessed, l.reason])).toEqual([
            ['US', 'current', 'confirmed', true, false, 'no_rule'],
            ['NL', 'current', 'confirmed', false, false, 'no_rule'],
            // Seit der Freigabe der deutschen Lagerregel (28.11.2026): Der Sitz ist
            // hier nicht angegeben, der Check bleibt deshalb offen und nennt ihn.
            ['DE', 'planned', 'unconfirmed', true, true, 'rule'],
        ]);
        const de = r.body.assessment.storage.locations.find((l: any) => l.country === 'DE');
        expect(de.checks.map((c: any) => [c.rule_id, c.state])).toEqual([['de-vat-local-stock-consumers', 'open']]);
        expect(de.checks[0].open.map((o: any) => o.key)).toContain('established_in_eu');
        // Ein Lagerland ohne Regel erzeugt keine Pflichtzeile.
        expect((r.body.laws as any[]).some((l) => l.markets.includes('NL'))).toBe(false);
    });

    // Beta-QA 29.11. und 11.12.2026: US-Verpackungs-EPR als Hinweis je Bundesstaat.
    it('US packaging is an open hint with state pages, without amount or deadline', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['US'], domains: ['product-compliance'],
                details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['DE'], packaging: ['shipping'] } } }),
        });
        const rows = (r.body.laws as any[]).filter((l) => l.id === 'prod-epr' && l.markets.includes('US'));
        expect(rows).toHaveLength(1);
        const [row] = rows;
        expect(row.hint).toBe(true);
        expect(row.title_key).toBe('prod-epr.US');
        expect(row.state).toBe('open');
        expect(row.evidence.decides).toEqual(['us_state_programs']);
        expect(row.evidence.ask).toBeUndefined();
        expect(row.source_scope).toBeNull();
        expect(row.source_links.map((l: any) => l.label)).toEqual(['Oregon DEQ', 'CalRecycle (SB 54)', 'Washington Ecology']);
        expect(row.penalty).toBeNull();
        expect(row.penalty_max_eur).toBeNull();
        expect(row.due_days ?? null).toBeNull();
    });

    // Feedback CW-F04: eine Zeile je Rechtsgrundlage und Phase.
    it('each row carries the source, link and phase of its own countries', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'TR', structured_answers: { markets: ['TR'], domains: ['tax-vat'],
                details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['TR'], plannedMarkets: ['DE', 'US', 'IT'] } } }),
        });
        const vat = (r.body.laws as any[]).filter((l) => l.id === 'tax-vat-registration');
        expect(vat.map((l) => [l.markets.join('+'), l.phase, l.source, l.source_url ? l.source_url_label : null, l.due_days])).toEqual([
            // Seit 30.11.2026 traegt keine Zeile mehr "typische Tage".
            ['TR', 'current', 'KDV Kanunu No. 3065', null, null],
            ['DE', 'planned', 'UStG §18', 'EU VAT Directive 2006/112/EC', null],
            ['US', 'planned', 'State economic-nexus rules (post-Wayfair)', null, null],
            ['IT', 'planned', 'Testo unico IVA (D.Lgs. 10/2026), vorher DPR 633/1972 Art. 35', 'EU VAT Directive 2006/112/EC', null],
        ]);
        expect(vat[2]).toMatchObject({ title: 'US Sales Tax (state level)', title_key: 'tax-vat-registration.US' });
        // Jede Zeile ist eindeutig, auch wenn die Vorlage sich wiederholt.
        const keys = (r.body.laws as any[]).map((l) => l.key);
        expect(new Set(keys).size).toBe(keys.length);
    });

    // Die zwei Abnahmefaelle der Mitgruenderin (30.11.2026).
    it('a US business that only asks about expanding to Germany gets no US check — until it asks for it', async () => {
        const body = (extra: Record<string, unknown> = {}) => JSON.stringify({ country: 'US', structured_answers: { markets: ['US'], domains: ['tax-vat'],
            details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['US'], plannedMarkets: ['DE'], goals: ['expansion'], ...extra } } });
        const r = await api('/api/v1/search', { method: 'POST', body: body() });
        expect(r.body.market_phase).toEqual({ DE: 'planned' });
        expect(r.body.assessment.assessed).toEqual({ current: [], planned: ['DE'], seat: [] });
        expect(r.body.assessment.existing_not_assessed).toEqual(['US']);
        expect((r.body.laws as any[]).filter((l) => l.markets.includes('US'))).toEqual([]);
        expect((r.body.laws as any[]).some((l) => l.markets.includes('DE'))).toBe(true);
        // "Also review my existing business": die US-Pruefung kommt dazu.
        const again = await api('/api/v1/search', { method: 'POST', body: body({ reviewExisting: true }) });
        expect(again.body.market_phase).toEqual({ US: 'current', DE: 'planned' });
        expect(again.body.assessment.existing_not_assessed).toEqual([]);
        expect((again.body.laws as any[]).some((l) => l.markets.includes('US'))).toBe(true);
    });

    // Befund auf Beta-Build 11e8fbf1 (02.12.2026): Die Risk Map zeigte "DE
    // (planned)", die Anbieterkarten sagten "Covers your market (US)".
    it('providers are searched for the assessed market, not for the seat or the existing sales market', async () => {
        seedProvider({ provider_key: 'nur-de', countries_supported: ['DE'] });
        seedProvider({ provider_key: 'nur-us', countries_supported: ['US'] });
        const body = (extra: Record<string, unknown> = {}) => JSON.stringify({ country: 'US', structured_answers: { markets: ['US'], domains: ['tax-vat'],
            details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['US'], plannedMarkets: ['DE'], goals: ['expansion'], ...extra } } });
        const r = await api('/api/v1/search', { method: 'POST', body: body() });
        expect(r.body.market_phase).toEqual({ DE: 'planned' });
        expect((r.body.providers as any[]).length).toBeGreaterThan(0);
        // Jede Karte nennt Deutschland; kein Anbieter, der nur die USA abdeckt.
        for (const p of r.body.providers as any[]) expect(p.match_basis).toMatchObject({ country: 'DE', country_covered: true });
        expect(db.providers.filter((x: any) => x.provider_key === 'nur-us')).toHaveLength(1);
        const names = JSON.stringify(r.body.providers);
        expect(names).not.toContain('nur-us');
        // Mit dem bestehenden Geschaeft ist der erste heutige Markt wieder der Suchmarkt.
        const again = await api('/api/v1/search', { method: 'POST', body: body({ reviewExisting: true }) });
        for (const p of again.body.providers as any[]) expect(p.match_basis.country).toBe('US');
    });

    // Vorgabe der Fachpruefung (12.12.2026): ohne gewaehlten Bereich nur die
    // Schritte, die aus der Taetigkeit folgen — nicht jede Zeile aller Bereiche.
    describe('"I am not sure what I need": no area chosen', () => {
        const run = async (country: string, markets: string[], details: Record<string, unknown>, domains: string[] = []) => {
            const r = await api('/api/v1/search', { method: 'POST', body: JSON.stringify({ country, structured_answers: { markets, domains, details: { helpIdentify: true, ...details } } }) });
            return { body: r.body, laws: r.body.laws as any[], ids: [...new Set((r.body.laws as any[]).map((l) => l.id))] };
        };
        const physical = { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['US'], plannedMarkets: ['DE'], goals: ['expansion'] };

        it('shows what the answers point to, for the assessed market, and counts what it holds back', async () => {
            const r = await run('US', ['US'], physical);
            for (const id of ['tax-vat-registration', 'prod-epr', 'prod-safety', 'data-privacy', 'legal-consumer-terms', 'log-eori']) expect(r.ids, id).toContain(id);
            // Jede gezeigte Zeile nennt eine Angabe, die auf sie deutet — der Markt allein zaehlt nicht.
            for (const l of r.laws.filter((x) => x.id !== 'tax-vat-registration')) expect(l.evidence.supports.filter((f: string) => f !== 'eu_market').length, l.id).toBeGreaterThan(0);
            // Worauf keine Antwort deutet, steht nicht da: keine Gesundheitsaussagen,
            // keine Batterie-Zeile ohne Angabe zu Batterien.
            for (const id of ['mktg-health-claims', 'env-batteries-epr', 'env-weee-registration']) expect(r.ids, id).not.toContain(id);
            expect(r.body.laws_basis).toBe('answers');
            expect(r.body.laws_held_back).toBeGreaterThan(0);
            // Weggelassenes wird mit ID und Bereich genannt — ohne Titel, Stufe oder Frist.
            expect(r.body.laws_held_back_in).toHaveLength(r.body.laws_held_back);
            expect(Object.keys(r.body.laws_held_back_in[0]).sort()).toEqual(['domain', 'id']);
            // Ohne Auswahl gibt es kein "nicht gewaehlt".
            expect(r.laws.every((l) => l.focus === true)).toBe(true);
            expect(r.laws.filter((l) => l.markets.includes('US'))).toEqual([]);
        });

        it('a digital or service business gets no goods, packaging or customs rows — and keeps the VAT row for the market it plans to sell in', async () => {
            const r = await run('US', ['US'], { offering: ['digital', 'services'], customers: 'businesses', channels: ['direct'], establishment: ['US'], plannedMarkets: ['DE'], goals: ['expansion'] });
            expect(r.ids).toContain('tax-vat-registration');
            expect(r.ids).toContain('legal-commercial-contracts');
            expect(r.laws.filter((l) => ['PRODUCT', 'ENVIRONMENT', 'LOGISTICS'].includes(l.domain))).toEqual([]);
            // Direktvertrieb an Unternehmen: nichts deutet auf Datenschutz- oder Marketingzeilen.
            expect(r.laws.filter((l) => ['DATA', 'MARKETING'].includes(l.domain))).toEqual([]);
        });

        it('trader verification appears only for someone who operates a marketplace', async () => {
            const operator = await run('DE', ['DE'], { offering: ['services'], customers: 'both', channels: ['operating'], establishment: ['DE'], goals: ['check'] });
            expect(operator.ids).toContain('monitor-trader-traceability');
            const seller = await run('DE', ['DE'], { offering: ['physical'], customers: 'consumers', channels: ['marketplaces'], establishment: ['DE'], goals: ['check'] });
            expect(seller.ids).not.toContain('monitor-trader-traceability');
        });

        it('before formation there is no general corporate tax row beside the formation step', async () => {
            const r = await run('US', [], { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['not-yet'], plannedMarkets: ['DE'], goals: ['expansion'] });
            expect(r.ids).not.toContain('tax-corporate');
            // Keine Zeile ohne Angabe, die auf sie deutet.
            expect(r.laws.filter((l) => l.id !== 'tax-vat-registration' && !l.evidence.supports.length)).toEqual([]);
        });

        it('with an area chosen nothing is held back: the choice decides, as before', async () => {
            const r = await run('US', ['US'], physical, ['tax-vat']);
            expect(r.body.laws_basis).toBe('areas');
            expect(r.body.laws_held_back).toBe(0);
            // Zeilen ohne passende Antwort bleiben sichtbar — unter "ausserhalb der Auswahl" oder "offen".
            expect(r.ids).toContain('mktg-health-claims');
        });
    });

    // Beta-QA 29.11.2026, T02: Verkauf in Deutschland, Sitz im UK.
    it('the seat is assessed separately: not a sales market, no UK VAT row, rows marked by their basis', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat', 'corporate-structure'],
                details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['UK'], goals: ['check'] } } }),
        });
        expect(r.body.market_phase).toEqual({ DE: 'current' });
        expect(r.body.assessment.assessed).toEqual({ current: ['DE'], planned: [], seat: ['UK'] });
        const uk = (r.body.laws as any[]).filter((l) => l.markets.includes('UK'));
        expect(uk.length).toBeGreaterThan(0);
        for (const l of uk) expect([l.id, l.basis]).toEqual([l.id, 'establishment']);
        expect(uk.map((l) => l.id)).not.toContain('tax-vat-registration');
        expect((r.body.laws as any[]).filter((l) => l.markets.includes('DE')).every((l) => l.basis === null)).toBe(true);
        // Keine Zeile traegt Melderhythmus oder Tage.
        expect((r.body.laws as any[]).filter((l) => l.due != null || l.due_days != null)).toEqual([]);
    });

    // Feedback CW-F01: S06 geplantes Lager DE/FR · S07 kein anderes Land · S08 unentschieden.
    it('planned storage keeps its own status and never becomes a market or an obligation', async () => {
        const run = (plannedStock: string[]) => api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'US', structured_answers: { markets: ['US'], domains: ['tax-vat'], details: { offering: ['physical'], channels: ['marketplaces'], stock: ['US'], plannedStock } } }),
        });
        const [s06, s07, s08] = await Promise.all([run(['DE', 'FR']), run(['no-other']), run(['undecided'])]);
        expect(s06.body.assessment.storage.planned).toEqual({ status: 'countries', countries: ['DE', 'FR'], confirmation: { DE: 'unstated', FR: 'unstated' } });
        expect(s06.body.assessment.storage.open_countries).toEqual({ current: ['US'], planned: ['DE', 'FR'] });
        expect(s07.body.assessment.storage.planned).toEqual({ status: 'no-other', countries: [], confirmation: {} });
        expect(s08.body.assessment.storage.planned).toEqual({ status: 'undecided', countries: [], confirmation: {} });
        // Kein Lagerland wird Markt, und keine Pflicht entsteht allein aus ihm.
        for (const r of [s06, s07, s08]) expect(r.body.market_phase).toEqual({ US: 'current' });
        const ids = (r: any) => r.body.laws.map((l: any) => `${l.id}:${l.state}`).sort();
        expect(ids(s06)).toEqual(ids(s07));
        expect(ids(s07)).toEqual(ids(s08));
    });

    it('no country at all: no laws — and no silent German fallback', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: '', structured_answers: { markets: [], domains: ['tax-vat'] } }),
        });
        expect(r.status).toBe(200);
        expect(r.body.laws).toEqual([]);
        expect(r.body.market_phase).toEqual({});
    });

    it('Build 2: Passung je Leistung und Markt — Bereich allein ist keine Leistung, zweiter Markt zaehlt', async () => {
        seedProvider({ depth: 'independent' });
        const view = db.matchable_provider_services as any[];
        // Der Anbieter hat "VAT returns" in DE und "VAT registrations" in FR.
        view.length = 0;
        view.push(
            { service_id: 's1', provider_key: 'test-kanzlei', service_code: 'tax-vat.returns', service_name: 'VAT returns', area_code: 'tax-vat', country_code: 'DE' },
            { service_id: 's2', provider_key: 'test-kanzlei', service_code: 'tax-vat.registrations', service_name: 'VAT registrations', area_code: 'tax-vat', country_code: 'FR' },
        );
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: {
                markets: ['DE', 'FR'], domains: ['tax-vat'],
                details: { domainAnswers: { T01: ['tax_registration', 'review_and_advice'], T03: ['vat_gst'] } },
            } }),
        });
        expect(r.status).toBe(200);
        const p = r.body.providers[0];
        expect(p.match_basis.markets_requested).toEqual(['DE', 'FR']);
        expect(p.match_basis.markets_covered).toEqual(['DE', 'FR']);
        // Registrierung: nur FR. DE hat die Freigabe im Bereich, aber nicht fuer diese Leistung.
        expect(p.match_basis.items).toEqual([
            { kind: 'service', area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: ['FR'], area_markets: [] },
        ]);
        // Ohne Code: weder abgedeckt noch Luecke.
        expect(p.match_basis.unverified).toEqual([{ area: 'tax-vat', card: 'T01', option: 'review_and_advice' }]);
        // 60 × (2/2 Maerkte) + 40 × (1/2 Zellen)
        expect(p.match).toBe(80);
        expect(p.provider_key).toBeUndefined();
    });

    describe('isolierter Testmodus (Fachpruefung, 12.12.2026)', () => {
        const ask = { country: 'DE', structured_answers: {
            markets: ['DE'], domains: ['marketing-seo'],
            details: { domainAnswers: { M01: ['email_sms_marketing'], M02: ['setup_and_improvements'] } },
        } };
        const search = (jwt?: string) => api('/api/v1/search', {
            method: 'POST', auth: 'none', body: JSON.stringify(ask),
            ...(jwt ? { headers: { authorization: `Bearer ${jwt}` } } : {}),
        });
        const seed = () => {
            // Ein echter Anbieter in der normalen View, ein fiktiver nur in der Test-View.
            seedProvider({ depth: 'independent', categories: ['marketing-seo'] });
            const real = db.matchable_provider_services as any[];
            real.length = 0;
            real.push({ service_id: 'r1', provider_key: 'test-kanzlei', service_code: 'marketing-seo.email-sms', service_name: 'Email and SMS compliance', area_code: 'marketing-seo', country_code: 'DE' });
            db.providers.push({ ...db.providers[0], provider_key: 'fiktiv-mail', public_ref: 'ref-fiktiv', name: 'TEST · Fiktiv Mail', is_test: true });
            db.matchable_test_provider_services = [
                { service_id: 't1', provider_key: 'fiktiv-mail', service_code: 'marketing-seo.email-sms', service_name: 'Email and SMS compliance', area_code: 'marketing-seo', country_code: 'DE' },
            ];
        };
        const TEST_JWT = () => signJwt({ sub: randomUUID(), app_metadata: { test_account: true } });
        afterEach(() => { delete process.env.MATCH_TEST_MODE; delete (db as any).matchable_test_provider_services; });

        it('Testkonto im Test-Build: nur fiktive Anbieter, vorbereitete Zuordnung, gekennzeichnet', async () => {
            seed();
            process.env.MATCH_TEST_MODE = '1';
            const r = await search(TEST_JWT());
            expect(r.status).toBe(200);
            expect(r.body.test_mode).toBe(true);
            expect(r.body.providers).toHaveLength(1);
            const p = r.body.providers[0];
            expect(p.test_label).toBe('TEST · Fiktiv Mail');
            expect(p.match_basis.items).toEqual([
                { kind: 'service', area: 'marketing-seo', card: 'M01', option: 'email_sms_marketing', markets: ['DE'], area_markets: [] },
            ]);
            expect(p.match_basis.confirmed).toBe(true);
            // Die Handlung ("Einrichten") laesst sich nicht pruefen: kein vollstaendiger Treffer.
            expect(p.match_basis.unchecked).toEqual([{ area: 'marketing-seo', card: 'M02', options: ['setup_and_improvements'] }]);
            expect(p.match_basis.full).toBe(false);
        });

        it.each([
            ['Gast im Test-Build', true, 'guest'],
            ['normales Konto im Test-Build', true, 'user'],
            ['Testkonto ohne Test-Build', false, 'test'],
        ])('%s: unveraendert — echter Anbieter, keine vorbereitete Zuordnung', async (_name, build, who) => {
            seed();
            if (build) process.env.MATCH_TEST_MODE = '1';
            const r = await search(who === 'guest' ? undefined : who === 'user' ? signJwt({ sub: randomUUID() }) : TEST_JWT());
            expect(r.status).toBe(200);
            expect(r.body.test_mode).toBeUndefined();
            expect(r.body.providers).toHaveLength(1);
            const p = r.body.providers[0];
            expect(p.test_label).toBeUndefined();
            // Bereich zaehlt, die Leistung ist nicht einzeln geprueft.
            expect(p.match_basis.items).toEqual([{ kind: 'area', area: 'marketing-seo', markets: ['DE'] }]);
            expect(p.match_basis.unverified).toEqual([{ area: 'marketing-seo', card: 'M01', option: 'email_sms_marketing' }]);
            expect(p.match_basis.confirmed).toBe(false);
            expect(p.match_basis.unchecked).toEqual([]);
        });
    });

    // Die Liste der Testprofile und die erwarteten Ergebnisse aus
    // docs/wizard/testprofile-matching-2026-12-12.md, als Test. Wer hier etwas
    // aendert, aendert auch die Liste und supabase/test-data/.
    describe('Testprofile der Matching-Abnahme: erwartete Ergebnisse', () => {
        // Je Profil: [Leistungscode, Laender, Angaben je Feld, Strecken].
        const PROFILES: Record<string, Array<[string, string[], Record<string, string[]>, Array<[string, string]>]>> = {
            "Steuer A": [["tax-vat.registrations", ["DE"], {}, []], ["tax-vat.returns", ["DE"], {}, []]],
            "Steuer B": [["tax-vat", ["DE"], {}, []]],
            "Zoll": [["logistics-customs.declarations", ["DE"], {}, []], ["logistics-customs.broker", ["DE"], {}, []]],
            "Zollanmeldung": [["logistics-customs.declarations", ["DE"], {}, []]],
            "Zoll DE und UK": [["logistics-customs.declarations", ["DE", "UK"], {}, []], ["logistics-customs.broker", ["UK"], {}, []]],
            "Zollvertretung DE": [["logistics-customs.broker", ["DE"], {}, []]],
            "Zoll nur Bereich": [["logistics-customs", ["DE", "UK"], {}, []]],
            "Paket DE nach UK": [["logistics-customs.parcel", ["DE"], {}, [["DE", "UK"]]]],
            "Zoll und Paket": [["logistics-customs.declarations", ["DE"], {}, []], ["logistics-customs.broker", ["DE"], {}, []], ["logistics-customs.parcel", ["DE"], {}, [["DE", "UK"]]]],
            "Fracht DE nach UK": [["logistics-customs.freight", ["DE"], {}, [["DE", "UK"]]]],
            "Lager UK": [["logistics-customs.warehousing", ["UK"], {}, []], ["logistics-customs.fulfillment", ["UK"], {}, []], ["logistics-customs.returns", ["UK"], {}, []]],
            "Logistik UK und US": [["logistics-customs.warehousing", ["UK"], {}, []], ["logistics-customs.fulfillment", ["US"], {}, []], ["logistics-customs.returns", ["US"], {}, []]],
            "Fulfilment US": [["logistics-customs.fulfillment", ["US"], {}, []]],
            "Paket Kreuzstrecken": [["logistics-customs.parcel", ["DE"], {}, [["DE", "US"], ["NL", "UK"]]]],
            "Fiskal Einfuhr NL": [["tax-vat.registrations", ["NL"], {}, []], ["tax-vat.fiscal-representation", ["NL"], {"subtopics": ["import_vat"]}, []]],
            "Fiskal Fernverkauf NL": [["tax-vat.registrations", ["NL"], {}, []], ["tax-vat.fiscal-representation", ["NL"], {"subtopics": ["distance_sales"]}, []]],
            "Schwellen EU DE": [["tax-vat.registrations", ["DE"], {}, []], ["tax-vat.threshold-monitoring", ["DE"], {"subtopics": ["eu_vat_thresholds"]}, []]],
            "Nexus US": [["tax-vat.threshold-monitoring", ["US"], {"subtopics": ["us_sales_tax_nexus"]}, []]],
            "Marketing E-Mail Setup": [["marketing-seo.email-sms", ["UK"], {"actions": ["setup_and_improvements"], "subtopics": ["email"]}, []]],
            "Marketing E-Mail Beratung": [["marketing-seo.email-sms", ["UK"], {"actions": ["review_and_advice"], "subtopics": ["email"]}, []]],
            "Marketing SMS Setup": [["marketing-seo.email-sms", ["UK"], {"actions": ["setup_and_improvements"], "subtopics": ["sms_text_messages"]}, []]],
            "Marketing Cookies": [["marketing-seo.cookies", ["UK"], {}, []]],
            "Datenschutz Personal": [["data-privacy.notices", ["UK"], {"document_types": ["staff_or_recruitment_privacy_notice"], "actions": ["review_existing_documents"], "people_groups": ["employees_or_job_applicants"]}, []]],
            "Datenschutz Website": [["data-privacy.notices", ["UK"], {"document_types": ["website_or_app_privacy_notice"], "actions": ["create_new_documents"], "people_groups": ["website_or_app_users"]}, []]],
            "Datenschutz AVV": [["data-privacy.dpa", ["UK"], {}, []]],
            "Recht Vertragsprüfung": [["legal-advisory.contracts", ["UK"], {"actions": ["review"], "document_types": ["customer_or_supplier"], "document_actions": ["customer_or_supplier:review"]}, []]],
            "Recht Vertragserstellung": [["legal-advisory.contracts", ["UK"], {"actions": ["create_new_documents"], "document_types": ["customer_or_supplier"], "document_actions": ["customer_or_supplier:create_new_documents"]}, []]],
            "Recht Arbeitsvertragsprüfung": [["legal-advisory.contracts", ["UK"], {"actions": ["review"], "document_types": ["employment_or_contractor"], "document_actions": ["employment_or_contractor:review"]}, []]],
            "Recht Arbeit": [["legal-advisory.employment", ["UK"], {}, []]],
            "Kennzeichnung Kosmetik": [["product-compliance.labeling", ["DE"], {"product_groups": ["cosmetics_or_personal_care"], "actions": ["review_or_update_existing_ones"]}, []]],
            "Kennzeichnung Elektro": [["product-compliance.labeling", ["DE"], {"product_groups": ["electrical_or_electronic_products"], "actions": ["create_new_labels_or_instructions"]}, []]],
            "Produkt Prüfung": [["product-compliance.testing", ["DE"], {}, []]],
            "Agent US": [["corporate-structure.registered-agent", ["US"], {}, []]],
            "Agent und Adresse US": [["corporate-structure.registered-agent", ["US"], {}, []], ["corporate-structure.registered-address", ["US"], {}, []]],
            "Verpackung DE": [["product-packaging.packaging", ["DE"], {}, []]],
            "WEEE und Batterien DE": [["environment.weee", ["DE"], {}, []], ["environment.batteries", ["DE"], {}, []]],
            "Sicherheitsdatenblatt DE": [["environment.safety-data-sheets", ["DE"], {"actions": ["review_or_update_existing_materials"]}, []]],
            "Datenblatt und Etikett DE": [["environment.safety-data-sheets", ["DE"], {"actions": ["create_new_materials", "review_or_update_existing_materials"]}, []], ["environment.hazard-labels", ["DE"], {"actions": ["create_new_materials", "review_or_update_existing_materials"]}, []]],
        };
        beforeEach(() => {
            seedProvider({ depth: 'independent' });
            const base = db.providers[0];
            db.matchable_test_provider_services = [];
            db.provider_services = [];
            db.provider_service_routes = [];
            for (const [name, services] of Object.entries(PROFILES)) {
                const key = `test-fiktiv-${name}`;
                db.providers.push({ ...base, provider_key: key, public_ref: refOf(key), name: `TEST · ${name}`, is_test: true, contact_email: null });
                for (const [code, countries, details, routes] of services) {
                    const id = randomUUID();
                    db.provider_services.push({ id, provider_key: key, service_code: code, status: 'approved', ...details });
                    for (const country of countries) {
                        db.matchable_test_provider_services.push({ service_id: id, provider_key: key, service_code: code, service_name: code, area_code: code.split('.')[0], country_code: country });
                    }
                    for (const [from, to] of routes) db.provider_service_routes.push({ id: randomUUID(), service_id: id, origin_country: from, destination_country: to, status: 'approved' });
                }
            }
            process.env.MATCH_TEST_MODE = '1';
        });
        afterEach(() => {
            delete process.env.MATCH_TEST_MODE;
            for (const t of ['matchable_test_provider_services', 'provider_services', 'provider_service_routes']) delete (db as any)[t];
        });

        const run = async (markets: string[], domains: string[], domainAnswers: Record<string, string[]>) => {
            const r = await api('/api/v1/search', {
                method: 'POST', auth: 'none',
                headers: { authorization: `Bearer ${signJwt({ sub: randomUUID(), app_metadata: { test_account: true } })}` },
                body: JSON.stringify({ country: markets[0], structured_answers: { markets, domains, details: { domainAnswers } } }),
            });
            expect(r.status).toBe(200);
            expect(r.body.test_mode).toBe(true);
            return Object.fromEntries((r.body.providers as any[]).map((p) => [
                String(p.test_label).replace('TEST · ', ''),
                p.match_basis.full ? 'Voll' : p.match_basis.confirmed ? 'Teil' : 'Option',
            ]));
        };
        it('Anbieterwechsel: zeigt die Selbstauskunft nur auf Nachfrage und ändert die Reihenfolge nicht', async () => {
            // Je Profil eine Abdeckungszeile; „Agent US" sagt zu, „Agent und Adresse US" verneint.
            db.provider_service_coverage = [];
            for (const row of db.matchable_test_provider_services) {
                row.coverage_id = randomUUID();
                const v = row.provider_key === 'test-fiktiv-Agent US' ? true : row.provider_key === 'test-fiktiv-Agent und Adresse US' ? false : null;
                db.provider_service_coverage.push({ id: row.coverage_id, service_id: row.service_id, country_code: row.country_code, takes_over_engagements: v });
            }
            const search = (extra: Record<string, unknown>) => api('/api/v1/search', {
                method: 'POST', auth: 'none',
                headers: { authorization: `Bearer ${signJwt({ sub: randomUUID(), app_metadata: { test_account: true } })}` },
                body: JSON.stringify({ country: 'US', structured_answers: { markets: ['US'], domains: ['corporate-structure'], details: { domainAnswers: {} }, ...extra } }),
            });
            const without = await search({});
            const withFlag = await search({ takeover_requested: true });
            const order = (r: any) => (r.body.providers as any[]).map((p) => p.test_label);
            expect(order(withFlag)).toEqual(order(without));
            expect((without.body.providers as any[]).every((p) => p.match_basis.takeover === undefined)).toBe(true);
            const state = (label: string) => (withFlag.body.providers as any[]).find((p) => p.test_label === `TEST · ${label}`)?.match_basis.takeover;
            expect(state('Agent US')).toBe('yes');
            expect(state('Agent und Adresse US')).toBe('no');
            delete (db as any).provider_service_coverage;
        });

        // Nachtest 20b396a8 der Fachpruefung (18.12.2026).
        const addProfile = (name: string, code: string, country: string, details: Record<string, string[]>) => {
            const key = `test-fiktiv-${name}`;
            db.providers.push({ ...db.providers[0], provider_key: key, public_ref: refOf(key), name: `TEST · ${name}`, is_test: true, contact_email: null });
            const id = randomUUID();
            db.provider_services.push({ id, provider_key: key, service_code: code, status: 'approved', ...details });
            db.matchable_test_provider_services.push({ service_id: id, provider_key: key, service_code: code, service_name: code, area_code: code.split('.')[0], country_code: country });
        };
        it('Tax & VAT: das Land der Unterstützung zählt, auch wenn es kein aktueller Markt ist', async () => {
            addProfile('Steuer UK', 'tax-vat.returns', 'UK', {});
            const answers = { T01: ['returns_and_ongoing_support'], T03: ['vat_gst'], T05: ['upcoming_returns'], T02: ['@UK'] };
            expect((await run(['DE', 'UK'], ['tax-vat'], answers))['Steuer UK']).toBe('Voll');
            expect((await run(['DE'], ['tax-vat'], answers))['Steuer UK']).toBe('Voll');
        });
        it('Marketing: Cookie-Setup für eine App ist nicht bestätigt, für die Website schon', async () => {
            addProfile('Cookies NL', 'marketing-seo.cookies', 'NL', { actions: ['setup_and_improvements'] });
            const base = { M01: ['cookies_and_tracking'], M02: ['setup_and_improvements'], M03: ['@NL'] };
            expect((await run(['NL'], ['marketing-seo'], { ...base, M04: ['website'] }))['Cookies NL']).toBe('Voll');
            expect((await run(['NL'], ['marketing-seo'], { ...base, M04: ['app'] }))['Cookies NL']).toBe('Teil');
            expect((await run(['NL'], ['marketing-seo'], { ...base, M04: ['both'] }))['Cookies NL']).toBe('Teil');
        });
        it('Product Compliance: eine Lebensmittel-Untergruppe gilt nur, wenn das Profil sie führt', async () => {
            addProfile('Nahrungsergänzung US', 'product-compliance.labeling', 'US', { actions: ['review_or_update_existing_ones'], product_groups: ['food_drinks_or_supplements'], subtopics: ['food_dietary_supplements'] });
            addProfile('Lebensmittel ohne Untergruppe US', 'product-compliance.labeling', 'US', { actions: ['review_or_update_existing_ones'], product_groups: ['food_drinks_or_supplements'] });
            const base = { R01: ['labels_warnings_and_instructions'], R08: ['review_or_update_existing_ones'], R02: ['food_drinks_or_supplements'], R03: ['@US'] };
            const supplements = await run(['US'], ['product-compliance'], { ...base, R13: ['food_dietary_supplements'] });
            expect(supplements['Nahrungsergänzung US']).toBe('Voll');
            expect(supplements['Lebensmittel ohne Untergruppe US']).toBe('Teil');
            const infant = await run(['US'], ['product-compliance'], { ...base, R13: ['infant_foods_or_specialist_nutrition'] });
            expect(infant['Nahrungsergänzung US']).toBe('Option');
            expect(infant['Lebensmittel ohne Untergruppe US']).toBe('Teil');
        });

        it('Recht: ein Paar aus Vertragsart und Handlung wird nie aus zwei Paaren zusammengesetzt', async () => {
            const r = await api('/api/v1/search', {
                method: 'POST', auth: 'none',
                headers: { authorization: `Bearer ${signJwt({ sub: randomUUID(), app_metadata: { test_account: true } })}` },
                body: JSON.stringify({ country: 'UK', structured_answers: { markets: ['UK'], domains: ['legal-advisory'], details: { domainAnswers: {
                    J01: ['contracts_and_agreements'], J02_contracts_and_agreements: ['@UK'], J06: ['customer_or_supplier', 'employment_or_contractor'],
                    J03_contracts_and_agreements_customer_or_supplier: ['create_new_documents'], J03_contracts_and_agreements_employment_or_contractor: ['review'],
                } } } }),
            });
            const basis = (label: string) => (r.body.providers as any[]).find((p) => p.test_label === `TEST · ${label}`).match_basis;
            // Das Pruefprofil fuer Kundenvertraege hat KEINES der beiden Paare.
            const review = basis('Recht Vertragsprüfung');
            expect(review.details_listed).toBeUndefined();
            expect(review.details_not_listed).toEqual([
                { area: 'legal-advisory', card: 'J03_contracts_and_agreements_customer_or_supplier', options: ['create_new_documents'], with: { card: 'J06', option: 'customer_or_supplier' } },
                { area: 'legal-advisory', card: 'J03_contracts_and_agreements_employment_or_contractor', options: ['review'], with: { card: 'J06', option: 'employment_or_contractor' } },
            ]);
            // Jedes der beiden anderen Profile erkennt genau sein eigenes Paar.
            expect(basis('Recht Vertragserstellung').details_listed).toEqual([
                { area: 'legal-advisory', card: 'J03_contracts_and_agreements_customer_or_supplier', options: ['create_new_documents'], with: { card: 'J06', option: 'customer_or_supplier' } },
            ]);
            expect(basis('Recht Arbeitsvertragsprüfung').details_listed).toEqual([
                { area: 'legal-advisory', card: 'J03_contracts_and_agreements_employment_or_contractor', options: ['review'], with: { card: 'J06', option: 'employment_or_contractor' } },
            ]);
        });

        it('Abdeckungstabelle: nur die fuer den Bereich genannten Laender sind angefragt', async () => {
            const r = await api('/api/v1/search', {
                method: 'POST', auth: 'none',
                headers: { authorization: `Bearer ${signJwt({ sub: randomUUID(), app_metadata: { test_account: true } })}` },
                body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE', 'UK'], domains: ['legal-advisory', 'marketing-seo'], details: { domainAnswers: {
                    J01: ['contracts_and_agreements'], J02_contracts_and_agreements: ['@UK'],
                } } } }),
            });
            expect(r.body.coverage.asked).toEqual({ 'legal-advisory': ['UK'] });
        });

        const CUSTOMS = { GX_clearance: ['customs_declarations', 'customs_representation'], GL_customs_clearance: ['@DE'] };
        const BOTH = { C01: ['company_filings_and_ongoing_support'], C10: ['registered_address_or_agent_services'], C13: ['both'] };
        const NEW_REG = { E06: ['register_update_or_close'], E08: ['start_or_complete_a_registration'] };

        it.each<[string, string[], string[], Record<string, string[]>, Record<string, string>]>([
            ['1 USt-Registrierung DE', ['DE'], ['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'] },
                { 'Steuer A': 'Voll', 'Schwellen EU DE': 'Voll', 'Steuer B': 'Option' }],
            ['2 andere Steuerart', ['DE'], ['tax-vat'], { T01: ['tax_registration'], T03: ['sales_tax'] },
                { 'Steuer A': 'Option', 'Schwellen EU DE': 'Option', 'Steuer B': 'Option' }],
            ['3 anstehende und verspaetete Erklaerungen', ['DE'], ['tax-vat'], { T01: ['returns_and_ongoing_support'], T03: ['vat_gst'], T05: ['upcoming_returns', 'overdue_returns'] },
                { 'Steuer A': 'Teil', 'Schwellen EU DE': 'Option', 'Steuer B': 'Option' }],
            ['4 Zollanmeldung und Vertretung DE', ['DE'], ['logistics-customs'], { G01: ['customs_clearance'], ...CUSTOMS },
                { 'Zoll': 'Voll', 'Zoll und Paket': 'Voll', 'Zollanmeldung': 'Teil', 'Paket DE nach UK': 'Option', 'Fracht DE nach UK': 'Option', 'Paket Kreuzstrecken': 'Option', 'Zoll DE und UK': 'Teil', 'Zollvertretung DE': 'Teil', 'Zoll nur Bereich': 'Option' }],
            ['5 Zollabfertigung ohne Folgeantwort', ['DE'], ['logistics-customs'], { G01: ['customs_clearance'], GL_customs_clearance: ['@DE'] },
                { 'Zoll': 'Option', 'Zoll und Paket': 'Option', 'Zollanmeldung': 'Option', 'Paket DE nach UK': 'Option', 'Fracht DE nach UK': 'Option', 'Paket Kreuzstrecken': 'Option', 'Zoll DE und UK': 'Option', 'Zollvertretung DE': 'Option', 'Zoll nur Bereich': 'Option' }],
            ['6 Lager UK, Fulfilment und Retouren US', ['UK'], ['logistics-customs'], { G01: ['warehousing_fulfillment'], G06: ['storage', 'order_fulfillment', 'returns_handling'], G07: ['@UK'], GL_order_fulfillment: ['@US'], GL_returns_handling: ['@US'] },
                { 'Logistik UK und US': 'Voll', 'Lager UK': 'Teil', 'Fulfilment US': 'Teil', 'Zoll DE und UK': 'Option', 'Zoll nur Bereich': 'Option' }],
            ['7 nur Lager UK', ['UK'], ['logistics-customs'], { G01: ['warehousing_fulfillment'], G06: ['storage'], G07: ['@UK'] },
                { 'Logistik UK und US': 'Voll', 'Lager UK': 'Voll', 'Zoll DE und UK': 'Option', 'Zoll nur Bereich': 'Option' }],
            ['8 Paket DE → UK', ['DE'], ['logistics-customs'], { G01: ['shipping_freight'], G04: ['parcel_courier'], G02_parcel: ['@DE>UK'] },
                { 'Paket DE nach UK': 'Voll', 'Zoll und Paket': 'Voll', 'Fracht DE nach UK': 'Option', 'Zoll': 'Option', 'Zollanmeldung': 'Option', 'Paket Kreuzstrecken': 'Option', 'Zoll DE und UK': 'Option', 'Zollvertretung DE': 'Option', 'Zoll nur Bereich': 'Option' }],
            ['9 Paket in der Gegenrichtung UK → DE', ['DE'], ['logistics-customs'], { G01: ['shipping_freight'], G04: ['parcel_courier'], G02_parcel: ['@UK>DE'] },
                { 'Paket DE nach UK': 'Option', 'Zoll und Paket': 'Option', 'Fracht DE nach UK': 'Option', 'Zoll': 'Option', 'Zollanmeldung': 'Option', 'Paket Kreuzstrecken': 'Option', 'Zoll DE und UK': 'Option', 'Zollvertretung DE': 'Option', 'Zoll nur Bereich': 'Option' }],
            ['10 Paket DE → UK und NL → US', ['DE'], ['logistics-customs'], { G01: ['shipping_freight'], G04: ['parcel_courier'], G02_parcel: ['@DE>UK', '@NL>US'] },
                { 'Paket DE nach UK': 'Teil', 'Zoll und Paket': 'Teil', 'Fracht DE nach UK': 'Option', 'Zoll': 'Option', 'Zollanmeldung': 'Option', 'Paket Kreuzstrecken': 'Option', 'Zoll DE und UK': 'Option', 'Zollvertretung DE': 'Option', 'Zoll nur Bereich': 'Option' }],
            ['11 Fracht DE → UK: Paket ist nicht Fracht', ['DE'], ['logistics-customs'], { G01: ['shipping_freight'], G04: ['freight'], G02_freight: ['@DE>UK'] },
                { 'Fracht DE nach UK': 'Voll', 'Paket DE nach UK': 'Option', 'Zoll und Paket': 'Option', 'Zoll': 'Option', 'Zollanmeldung': 'Option', 'Paket Kreuzstrecken': 'Option', 'Zoll DE und UK': 'Option', 'Zollvertretung DE': 'Option', 'Zoll nur Bereich': 'Option' }],
            ['12 Zollabfertigung und Paket DE → UK', ['DE'], ['logistics-customs'], { G01: ['customs_clearance', 'shipping_freight'], ...CUSTOMS, G04: ['parcel_courier'], G02_parcel: ['@DE>UK'] },
                { 'Zoll und Paket': 'Voll', 'Zoll': 'Teil', 'Zollanmeldung': 'Teil', 'Paket DE nach UK': 'Teil', 'Fracht DE nach UK': 'Option', 'Paket Kreuzstrecken': 'Option', 'Zoll DE und UK': 'Teil', 'Zollvertretung DE': 'Teil', 'Zoll nur Bereich': 'Option' }],
            ['13 E-Mail-Setup UK', ['UK'], ['marketing-seo'], { M01: ['email_sms_marketing'], M02: ['setup_and_improvements'], M05: ['email'] },
                { 'Marketing E-Mail Setup': 'Voll', 'Marketing E-Mail Beratung': 'Option', 'Marketing SMS Setup': 'Option', 'Marketing Cookies': 'Option' }],
            // Befund 14.12.2026 und Vorgabe 15.12.2026: passt das einzige angefragte Detail
            // (Kanal, Handlung, Dokumentart, Produktgruppe) nachweislich nicht, ist der
            // Anbieter eine Option, kein Treffer.
            ['13b SMS-Setup UK: nur E-Mail ist kein Treffer', ['UK'], ['marketing-seo'], { M01: ['email_sms_marketing'], M02: ['setup_and_improvements'], M05: ['sms_text_messages'] },
                { 'Marketing SMS Setup': 'Voll', 'Marketing E-Mail Setup': 'Option', 'Marketing E-Mail Beratung': 'Option', 'Marketing Cookies': 'Option' }],
            ['13c E-Mail und SMS: je ein Kanal ist ein Teiltreffer', ['UK'], ['marketing-seo'], { M01: ['email_sms_marketing'], M02: ['setup_and_improvements'], M05: ['both'] },
                { 'Marketing SMS Setup': 'Teil', 'Marketing E-Mail Setup': 'Teil', 'Marketing E-Mail Beratung': 'Option', 'Marketing Cookies': 'Option' }],
            ['14 Datenschutzhinweis Personal pruefen UK', ['UK'], ['data-privacy'], { D01: ['policies_and_agreements'], D02: ['employees_or_job_applicants'], D07: ['staff_or_recruitment_privacy_notice'], D08: ['review_existing_documents'] },
                { 'Datenschutz Personal': 'Voll', 'Datenschutz Website': 'Option', 'Datenschutz AVV': 'Option' }],
            ['15 Kunden- und Lieferantenvertraege', ['UK'], ['data-privacy'], { D01: ['policies_and_agreements'], D07: ['client_or_supplier_data_agreements'] },
                { 'Datenschutz Personal': 'Option', 'Datenschutz Website': 'Option', 'Datenschutz AVV': 'Option' }],
            ['16 Vertragspruefung UK', ['UK'], ['legal-advisory'], { J01: ['contracts_and_agreements'], J02_contracts_and_agreements: ['@UK'], J03_contracts_and_agreements: ['review'], J06: ['customer_or_supplier'] },
                { 'Recht Vertragsprüfung': 'Voll', 'Recht Vertragserstellung': 'Option', 'Recht Arbeitsvertragsprüfung': 'Option', 'Recht Arbeit': 'Option' }],
            // Befund 14.12.2026: Vertragsart und Handlung zaehlen nur als Paar.
            ['16b Kundenvertrag pruefen als Paar', ['UK'], ['legal-advisory'], { J01: ['contracts_and_agreements'], J02_contracts_and_agreements: ['@UK'], J06: ['customer_or_supplier'], J03_contracts_and_agreements_customer_or_supplier: ['review'] },
                { 'Recht Vertragsprüfung': 'Voll', 'Recht Vertragserstellung': 'Option', 'Recht Arbeitsvertragsprüfung': 'Option', 'Recht Arbeit': 'Option' }],
            ['16c Kundenvertrag erstellen und Arbeitsvertrag pruefen: kein Profil deckt beide Paare', ['UK'], ['legal-advisory'], { J01: ['contracts_and_agreements'], J02_contracts_and_agreements: ['@UK'], J06: ['customer_or_supplier', 'employment_or_contractor'], J03_contracts_and_agreements_customer_or_supplier: ['create_new_documents'], J03_contracts_and_agreements_employment_or_contractor: ['review'] },
                { 'Recht Vertragsprüfung': 'Option', 'Recht Vertragserstellung': 'Teil', 'Recht Arbeitsvertragsprüfung': 'Teil', 'Recht Arbeit': 'Option' }],
            ['17 Kennzeichnung Kosmetik DE', ['DE'], ['product-compliance'], { R01: ['labels_warnings_and_instructions'], R02: ['cosmetics_or_personal_care'] },
                { 'Kennzeichnung Kosmetik': 'Voll', 'Kennzeichnung Elektro': 'Option', 'Produkt Prüfung': 'Option' }],
            ['18 Kennzeichnung Kosmetik pruefen: Handlung und Produktgruppe hinterlegt', ['DE'], ['product-compliance'], { R01: ['labels_warnings_and_instructions'], R02: ['cosmetics_or_personal_care'], R08: ['review_or_update_existing_ones'] },
                { 'Kennzeichnung Kosmetik': 'Voll', 'Kennzeichnung Elektro': 'Option', 'Produkt Prüfung': 'Option' }],
            ['19 Adresse und Agent, beide USA', ['US'], ['corporate-structure'], { ...BOTH, CL_registered_address: ['@US'], CL_registered_agent: ['@US'] },
                { 'Agent und Adresse US': 'Voll', 'Agent US': 'Teil' }],
            ['20 Both, Land der Adresse offen', ['US'], ['corporate-structure'], { ...BOTH, CL_registered_agent: ['@US'] },
                { 'Agent und Adresse US': 'Teil', 'Agent US': 'Teil' }],
            ['21 Registrierung Verpackung, WEEE, Batterien DE', ['DE'], ['product-packaging'], { ...NEW_REG, EX_registration: ['packaging', 'weee', 'batteries'] },
                { 'Verpackung DE': 'Teil', 'WEEE und Batterien DE': 'Teil' }],
            ['22 Registrierung nur Verpackung DE', ['DE'], ['product-packaging'], { ...NEW_REG, EX_registration: ['packaging'] },
                { 'Verpackung DE': 'Voll' }],
            ['23 Registrierung aendern DE', ['DE'], ['product-packaging'], { E06: ['register_update_or_close'], E08: ['update_a_registration'], EX_registration: ['packaging'] },
                { 'Verpackung DE': 'Option' }],
            ['24 Umwelt WEEE und Batterien DE', ['DE'], ['environment'], { H03: ['registrations_or_notifications'], HX_topic: ['weee', 'batteries'] },
                { 'WEEE und Batterien DE': 'Voll', 'Sicherheitsdatenblatt DE': 'Option', 'Datenblatt und Etikett DE': 'Option' }],
            ['25 Sicherheitsdatenblatt pruefen DE', ['DE'], ['environment'], { H03: ['safety_data_sheets_hazard_labels'], H07: ['safety_data_sheets'], H08: ['review_or_update_existing_materials'] },
                { 'Sicherheitsdatenblatt DE': 'Voll', 'Datenblatt und Etikett DE': 'Voll', 'WEEE und Batterien DE': 'Option' }],
            ['26 Datenblatt und Gefahrenkennzeichnung', ['DE'], ['environment'], { H03: ['safety_data_sheets_hazard_labels'], H07: ['both'] },
                { 'Datenblatt und Etikett DE': 'Voll', 'Sicherheitsdatenblatt DE': 'Teil', 'WEEE und Batterien DE': 'Option' }],
            ['27 nur Gefahrenkennzeichnung', ['DE'], ['environment'], { H03: ['safety_data_sheets_hazard_labels'], H07: ['hazard_labels'] },
                { 'Datenblatt und Etikett DE': 'Voll', 'Sicherheitsdatenblatt DE': 'Option', 'WEEE und Batterien DE': 'Option' }],
            ['28 Datenblatt neu erstellen: nur pruefen ist hinterlegt', ['DE'], ['environment'], { H03: ['safety_data_sheets_hazard_labels'], H07: ['safety_data_sheets'], H08: ['create_new_materials'] },
                { 'Datenblatt und Etikett DE': 'Voll', 'Sicherheitsdatenblatt DE': 'Option', 'WEEE und Batterien DE': 'Option' }],
            ['29 Datenblatt, Folgefrage offen', ['DE'], ['environment'], { H03: ['safety_data_sheets_hazard_labels'] },
                { 'Datenblatt und Etikett DE': 'Option', 'Sicherheitsdatenblatt DE': 'Option', 'WEEE und Batterien DE': 'Option' }],
            ['30 Kennzeichnung Kosmetik fuer anderen Markt anpassen: nur pruefen ist hinterlegt', ['DE'], ['product-compliance'], { R01: ['labels_warnings_and_instructions'], R02: ['cosmetics_or_personal_care'], R08: ['translate_or_adapt_for_another'] },
                { 'Kennzeichnung Kosmetik': 'Option', 'Kennzeichnung Elektro': 'Option', 'Produkt Prüfung': 'Option' }],
            ['31 Fiskalvertretung NL fuer Fernverkaeufe: Einfuhr ist kein Fernverkauf', ['NL'], ['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'], T02: ['@NL'], TX_schemes: ['fiscal_representation'], TXL_fiscal_representation: ['@NL'], TXS_fiscal_representation: ['distance_sales'] },
                { 'Fiskal Fernverkauf NL': 'Voll', 'Fiskal Einfuhr NL': 'Teil' }],
            ['32 Fiskalvertretung, Land nicht gewaehlt: das T02-Land wird nicht uebernommen', ['NL'], ['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'], T02: ['@NL'], TX_schemes: ['fiscal_representation'] },
                { 'Fiskal Fernverkauf NL': 'Teil', 'Fiskal Einfuhr NL': 'Teil' }],
            ['33 Fiskalvertretung ohne T02-Land, Land an der Leistung gewaehlt', ['NL'], ['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'], TX_schemes: ['fiscal_representation'], TXL_fiscal_representation: ['@NL'], TXS_fiscal_representation: ['import_vat'] },
                { 'Fiskal Einfuhr NL': 'Voll', 'Fiskal Fernverkauf NL': 'Teil' }],
            ['34 EU-Schwellenueberwachung DE', ['DE'], ['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'], TX_schemes: ['threshold_monitoring'], TXL_threshold_monitoring: ['@DE'], TXS_threshold_monitoring: ['eu_vat_thresholds'] },
                { 'Schwellen EU DE': 'Voll', 'Steuer A': 'Teil', 'Steuer B': 'Option' }],
            ['35 Schwellenueberwachung US mit EU-Umfang: US-Nexus bestaetigt sie nicht', ['DE'], ['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'], TX_schemes: ['threshold_monitoring'], TXL_threshold_monitoring: ['@US'], TXS_threshold_monitoring: ['eu_vat_thresholds'] },
                { 'Nexus US': 'Teil', 'Schwellen EU DE': 'Teil', 'Steuer A': 'Teil', 'Steuer B': 'Option' }],
            ['37 Zoll je Land: Ausfuhranmeldung DE, Einfuhranmeldung UK, Vertretung bei der Einfuhr UK', ['DE', 'UK'], ['logistics-customs'],
                { G01: ['customs_clearance'], GX_clearance: ['customs_declarations', 'customs_representation'], GX_declaration_direction: ['export', 'import'],
                    GL_declarations_export: ['@DE'], GL_declarations_import: ['@UK'], GX_representation_direction: ['import'], GL_customs_representation: ['@UK'] },
                // Bestaetigt: Zoll DE und UK. Passt nicht: Zollvertretung DE (Vertretung nur in DE). Nicht bestaetigt: Zoll nur Bereich.
                { 'Zoll DE und UK': 'Voll', 'Zoll': 'Teil', 'Zoll und Paket': 'Teil', 'Zollanmeldung': 'Teil', 'Zollvertretung DE': 'Option', 'Zoll nur Bereich': 'Option',
                    'Paket DE nach UK': 'Option', 'Fracht DE nach UK': 'Option', 'Paket Kreuzstrecken': 'Option', 'Lager UK': 'Option', 'Logistik UK und US': 'Option' }],
        ])('%s', async (_name, markets, domains, answers, expected) => {
            expect(await run(markets, domains, answers)).toEqual(expected);
        });
    });

    it('matches a wizard slug against an APPROVED service and anonymizes the result', async () => {
        seedProvider({ depth: 'independent' });
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }),
        });
        expect(r.status).toBe(200);
        expect(r.body.providers).toHaveLength(1);
        const p = r.body.providers[0];
        // Phase 3: der Titel entsteht im System — Buchstabe je Liste plus
        // Beschreibung aus freigegebenem Bereich und Region.
        expect(p.title).toBe('Verified Provider A');
        expect(p.letter).toBe('A');
        expect(p.descriptor).toBe('Tax and VAT · Norddeutschland');
        expect(p.public_ref).toBe(refOf('test-kanzlei'));
        expect(p.provider_key).toBeUndefined();
        expect(p.pseudonym_label).toBeUndefined();
        expect(p.rank_basis.verification).toBe('independent');
        expect(p.match).toBeGreaterThan(0);
        expect(p.match_basis.domains_matched).toEqual(['tax-vat']);
        // Auf dem Draht steht die freigegebene Leistung, nicht die
        // Selbstauskunft aus `categories` ('vat', 'vat_oss').
        expect(p.specializations).toEqual(['Tax and VAT']);
        // Stage-1 anonymity: no identity fields on the wire.
        expect(p.name).toBeUndefined();
        expect(p.contact_email).toBeUndefined();
        expect(p.website_url).toBeUndefined();
    });

    // Der eigentliche Umbau: ein aktiver Anbieter OHNE freigegebene Leistung in
    // diesem Markt erscheint nicht mehr. Vorher entschied `partner_status` plus
    // `countries_supported`, und diese Zeile waere gruen gewesen, obwohl nichts
    // geprueft war (§19).
    it('hides an active provider that has no approved service — partner_status alone is not enough', async () => {
        seedProvider({ provider_key: 'ungeprueft', areas: [] });
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }),
        });
        expect(r.status).toBe(200);
        expect(r.body.providers).toEqual([]);
    });

    // Gegenprobe zur Freigabe je Markt (§19): dieselbe Leistung, anderes Land.
    it('hides a provider whose service is approved for another market only', async () => {
        seedProvider({ countries_supported: ['AT'] });
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }),
        });
        expect(r.status).toBe(200);
        expect(r.body.providers).toEqual([]);
    });

    // §14: die Abrechnung darf die Sichtbarkeit nicht steuern. Die View meldet
    // `bookable_chargeable` nur — wer daraus einen Filter macht, faellt hier.
    it('still matches a provider that is not billing-ready (§14)', async () => {
        seedProvider();
        (db.matchable_provider_services ?? []).forEach((r: any) => { r.bookable_chargeable = false; });
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }),
        });
        expect(r.body.providers).toHaveLength(1);
    });

    it('returns enriched laws: focus domains sorted first, with statute + severity', async () => {
        seedProvider();
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat', 'logistics-customs'] } }),
        });
        expect(r.status).toBe(200);
        const laws = r.body.laws as any[];
        expect(laws.length).toBeGreaterThan(0);
        const vat = laws.find((l) => l.id === 'tax-vat-registration');
        expect(vat?.severity).toBe('high');
        expect(vat?.source).toContain('UStG');
        // LOGISTICS is a focus domain → its templates must be present…
        expect(laws.some((l) => l.id === 'log-eori')).toBe(true);
    });

    // Wizard-Audit F1 (23.10.2026): ein angeklickter Bereich ist Interesse,
    // kein Beleg. "confirmed" traegt nur eine Angabe; ohne Angaben ist alles offen.
    it('never confirms an obligation from the category click alone', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], categories: ['product-compliance', 'data-privacy'] } }),
        });
        const laws = r.body.laws as any[];
        expect(laws.length).toBeGreaterThan(0);
        expect(laws.every((l) => l.state === 'open')).toBe(true);
        expect(laws.find((l) => l.id === 'prod-epr')?.evidence).toEqual({ supports: [], decides: ['physical_goods', 'consumer_sales', 'producer_role'] });
    });

    it('confirms what the answers carry, keeps the rest likely or open', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: {
                markets: ['DE', 'NL'], categories: ['data-privacy', 'tax-vat', 'product-packaging'],
                businessType: 'ecommerce', businessTypeNote: 'D2C e-commerce',
            } }),
        });
        const byId = Object.fromEntries((r.body.laws as any[]).map((l) => [l.id, l]));
        expect(byId['data-privacy']).toMatchObject({ state: 'confirmed', evidence: { supports: ['online_sales', 'consumer_sales', 'eu_market'], decides: [] } });
        expect(byId['tax-vat-registration']).toMatchObject({ state: 'likely', evidence: { decides: ['establishment'] } });
        // Verkauf an Verbraucher spricht fuer EPR; ob physische Waren dabei
        // sind, sagt "D2C e-commerce" aber nicht — also wahrscheinlich, nicht bestaetigt.
        expect(byId['prod-epr'].state).toBe('likely');
        // Der EU-Markt allein belegt keine Verpackungspflicht.
        expect(byId['prod-packaging-conformity'].state).toBe('open');
    });

    // Befund der Fachpruefung (14.12.2026): ein ausdrueckliches "Nein" zur
    // Verbrauchernutzung ist eine Antwort, keine fehlende Angabe.
    it('keeps the product-safety row open and carries an explicit "no" on consumer use as the answer', async () => {
        const run = (domainAnswers: Record<string, string[]>) => api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: {
                markets: ['DE'], categories: ['product-compliance'],
                details: { situation: 'existing', offering: ['physical'], domainAnswers },
            } }),
        });
        const law = async (d: Record<string, string[]>) => ((await run(d)).body.laws as any[]).find((l) => l.id === 'prod-safety');
        const no = await law({ RX_consumer: ['no'] });
        expect(no).toMatchObject({ state: 'open' });
        expect(no.evidence.supports).toContain('consumer_use_no');
        expect(no.evidence.decides).not.toContain('consumer_use');
        expect(no.evidence.decides).not.toContain('consumer_sales');
        const unsure = await law({ RX_consumer: ['not_sure'] });
        expect(unsure).toMatchObject({ state: 'open' });
        expect(unsure.evidence.decides).toContain('consumer_use');
        const unanswered = await law({});
        expect(unanswered.evidence.decides).toContain('consumer_use');
        expect(unanswered.evidence.supports).not.toContain('consumer_use_no');
    });

    // D1 (24.10.2026): die Wizard-v1a-Antworten kommen als `details` in
    // structured_answers an und werden zu Fakten — nur was die Karte sagt.
    it('reads the wizard details as facts (D1)', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: {
                markets: ['DE'], categories: ['product-compliance', 'environment', 'corporate-structure', 'product-packaging'],
                businessTypeNote: 'D2C e-commerce',
                details: { situation: 'existing', offering: ['physical'], establishment: ['DE'], stock: ['DE'],
                    eprProducts: ['electronics', 'batteries-inside'], packaging: ['shipping'] },
            } }),
        });
        const byId = Object.fromEntries((r.body.laws as any[]).map((l) => [l.id, l]));
        expect(byId['prod-safety']).toMatchObject({ state: 'confirmed' });
        expect(byId['env-weee-registration']).toMatchObject({ state: 'confirmed', evidence: { supports: ['electronics'] } });
        expect(byId['env-batteries-epr']).toMatchObject({ state: 'confirmed' });
        expect(byId['corp-registration']).toMatchObject({ state: 'confirmed', evidence: { supports: ['established_in_market'] } });
        // Deutsche Verpackungs-EPR (Klarstellung der Mitgruenderin, 06.12.2026):
        // die Verpackungstaetigkeit entscheidet die Registrierung nicht. Offen
        // ist, ob der Nutzer fuer die Verpackung Hersteller ist.
        expect(byId['prod-epr']).toMatchObject({ state: 'likely', evidence: { decides: ['producer_role'] } });
        // Fuer die EU-Zeilen erledigt die Verpackungs-Taetigkeit die Rollenfrage
        // weiter nicht — die Zeile fragt aber nicht noch einmal, wer verpackt
        // (CW-F06): offen ist die fachliche Einordnung.
        expect(byId['prod-packaging-conformity']).toMatchObject({ state: 'likely', evidence: { decides: ['packaging_assessment'] } });
    });

    // 25.10.2026: businessType kommt als Geschaeftsmodell an (vorher nie —
    // ein D2C-Shop bekam "Data Localization", nur SaaS), und jede Pflicht sagt,
    // ob sie aus einem gewaehlten Bereich stammt (Variante 1).
    it('filters by the wizard business type and marks top-up areas', async () => {
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'DE', structured_answers: {
                markets: ['DE', 'IT'], categories: ['tax-vat', 'product-packaging'], businessType: 'ecommerce',
            } }),
        });
        const byId = Object.fromEntries((r.body.laws as any[]).map((l) => [l.id, l]));
        expect(byId['data-hosting']).toBeUndefined();
        expect(byId['data-privacy']).toMatchObject({ focus: false });
        expect(byId['tax-vat-registration']).toMatchObject({ focus: true });
        // EPR & Packaging fragt Elektronik und Batterien ab — deren Pflichten
        // liegen in der Engine unter ENVIRONMENT und zaehlen als gewaehlt.
        expect(byId['env-weee-registration']).toMatchObject({ focus: true });
        expect(byId['env-batteries-epr']).toMatchObject({ focus: true });
    });

    it('survives an unknown engine country (laws empty, providers still scored)', async () => {
        // A provider may support a country the ENGINE has no profile for —
        // matching must keep working, only the laws payload stays empty.
        seedProvider({ countries_supported: ['XX'] });
        const r = await api('/api/v1/search', {
            method: 'POST',
            body: JSON.stringify({ country: 'XX', structured_answers: { domains: ['tax-vat'] } }),
        });
        expect(r.status).toBe(200);
        expect(r.body.laws).toEqual([]);
        expect(r.body.providers).toHaveLength(1);
    });

    // Bis 2026-10-18 holte /search ueber match_knowledge_chunks mit einem
    // konstanten Vektor fuenf beliebige Abschnitte des EY-Leitfadens und gab
    // sie als `tutorials` woertlich an jeden Gast. Der Korpus ist intern
    // (20261011000100). Die RPC antwortet hier MIT Text, damit ein
    // zurueckkehrender Aufruf nicht still am Mock scheitert, sondern auffaellt.
    it('reads nothing from the knowledge corpus and puts no corpus text on the wire', async () => {
        seedProvider();
        const KORPUS = 'EY-KORPUS-WORTLAUT-7f3a: Germany VAT registration threshold …';
        const { supabaseApi } = await import('../supabase.js');
        const rpc = vi.spyOn(supabaseApi, 'rpc').mockImplementation(async (fn: string) =>
            fn === 'match_knowledge_chunks' ? [{ id: 'chunk-1', content: KORPUS, metadata: { country: 'DE' }, similarity: 0.9 }] : null);
        const select = vi.spyOn(supabaseApi, 'select');
        try {
            const r = await api('/api/v1/search', {
                method: 'POST',
                auth: 'none',
                body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }),
            });
            expect(r.status).toBe(200);
            expect(rpc.mock.calls.map((c) => c[0])).not.toContain('match_knowledge_chunks');
            expect(select.mock.calls.map((c) => c[0])).not.toContain('knowledge_chunks');
            expect(JSON.stringify(r.body)).not.toContain('EY-KORPUS-WORTLAUT');
            // Die Felder sind weg, nicht nur leer — keine Oberflaeche las sie.
            expect(r.body).not.toHaveProperty('tutorials');
            expect(r.body).not.toHaveProperty('articles');
            expect(r.body).not.toHaveProperty('tips');
            expect(Object.keys(r.body).sort()).toEqual(['assessment', 'coverage', 'laws', 'laws_basis', 'laws_held_back', 'laws_held_back_in', 'laws_status', 'market_phase', 'overview_summary', 'providers', 'providers_outside']);
            // Erfolg: kein Fehlersignal, keine Referenz im Koerper.
            expect(r.body.laws_status).toBe('ok');
        } finally {
            rpc.mockRestore();
            select.mockRestore();
        }
    });

    // 19.10.2026 auf Staging ausgeloest: markets: ["toString"] galt als
    // bekanntes Land (isKnownCountry pruefte mit `in`), die Engine warf, und
    // jeder Gast bekam "We couldn't create your Risk Map". Geerbte Merkmale
    // sind jetzt unbekannte Laender — die Suche rechnet mit dem Rest.
    it('treats inherited object keys in markets as unknown countries, not as an engine failure', async () => {
        seedProvider();
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            const r = await api('/api/v1/search', {
                method: 'POST',
                auth: 'none',
                body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE', 'toString', 'constructor', '__proto__'], domains: ['tax-vat'] } }),
            });
            expect(r.status).toBe(200);
            expect(r.body.laws_status).toBe('ok');
            expect(r.body.laws.length).toBeGreaterThan(0);
            expect(log.mock.calls.some((c) => String(c[0]).includes('Compliance engine failed'))).toBe(false);
        } finally {
            log.mockRestore();
        }
    });

    // Ein Engine-Fehler laesst die Suche weiterlaufen (Anbieter kommen trotzdem),
    // aber nicht mehr still: strukturierte Zeile mit Referenz-ID und Laendern.
    it('logs an engine failure as a structured error with the correlation id', async () => {
        seedProvider();
        engineFault.error = new Error('profile DE: subdomain map corrupt');
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            const REF = '7a1c2e3f-4b5d-4c6e-8f90-a1b2c3d4e5f6';
            const res = await fetch(`${BASE}/api/v1/search`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-correlation-id': REF },
                body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }),
            });
            const body = await res.json();
            expect(res.status).toBe(200);
            expect(body.laws).toEqual([]);
            expect(body.providers).toHaveLength(1);
            expect(JSON.stringify(body)).not.toContain('subdomain map corrupt');
            // Leere `laws` heissen hier "nicht geprueft", nicht "nichts gefunden" —
            // und die Antwort sagt das, mit der Referenz fuer "Technical details".
            expect(body.laws_status).toBe('failed');
            expect(body.correlationId).toBe(REF);
            expect(body.overview_summary).toMatch(/could not assess/);

            const zeile = log.mock.calls.map((c) => String(c[0])).find((l) => l.includes('Compliance engine failed'));
            expect(zeile).toBeDefined();
            const eintrag = JSON.parse(zeile!);
            expect(eintrag).toMatchObject({ level: 'error', correlationId: REF, errorCode: 'ERR_SEARCH_ENGINE', route: '/api/v1/search', countries: ['DE'] });
            expect(eintrag.detail).toContain('subdomain map corrupt');
            // Kein unstrukturierter Rest mehr daneben.
            expect(warn.mock.calls.some((c) => String(c[0]).includes('compliance-engine'))).toBe(false);
        } finally {
            engineFault.error = null;
            log.mockRestore();
            warn.mockRestore();
        }
    });
});

// ─── Referenz-ID ("Technical details", Canvas-Wahl B3) ────────────────────────
// Scheitert die Risk Map, zeigt der Zustand "Risk Map failed" eine Referenz-ID,
// die der Nutzer dem Support nennt. Das funktioniert nur, wenn der Browser und
// das Log DIESELBE ID kennen. Der Browser schickt sie als `x-correlation-id`;
// diese Tests halten fest, dass der Server sie annimmt, zurueckgibt und im
// Fehlerfall ins Log schreibt — und dass er nichts Internes preisgibt.
describe('POST /api/v1/search — Testansicht fuer Regelentwuerfe nur im Testkonto (Befund 14.12.2026)', () => {
    // Der Fall aus den Engine-Tests: Sitz DE, Privatkunden in FR, Bestand in CA und DE.
    const ask = {
        country: 'DE', domains: ['tax-vat'], preview_rules: true,
        structured_answers: { country: 'DE', markets: ['FR'], details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['DE'], stock: ['CA', 'DE'], ruleInputs: { 'vat-route.ships_from@DE': 'eu_stock', 'vat-route.ships_from@FR': 'eu_stock' } } },
    };
    const search = (jwt?: string, body: Record<string, unknown> = ask) => api('/api/v1/search', {
        method: 'POST', auth: 'none', body: JSON.stringify(body),
        ...(jwt ? { headers: { authorization: `Bearer ${jwt}` } } : {}),
    });
    afterEach(() => { delete process.env.RULE_DRAFT_PREVIEW; });

    it('Testkonto im Test-Build mit eingeschalteter Testansicht: Entwurfszeilen, als Entwurf gekennzeichnet', async () => {
        process.env.RULE_DRAFT_PREVIEW = '1';
        const r = await search(signJwt({ sub: randomUUID(), app_metadata: { test_account: true } }));
        expect(r.status).toBe(200);
        expect(r.body.assessment.vat.preview).toBe(true);
        expect(r.body.assessment.vat.checks.length).toBeGreaterThan(0);
        expect(r.body.assessment.vat.checks.every((c: any) => c.draft === true)).toBe(true);
    });

    it.each([
        ['Gast', () => undefined, true],
        ['normales Konto', () => signJwt({ sub: randomUUID() }), true],
        ['Konto, das sich selbst in user_metadata kennzeichnet', () => signJwt({ sub: randomUUID(), user_metadata: { test_account: true } }), true],
        ['Testkonto ohne Test-Build', () => signJwt({ sub: randomUUID(), app_metadata: { test_account: true } }), false],
    ])('%s: keine Entwurfszeile, auch wenn der Browser die Testansicht verlangt', async (_name, jwt, build) => {
        if (build) process.env.RULE_DRAFT_PREVIEW = '1';
        const r = await search(jwt());
        expect(r.status).toBe(200);
        expect(r.body.assessment.vat.preview).toBe(false);
        expect(r.body.assessment.vat.checks).toEqual([]);
        expect(JSON.stringify(r.body)).not.toMatch(/"draft":true/);
    });

    // Lager- und Zollentwuerfe haengen an derselben Bedingung.
    const stockAsk = {
        country: 'US', domains: ['logistics-customs'], preview_rules: true,
        structured_answers: { country: 'US', markets: ['UK'], details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['US'], stock: ['UK'] } },
    };
    const storageChecks = (body: any) => (body.assessment.storage.locations as any[]).flatMap((l) => l.checks ?? []);

    it('Lagerentwuerfe: Testkonto mit Testansicht bekommt sie, gekennzeichnet', async () => {
        process.env.RULE_DRAFT_PREVIEW = '1';
        const r = await search(signJwt({ sub: randomUUID(), app_metadata: { test_account: true } }), stockAsk);
        const drafts = storageChecks(r.body).filter((c) => c.draft === true);
        expect(drafts.length).toBeGreaterThan(0);
        expect(drafts.map((c) => c.rule_id)).toContain('uk-eori-stock');
    });

    it.each([
        ['Gast', () => undefined],
        ['normales Konto', () => signJwt({ sub: randomUUID() })],
    ])('Lagerentwuerfe: %s bekommt keinen, auch mit verlangter Testansicht', async (_name, jwt) => {
        process.env.RULE_DRAFT_PREVIEW = '1';
        const r = await search(jwt(), stockAsk);
        expect(r.status).toBe(200);
        expect(storageChecks(r.body).some((c) => c.draft === true || c.rule_id === 'uk-eori-stock')).toBe(false);
    });

    // Pflichten im Entwurf (EUDR, E-Rechnung DE, CPSC-eFiling, 30.12.2026):
    // dieselbe Bedingung wie bei den Regelentwuerfen.
    const draftAsk = {
        country: 'DE', domains: ['environment', 'tax-vat', 'product-compliance'], preview_rules: true,
        structured_answers: { country: 'DE', markets: ['DE', 'US'], details: { offering: ['physical'], customers: 'both', channels: ['own-site'], establishment: ['DE'] } },
    };
    const DRAFT_IDS = ['env-eudr-due-diligence', 'tax-einvoice-de', 'prod-cpsc-efiling'];

    it('Pflichtentwuerfe: Testkonto mit Testansicht sieht sie, offen und als Entwurf gekennzeichnet', async () => {
        process.env.RULE_DRAFT_PREVIEW = '1';
        const r = await search(signJwt({ sub: randomUUID(), app_metadata: { test_account: true } }), draftAsk);
        expect(r.status).toBe(200);
        const rows = (r.body.laws as any[]).filter((l) => DRAFT_IDS.includes(l.id));
        expect(new Set(rows.map((l) => l.id))).toEqual(new Set(DRAFT_IDS));
        expect(rows.every((l) => l.draft === true && l.state === 'open')).toBe(true);
    });

    it.each([
        ['Gast', () => undefined, true],
        ['normales Konto', () => signJwt({ sub: randomUUID() }), true],
        ['Testkonto ohne Test-Build', () => signJwt({ sub: randomUUID(), app_metadata: { test_account: true } }), false],
    ])('Pflichtentwuerfe: %s sieht keinen', async (_name, jwt, build) => {
        if (build) process.env.RULE_DRAFT_PREVIEW = '1';
        const r = await search(jwt(), draftAsk);
        expect(r.status).toBe(200);
        expect((r.body.laws as any[]).some((l) => DRAFT_IDS.includes(l.id) || l.draft === true)).toBe(false);
    });

    it('Testkonto ohne eingeschaltete Testansicht: keine Entwurfszeile', async () => {
        process.env.RULE_DRAFT_PREVIEW = '1';
        const { preview_rules: _off, ...plain } = ask;
        const r = await search(signJwt({ sub: randomUUID(), app_metadata: { test_account: true } }), plain);
        expect(r.body.assessment.vat.checks).toEqual([]);
    });
});

describe('POST /api/v1/search — Referenz-ID', () => {
    const REF = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
    const suche = (headers: Record<string, string>, body = JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } })) =>
        fetch(`${BASE}/api/v1/search`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

    it('gibt die ID des Browsers auf jeder Antwort zurueck, auch bei Erfolg', async () => {
        const res = await suche({ 'x-correlation-id': REF });
        expect(res.status).toBe(200);
        expect(res.headers.get('x-correlation-id')).toBe(REF);
        // Staging: UI und API auf verschiedenen Origins — ohne Expose sieht
        // der Browser den Header nicht.
        expect(res.headers.get('access-control-expose-headers')).toContain('x-correlation-id');
    });

    it('ersetzt einen Wert, der keine ID ist, statt ihn zu uebernehmen', async () => {
        for (const fremd of ['kurz', 'a'.repeat(65), 'ref mit leerzeichen', '"}{"level":"info"']) {
            const res = await suche({ 'x-correlation-id': fremd });
            const id = res.headers.get('x-correlation-id');
            expect(id).not.toBe(fremd);
            expect(id).toMatch(/^[A-Za-z0-9-]{8,64}$/);
        }
    });

    it('schreibt die ID bei einem Fehler ins Log und nennt nach aussen nur sie', async () => {
        const { supabaseApi } = await import('../supabase.js');
        const select = vi.spyOn(supabaseApi, 'select').mockRejectedValueOnce(
            new Error('Supabase select failed: connection to db.internal:5432 refused'),
        );
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            const res = await suche({ 'x-correlation-id': REF });
            const body = await res.json();

            // Ein Datenbankausfall ist kein Fehler der Anfrage.
            expect(res.status).toBe(500);
            expect(body).toEqual({ errorCode: 'INTERNAL', message: 'Search failed', correlationId: REF });
            expect(JSON.stringify(body)).not.toContain('db.internal');

            // Der Support findet die Ursache unter genau dieser ID.
            const zeile = log.mock.calls.map((c) => String(c[0])).find((l) => l.includes('Search failed'));
            expect(zeile).toBeDefined();
            const eintrag = JSON.parse(zeile!);
            expect(eintrag.correlationId).toBe(REF);
            expect(eintrag.detail).toContain('db.internal');
        } finally {
            select.mockRestore();
            log.mockRestore();
        }
    });

    it('meldet kaputtes JSON als Fehler der Anfrage, mit ID', async () => {
        const res = await suche({ 'x-correlation-id': REF }, '{kein json');
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ errorCode: 'INVALID_JSON', message: 'Invalid JSON payload', correlationId: REF });
    });
});

// ─── Phase 4: Buchung → Bestaetigung → Belastung → Offenlegung ───────────────

function seedAcknowledgement() {
    (db.booking_acknowledgements ??= []).push(
        { version: 'booking-ack-v1', language: 'en', body: 'With this booking … 10 % …', shared_fields: ['email', 'company_name', 'message'], effective_from: '2026-10-01' },
        { version: 'booking-ack-v1', language: 'de', body: 'Mit dieser Buchung … 10 % …', shared_fields: ['email', 'company_name', 'message'], effective_from: '2026-10-01' },
    );
}
function seedUserDiscountPolicy() {
    (db.user_discount_policy ??= []).push({ version: 1, pct: 10, recurring_treatment: 'undecided', effective_from: '2026-10-01' });
}
function seedSession(over: Record<string, any> = {}) {
    const row = { id: randomUUID(), user_id: USER_ID, country: 'DE', markets: ['DE'], categories: ['tax-vat'], answers: {}, status: 'active', ...over };
    (db.sessions ??= []).push(row);
    return row;
}
const MEMBER_ID = randomUUID();
function seedMember(providerKey = 'test-kanzlei', userId = MEMBER_ID) {
    (db.provider_members ??= []).push({ provider_key: providerKey, user_id: userId, role: 'owner' });
}
/** Alles, was eine Buchung mit Belastung braucht: Anbieter mit Karte, Preise, Text, Policy, Sitzung. */
function seedBookable(providerOver: Record<string, any> = {}, plan: string | null = 'growth') {
    const p = seedProvider({ stripe_customer_id: 'cus_test', ...providerOver });
    seedPricing();
    if (plan) seedSubscription(p.provider_key, plan, { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
    seedAcknowledgement();
    seedUserDiscountPolicy();
    seedMember(p.provider_key);
    return { provider: p, session: seedSession() };
}
const inAWeek = () => new Date(Date.now() + 7 * 86_400_000).toISOString();
const book = (body: Record<string, unknown>) => api('/api/v1/scheduling', { method: 'POST', auth: 'jwt', body: JSON.stringify(body) });
const standardBody = (session: { id: string }, over: Record<string, unknown> = {}) => ({
    public_ref: refOf('test-kanzlei'), slot_start: inAWeek(), message: 'Erstgespräch', acknowledgement_version: 'booking-ack-v1', session_id: session.id, ...over,
});

// Entscheidung Aktamir 22.12.2026: Das gekennzeichnete Testkonto darf die
// fiktiven Profile, die es im Matching sieht, im Test-Build auch oeffnen und
// buchen — ohne Belastung. Gast und normales Konto erreichen sie nie.
describe('Buchung fiktiver Testprofile (nur Testkonto, ohne Abbuchung)', () => {
    const TEST_USER_JWT = () => signJwt({ sub: USER_ID, email: 'test@complihub.test', app_metadata: { test_account: true } });
    function seedTestBookable() {
        const out = seedBookable({ is_test: true, contact_email: null });
        // Wie auf Beta: das fiktive Profil steht nur in der Test-View.
        const rows = (db.matchable_provider_services as any[]).filter((r) => r.provider_key === 'test-kanzlei');
        db.matchable_provider_services = (db.matchable_provider_services as any[]).filter((r) => r.provider_key !== 'test-kanzlei');
        // Wie auf Beta: ohne Karte, also nicht zahlungsbereit.
        rows.forEach((r: any) => { r.bookable_chargeable = false; });
        (db as any).matchable_test_provider_services = rows;
        return out;
    }
    const asTest = (path: string, init: RequestInit = {}) => fetch(`${BASE}${path}`, { ...init, headers: { 'content-type': 'application/json', authorization: `Bearer ${TEST_USER_JWT()}` } });
    afterEach(() => { delete process.env.MATCH_TEST_MODE; delete (db as any).matchable_test_provider_services; });

    it('Testkonto im Test-Build: Detail oeffnet, Buchung steht, keine Belastung, Betrag nur als Ereignis', async () => {
        process.env.MATCH_TEST_MODE = '1';
        const { session } = seedTestBookable();
        const d = await asTest(`/api/v1/p/${refOf('test-kanzlei')}/detail`);
        expect(d.status).toBe(200);
        expect((await d.json()).detail.bookable_chargeable).toBe(true);
        const r = await asTest('/api/v1/scheduling', { method: 'POST', body: JSON.stringify(standardBody(session)) });
        expect(r.status).toBe(201);
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        expect(db.provider_lead_ledger[0]).toMatchObject({ payment_status: 'n/a', final_fee_cents: 8910 });
        expect(db.scheduling[0]).toMatchObject({ status: 'confirmed', lead_charged: false });
        const ev = db.event_log.find((e) => e.type === 'test_booking_not_charged');
        expect(ev?.payload).toMatchObject({ wouldChargeCents: 8910, currency: 'USD' });
        expect(db.provider_discount_counter ?? []).toHaveLength(0);
        const opened = db.event_log.find((e) => e.type === 'provider_detail_opened');
        expect(opened?.payload.billable).toBe(false);
    });

    it('normales Konto: das fiktive Profil ist weder zu oeffnen noch zu buchen', async () => {
        process.env.MATCH_TEST_MODE = '1';
        const { session } = seedTestBookable();
        expect((await api(`/api/v1/p/${refOf('test-kanzlei')}/detail`, { auth: 'jwt' })).status).toBe(404);
        const r = await book(standardBody(session));
        expect(r.status).toBe(404);
        expect(db.scheduling ?? []).toHaveLength(0);
    });

    it('Testkonto ohne Test-Build: keine Buchung', async () => {
        const { session } = seedTestBookable();
        const r = await asTest('/api/v1/scheduling', { method: 'POST', body: JSON.stringify(standardBody(session)) });
        expect(r.status).toBe(404);
    });
});

describe('POST /api/v1/scheduling — Buchung ist der bezahlte Lead (Phase 4, ADR-0005)', () => {
    it('requires a logged-in user — the server api key is not enough', async () => {
        const r = await api('/api/v1/scheduling', { method: 'POST', body: '{}', auth: 'key' });
        expect(r.status).toBe(401);
    });

    it('Happy Path: Ledger → Stripe → Buchung → Offenlegung, Zaehler, Events, Anbieter informiert', async () => {
        const { session } = seedBookable();
        (db.provider_discount_counter ??= []).push({ provider_key: 'test-kanzlei', cycle_start: '2020-01-01', used: 1 });
        const r = await book(standardBody(session));
        expect(r.status).toBe(201);
        expect(r.body.booking).toMatchObject({ status: 'confirmed', public_ref: refOf('test-kanzlei'), acknowledgement_version: 'booking-ack-v1', shared_fields: ['email', 'company_name', 'message'], user_discount: { pct: 10, policy_version: 1 } });
        // Offenlegung genau hier, nach der Belastung.
        expect(r.body.provider_identity.name).toBe('Testkanzlei Schmidt GmbH');

        // Ledger VOR der Buchung, pending → captured als Ereignis, Idempotency-Key = Ledger-ID.
        const ledger = db.provider_lead_ledger[0];
        expect(ledger).toMatchObject({ kind: 'charge', provider_key: 'test-kanzlei', user_id: USER_ID, booking_id: null, area_code: 'tax-vat', countries: ['DE'], computed_band: 1, standard_fee_cents: 9900, plan_code_at_charge: 'growth', discount_pct: 10, discount_sequence: 2, final_fee_cents: 8910, currency: 'USD', payment_status: 'pending', policy_version: LEAD_FEE_POLICY_VERSION });
        expect(db.provider_lead_ledger_payment_events).toEqual([expect.objectContaining({ ledger_id: ledger.id, status: 'captured', stripe_ref: 'pi_test_1' })]);
        expect(stripeMock.createPaymentIntent).toHaveBeenCalledTimes(1);
        expect(stripeMock.createPaymentIntent.mock.calls[0][0]).toMatchObject({ customerId: 'cus_test', paymentMethodId: 'pm_test_1', amountCents: 8910, currency: 'USD', idempotencyKey: ledger.id, metadata: expect.objectContaining({ ledger_id: ledger.id }) });

        // Die Buchung traegt alles, was die Checkliste beweisen will.
        const row = db.scheduling[0];
        expect(row).toMatchObject({ user_id: USER_ID, lead_charged: true, identity_revealed: true, lead_ledger_id: ledger.id, acknowledgement_version: 'booking-ack-v1', shared_fields: ['email', 'company_name', 'message'], user_discount_pct: 10, user_discount_policy_version: 1 });
        expect(row.sharing_confirmed_at).toBeTruthy();
        expect(row.price_snapshot).toMatchObject({ included: [], terms_version: null });
        expect(row.service_id).toBeTruthy();
        // Zaehler: zweiter Rabatt im Zyklus.
        expect(db.provider_discount_counter[0]).toMatchObject({ provider_key: 'test-kanzlei', cycle_start: '2020-01-01', used: 2 });
        const events = db.event_log.map((e) => e.type);
        expect(events).toEqual(expect.arrayContaining(['scheduling_confirmed', 'provider_lead_charged', 'lead.revealed']));
        const revealed = db.event_log.find((e) => e.type === 'lead.revealed');
        expect(revealed.payload).toMatchObject({ bookingId: row.id, sharedFields: ['email', 'company_name', 'message'], acknowledgementVersion: 'booking-ack-v1' });
        await new Promise((r) => setTimeout(r, 20));
        expect(db.notifications).toEqual([expect.objectContaining({ user_id: MEMBER_ID, type: 'booking_created' })]);
        expect(db.event_log.some((e) => e.type === 'email_outbox' && e.payload.kind === 'booking_provider')).toBe(true);
    });

    it('Leak-Guard: Band, Gebuehr, Ledger und Stripe stehen nicht auf dem Nutzer-Draht', async () => {
        const { session } = seedBookable();
        const r = await book(standardBody(session));
        expect(r.status).toBe(201);
        // Zufaellige IDs (UUID, public_ref) bestehen aus Hex — „fee" ist ein
        // gueltiges Hex-Wort und traf dort zufaellig (CI rot am 10.10.2026,
        // ohne Leck). IDs vor der Pruefung ausblenden; ein echtes Feld wie
        // `fee_cents` bleibt sichtbar.
        const text = JSON.stringify(r.body)
            .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
            .replace(/\b[0-9a-f]{12,}\b/gi, '<hex>');
        for (const rx of [/fee/i, /band/i, /ledger/i, /stripe/i, /discount_sequence/, /pi_test/, /cus_test/, /provider_key/]) expect(text).not.toMatch(rx);
        expect(r.body.booking.user_discount).toEqual({ pct: 10, policy_version: 1 });
    });

    it('Rabattfolge: der vierte Growth-Lead zahlt voll', async () => {
        const { session } = seedBookable();
        (db.provider_discount_counter ??= []).push({ provider_key: 'test-kanzlei', cycle_start: '2020-01-01', used: 3 });
        const r = await book(standardBody(session));
        expect(r.status).toBe(201);
        expect(db.provider_lead_ledger[0]).toMatchObject({ discount_pct: 0, discount_sequence: null, final_fee_cents: 9900 });
        expect(db.provider_discount_counter[0].used).toBe(3);
    });

    it('Legal Support: keine Gebuehr, kein Stripe-Aufruf, Ledger n/a — die Offenlegung kommt trotzdem', async () => {
        seedBookable({ areas: ['legal-advisory'] });
        const session = seedSession({ categories: ['legal-advisory'] });
        const r = await book(standardBody(session));
        expect(r.status).toBe(201);
        expect(r.body.provider_identity.name).toBe('Testkanzlei Schmidt GmbH');
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        expect(db.provider_lead_ledger[0]).toMatchObject({ area_code: 'legal-advisory', standard_fee_cents: 0, final_fee_cents: 0, payment_status: 'n/a' });
        expect(db.provider_lead_ledger_payment_events ?? []).toHaveLength(0);
        expect(db.scheduling[0]).toMatchObject({ lead_charged: false, identity_revealed: true });
    });

    // Geschlossene Beta (Entscheidungen 15.10. und 23.11.2026): Die Oberflaeche
    // fragt vor dem Workspace und vor /results nach der Beta-Vereinbarung. Der
    // Server ist das Netz dahinter, fuer alte Tabs und fuer ein Gate, das bei
    // einem Ausfall offen bleibt. Eine Buchung belastet den Anbieter und legt
    // Namen offen; ohne Blatt darf sie nicht entstehen.
    describe('Beta-Vereinbarung vor der Buchung', () => {
        const accept = (version: string) => (db.user_agreement_acceptance ??= []).push(
            { id: randomUUID(), user_id: USER_ID, agreement: 'beta', version, language: 'de', accepted_at: new Date().toISOString() });

        it('ohne Annahme: 409 AGREEMENT_REQUIRED mit der geltenden Fassung, keine Buchung, keine Belastung', async () => {
            const { session } = seedBookable();
            seedBetaAgreement();
            const r = await book(standardBody(session));
            expect(r.status).toBe(409);
            expect(r.body).toMatchObject({ errorCode: 'AGREEMENT_REQUIRED', agreement: 'beta', current_version: 'beta-2026-10' });
            expect(db.scheduling ?? []).toHaveLength(0);
            expect(db.provider_lead_ledger ?? []).toHaveLength(0);
            expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
            // Nichts ueber den Anbieter verlaesst den Server.
            expect(JSON.stringify(r.body)).not.toContain('Testkanzlei');
        });

        it('mit Annahme der geltenden Fassung geht die Buchung durch', async () => {
            const { session } = seedBookable();
            seedBetaAgreement();
            accept('beta-2026-10');
            const r = await book(standardBody(session));
            expect(r.status).toBe(201);
            expect(db.scheduling).toHaveLength(1);
        });

        it('eine alte Annahme reicht nicht, sobald eine neuere Fassung gilt', async () => {
            const { session } = seedBookable();
            seedBetaAgreement();
            seedBetaAgreement({ version: 'beta-2026-11', effective_from: '2026-11-23' });
            accept('beta-2026-10');
            const r = await book(standardBody(session));
            expect(r.status).toBe(409);
            expect(r.body).toMatchObject({ errorCode: 'AGREEMENT_REQUIRED', current_version: 'beta-2026-11' });
            expect(db.scheduling ?? []).toHaveLength(0);
        });

        it('gilt keine Fassung (nach dem Launch), ist nichts erforderlich', async () => {
            const { session } = seedBookable();
            const r = await book(standardBody(session));
            expect(r.status).toBe(201);
        });

        it('laesst sich der Stand nicht lesen, gibt es keine Buchung (geschlossen statt offen)', async () => {
            const { session } = seedBookable();
            seedBetaAgreement();
            Object.defineProperty(db, 'user_agreement_acceptance', { configurable: true, enumerable: true, get() { throw new Error('acceptance table unreachable'); } });
            const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
            try {
                const r = await book(standardBody(session));
                expect(r.status).toBe(500);
                expect(db.scheduling ?? []).toHaveLength(0);
                expect(db.provider_lead_ledger ?? []).toHaveLength(0);
                expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
            } finally {
                spy.mockRestore();
                delete (db as Record<string, unknown>).user_agreement_acceptance;
            }
        });

        it('die Wiederholung einer schon angelegten Buchung kommt weiter zurueck', async () => {
            const { session } = seedBookable();
            const body = standardBody(session, { request_id: 'beta-replay-0001' });
            const first = await book(body);
            expect(first.status).toBe(201);
            // Danach gilt eine Fassung, die der Nutzer nicht angenommen hat.
            seedBetaAgreement();
            const again = await book(body);
            expect(again.status).toBe(201);
            expect(again.body).toMatchObject({ replay: true });
            expect(db.scheduling).toHaveLength(1);
        });
    });

    it('Karte abgelehnt: keine Buchung, neutraler Satz, Anbieter gesperrt und informiert', async () => {
        const { session } = seedBookable();
        stripeMock.createPaymentIntent.mockResolvedValue({ ok: false, kind: 'card', reason: 'card_declined', stripeRef: 'pi_fail', detail: 'generic_decline' });
        const r = await book(standardBody(session));
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('BOOKING_NOT_COMPLETED');
        // B14: kein Grund auf dem Nutzer-Draht — der Zahlungszustand des Anbieters bleibt bei ihm.
        expect(r.body.reason).toBeUndefined();
        expect(JSON.stringify(r.body)).not.toMatch(/declin|card|stripe|billing|Testkanzlei/i);
        expect(db.scheduling ?? []).toHaveLength(0);
        expect(db.provider_discount_counter ?? []).toHaveLength(0);
        // Die Spur bleibt: Ledger pending, Ereignis failed.
        expect(db.provider_lead_ledger).toHaveLength(1);
        expect(db.provider_lead_ledger_payment_events).toEqual([expect.objectContaining({ status: 'failed', stripe_ref: 'pi_fail' })]);
        const p = db.providers[0];
        expect(p.billing_ready).toBe(false);
        expect(p.billing_block_reasons).toEqual(['payment_failed']);
        expect(p.last_payment_failure).toMatchObject({ payment_method_id: 'pm_test_1', reason: 'card_declined' });
        expect(db.event_log.map((e) => e.type)).toContain('lead_payment_failed');
        expect(db.notifications).toEqual([expect.objectContaining({ user_id: MEMBER_ID, type: 'payment_failed' })]);
        expect(db.event_log.some((e) => e.type === 'email_outbox' && e.payload.kind === 'payment_failed_provider')).toBe(true);
    });

    it('Stripe nicht erreichbar: 502, keine Buchung, billing_ready unberuehrt', async () => {
        const { session } = seedBookable();
        stripeMock.createPaymentIntent.mockResolvedValue({ ok: false, kind: 'stripe', reason: 'stripe_error', stripeRef: null, detail: 'ECONNRESET' });
        const r = await book(standardBody(session));
        expect(r.status).toBe(502);
        expect(r.body.errorCode).toBe('BILLING_ERROR');
        expect(db.scheduling ?? []).toHaveLength(0);
        expect(db.providers[0].billing_ready).toBeUndefined();
        expect(db.event_log.map((e) => e.type)).toContain('lead_payment_error');
        expect(db.notifications ?? []).toHaveLength(0);
    });

    // ─── B1: keine verwertbare Antwort von Stripe ───────────────────────────
    describe('Ausgang unbekannt (B1): kein failed, Anbieter gesperrt, Abgleich erstattet', () => {
        const unknown = { ok: false, kind: 'unknown', reason: 'outcome_unknown', stripeRef: null, detail: 'Stripe payment_intents: timeout' };

        it('502, keine Buchung, Ledger-Ereignis unknown, payment_unresolved am Anbieter, kein Alarm an den Anbieter', async () => {
            const { session } = seedBookable();
            stripeMock.createPaymentIntent.mockResolvedValue(unknown);
            const r = await book(standardBody(session));
            expect(r.status).toBe(502);
            expect(r.body.errorCode).toBe('BILLING_ERROR');
            expect(db.scheduling ?? []).toHaveLength(0);
            const ledger = db.provider_lead_ledger[0];
            expect(ledger.payment_status).toBe('pending');
            expect(db.provider_lead_ledger_payment_events.map((e) => e.status)).toEqual(['unknown']);
            expect(db.providers[0].billing_ready).toBe(false);
            expect(db.providers[0].billing_block_reasons).toEqual(['payment_unresolved']);
            expect(db.providers[0].last_payment_failure).toBeUndefined();
            expect(db.event_log.map((e) => e.type)).toContain('lead_payment_unresolved');
            expect(db.event_log.map((e) => e.type)).not.toContain('lead_payment_failed');
            expect(db.notifications ?? []).toHaveLength(0);
            // Der Nutzer-Draht nennt weder Ledger noch Stripe.
            expect(JSON.stringify(r.body)).not.toMatch(/ledger|stripe|payment_intent/i);
        });

        it('der zweite Versuch des Nutzers scheitert am Gate — keine zweite Belastung', async () => {
            const { session } = seedBookable();
            stripeMock.createPaymentIntent.mockResolvedValue(unknown);
            await book(standardBody(session));
            // Die View spiegelt billing_ready (Staging: Spalte aus providers).
            (db.matchable_provider_services ?? []).forEach((r: any) => { r.bookable_chargeable = false; });
            const r2 = await book(standardBody(session));
            expect(r2.status).toBe(409);
            expect(stripeMock.createPaymentIntent).toHaveBeenCalledTimes(1);
            expect(db.provider_lead_ledger).toHaveLength(1);
        });

        it('die Zahlungsbereitschaft bleibt gesperrt, solange die Zeile offen ist', async () => {
            const { session } = seedBookable();
            (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
            stripeMock.createPaymentIntent.mockResolvedValue(unknown);
            await book(standardBody(session));
            const { syncBillingReadiness } = await import('../leadCharge.js');
            const r = await syncBillingReadiness('test-kanzlei');
            expect(r?.ready).toBe(false);
            expect(r?.reasons).toEqual(['payment_unresolved']);
        });

        it('Abgleich: Stripe hat belastet → captured, erstattet, refunded; Sperre faellt', async () => {
            const { session } = seedBookable();
            (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
            stripeMock.createPaymentIntent.mockResolvedValue(unknown);
            await book(standardBody(session));
            const ledger = db.provider_lead_ledger[0];
            const { runChargeReconcileTick, RECONCILE_MIN_AGE_MS } = await import('../leadCharge.js');
            // Zu jung: liegen lassen.
            expect(await runChargeReconcileTick(false, new Date())).toEqual({ checked: 0, refunded: 0, failed: 0, errors: 0 });
            expect(stripeMock.findPaymentIntentForLedger).not.toHaveBeenCalled();
            const later = new Date(Date.now() + RECONCILE_MIN_AGE_MS + 1000);
            // Shadow: nur Marker.
            expect(await runChargeReconcileTick(true, later)).toEqual({ checked: 1, refunded: 0, failed: 0, errors: 0 });
            expect(db.event_log.map((e) => e.type)).toContain('lead_charge_reconcile_shadow');
            expect(db.providers[0].billing_block_reasons).toEqual(['payment_unresolved']);
            // Scharf.
            stripeMock.findPaymentIntentForLedger.mockResolvedValue({ id: 'pi_found', status: 'succeeded' });
            expect(await runChargeReconcileTick(false, later)).toEqual({ checked: 1, refunded: 1, failed: 0, errors: 0 });
            expect(stripeMock.findPaymentIntentForLedger.mock.calls[0][0]).toMatchObject({ customerId: 'cus_test', ledgerId: ledger.id });
            expect(stripeMock.refundPaymentIntent).toHaveBeenCalledWith('pi_found', `${ledger.id}:refund`);
            expect(db.provider_lead_ledger_payment_events.filter((e) => e.ledger_id === ledger.id).map((e) => e.status)).toEqual(['unknown', 'captured', 'refunded']);
            expect(db.event_log.map((e) => e.type)).toEqual(expect.arrayContaining(['lead_charge_reversed', 'lead_charge_reconciled']));
            expect(db.providers[0].billing_block_reasons).toEqual([]);
            expect(db.providers[0].billing_ready).toBe(true);
            // Ein weiterer Tick findet nichts mehr.
            expect(await runChargeReconcileTick(false, later)).toEqual({ checked: 0, refunded: 0, failed: 0, errors: 0 });
        });

        it('Abgleich: nichts bei Stripe → failed, keine Erstattung, Sperre faellt', async () => {
            const { session } = seedBookable();
            (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
            stripeMock.createPaymentIntent.mockResolvedValue(unknown);
            await book(standardBody(session));
            const { runChargeReconcileTick, RECONCILE_MIN_AGE_MS } = await import('../leadCharge.js');
            const r = await runChargeReconcileTick(false, new Date(Date.now() + RECONCILE_MIN_AGE_MS + 1000));
            expect(r).toEqual({ checked: 1, refunded: 0, failed: 1, errors: 0 });
            expect(stripeMock.refundPaymentIntent).not.toHaveBeenCalled();
            expect(db.provider_lead_ledger_payment_events.map((e) => e.status)).toEqual(['unknown', 'failed']);
            expect(db.providers[0].billing_block_reasons).toEqual([]);
        });

        it('Abgleich: Stripe-Fehler beim Nachschauen → Zeile bleibt offen, Sperre bleibt, Fehler gezaehlt', async () => {
            const { session } = seedBookable();
            stripeMock.createPaymentIntent.mockResolvedValue(unknown);
            await book(standardBody(session));
            stripeMock.findPaymentIntentForLedger.mockRejectedValue(new Error('timeout'));
            const { runChargeReconcileTick, RECONCILE_MIN_AGE_MS } = await import('../leadCharge.js');
            const r = await runChargeReconcileTick(false, new Date(Date.now() + RECONCILE_MIN_AGE_MS + 1000));
            // Die Nachschau kam nicht durch — nichts geprueft, ein Fehler, nichts geschrieben.
            expect(r).toEqual({ checked: 0, refunded: 0, failed: 0, errors: 1 });
            expect(db.provider_lead_ledger_payment_events.map((e) => e.status)).toEqual(['unknown']);
            expect(db.providers[0].billing_block_reasons).toEqual(['payment_unresolved']);
        });
    });

    it('Fassung fehlt oder veraltet: 400 / 409 mit der gueltigen Version, kein Ledger', async () => {
        const { session } = seedBookable();
        const r1 = await book(standardBody(session, { acknowledgement_version: undefined }));
        expect(r1.status).toBe(400);
        const r2 = await book(standardBody(session, { acknowledgement_version: 'booking-ack-v0' }));
        expect(r2.status).toBe(409);
        expect(r2.body).toMatchObject({ errorCode: 'ACKNOWLEDGEMENT_OUTDATED', current_version: 'booking-ack-v1' });
        expect(db.provider_lead_ledger ?? []).toHaveLength(0);
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
    });

    it('Slot schon vergeben: 409 vor jeder Belastung', async () => {
        const { session } = seedBookable();
        const slot = inAWeek();
        (db.scheduling ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', user_id: randomUUID(), slot_start: slot, status: 'confirmed' });
        const r = await book(standardBody(session, { slot_start: slot }));
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('SLOT_TAKEN');
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        expect(db.provider_lead_ledger ?? []).toHaveLength(0);
    });

    it('kein Zahlungsmittel hinterlegt: 409 PROVIDER_NOT_BOOKABLE ohne Grund (B14), kein Ledger, Grund am Anbieter', async () => {
        const { session } = seedBookable();
        stripeMock.getCustomerBilling.mockResolvedValue({ defaultPaymentMethodId: null, paymentMethodLabel: null, email: null, billingInfoComplete: false, delinquent: false });
        const r = await book(standardBody(session));
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('PROVIDER_NOT_BOOKABLE');
        expect(JSON.stringify(r.body)).not.toMatch(/billing|payment|stripe/i);
        expect(db.provider_lead_ledger ?? []).toHaveLength(0);
        expect(db.providers[0].billing_block_reasons).toEqual(expect.arrayContaining(['no_payment_method']));
    });

    it('fremde Sitzung → 404; ohne Sitzung und ohne Bereich → 400 OPPORTUNITY_REQUIRED', async () => {
        seedBookable({ areas: ['tax-vat', 'data-privacy'] });
        const fremd = seedSession({ user_id: randomUUID() });
        const r1 = await book(standardBody(fremd));
        expect(r1.status).toBe(404);
        const r2 = await book(standardBody({ id: '' }, { session_id: undefined }));
        expect(r2.status).toBe(400);
        expect(r2.body.errorCode).toBe('OPPORTUNITY_REQUIRED');
        expect(db.provider_lead_ledger ?? []).toHaveLength(0);
    });

    it('Kompensation: scheitert die Buchung nach der Belastung, wird erstattet und protokolliert', async () => {
        const { session } = seedBookable();
        const { supabaseApi } = await import('../supabase.js');
        const realInsert = supabaseApi.insert;
        const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
            if (table === 'scheduling') throw new Error('duplicate key value violates unique constraint "scheduling_confirmed_slot_uq" (23505)');
            return realInsert(table, data);
        });
        try {
            const r = await book(standardBody(session));
            expect(r.status).toBe(409);
            expect(r.body.errorCode).toBe('SLOT_TAKEN');
        } finally { spy.mockRestore(); }
        expect(stripeMock.refundPaymentIntent).toHaveBeenCalledWith('pi_test_1', expect.stringMatching(/:refund$/));
        expect(db.provider_lead_ledger_payment_events.map((e: any) => e.status)).toEqual(['captured', 'refunded']);
        expect(db.event_log.map((e) => e.type)).toContain('lead_charge_reversed');
        expect(db.scheduling ?? []).toHaveLength(0);
    });

    // ─── B2: die Erstattung selbst darf nicht still scheitern ───────────────
    describe('Kompensation sichtbar (B2): Refund-Fehler sperrt, Abgleich holt nach; gelungene Erstattung heisst nie failed', () => {
        const insertFailing = async (pred: (table: string, data: any) => boolean) => {
            const { supabaseApi } = await import('../supabase.js');
            const realInsert = supabaseApi.insert;
            return vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
                if (pred(table, data)) throw new Error(`injected failure on ${table}`);
                return realInsert(table, data);
            });
        };

        it('Refund scheitert: Ereignis reversed_failed, Ledger bleibt captured, Anbieter payment_unresolved; der Tick erstattet spaeter mit demselben Key', async () => {
            const { session } = seedBookable();
            (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
            stripeMock.refundPaymentIntent.mockRejectedValueOnce(new Error('Stripe refunds: 502'));
            const spy = await insertFailing((t) => t === 'scheduling');
            try {
                const r = await book(standardBody(session));
                expect(r.status).toBe(500);
            } finally { spy.mockRestore(); }
            const ledger = db.provider_lead_ledger[0];
            expect(db.provider_lead_ledger_payment_events.map((e: any) => e.status)).toEqual(['captured']);
            expect(db.event_log.map((e) => e.type)).toContain('lead_charge_reversed_failed');
            expect(db.event_log.map((e) => e.type)).not.toContain('lead_charge_reversed');
            expect(db.providers[0].billing_block_reasons).toEqual(['payment_unresolved']);
            // Der Abgleich sieht die captured-Zeile ohne Buchung und erstattet — ohne Stripe-Nachschau.
            const { runChargeReconcileTick, RECONCILE_MIN_AGE_MS } = await import('../leadCharge.js');
            const later = new Date(Date.now() + RECONCILE_MIN_AGE_MS + 1000);
            expect(await runChargeReconcileTick(false, later)).toEqual({ checked: 1, refunded: 1, failed: 0, errors: 0 });
            expect(stripeMock.findPaymentIntentForLedger).not.toHaveBeenCalled();
            expect(stripeMock.refundPaymentIntent).toHaveBeenLastCalledWith('pi_test_1', `${ledger.id}:refund`);
            expect(db.provider_lead_ledger_payment_events.map((e: any) => e.status)).toEqual(['captured', 'refunded']);
            expect(db.event_log.filter((e) => e.type === 'lead_charge_reversed')).toHaveLength(1);
            expect(db.providers[0].billing_block_reasons).toEqual([]);
        });

        it('Refund gelingt, Ledger-Ereignis scheitert: KEIN reversed_failed, Sperre bis der Tick nachschreibt', async () => {
            const { session } = seedBookable();
            (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
            const spy = await insertFailing((t, d) => t === 'scheduling' || (t === 'provider_lead_ledger_payment_events' && d?.status === 'refunded'));
            try {
                const r = await book(standardBody(session));
                expect(r.status).toBe(500);
            } finally { spy.mockRestore(); }
            expect(stripeMock.refundPaymentIntent).toHaveBeenCalledTimes(1);
            expect(db.provider_lead_ledger_payment_events.map((e: any) => e.status)).toEqual(['captured']);
            expect(db.event_log.map((e) => e.type)).not.toContain('lead_charge_reversed_failed');
            expect(db.event_log.find((e) => e.type === 'lead_charge_reversed')?.payload).toMatchObject({ ledgerEventWritten: false });
            expect(db.providers[0].billing_block_reasons).toEqual(['payment_unresolved']);
            const { runChargeReconcileTick, RECONCILE_MIN_AGE_MS } = await import('../leadCharge.js');
            expect(await runChargeReconcileTick(false, new Date(Date.now() + RECONCILE_MIN_AGE_MS + 1000))).toEqual({ checked: 1, refunded: 1, failed: 0, errors: 0 });
            // Zweiter Refund-Aufruf mit demselben Key: Stripe liefert dieselbe Erstattung, kein zweites Geld.
            expect(stripeMock.refundPaymentIntent).toHaveBeenCalledTimes(2);
            expect(db.provider_lead_ledger_payment_events.map((e: any) => e.status)).toEqual(['captured', 'refunded']);
            expect(db.providers[0].billing_block_reasons).toEqual([]);
        });

        it('event_log nicht erreichbar: die Erstattung laeuft trotzdem und wird im Ledger verbucht', async () => {
            const { session } = seedBookable();
            const spy = await insertFailing((t) => t === 'scheduling' || t === 'event_log');
            try {
                const r = await book(standardBody(session));
                expect(r.status).toBe(500);
            } finally { spy.mockRestore(); }
            expect(db.provider_lead_ledger_payment_events.map((e: any) => e.status)).toEqual(['captured', 'refunded']);
            expect(db.providers[0].billing_block_reasons ?? []).toEqual([]);
        });

        it('eine bezahlte Buchung ist kein Orphan: der Tick laesst sie in Ruhe', async () => {
            const { session } = seedBookable();
            const r = await book(standardBody(session));
            expect(r.status).toBe(201);
            // Nur Anbieter mit payment_unresolved werden geprueft — erzwingen wir die Pruefung:
            db.providers[0].billing_block_reasons = ['payment_unresolved'];
            const { unresolvedLedgers } = await import('../leadCharge.js');
            expect(await unresolvedLedgers('test-kanzlei')).toEqual([]);
            expect(stripeMock.refundPaymentIntent).not.toHaveBeenCalled();
        });
    });

    // ─── B8: derselbe Versuch zweimal ───────────────────────────────────────
    describe('Ein Schluessel je Versuch (B8): Wiederholung bekommt dieselbe Buchung, der Zwilling 409, nie zwei Belastungen', () => {
        it('Wiederholung nach Erfolg: dieselbe Buchung, replay: true, Stripe genau einmal, ein Ledger', async () => {
            const { session } = seedBookable();
            const r1 = await book(standardBody(session, { request_id: 'req-doppelklick-0001' }));
            expect(r1.status).toBe(201);
            const r2 = await book(standardBody(session, { request_id: 'req-doppelklick-0001' }));
            expect(r2.status).toBe(201);
            expect(r2.body.replay).toBe(true);
            expect(r2.body.booking.id).toBe(r1.body.booking.id);
            expect(r2.body.booking).toMatchObject({ slot_start: r1.body.booking.slot_start, shared_fields: r1.body.booking.shared_fields, topic: r1.body.booking.topic, user_discount: r1.body.booking.user_discount });
            expect(r2.body.provider_identity.name).toBe(r1.body.provider_identity.name);
            expect(stripeMock.createPaymentIntent).toHaveBeenCalledTimes(1);
            expect(db.provider_lead_ledger).toHaveLength(1);
            expect(db.provider_lead_ledger[0].request_key).toBe('req-doppelklick-0001');
            expect(db.scheduling).toHaveLength(1);
            // Kein Ledger-, Stripe- oder Gebuehrenfeld auf dem Nutzer-Draht.
            expect(JSON.stringify(r2.body)).not.toMatch(/"\w*(fee|band|ledger|stripe)\w*":/i);
        });

        it('Zwilling laeuft (Zeile ohne Buchung): 409 BOOKING_IN_PROGRESS, kein Stripe-Aufruf, keine zweite Zeile', async () => {
            const { session } = seedBookable();
            (db.provider_lead_ledger ??= []).push({ id: randomUUID(), kind: 'charge', provider_key: 'test-kanzlei', user_id: USER_ID, request_key: 'req-doppelklick-0002', payment_status: 'pending', final_fee_cents: 8910, created_at: new Date().toISOString() });
            const r = await book(standardBody(session, { request_id: 'req-doppelklick-0002' }));
            expect(r.status).toBe(409);
            expect(r.body.errorCode).toBe('BOOKING_IN_PROGRESS');
            expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
            expect(db.provider_lead_ledger).toHaveLength(1);
            expect(db.scheduling ?? []).toHaveLength(0);
        });

        it('Rennen am Insert (Unique-Verletzung): 409 ohne Stripe — der Zwilling hat die Zeile', async () => {
            const { session } = seedBookable();
            const { supabaseApi } = await import('../supabase.js');
            const realInsert = supabaseApi.insert;
            const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
                if (table === 'provider_lead_ledger') throw new Error('duplicate key value violates unique constraint "provider_lead_ledger_request_key_uq" (23505)');
                return realInsert(table, data);
            });
            try {
                const r = await book(standardBody(session, { request_id: 'req-doppelklick-0003' }));
                expect(r.status).toBe(409);
                expect(r.body.errorCode).toBe('BOOKING_IN_PROGRESS');
            } finally { spy.mockRestore(); }
            expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        });

        it('ohne request_id bleibt alles wie vorher; ein ungueltiger ist 400', async () => {
            const { session } = seedBookable();
            const bad = await book(standardBody(session, { request_id: 'kurz' }));
            expect(bad.status).toBe(400);
            expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
            const ok = await book(standardBody(session));
            expect(ok.status).toBe(201);
            expect(db.provider_lead_ledger[0].request_key).toBeNull();
        });

        it('der Schluessel eines anderen Nutzers ist keine Wiederholung', async () => {
            const { session } = seedBookable();
            (db.provider_lead_ledger ??= []).push({ id: randomUUID(), kind: 'charge', provider_key: 'test-kanzlei', user_id: randomUUID(), request_key: 'req-doppelklick-0004', payment_status: 'pending', final_fee_cents: 8910, created_at: new Date().toISOString() });
            const r = await book(standardBody(session, { request_id: 'req-doppelklick-0004' }));
            expect(r.status).toBe(201);
            expect(stripeMock.createPaymentIntent).toHaveBeenCalledTimes(1);
        });
    });

    // ─── B4: Versionssprung im Katalog ──────────────────────────────────────
    describe('Planversion (B4): ein Bestandsabo behaelt seine Version, eine fehlende wird gemeldet', () => {
        const growthV2 = () => (db.plan_catalog ??= []).push({ code: 'growth', version: 2, label: 'Growth', currency: 'USD', monthly_cents: 12900, annual_cents: 129000, category_allowance: 5, lead_discount_pct: 0, lead_discount_count: 0, included_blog_articles: 1, api_eligible: false, analytics_level: 'enhanced', effective_from: '2026-10-01' });

        it('Growth v2 im Katalog, Abo auf v1: der Lead bekommt weiter 10 %, Ledger traegt Version 1', async () => {
            const { session } = seedBookable();           // seedSubscription: plan_version 1
            growthV2();
            const r = await book(standardBody(session));
            expect(r.status).toBe(201);
            const ledger = db.provider_lead_ledger[0];
            expect(ledger).toMatchObject({ plan_code_at_charge: 'growth', plan_version_at_charge: 1, discount_pct: 10, final_fee_cents: 8910 });
            expect(stripeMock.createPaymentIntent.mock.calls[0][0].amountCents).toBe(8910);
            expect(db.event_log.map((e) => e.type)).not.toContain('plan_version_fallback');
        });

        it('Abo auf einer Version, die der Katalog nicht fuehrt: juengste greift, Ereignis plan_version_fallback', async () => {
            const { session } = seedBookable();
            growthV2();
            db.provider_subscriptions[0].plan_version = 9;
            const r = await book(standardBody(session));
            expect(r.status).toBe(201);
            expect(db.provider_lead_ledger[0]).toMatchObject({ plan_code_at_charge: 'growth', plan_version_at_charge: 2, discount_pct: 0, final_fee_cents: 9900 });
            expect(db.event_log.find((e) => e.type === 'plan_version_fallback')?.payload).toMatchObject({ providerKey: 'test-kanzlei', planCode: 'growth', planVersion: 9, usedVersion: 2 });
        });

        it('Monatslauf (dry_run) rechnet die gebundene Version ab, nicht die juengste', async () => {
            seedProvider({ billing_ready: true }); seedPricing(); growthV2();
            seedSubscription('test-kanzlei', 'growth', { plan_version: 1, current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
            const run = await api('/api/v1/admin/billing/run', { method: 'POST', auth: 'key', body: JSON.stringify({ period: new Date().toISOString().slice(0, 7), dry_run: true, provider: 'test-kanzlei' }) });
            expect(run.body.results[0]).toMatchObject({ dry_run: true, total_cents: 9900 });
        });
    });

    // ─── B3: Ereignisse nach der Buchung machen keinen Fehler fuer den Nutzer ──
    describe('Ereignisse nach der Buchung (B3)', () => {
        it('event_log nicht schreibbar: Buchung steht, 201, Luecke geloggt — kein 500, keine Doppelbelastung', async () => {
            const { session } = seedBookable();
            const { supabaseApi } = await import('../supabase.js');
            const realInsert = supabaseApi.insert;
            let kaputt = false;
            const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
                if (table === 'scheduling') { const r = await realInsert(table, data); kaputt = true; return r; }
                if (kaputt && table === 'event_log') throw new Error('event_log unavailable');
                return realInsert(table, data);
            });
            try {
                const r = await book(standardBody(session));
                expect(r.status).toBe(201);
                expect(r.body.booking.id).toBeDefined();
            } finally { spy.mockRestore(); }
            expect(db.scheduling).toHaveLength(1);
            expect(stripeMock.createPaymentIntent).toHaveBeenCalledTimes(1);
            expect(stripeMock.refundPaymentIntent).not.toHaveBeenCalled();
            // Die Belastung ist verbucht (payment_event), nur das event_log fehlt.
            expect(db.provider_lead_ledger_payment_events.map((e: any) => e.status)).toEqual(['captured']);
        });

        // ─── Offenlegung erst nach dem Audit (23.10.2026, disclosure.ts) ──────
        const MEMBER = () => signJwt({ sub: MEMBER_ID, email: 'member@kanzlei.example' });
        const auditKaputt = async () => {
            const { supabaseApi } = await import('../supabase.js');
            const realInsert = supabaseApi.insert;
            return vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any, o?: any) => {
                if (table === 'event_log' && data?.type === 'lead.revealed') throw new Error('event_log unavailable');
                return realInsert(table, data, o);
            });
        };

        it('scheitert das Audit der Offenlegung, bleibt sie zu — der Termin steht, der Anbieter sieht keine Daten', async () => {
            const { session } = seedBookable();
            const spy = await auditKaputt();
            let r: any;
            try { r = await book(standardBody(session)); } finally { spy.mockRestore(); }
            expect(r.status).toBe(201);
            const row = db.scheduling[0];
            expect(row.shared_released_at ?? null).toBeNull();
            expect(row.shared_snapshot).toBeTruthy();
            // Die Gegenrichtung bleibt: der Nutzer sieht den Anbieter (Befund Pruefung 23.10.).
            expect(row.identity_revealed).toBe(true);
            expect(r.body.provider_identity).toMatchObject({ name: expect.any(String) });
            expect(db.event_log.some((e) => e.type === 'lead.revealed')).toBe(false);
            // Das Dashboard des Anbieters gibt nichts heraus, sagt aber, dass etwas kommt.
            const dash = await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'none', headers: { authorization: `Bearer ${MEMBER()}` } });
            expect(dash.status).toBe(200);
            expect(dash.body.bookings[0]).toMatchObject({ user_email: null, user_company: null, message: null, disclosure: 'pending' });
            // Storniert der Nutzer, kommt nichts mehr — kein "folgt in Kuerze" fuer immer.
            row.status = 'cancelled';
            const dash2 = await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'none', headers: { authorization: `Bearer ${MEMBER()}` } });
            expect(dash2.body.bookings[0]).toMatchObject({ user_email: null, disclosure: 'withheld' });
        }, 15_000);

        it('der Tick traegt das Audit aus der Buchungszeile nach und gibt erst dann frei', async () => {
            const { session } = seedBookable();
            const spy = await auditKaputt();
            try { await book(standardBody(session)); } finally { spy.mockRestore(); }
            const row = db.scheduling[0];
            // Den Zeitstempel setzt sonst die Datenbank.
            row.created_at = new Date().toISOString();
            const { runDisclosureAuditTick } = await import('../disclosure.js');
            // Zu frisch: eine laufende Buchung schreibt ihr Audit gerade selbst.
            expect((await runDisclosureAuditTick(new Date(Date.parse(row.created_at) + 60_000))).checked).toBe(0);
            const later = new Date(Date.parse(row.created_at) + 5 * 60_000);
            const c = await runDisclosureAuditTick(later);
            expect(c).toEqual({ checked: 1, audited: 1, released: 1, errors: 0 });
            expect(row.shared_released_at).toBeTruthy();
            expect(db.event_log.find((e) => e.type === 'lead.revealed')?.payload).toMatchObject({
                bookingId: row.id, sharedFields: row.shared_fields, acknowledgementVersion: 'booking-ack-v1', reconstructed: true,
            });
            // Ein zweiter Lauf tut nichts mehr — kein doppeltes Audit.
            expect((await runDisclosureAuditTick(later)).checked).toBe(0);
            expect(db.event_log.filter((e) => e.type === 'lead.revealed')).toHaveLength(1);
            const dash = await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'none', headers: { authorization: `Bearer ${MEMBER()}` } });
            expect(dash.body.bookings[0]).toMatchObject({ disclosure: 'released' });
            expect(dash.body.bookings[0].user_email).toBeTruthy();
        }, 15_000);

        it('der Tick gibt eine stornierte Buchung nicht frei', async () => {
            const { session } = seedBookable();
            const spy = await auditKaputt();
            try { await book(standardBody(session)); } finally { spy.mockRestore(); }
            const row = db.scheduling[0];
            row.created_at = new Date(Date.now() - 10 * 60_000).toISOString();
            row.status = 'cancelled';
            const { runDisclosureAuditTick } = await import('../disclosure.js');
            expect((await runDisclosureAuditTick()).checked).toBe(0);
            expect(row.shared_released_at ?? null).toBeNull();
        }, 15_000);

        it('das Audit nennt die Felder aus dem Bestaetigungstext, nicht die Liste v1', async () => {
            const { session } = seedBookable();
            for (const a of db.booking_acknowledgements) a.shared_fields = ['email', 'message'];
            const r = await book(standardBody(session));
            expect(r.status).toBe(201);
            expect(db.scheduling[0]).toMatchObject({ identity_revealed: true, shared_fields: ['email', 'message'] });
            expect(db.scheduling[0].shared_released_at).toBeTruthy();
            expect(db.event_log.find((e) => e.type === 'lead.revealed')?.payload.sharedFields).toEqual(['email', 'message']);
        });

        it('die Offenlegung wird vor allem anderen protokolliert — lead.revealed ist das erste Ereignis nach dem Insert', async () => {
            const { session } = seedBookable();
            const r = await book(standardBody(session));
            expect(r.status).toBe(201);
            const types = db.event_log.map((e) => e.type);
            expect(types.indexOf('lead.revealed')).toBeGreaterThan(-1);
            expect(types.indexOf('lead.revealed')).toBeLessThan(types.indexOf('scheduling_confirmed'));
            expect(types.indexOf('lead.revealed')).toBeLessThan(types.indexOf('provider_lead_charged'));
        });
    });

    // ─── B9 / B10: Zaehler atomar, Sperre nie stumm ───────────────────────
    describe('Zaehler und Sperre (B9, B10)', () => {
        it('B9: der Zaehler wird per RPC atomar erhoeht; eine am Lead haengende Folgebuchung zaehlt nicht', async () => {
            const { session } = seedBookable();
            (db.provider_discount_counter ??= []).push({ provider_key: 'test-kanzlei', cycle_start: '2020-01-01', used: 1 });
            expect((await book(standardBody(session))).status).toBe(201);
            expect(db.provider_discount_counter[0].used).toBe(2);
            // Derselbe Nutzer binnen 30 Tagen: Phase 5 haengt die Buchung an den Lead — kein zweites Ledger, kein Schritt.
            expect((await book(standardBody(session, { slot_start: new Date(Date.now() + 8 * 86_400_000).toISOString() }))).status).toBe(201);
            expect(db.provider_discount_counter[0].used).toBe(2);
            expect(db.provider_lead_ledger).toHaveLength(1);
        });

        it('B9: scheitert der Zaehler, bleibt die Buchung bestehen — aber das Ereignis steht', async () => {
            const { session } = seedBookable();
            rpcFail.add('increment_discount_counter');
            const r = await book(standardBody(session));
            expect(r.status).toBe(201);
            expect(db.scheduling).toHaveLength(1);
            expect(db.event_log.find((e) => e.type === 'discount_counter_failed')?.payload).toMatchObject({ providerKey: 'test-kanzlei', step: 1 });
        });

        it('B10: wirft das providers-Update in recordPaymentFailure, antwortet die Route trotzdem 409 und der Fehler steht im Protokoll', async () => {
            const { session } = seedBookable();
            stripeMock.createPaymentIntent.mockResolvedValue({ ok: false, kind: 'card', reason: 'card_declined', stripeRef: 'pi_fail', detail: 'generic_decline' });
            const { supabaseApi } = await import('../supabase.js');
            const realUpdate = supabaseApi.update;
            const spy = vi.spyOn(supabaseApi, 'update').mockImplementation(async (table: string, match: any, data: any) => {
                if (table === 'providers') throw new Error('db timeout');
                return realUpdate(table, match, data);
            });
            try {
                const r = await book(standardBody(session));
                // Vorher: 500 „Scheduling create failed" — falsch und ohne Spur.
                expect(r.status).toBe(409);
                expect(r.body.errorCode).toBe('BOOKING_NOT_COMPLETED');
            } finally { spy.mockRestore(); }
            expect(db.event_log.find((e) => e.type === 'lead_payment_failed_record_error')?.payload).toMatchObject({ step: 'block_provider' });
            // Die uebrigen Schritte liefen weiter: Ereignis, Benachrichtigung, Mail.
            expect(db.event_log.map((e) => e.type)).toContain('lead_payment_failed');
            expect(db.notifications).toEqual([expect.objectContaining({ user_id: MEMBER_ID, type: 'payment_failed' })]);
            expect(db.event_log.some((e) => e.type === 'email_outbox' && e.payload.kind === 'payment_failed_provider')).toBe(true);
        });
    });

    it('Neutralitaet: Essential und Global bekommen fuer dieselbe Opportunity dasselbe Band und dieselbe Standardgebuehr', async () => {
        seedPricing(); seedAcknowledgement(); seedUserDiscountPolicy();
        const a = seedProvider({ provider_key: 'ess-kanzlei', name: 'Essential Kanzlei', stripe_customer_id: 'cus_a' });
        const b = seedProvider({ provider_key: 'glo-kanzlei', name: 'Global Kanzlei', stripe_customer_id: 'cus_b' });
        seedSubscription(a.provider_key, 'essential', { current_period_start: '2020-01-01' });
        seedSubscription(b.provider_key, 'global', { current_period_start: '2020-01-01' });
        const session = seedSession();
        const r1 = await book({ public_ref: refOf('ess-kanzlei'), slot_start: inAWeek(), acknowledgement_version: 'booking-ack-v1', session_id: session.id });
        const r2 = await book({ public_ref: refOf('glo-kanzlei'), slot_start: inAWeek(), acknowledgement_version: 'booking-ack-v1', session_id: session.id });
        expect([r1.status, r2.status]).toEqual([201, 201]);
        const [l1, l2] = db.provider_lead_ledger;
        expect(l1.computed_band).toBe(l2.computed_band);
        expect(l1.standard_fee_cents).toBe(l2.standard_fee_cents);
        expect(l1.final_fee_cents).toBe(9900);           // Essential: kein Rabatt
        expect(l2.final_fee_cents).toBe(8415);           // Global: 15 % auf den ersten Lead
    });

    it('404s for a provider that is not matchable — partner_status entscheidet nichts', async () => {
        seedBookable({ partner_status: 'inactive' });
        const r = await book({ public_ref: refOf('test-kanzlei'), slot_start: inAWeek(), acknowledgement_version: 'booking-ack-v1' });
        expect(r.status).toBe(404);
    });

    it('409 neutral, wenn der Anbieter matchbar, aber nicht zahlungsbereit ist (§21.1, B14)', async () => {
        seedBookable({ bookable: false });
        const r = await book({ public_ref: refOf('test-kanzlei'), slot_start: inAWeek(), acknowledgement_version: 'booking-ack-v1' });
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('PROVIDER_NOT_BOOKABLE');
        expect(JSON.stringify(r.body)).not.toMatch(/billing|payment/i);
        expect(db.scheduling ?? []).toHaveLength(0);
        expect(db.provider_lead_ledger ?? []).toHaveLength(0);
    });
});

describe('GET /api/v1/acknowledgement — der Text vor der Buchung', () => {
    it('ist oeffentlich, kennt Sprache und Rabatt', async () => {
        seedAcknowledgement(); seedUserDiscountPolicy();
        const r = await api('/api/v1/acknowledgement?lang=de', { auth: 'none' });
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ version: 'booking-ack-v1', language: 'de', shared_fields: ['email', 'company_name', 'message'], user_discount: { pct: 10, policy_version: 1, recurring_treatment: 'undecided' } });
        expect(r.body.body).toContain('10 %');
    });
    it('faellt auf Englisch zurueck', async () => {
        seedAcknowledgement();
        const r = await api('/api/v1/acknowledgement?lang=tr', { auth: 'none' });
        expect(r.body.language).toBe('en');
        expect(r.body.user_discount).toBeNull();
    });
});

describe('Anbieterseite: Lead-Karte, Selbstauskunft, Zahlungsbereitschaft (Phase 4)', () => {
    async function gebucht() {
        const { session } = seedBookable();
        const r = await book(standardBody(session));
        expect(r.status).toBe(201);
        return r.body.booking.id as string;
    }

    it('GET /provider/:key/bookings traegt Gebuehr, Rabatt, 10 % und die Selbstauskunft', async () => {
        const bookingId = await gebucht();
        (db.users ??= []).push({ id: USER_ID, email: 'test@complihub.test' });
        const r = await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'key' });
        expect(r.status).toBe(200);
        const b = r.body.bookings.find((x: any) => x.id === bookingId);
        expect(b.lead).toEqual({ band: 1, standard_fee_cents: 9900, discount_pct: 10, discount_sequence: 1, final_fee_cents: 8910, currency: 'USD', payment_status: 'captured', fee_enabled: true });
        expect(b.user_discount_pct).toBe(10);
        expect(b.proposal).toBeNull();
        expect(b.acknowledgement_version).toBe('booking-ack-v1');
        expect(b.price_snapshot).toBeTruthy();
    });

    it('GET /provider/:key/bookings sagt, ob der Anbieter den Lead schon bewertet hat — eine Nutzer-Bewertung zaehlt nicht', async () => {
        const bookingId = await gebucht();
        (db.reviews ??= []).push({ id: randomUUID(), booking_id: bookingId, provider_key: 'test-kanzlei', from_role: 'user', rating: 5 });
        let b = (await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'key' })).body.bookings.find((x: any) => x.id === bookingId);
        expect(b.reviewed).toBe(false);
        db.reviews.push({ id: randomUUID(), booking_id: bookingId, provider_key: 'test-kanzlei', from_role: 'provider', rating: 4 });
        b = (await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'key' })).body.bookings.find((x: any) => x.id === bookingId);
        expect(b.reviewed).toBe(true);
    });

    it('das Thema der Lead-Karte kommt aus dem Ledger, nicht aus einer aelteren Anfrage', async () => {
        const bookingId = await gebucht();
        // Eine fruehere Anfrage desselben Nutzers an diesen Anbieter, anderes Thema.
        (db.engagement_requests ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, category: 'corporate-structure', country: 'US', structured_answers: {}, created_at: new Date().toISOString() });
        const lead = db.provider_lead_ledger.find((l: any) => l.provider_key === 'test-kanzlei');
        const r = await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'key' });
        const b = r.body.bookings.find((x: any) => x.id === bookingId);
        expect(b.category).toBe(lead.area_code);
        expect(b.countries).toEqual(lead.countries);
        expect(b.country).toBe(lead.countries[0]);
    });

    it('PATCH …/proposal: Upsert, Validierung, nur die eigene Buchung', async () => {
        const bookingId = await gebucht();
        const r0 = await api(`/api/v1/provider/test-kanzlei/bookings/${bookingId}/proposal`, { method: 'PATCH', auth: 'key', body: JSON.stringify({ proposal_issued: false, discount_shown: true }) });
        expect(r0.status).toBe(400);
        const r1 = await api(`/api/v1/provider/test-kanzlei/bookings/${bookingId}/proposal`, { method: 'PATCH', auth: 'key', body: JSON.stringify({ proposal_issued: true, discount_shown: true }) });
        expect(r1.status).toBe(200);
        expect(r1.body.proposal).toMatchObject({ proposal_issued: true, discount_shown: true });
        const r2 = await api(`/api/v1/provider/test-kanzlei/bookings/${bookingId}/proposal`, { method: 'PATCH', auth: 'key', body: JSON.stringify({ proposal_issued: true, discount_shown: false }) });
        expect(r2.status).toBe(200);
        expect(db.lead_proposal_reports).toHaveLength(1);
        expect(db.lead_proposal_reports[0]).toMatchObject({ booking_id: bookingId, discount_shown: false, discount_pct: 10, policy_version: 1 });
        expect(db.event_log.filter((e) => e.type === 'lead_proposal_reported')).toHaveLength(2);
        const r3 = await api(`/api/v1/provider/test-kanzlei/bookings/${randomUUID()}/proposal`, { method: 'PATCH', auth: 'key', body: JSON.stringify({ proposal_issued: true, discount_shown: true }) });
        expect(r3.status).toBe(404);
        const rb = await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'key' });
        expect(rb.body.bookings[0].proposal).toMatchObject({ proposal_issued: true, discount_shown: false });
    });

    it('die Selbstauskunft ist Anbieter-eigen: ein fremder Login bekommt 404 vom Guard', async () => {
        const bookingId = await gebucht();
        const r = await api(`/api/v1/provider/test-kanzlei/bookings/${bookingId}/proposal`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ proposal_issued: true, discount_shown: true }) });
        expect(r.status).toBe(404);
    });

    it('POST /provider/:key/billing/sync setzt billing_ready aus Karte, Abo und Mandat', async () => {
        seedProvider({ stripe_customer_id: 'cus_test', billing_ready: false, billing_block_reasons: ['no_payment_method'] });
        seedPricing();
        seedSubscription('test-kanzlei', 'growth');
        (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
        const r = await api('/api/v1/provider/test-kanzlei/billing/sync', { method: 'POST', auth: 'key', body: '{}' });
        expect(r.status).toBe(200);
        expect(r.body.readiness).toMatchObject({ ready: true, reasons: [], payment_method: 'visa ····4242', changed: true });
        expect(db.providers[0]).toMatchObject({ billing_ready: true, billing_block_reasons: [] });
        expect(db.providers[0].billing_synced_at).toBeTruthy();
        expect(db.event_log.map((e) => e.type)).toContain('billing_readiness_changed');
    });

    it('payment_failed verschwindet nur mit einem anderen Zahlungsmittel', async () => {
        seedProvider({ stripe_customer_id: 'cus_test', billing_ready: false, billing_block_reasons: ['payment_failed'], last_payment_failure: { at: '2026-10-01T10:00:00Z', payment_method_id: 'pm_test_1', reason: 'card_declined' } });
        seedPricing(); seedSubscription('test-kanzlei', 'growth');
        (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
        const r1 = await api('/api/v1/provider/test-kanzlei/billing/sync', { method: 'POST', auth: 'key', body: '{}' });
        expect(r1.body.readiness).toMatchObject({ ready: false, reasons: ['payment_failed'] });
        stripeMock.getCustomerBilling.mockResolvedValue({ defaultPaymentMethodId: 'pm_test_2', paymentMethodLabel: 'mastercard ····4444', email: null, billingInfoComplete: true, delinquent: false });
        const r2 = await api('/api/v1/provider/test-kanzlei/billing/sync', { method: 'POST', auth: 'key', body: '{}' });
        expect(r2.body.readiness).toMatchObject({ ready: true, reasons: [] });
    });

    // ─── ADR-0008 A2: Zahlungsmittel erneut pruefen ──────────────────────────
    function gesperrt() {
        seedProvider({ stripe_customer_id: 'cus_test', billing_ready: false, billing_block_reasons: ['payment_failed'], last_payment_failure: { at: '2026-10-01T10:00:00Z', payment_method_id: 'pm_test_1', reason: 'insufficient_funds' } });
        seedPricing(); seedSubscription('test-kanzlei', 'growth');
        (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
    }
    const recheck = () => api('/api/v1/provider/test-kanzlei/billing/recheck', { method: 'POST', auth: 'key', body: '{}' });

    it('A2: bestaetigt Stripe dieselbe Karte, faellt payment_failed weg — ohne Belastung', async () => {
        gesperrt();
        const r = await recheck();
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ ok: true, result: 'cleared', readiness: { ready: true, reasons: [] } });
        expect(stripeMock.verifyPaymentMethod).toHaveBeenCalledWith(expect.objectContaining({ customerId: 'cus_test', paymentMethodId: 'pm_test_1' }));
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        expect(db.providers[0].last_payment_failure).toBeNull();
        expect(db.event_log.map((e: any) => e.type)).toEqual(expect.arrayContaining(['payment_method_recheck', 'payment_failure_cleared']));
    });

    it('A2: lehnt Stripe ab, bleibt die Sperre — mit Grund, ohne Fehlerstatus', async () => {
        gesperrt();
        stripeMock.verifyPaymentMethod.mockResolvedValue({ ok: false, kind: 'card', reason: 'card_declined', detail: 'do_not_honor' });
        const r = await recheck();
        expect(r.body).toMatchObject({ ok: true, result: 'declined', reason: 'card_declined' });
        expect(db.providers[0].last_payment_failure).toBeTruthy();
        stripeMock.verifyPaymentMethod.mockResolvedValue({ ok: false, kind: 'card', reason: 'authentication_required', detail: 'requires_action' });
        expect((await recheck()).body.result).toBe('needs_action');
    });

    it('A2: hoechstens drei Pruefungen in 24 Stunden', async () => {
        gesperrt();
        stripeMock.verifyPaymentMethod.mockResolvedValue({ ok: false, kind: 'card', reason: 'card_declined', detail: 'x' });
        for (let i = 0; i < 3; i++) expect((await recheck()).status).toBe(200);
        const r = await recheck();
        expect(r.status).toBe(429);
        expect(r.body.errorCode).toBe('RECHECK_LIMIT');
        expect(r.body.retry_after).toBeTruthy();
        expect(stripeMock.verifyPaymentMethod).toHaveBeenCalledTimes(3);
    });

    it('A2: eine Stripe-Stoerung verbraucht keine der drei Pruefungen', async () => {
        // Nicht die Bank hat geantwortet, sondern unsere Seite ist ausgefallen
        // (Netz, oder `setup_intents: write` fehlt am Restricted Key). Wer das
        // mitzaehlt, laesst den Anbieter fuer einen Ausfall bezahlen, fuer den
        // er nichts kann — und im schlimmsten Fall mit allen drei auf einmal.
        gesperrt();
        stripeMock.verifyPaymentMethod.mockResolvedValue({ ok: false, kind: 'stripe', reason: 'stripe_error', detail: 'network down' });
        for (let i = 0; i < 3; i++) expect((await recheck()).status).toBe(502);
        expect((db.event_log ?? []).filter((e: any) => e.type === 'payment_method_recheck')).toHaveLength(0);
        expect(db.providers[0].last_payment_failure).toBeTruthy();

        // Und danach stehen alle drei noch zur Verfuegung.
        stripeMock.verifyPaymentMethod.mockResolvedValue({ ok: false, kind: 'card', reason: 'card_declined', detail: 'x' });
        for (let i = 0; i < 3; i++) expect((await recheck()).status).toBe(200);
        expect((await recheck()).status).toBe(429);
    });

    it('A2: die Pruefungen FREMDER Anbieter zaehlen nicht auf das eigene Kontingent', async () => {
        // Gezaehlt wurde ueber die juengsten 200 Zeilen dieses Typs — ueber ALLE
        // Anbieter. Liegen mehr als 200 neuere im Fenster, fallen die eigenen aus
        // der Sicht und die Grenze greift nicht mehr. Der Fehler zeigt nach OBEN,
        // also ins Offene: genau die Richtung, die man nie bemerkt.
        gesperrt();
        const vorStunden = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
        db.event_log ??= [];
        // Die drei eigenen Versuche: im Fenster, aber AELTER als alles andere.
        for (let i = 0; i < 3; i++) {
            const t = vorStunden(5 + i);
            db.event_log.push({ id: randomUUID(), type: 'payment_method_recheck', timestamp: t, payload: { providerKey: 'test-kanzlei', at: t, ok: false, reason: 'card_declined' } });
        }
        // 250 fremde, alle juenger — sie schieben die eigenen aus den ersten 200.
        for (let i = 0; i < 250; i++) {
            const t = vorStunden(1 + i / 3600);
            db.event_log.push({ id: randomUUID(), type: 'payment_method_recheck', timestamp: t, payload: { providerKey: `fremde-kanzlei-${i}`, at: t, ok: false, reason: 'card_declined' } });
        }
        const r = await recheck();
        expect(r.status).toBe(429);
        expect(r.body.errorCode).toBe('RECHECK_LIMIT');
        // Nichts gefragt: das Kontingent war aufgebraucht, bevor Stripe drankam.
        expect(stripeMock.verifyPaymentMethod).not.toHaveBeenCalled();
    });

    it('A2: ohne Sperre oder mit anderem Mittel wird nichts geprueft, nur neu berechnet', async () => {
        gesperrt();
        stripeMock.getCustomerBilling.mockResolvedValue({ defaultPaymentMethodId: 'pm_test_2', paymentMethodLabel: 'mastercard ····4444', email: null, billingInfoComplete: true, delinquent: false });
        const r = await recheck();
        expect(r.body).toMatchObject({ result: 'not_blocked', readiness: { ready: true } });
        expect(stripeMock.verifyPaymentMethod).not.toHaveBeenCalled();
    });

    it('A2: ein fremder Login bekommt 404 vom Guard', async () => {
        gesperrt();
        const r = await api('/api/v1/provider/test-kanzlei/billing/recheck', { method: 'POST', auth: 'jwt', body: '{}' });
        expect(r.status).toBe(404);
        expect(stripeMock.verifyPaymentMethod).not.toHaveBeenCalled();
    });

    it('protokolliert, wenn der Sync eine angehaengte Karte zum Standard gemacht hat', async () => {
        seedProvider({ stripe_customer_id: 'cus_test', billing_ready: false, billing_block_reasons: [] });
        seedPricing(); seedSubscription('test-kanzlei', 'growth');
        (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
        stripeMock.getCustomerBilling.mockResolvedValue({ defaultPaymentMethodId: 'pm_attached', paymentMethodLabel: 'visa ····4242', email: null, billingInfoComplete: true, delinquent: false, promotedDefault: true });
        const r = await api('/api/v1/provider/test-kanzlei/billing/sync', { method: 'POST', auth: 'key', body: '{}' });
        expect(r.status).toBe(200);
        expect(r.body.readiness).toMatchObject({ ready: true, reasons: [] });
        const ev = (db.event_log ?? []).find((e: any) => e.type === 'stripe_default_payment_method_set');
        expect(ev?.payload).toMatchObject({ providerKey: 'test-kanzlei', customerId: 'cus_test', paymentMethodId: 'pm_attached' });
    });

    it('kennt Stripe den gespeicherten Kunden nicht, raeumt der Sync die Kennung weg statt 502 zu antworten', async () => {
        seedProvider({ stripe_customer_id: 'cus_veraltet', billing_ready: false, billing_block_reasons: [] });
        seedPricing(); seedSubscription('test-kanzlei', 'growth');
        const { StripeError } = await import('../stripe.js');
        stripeMock.getCustomerBilling.mockRejectedValue(new StripeError('customers/cus_veraltet', 404, { error: { message: "No such customer: 'cus_veraltet'", code: 'resource_missing', type: 'invalid_request_error' } }));
        const r = await api('/api/v1/provider/test-kanzlei/billing/sync', { method: 'POST', auth: 'key', body: '{}' });
        expect(r.status).toBe(200);
        expect(r.body.readiness.ready).toBe(false);
        expect(r.body.readiness.reasons).toContain('no_payment_method');
        expect(db.providers[0].stripe_customer_id).toBeNull();
        expect(db.event_log.map((e) => e.type)).toContain('stripe_customer_missing');
    });

    it('andere Stripe-Fehler bleiben 502 — ein Netzfehler loescht keine Kundenkennung', async () => {
        seedProvider({ stripe_customer_id: 'cus_test' });
        const { StripeError } = await import('../stripe.js');
        stripeMock.getCustomerBilling.mockRejectedValue(new StripeError('customers/cus_test', 500, { error: { message: 'boom', type: 'api_error' } }));
        const r = await api('/api/v1/provider/test-kanzlei/billing/sync', { method: 'POST', auth: 'key', body: '{}' });
        expect(r.status).toBe(502);
        expect(db.providers[0].stripe_customer_id).toBe('cus_test');
    });

    it('ohne Stripe-Schluessel antwortet der Sync 503, und der Watcher ueberspringt ihn', async () => {
        seedProvider({ stripe_customer_id: 'cus_test' });
        stripeMock.configured = false;
        const r = await api('/api/v1/provider/test-kanzlei/billing/sync', { method: 'POST', auth: 'key', body: '{}' });
        expect(r.status).toBe(503);
        const { runBillingReadinessTick } = await import('../leadCharge.js');
        expect(await runBillingReadinessTick(false)).toEqual({ synced: 0, changed: 0, errors: 0 });
    });

    it('der Watcher prueft die aeltesten zuerst und zaehlt Aenderungen', async () => {
        seedProvider({ stripe_customer_id: 'cus_test', lifecycle_status: 'active', billing_ready: false, billing_block_reasons: [] });
        seedPricing(); seedSubscription('test-kanzlei', 'growth');
        (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
        const { runBillingReadinessTick } = await import('../leadCharge.js');
        expect(await runBillingReadinessTick(true)).toEqual({ synced: 1, changed: 0, errors: 0 });
        expect(db.providers[0].billing_ready).toBe(false);                 // Shadow schreibt nur Marker
        expect(db.event_log.map((e) => e.type)).toContain('billing_readiness_sync_shadow');
        expect(await runBillingReadinessTick(false)).toEqual({ synced: 1, changed: 1, errors: 0 });
        expect(db.providers[0].billing_ready).toBe(true);
    });
});

// ─── ADR-0008 B2a: Einzug in der Kulanzfrist ─────────────────────────────────
describe('Einzug offener Abo-Rechnungen in der Kulanzfrist (B2a)', () => {
    const tag = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    function offen(dueOffset: number) {
        seedProvider({ stripe_customer_id: 'cus_test', contact_email: 'kanzlei@test.example' });
        seedPricing(); seedSubscription('test-kanzlei', 'growth');
        (db.provider_members ??= []).push({ provider_key: 'test-kanzlei', user_id: 'member-1' });
        (db.invoices ??= []).push({ id: 'inv-1', provider_key: 'test-kanzlei', invoice_number: 'INV-0012', amount_cents: 9900, currency: 'USD', status: 'open', due_at: tag(dueOffset), stripe_invoice_id: 'in_test_1' });
    }
    const run = async (shadow = false) => (await import('../invoiceRetry.js')).runInvoiceRetryTick(shadow);
    afterEach(() => { delete process.env.INVOICE_RETRY_ENABLED; });

    it('ohne INVOICE_RETRY_ENABLED passiert nichts — das Mandat ist erst zu pruefen', async () => {
        offen(-1);
        expect(await run()).toEqual({ notices: 0, attempts: 0, paid: 0, errors: 0 });
        expect(stripeMock.stripeRequest).not.toHaveBeenCalled();
    });

    it('Tag 0: Bescheid an Partner und Mitglieder, noch kein Versuch', async () => {
        process.env.INVOICE_RETRY_ENABLED = '1';
        offen(0);
        expect(await run()).toEqual({ notices: 1, attempts: 0, paid: 0, errors: 0 });
        expect((db.notifications ?? []).map((n: any) => n.type)).toContain('invoice_retry_scheduled');
        const mail = (db.event_log ?? []).find((e: any) => e.payload?.kind === 'invoice_retry_notice');
        expect(mail?.payload?.subject).toContain('INV-0012');
        // Ein zweiter Lauf am selben Tag sagt nichts noch einmal.
        expect(await run()).toEqual({ notices: 0, attempts: 0, paid: 0, errors: 0 });
    });

    it('Tag 1: ein Versuch mit der hinterlegten Karte; bezahlt → Rechnung paid, Stichtag unberuehrt', async () => {
        process.env.INVOICE_RETRY_ENABLED = '1';
        offen(-1);
        const dueBefore = db.invoices[0].due_at;
        stripeMock.stripeRequest.mockImplementation(async (_m: string, path: string, params: any) => {
            expect(path).toBe('invoices/in_test_1/pay');
            expect(params).toMatchObject({ payment_method: 'pm_test_1', off_session: 'true' });
            return { status: 'paid', status_transitions: { paid_at: 1791600000 } };
        });
        expect(await run()).toEqual({ notices: 1, attempts: 1, paid: 1, errors: 0 });
        expect(db.invoices[0]).toMatchObject({ status: 'paid', due_at: dueBefore });
        expect(db.event_log.map((e: any) => e.type)).toContain('invoice_retry_paid');
        expect(await run()).toEqual({ notices: 0, attempts: 0, paid: 0, errors: 0 });
    });

    it('abgelehnt: kein Fehler des Laufs, Rechnung bleibt offen, Tag 1 wird nicht wiederholt', async () => {
        process.env.INVOICE_RETRY_ENABLED = '1';
        offen(-1);
        const { StripeError } = await import('../stripe.js');
        stripeMock.stripeRequest.mockRejectedValue(new StripeError('invoices/in_test_1/pay', 402, { error: { type: 'card_error', code: 'card_declined', decline_code: 'insufficient_funds', message: 'declined' } }));
        expect(await run()).toEqual({ notices: 1, attempts: 1, paid: 0, errors: 0 });
        expect(db.invoices[0].status).toBe('open');
        expect(db.event_log.find((e: any) => e.type === 'invoice_retry_failed')?.payload).toMatchObject({ stage: 1, reason: 'insufficient_funds' });
        expect((await run()).attempts).toBe(0);
    });

    // ─── B11: der Marker kommt nach der Aktion ──────────────────────────────
    it('B11: wirft der Einzug (kein Kartenfehler), bleibt die Stufe ohne Marker — der naechste Tick am selben Tag versucht es erneut', async () => {
        process.env.INVOICE_RETRY_ENABLED = '1';
        offen(-1);
        stripeMock.stripeRequest.mockRejectedValueOnce(new Error('ECONNRESET'));
        const r1 = await run();
        // Die Nachricht ging raus (Tag 0 gilt), der Versuch an Tag 1 nicht: kein Marker fuer Stufe 1.
        expect(r1).toMatchObject({ notices: 1, attempts: 0, paid: 0, errors: 1 });
        expect(db.event_log.filter((e: any) => e.type === 'invoice_retry' && e.payload.stage === 1)).toHaveLength(0);
        expect(db.event_log.map((e: any) => e.type)).toContain('invoice_retry_error');
        expect(db.invoices[0].status).toBe('open');
        // Stripe ist wieder da: derselbe Idempotency-Key, die Stufe wird nachgeholt, nicht uebersprungen.
        stripeMock.stripeRequest.mockImplementation(async (_m: string, path: string) => {
            expect(path).toBe('invoices/in_test_1/pay');
            return { status: 'paid', status_transitions: { paid_at: 1791600000 } };
        });
        const r2 = await run();
        expect(r2).toMatchObject({ notices: 0, attempts: 1, paid: 1, errors: 0 });
        expect(db.invoices[0].status).toBe('paid');
        expect(db.event_log.filter((e: any) => e.type === 'invoice_retry' && e.payload.stage === 1)).toHaveLength(1);
    });

    it('B11: wirft die Vorab-Nachricht, bleibt auch sie ohne Marker und wird nachgeholt', async () => {
        process.env.INVOICE_RETRY_ENABLED = '1';
        offen(0);
        const { supabaseApi } = await import('../supabase.js');
        const realSelect = supabaseApi.select;
        const spy = vi.spyOn(supabaseApi, 'select').mockImplementation(async (table: string, match: any, opts?: any) => {
            if (table === 'provider_members') throw new Error('db hiccup');
            return realSelect(table, match, opts);
        });
        try {
            const r1 = await run();
            expect(r1).toMatchObject({ notices: 0, errors: 1 });
            expect(db.event_log.filter((e: any) => e.type === 'invoice_retry' && e.payload.stage === 'notice')).toHaveLength(0);
        } finally { spy.mockRestore(); }
        const r2 = await run();
        expect(r2).toMatchObject({ notices: 1, errors: 0 });
        expect(db.event_log.filter((e: any) => e.type === 'invoice_retry' && e.payload.stage === 'notice')).toHaveLength(1);
    });

    it('nach der Frist wird nicht mehr versucht', async () => {
        process.env.INVOICE_RETRY_ENABLED = '1';
        offen(-9);
        expect(await run()).toEqual({ notices: 0, attempts: 0, paid: 0, errors: 0 });
    });

    it('Shadow schreibt nur Marker, belastet nichts und schickt nichts', async () => {
        process.env.INVOICE_RETRY_ENABLED = '1';
        offen(-3);
        expect(await run(true)).toEqual({ notices: 1, attempts: 1, paid: 0, errors: 0 });
        expect(stripeMock.stripeRequest).not.toHaveBeenCalled();
        expect((db.notifications ?? []).length).toBe(0);
        expect(db.event_log.map((e: any) => e.type)).toContain('invoice_retry_shadow');
    });
});

describe('PATCH /api/v1/scheduling/:id (reschedule + outcome guards)', () => {
    const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

    function seedBooking(over: Record<string, any> = {}) {
        const row = {
            id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID,
            slot_start: future(1), slot_end: future(1), status: 'confirmed',
            lead_charged: true, identity_revealed: true, shared_released_at: new Date().toISOString(), message: null, ...over,
        };
        (db.scheduling ??= []).push(row);
        return row;
    }

    it('moves a confirmed booking: same lead, +30min end, reschedule event', async () => {
        seedProvider();
        const b = seedBooking();
        const target = future(3);
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: target }) });
        expect(r.status).toBe(200);
        expect(r.body.slot_start).toBe(target);
        expect(Date.parse(r.body.slot_end) - Date.parse(target)).toBe(30 * 60 * 1000);
        expect(db.scheduling[0].slot_start).toBe(target);
        expect(db.event_log.some((e) => e.type === 'booking_rescheduled')).toBe(true);
    });

    it('meldet die Verschiebung in der Partner-Glocke (Mitglieder, nicht der Nutzer)', async () => {
        seedProvider(); seedMember();
        const b = seedBooking();
        const target = future(3);
        await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: target }) });
        const n = (db.notifications ?? []).filter((x: any) => x.type === 'booking_rescheduled');
        expect(n.map((x: any) => x.user_id)).toEqual([MEMBER_ID]);
        expect(n[0].payload).toMatchObject({ providerKey: 'test-kanzlei', slot: target, from: b.slot_start });
    });

    it('400s a slot in the past', async () => {
        const b = seedBooking();
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: '2020-01-01T09:00:00.000Z' }) });
        expect(r.status).toBe(400);
    });

    it('409s when the target slot is already booked for the provider', async () => {
        const b = seedBooking();
        const clashSlot = future(5);
        seedBooking({ slot_start: clashSlot });
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: clashSlot }) });
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('SLOT_TAKEN');
    });

    it('409s rescheduling a booking that is not confirmed', async () => {
        const b = seedBooking({ status: 'completed' });
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: future(2) }) });
        expect(r.status).toBe(409);
    });

    it("403s another user's booking", async () => {
        const b = seedBooking({ user_id: randomUUID() });
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: future(2) }) });
        expect(r.status).toBe(403);
    });

    it('cancel keeps the lead fee and logs user_cancelled', async () => {
        const b = seedBooking();
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'cancelled' }) });
        expect(r.status).toBe(200);
        expect(db.scheduling[0].status).toBe('cancelled');
        expect(db.scheduling[0].lead_charged).toBe(true); // §11 P7: no refund
        expect(db.event_log.some((e) => e.type === 'user_cancelled')).toBe(true);
    });

    it('completed outcome bumps the provider quality counter', async () => {
        const p = seedProvider({ completed_count: 7 });
        const b = seedBooking();
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'completed' }) });
        expect(r.status).toBe(200);
        expect(p.completed_count).toBe(8);
    });
});

describe('PATCH /api/v1/scheduling/:id — Absage', () => {
    // Befund 2026-08-31: der Storno-Pfad schrieb nicht, WER abgesagt hat, und
    // der Anbieter erfuhr nichts (der Verschieben-Pfad mailte, dieser nicht).
    const seedBooking = () => {
        const id = randomUUID();
        (db.scheduling ??= []).push({
            id, provider_key: 'test-kanzlei', user_id: USER_ID,
            slot_start: new Date(Date.now() + 86400_000).toISOString(), status: 'confirmed',
        });
        return id;
    };

    it('schreibt cancelled_by und cancelled_at an die Zeile', async () => {
        seedProvider();
        const id = seedBooking();
        const r = await api(`/api/v1/scheduling/${id}`, {
            method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'cancelled' }),
        });
        expect(r.status).toBe(200);
        const row = db.scheduling.find((b: any) => b.id === id);
        expect(row.cancelled_by).toBe('user');
        expect(row.cancelled_at).toBeTruthy();
    });

    it('benachrichtigt den Anbieter per Mail (Outbox ohne Resend-Key)', async () => {
        seedProvider();
        const id = seedBooking();
        await api(`/api/v1/scheduling/${id}`, {
            method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'cancelled' }),
        });
        // Der Mailversand ist nebenlaeufig — kurz nachfassen statt sofort urteilen.
        let mail: any;
        for (let i = 0; i < 20 && !mail; i++) {
            await new Promise((r) => setTimeout(r, 25));
            mail = (db.event_log ?? []).find((e: any) =>
                e.type === 'email_outbox' && e.payload?.kind === 'cancellation_provider');
        }
        expect(mail?.payload?.to).toBe('geheim@testkanzlei.example');
    });

    it('meldet die Absage in der Partner-Glocke, je Mitglied einmal', async () => {
        seedProvider(); seedMember();
        const id = seedBooking();
        await api(`/api/v1/scheduling/${id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'cancelled' }) });
        const n = (db.notifications ?? []).filter((x: any) => x.type === 'booking_cancelled');
        expect(n.map((x: any) => x.user_id)).toEqual([MEMBER_ID]);
        expect(n[0]).toMatchObject({ subject: 'booking', subject_id: id });
        expect(n[0].payload.slot).toBeTruthy();
    });

    it('laesst ein Outcome (completed) ohne cancelled_by durch', async () => {
        seedProvider();
        const id = seedBooking();
        db.scheduling.find((b: any) => b.id === id).slot_start = new Date(Date.now() - 3600_000).toISOString();
        await api(`/api/v1/scheduling/${id}`, {
            method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'completed' }),
        });
        const row = db.scheduling.find((b: any) => b.id === id);
        expect(row.status).toBe('completed');
        expect(row.cancelled_by).toBeUndefined();
    });
});

describe('POST /api/v1/reviews — nur aus einer gehaltenen Buchung', () => {
    // Bewertungen tragen 0.3 des Ranking-Scores. Frueher nahm die Route jede
    // Bewertung ohne Buchung an und stempelte sie verified — Ranking per
    // Fake-Account. Diese Tests halten die Tuer zu.
    const vergangen = () => new Date(Date.now() - 2 * 3600_000).toISOString();
    function seedBooking(over: Record<string, any> = {}) {
        const b = { id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, status: 'confirmed', slot_start: vergangen(), ...over };
        (db.scheduling ??= []).push(b);
        return b;
    }

    it('speichert die Bewertung und rechnet das Aggregat nur aus buchungsgebundenen Bewertungen', async () => {
        const p = seedProvider({ rating: 5 });
        (db.reviews ??= []).push({ id: randomUUID(), booking_id: randomUUID(), provider_key: 'test-kanzlei', from_role: 'user', rating: 5 });
        // Alt-Zeile ohne Buchung: zaehlt nicht mehr
        db.reviews.push({ id: randomUUID(), booking_id: null, provider_key: 'test-kanzlei', from_role: 'user', rating: 1 });
        const b = seedBooking();
        const r = await api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: b.id, from_role: 'user', rating: 4, categories: ['expertise'] }),
        });
        expect(r.status).toBe(201);
        expect(p.rating).toBe(4.5);
        expect(db.event_log.some((e) => e.type === 'review_submitted')).toBe(true);
    });

    it('P12: ein Bewertungstext, der den Anbieter nennt, wird abgewiesen (422), nichts gespeichert', async () => {
        seedProvider();
        const b = seedBooking();
        const r = await api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: b.id, from_role: 'user', rating: 5, body: 'Frau Schmidt von der Testkanzlei war super, siehe testkanzlei-schmidt.example' }),
        });
        expect(r.status).toBe(422);
        expect(r.body.errorCode).toBe('IDENTITY_IN_TEXT');
        expect(r.body.findings[0].field).toBe('body');
        expect(db.reviews ?? []).toHaveLength(0);
        // Ohne Namen geht es durch.
        const ok = await api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: b.id, from_role: 'user', rating: 5, body: 'Schnelle, klare Beratung zur OSS-Registrierung.' }),
        });
        expect(ok.status).toBe(201);
    });

    it('lehnt eine Bewertung ohne booking_id ab (400)', async () => {
        seedProvider();
        const r = await api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ provider_key: 'test-kanzlei', from_role: 'user', rating: 1 }),
        });
        expect(r.status).toBe(400);
        expect(db.reviews ?? []).toHaveLength(0);
    });

    it('nimmt den Anbieter aus der Buchung, nicht aus dem Body', async () => {
        seedProvider();
        seedProvider({ provider_key: 'andere-kanzlei', rating: 5 });
        const b = seedBooking();
        const r = await api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: b.id, provider_key: 'andere-kanzlei', from_role: 'user', rating: 1 }),
        });
        expect(r.status).toBe(201);
        expect(db.reviews[0].provider_key).toBe('test-kanzlei');
    });

    it('verbirgt fremde Buchungen als 404', async () => {
        seedProvider();
        const b = seedBooking({ user_id: randomUUID() });
        const r = await api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: b.id, from_role: 'user', rating: 1 }),
        });
        expect(r.status).toBe(404);
    });

    it('lehnt eine Bewertung vor dem Termin ab (409)', async () => {
        seedProvider();
        const b = seedBooking({ slot_start: new Date(Date.now() + 86_400_000).toISOString() });
        const r = await api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: b.id, from_role: 'user', rating: 5 }),
        });
        expect(r.status).toBe(409);
    });

    it('nimmt je Buchung und Seite genau eine Bewertung an (409 beim zweiten Mal)', async () => {
        seedProvider();
        const b = seedBooking();
        const send = () => api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: b.id, from_role: 'user', rating: 5 }),
        });
        expect((await send()).status).toBe(201);
        expect((await send()).status).toBe(409);
    });

    it('die Termin-Liste meldet je Buchung, ob der Nutzer sie schon bewertet hat (Canvas E1)', async () => {
        // Vorher kannte nur der Speicher der Seite den Status: nach dem
        // Neuladen stand „Rate provider“ wieder da und endete in 409.
        seedProvider();
        const bewertet = seedBooking();
        const offen = seedBooking();
        // Bewertung des Anbieters zu einem fremden Lead zaehlt nicht mit
        (db.reviews ??= []).push({ id: randomUUID(), booking_id: offen.id, provider_key: 'test-kanzlei', from_role: 'provider', rating: 3 });
        const r = await api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: bewertet.id, from_role: 'user', rating: 4 }),
        });
        expect(r.status).toBe(201);
        const list = await api('/api/v1/bookings', { auth: 'jwt' });
        expect(list.status).toBe(200);
        const byId = Object.fromEntries(list.body.bookings.map((b: any) => [b.id, b.reviewed]));
        expect(byId[bewertet.id]).toBe(true);
        expect(byId[offen.id]).toBe(false);
    });

    it('laesst den Anbieter nur als Mitglied den Lead bewerten', async () => {
        seedProvider();
        const b = seedBooking({ user_id: randomUUID() });
        const send = () => api('/api/v1/reviews', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ booking_id: b.id, from_role: 'provider', rating: 4 }),
        });
        expect((await send()).status).toBe(404);
        (db.provider_members ??= []).push({ provider_key: 'test-kanzlei', user_id: USER_ID, role: 'owner' });
        expect((await send()).status).toBe(201);
    });
});

describe('Ownership: Anbieter-eigene Routen gehoeren ihren Mitgliedern', () => {
    // Frueher reichte irgendein Login, um fremde Profile zu aendern, fremde
    // Leads samt Nutzer-E-Mails zu lesen und fremde Stripe-Portale zu oeffnen.
    const EIGENE_ROUTEN: Array<[string, string]> = [
        ['GET', '/bookings'], ['GET', '/coverage'], ['PATCH', '/coverage'], ['PATCH', '/profile'],
        ['GET', '/invoices'], ['PATCH', '/availability'], ['POST', '/billing-portal'],
        ['POST', '/change-email'], ['GET', '/billing/preview'],
        ['GET', '/subscription'], ['POST', '/subscription'], ['POST', '/subscription/schedule'],
        // Phase 2 Onboarding
        ['GET', '/application'], ['PATCH', '/application'], ['POST', '/services'],
        ['PATCH', '/services/00000000-0000-0000-0000-000000000001'], ['DELETE', '/services/00000000-0000-0000-0000-000000000001'],
        ['PUT', '/services/00000000-0000-0000-0000-000000000001/coverage'],
        ['POST', '/evidence/upload-url'], ['POST', '/evidence/registry'], ['POST', '/evidence/00000000-0000-0000-0000-000000000001/confirm'],
        ['POST', '/agreements'], ['POST', '/submit'], ['GET', '/verification'],
        // Change-Control (§18)
        ['GET', '/changes'], ['DELETE', '/changes/00000000-0000-0000-0000-000000000001'], ['POST', '/material-event'],
    ];

    it.each(EIGENE_ROUTEN)('%s …%s: fremder Login bekommt 404 und aendert nichts', async (method, suffix) => {
        const p = seedProvider();
        const vorher = JSON.stringify(p);
        const r = await api(`/api/v1/provider/test-kanzlei${suffix}`, {
            method, auth: 'jwt',
            body: method === 'GET' ? undefined : JSON.stringify({ countries_supported: ['US'], pseudonym_label: 'x', status: 'ooo', email: 'boese@example.test' }),
        });
        expect(r.status).toBe(404);
        expect(JSON.stringify(p)).toBe(vorher);
    });

    it('laesst das Mitglied auf den eigenen Anbieter', async () => {
        seedProvider();
        (db.provider_members ??= []).push({ provider_key: 'test-kanzlei', user_id: USER_ID, role: 'owner' });
        const r = await api('/api/v1/provider/test-kanzlei/billing/preview', { auth: 'jwt' });
        expect(r.status).toBe(200);
    });

    it('Partner-Termine tragen die Firma aus der Anfrage, ohne Anfrage null (2 V1)', async () => {
        seedProvider();
        (db.provider_members ??= []).push({ provider_key: 'test-kanzlei', user_id: USER_ID, role: 'owner' });
        const mitAnfrage = randomUUID(), ohneAnfrage = randomUUID();
        (db.users ??= []).push({ id: mitAnfrage, email: 'alex.weber@acme.example' }, { id: ohneAnfrage, email: 'info@hafenkontor.example' });
        (db.engagement_requests ??= []).push(
            { id: randomUUID(), provider_key: 'test-kanzlei', user_id: mitAnfrage, category: 'product-packaging', country: 'DE', structured_answers: { company: 'Acme GmbH' }, created_at: '2026-09-30T08:00:00Z' },
            { id: randomUUID(), provider_key: 'andere-kanzlei', user_id: ohneAnfrage, category: 'tax-vat', country: 'DE', structured_answers: { company: 'Fremde Firma' }, created_at: '2026-09-30T08:00:00Z' },
        );
        (db.scheduling ??= []).push(
            { id: randomUUID(), provider_key: 'test-kanzlei', user_id: mitAnfrage, slot_start: '2026-10-02T07:00:00Z', slot_end: '2026-10-02T07:30:00Z', status: 'confirmed', identity_revealed: true, shared_released_at: '2026-09-30T08:00:00Z' },
            { id: randomUUID(), provider_key: 'test-kanzlei', user_id: ohneAnfrage, slot_start: '2026-09-13T13:00:00Z', slot_end: '2026-09-13T13:30:00Z', status: 'no_show', identity_revealed: true, shared_released_at: '2026-09-10T08:00:00Z' },
        );
        const r = await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'jwt' });
        expect(r.status).toBe(200);
        const [neu, alt] = r.body.bookings;
        expect(neu).toMatchObject({ user_company: 'Acme GmbH', category: 'product-packaging', country: 'DE', user_email: 'alex.weber@acme.example' });
        // Die Anfrage an einen ANDEREN Anbieter verraet hier nichts.
        expect(alt).toMatchObject({ user_company: null, category: null, country: null });
    });

    it('laesst das Mitglied NICHT auf einen anderen Anbieter', async () => {
        seedProvider();
        seedProvider({ provider_key: 'andere-kanzlei' });
        (db.provider_members ??= []).push({ provider_key: 'test-kanzlei', user_id: USER_ID, role: 'owner' });
        const r = await api('/api/v1/provider/andere-kanzlei/bookings', { auth: 'jwt' });
        expect(r.status).toBe(404);
    });

    it('laesst Admin-JWT und Server-Key durch', async () => {
        seedProvider();
        const admin = signJwt({ sub: randomUUID(), app_metadata: { role: 'admin' } });
        const r1 = await fetch(`${BASE}/api/v1/provider/test-kanzlei/billing/preview`, { headers: { authorization: `Bearer ${admin}` } });
        expect(r1.status).toBe(200);
        const r2 = await api('/api/v1/provider/test-kanzlei/billing/preview');
        expect(r2.status).toBe(200);
    });

    // user_metadata gehoert dem Nutzer: jedes angemeldete Konto kann es mit
    // supabase.auth.updateUser({ data: { role: 'admin' } }) selbst schreiben,
    // und der Wert steht danach im JWT. Eine Rolle zaehlt deshalb nur aus
    // app_metadata, das allein der Server setzt.
    it('macht niemanden zum Admin, der sich die Rolle selbst in user_metadata schreibt', async () => {
        seedProvider();
        const selbsternannt = signJwt({ sub: randomUUID(), email: 'x@y.example', user_metadata: { role: 'admin' } });
        const auth = { headers: { authorization: `Bearer ${selbsternannt}` } };
        // Fremder Anbieter: kein Mitglied, also 404 wie fuer jeden Fremden.
        expect((await fetch(`${BASE}/api/v1/provider/test-kanzlei/billing/preview`, auth)).status).toBe(404);
        // Admin-Routen bleiben zu.
        expect((await fetch(`${BASE}/api/v1/admin/readiness`, auth)).status).toBe(403);
        expect((await fetch(`${BASE}/api/v1/admin/provider-applications`, auth)).status).toBe(403);
    });

    it('laesst die Nutzer-Routen eines Anbieters offen — ueber den Ref, nie ueber den Schluessel', async () => {
        seedProvider();
        const r = await api(`/api/v1/p/${refOf('test-kanzlei')}/reviews`, { auth: 'jwt' });
        expect(r.status).toBe(200);
        // Der alte Pfad mit dem Schluessel ist weg: er laege ausserhalb des
        // Guards und waere ein Rueckkanal vom Ref zum Namen.
        const alt = await api('/api/v1/provider/test-kanzlei/reviews', { auth: 'jwt' });
        expect(alt.status).toBe(404);
    });
});

describe('GET /api/v1/me/provider', () => {
    it('meldet ehrlich 404, wenn der Login keinem Anbieter gehoert', async () => {
        const r = await api('/api/v1/me/provider', { auth: 'jwt' });
        expect(r.status).toBe(404);
        expect(r.body.errorCode).toBe('NOT_A_PROVIDER');
    });

    it('liefert den eigenen Anbieter', async () => {
        seedProvider();
        (db.provider_members ??= []).push({ provider_key: 'test-kanzlei', user_id: USER_ID, role: 'owner' });
        const r = await api('/api/v1/me/provider', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.provider_key).toBe('test-kanzlei');
    });
});

describe('POST /api/v1/admin/provider/:key/member', () => {
    it('ist fuer normale Logins gesperrt', async () => {
        seedProvider();
        const r = await api('/api/v1/admin/provider/test-kanzlei/member', {
            method: 'POST', auth: 'jwt', body: JSON.stringify({ user_id: USER_ID }),
        });
        expect(r.status).toBe(403);
        expect(db.provider_members ?? []).toHaveLength(0);
    });

    it('verknuepft per E-Mail und haelt die Launch-Grenze: ein Login je Anbieter', async () => {
        seedProvider();
        (db.auth_users ??= []).push({ id: USER_ID, email: 'test@complihub.test' });
        const r = await api('/api/v1/admin/provider/test-kanzlei/member', {
            method: 'POST', body: JSON.stringify({ email: 'Test@Complihub.test' }),
        });
        expect(r.status).toBe(201);
        expect(db.provider_members).toEqual([expect.objectContaining({ provider_key: 'test-kanzlei', user_id: USER_ID })]);
        const zweiter = await api('/api/v1/admin/provider/test-kanzlei/member', {
            method: 'POST', body: JSON.stringify({ user_id: randomUUID() }),
        });
        expect(zweiter.status).toBe(409);
    });

    // ─── Der Fehler vom 22.09.2026, festgenagelt ────────────────────────────
    // Vier Logins waren in Supabase angelegt, bestaetigt und anmeldefaehig.
    // Der Endpunkt sagte trotzdem "user_id or a known email required", weil er
    // die Adresse in `public.users` suchte — und die Profilzeile dort entsteht
    // erst, wenn jemand eine Gast-Sitzung uebernimmt. Ein Anbieter, der nie
    // den Assistenten benutzt hat, hat keine.
    //
    // Dieser Test laesst `db.users` ABSICHTLICH leer. Er faellt zurueck auf
    // 400, sobald wieder in der Profiltabelle gesucht wird.
    it('findet den Login auch ohne Profilzeile in public.users', async () => {
        seedProvider();
        (db.auth_users ??= []).push({ id: USER_ID, email: 'frisch@complihub.test' });
        expect(db.users ?? []).toHaveLength(0);
        const r = await api('/api/v1/admin/provider/test-kanzlei/member', {
            method: 'POST', body: JSON.stringify({ email: 'frisch@complihub.test' }),
        });
        expect(r.status).toBe(201);
        expect(db.provider_members).toEqual([expect.objectContaining({ user_id: USER_ID })]);
    });

    it('verknuepft nichts, wenn die Adresse kein Konto hat', async () => {
        seedProvider();
        const r = await api('/api/v1/admin/provider/test-kanzlei/member', {
            method: 'POST', body: JSON.stringify({ email: 'niemand@complihub.test' }),
        });
        expect(r.status).toBe(400);
        expect(db.provider_members ?? []).toHaveLength(0);
    });

    // Mehrdeutig heisst nicht "nimm den ersten". Lieber keine Mitgliedschaft
    // als eine an der falschen Person — dieselbe Regel wie im Backfill.
    it('verknuepft nichts, wenn zwei Konten dieselbe Adresse tragen', async () => {
        seedProvider();
        (db.auth_users ??= []).push(
            { id: randomUUID(), email: 'doppelt@complihub.test' },
            { id: randomUUID(), email: 'doppelt@complihub.test' },
        );
        const r = await api('/api/v1/admin/provider/test-kanzlei/member', {
            method: 'POST', body: JSON.stringify({ email: 'doppelt@complihub.test' }),
        });
        expect(r.status).toBe(400);
        expect(db.provider_members ?? []).toHaveLength(0);
    });
});

// Pricing v2 (Spec B, ADR-0003): Katalog und Baender, wie die Migration sie seedet.
function seedPricing() {
    (db.plan_catalog ??= []).push(
        { code: 'essential', version: 1, label: 'Essential', currency: 'USD', monthly_cents: 5900, annual_cents: 59000, category_allowance: 1, lead_discount_pct: 0, lead_discount_count: 0, included_blog_articles: 0, api_eligible: false, analytics_level: 'basic', effective_from: '2026-09-22' },
        { code: 'growth', version: 1, label: 'Growth', currency: 'USD', monthly_cents: 9900, annual_cents: 99000, category_allowance: 5, lead_discount_pct: 10, lead_discount_count: 3, included_blog_articles: 1, api_eligible: false, analytics_level: 'enhanced', effective_from: '2026-09-22' },
        { code: 'global', version: 1, label: 'Global', currency: 'USD', monthly_cents: 18900, annual_cents: 189000, category_allowance: null, lead_discount_pct: 15, lead_discount_count: 6, included_blog_articles: 2, api_eligible: true, analytics_level: 'advanced', effective_from: '2026-09-22' },
    );
    (db.lead_band_config ??= []).push(
        { band: 1, version: 1, label: 'Focused', fee_cents: 9900, currency: 'USD', effective_from: '2026-09-22' },
        { band: 2, version: 1, label: 'Core', fee_cents: 14900, currency: 'USD', effective_from: '2026-09-22' },
        { band: 3, version: 1, label: 'Advanced', fee_cents: 29900, currency: 'USD', effective_from: '2026-09-22' },
        { band: 4, version: 1, label: 'Strategic', fee_cents: 49900, currency: 'USD', effective_from: '2026-09-22' },
    );
    db.lead_band_rules ??= [];
    (db.lead_fee_eligibility ??= []).push({ area_code: 'legal-advisory', country_code: '*', enabled: false });
}

function seedSubscription(providerKey: string, planCode: string, over: Record<string, any> = {}) {
    const row = {
        id: randomUUID(), provider_key: providerKey, plan_code: planCode, plan_version: 1, cadence: 'monthly', status: 'active',
        current_period_start: '2026-09-01', current_period_end: '2026-10-01', started_at: '2026-09-01T00:00:00Z', ended_at: null, ...over,
    };
    (db.provider_subscriptions ??= []).push(row);
    return row;
}

describe('GET /api/v1/provider/:key/billing/preview — Pricing v2', () => {
    it('zeigt Plan, Kontingent (genutzt/offen), Ledger-Summen und Guthaben', async () => {
        seedProvider();
        seedPricing();
        seedSubscription('test-kanzlei', 'growth', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
        (db.provider_discount_counter ??= []).push({ provider_key: 'test-kanzlei', cycle_start: '2020-01-01', used: 2 });
        (db.provider_lead_ledger ??= []).push(
            { id: randomUUID(), kind: 'charge', provider_key: 'test-kanzlei', standard_fee_cents: 9900, final_fee_cents: 8910, payment_status: 'captured', created_at: '2026-01-01T00:00:00Z' },
            { id: randomUUID(), kind: 'charge', provider_key: 'test-kanzlei', standard_fee_cents: 14900, final_fee_cents: 13410, payment_status: 'captured', created_at: '2026-01-02T00:00:00Z' },
            // Eine gescheiterte Belastung steht im Ledger, zaehlt aber nicht (Phase 4).
            { id: randomUUID(), kind: 'charge', provider_key: 'test-kanzlei', standard_fee_cents: 14900, final_fee_cents: 13410, payment_status: 'pending', created_at: '2026-01-02T01:00:00Z' },
            { id: randomUUID(), kind: 'credit', provider_key: 'test-kanzlei', standard_fee_cents: 0, final_fee_cents: 0, created_at: '2026-01-03T00:00:00Z' },
        );
        (db.provider_credits ??= []).push({ provider_key: 'test-kanzlei', amount_cents: 2673, currency: 'USD', reason: 'user_no_rebook_30pct' });
        const r = await api('/api/v1/provider/test-kanzlei/billing/preview');
        expect(r.status).toBe(200);
        expect(r.body.currency).toBe('USD');
        expect(r.body.subscription).toMatchObject({ plan_code: 'growth', label: 'Growth', cadence: 'monthly', category_allowance: 5 });
        expect(r.body.discount).toMatchObject({ pct: 10, count: 3, used: 2, remaining: 1 });
        expect(r.body.leads).toEqual({ count: 2, standard_cents: 24800, discount_cents: 2480, final_cents: 22320 });
        // Seit ADR-0006 traegt readiness auch die Kulanzfrist. Hier liegt keine
        // Rechnung vor, also ist nichts in der Frist — die Frist selbst steht
        // trotzdem da, damit die Oberflaeche sie nennen kann, bevor etwas faellig ist.
        expect(r.body.readiness).toEqual({
            ready: false, reasons: [], synced_at: null,
            cure_period_days: 7, invoices_in_grace: 0, blocks_at: null, overdue_since: null,
        });
        expect(r.body.credit_balance_cents).toBe(2673);
        // Abo-Zeile des laufenden Monats + Leads des Zyklus
        expect(r.body.lines).toHaveLength(1);
        expect(r.body.total_cents).toBe(9900 + 22320);
        expect(r.body.pricing.plans.map((p: any) => p.code)).toEqual(['essential', 'growth', 'global']);
        expect(r.body.pricing.bands.map((b: any) => b.fee_cents)).toEqual([9900, 14900, 29900, 49900]);
    });

    it('ohne Abo: kein Plan, kein Rabatt, Standardpreise sichtbar', async () => {
        seedProvider();
        seedPricing();
        const r = await api('/api/v1/provider/test-kanzlei/billing/preview');
        expect(r.status).toBe(200);
        expect(r.body.subscription).toBeNull();
        expect(r.body.discount).toMatchObject({ pct: 0, count: 0, used: 0, remaining: 0 });
        expect(r.body.total_cents).toBe(0);
    });

    it('is not public — guests get 401', async () => {
        const r = await api('/api/v1/provider/test-kanzlei/billing/preview', { auth: 'none' });
        expect(r.status).toBe(401);
    });
});

describe('Wizard-Audit F2: ohne Bereichs-Ueberschneidung kein Prozentwert', () => {
    // Vorher stand ein Anbieter, der keinen angefragten Bereich abdeckt, allein
    // ueber den Markt bei 60 % ("moderate"). DNA §3: Match-Prozente muessen
    // ueber sichtbare Passung erklaerbar sein.
    const suche = (domains: string[]) => api('/api/v1/search', {
        method: 'POST', auth: 'none',
        body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains } }),
    });

    it('wer keinen angefragten Bereich abdeckt, steht nicht in der Liste, wenn andere passen', async () => {
        seedProvider({ provider_key: 'steuer', areas: ['tax-vat'] });
        seedProvider({ provider_key: 'datenschutz', areas: ['data-privacy'] });
        const r = await suche(['tax-vat']);
        expect(r.status).toBe(200);
        expect(r.body.providers.map((p: any) => p.public_ref)).toEqual([refOf('steuer')]);
        expect(r.body.providers_outside).toEqual([]);
    });

    it('passt niemand, kommen sie getrennt und ohne match, Stufe und Preisspanne', async () => {
        seedProvider({ provider_key: 'datenschutz', areas: ['data-privacy'] });
        const r = await suche(['tax-vat']);
        expect(r.status).toBe(200);
        expect(r.body.providers).toEqual([]);
        expect(r.body.providers_outside).toHaveLength(1);
        const p = r.body.providers_outside[0];
        expect(p.public_ref).toBe(refOf('datenschutz'));
        expect(p).not.toHaveProperty('match');
        expect(p).not.toHaveProperty('match_tier');
        expect(p).not.toHaveProperty('price_range');
        expect(p).not.toHaveProperty('timeline_days');
        expect(p.match_basis.domains_matched).toEqual([]);
        expect(p.letter).toBe('A');
        expect(Object.keys(p).join(' ')).not.toMatch(/provider_key|pseudonym_label|contact|website/);
        // Die Luecke bleibt sichtbar.
        expect(r.body.coverage.covered['tax-vat'] ?? []).toEqual([]);
    });

    it('eine Teil-Ueberschneidung behaelt ihren Prozentwert', async () => {
        seedProvider({ provider_key: 'steuer', areas: ['tax-vat'] });
        const r = await suche(['tax-vat', 'data-privacy']);
        expect(r.body.providers).toHaveLength(1);
        expect(r.body.providers[0].match).toBe(80);
        expect(r.body.providers_outside).toEqual([]);
    });
});

describe('Kommerzielle Neutralitaet: das Abo ist kein Ranking-Merkmal', () => {
    // Spec A §14, Spec B Grundsaetze, DNA §3. Zwei bis auf den Plan identische
    // Anbieter muessen denselben Score bekommen, und ein Planwechsel darf die
    // Reihenfolge nicht aendern. Wer das Abo je in den Scorer zieht, scheitert hier.
    const suche = () => api('/api/v1/search', {
        method: 'POST', auth: 'none',
        body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }),
    });

    it('Essential und Global: gleicher Score, gleiche Reihenfolge wie ohne Abo', async () => {
        seedPricing();
        seedProvider({ provider_key: 'ohne-abo', rating: 4.6 });
        seedProvider({ provider_key: 'kanzlei-zwei', rating: 4.6 });
        seedProvider({ provider_key: 'kanzlei-drei', rating: 4.6 });
        seedSubscription('kanzlei-zwei', 'essential');
        seedSubscription('kanzlei-drei', 'global');
        const r = await suche();
        expect(r.status).toBe(200);
        const scores = new Map(r.body.providers.map((p: any) => [p.public_ref, p.match]));
        expect(scores.get(refOf('kanzlei-drei'))).toBe(scores.get(refOf('ohne-abo')));
        expect(scores.get(refOf('kanzlei-zwei'))).toBe(scores.get(refOf('ohne-abo')));
        // Kein Feld auf dem Draht verraet den Plan.
        for (const p of r.body.providers) {
            expect(Object.keys(p).join(' ')).not.toMatch(/plan|subscription/i);
            expect(JSON.stringify(Object.values(p))).not.toMatch(/"(essential|growth|global)"/i);
        }
    });

    it('ein Planwechsel aendert die Reihenfolge nicht', async () => {
        seedPricing();
        seedProvider({ provider_key: 'a-kanzlei', rating: 4.9 });
        seedProvider({ provider_key: 'b-kanzlei', rating: 4.1 });
        seedSubscription('b-kanzlei', 'global');
        const vorher = (await suche()).body.providers.map((p: any) => p.public_ref);
        db.provider_subscriptions = [];
        seedSubscription('a-kanzlei', 'global');
        const nachher = (await suche()).body.providers.map((p: any) => p.public_ref);
        expect(nachher).toEqual(vorher);
        expect(vorher[0]).toBe(refOf('a-kanzlei'));
    });

    // Phase 3 (ADR-0004): auch `partner_status` ist kein Ranking-Merkmal mehr.
    // Was zaehlt, ist die Verifikationstiefe — unabhaengig geprueft e
    // Pflichtnachweise —, und die kann jeder Anbieter sofort erreichen.
    it('partner_status aendert weder Score noch Reihenfolge', async () => {
        seedProvider({ provider_key: 'aktiv', rating: 4.6, partner_status: 'active' });
        seedProvider({ provider_key: 'abgestuft', rating: 4.6, partner_status: 'downgraded' });
        const r = await suche();
        const byRef = new Map(r.body.providers.map((p: any) => [p.public_ref, p]));
        expect(byRef.get(refOf('abgestuft')).match).toBe(byRef.get(refOf('aktiv')).match);
        expect(byRef.get(refOf('abgestuft')).is_verified).toBe(true);
        expect(byRef.get(refOf('abgestuft')).rank_basis).toEqual(byRef.get(refOf('aktiv')).rank_basis);
    });

    it('unabhaengig geprueft e Nachweise stehen vor nur gesichteten — bei gleicher Passung und Leistung', async () => {
        seedProvider({ provider_key: 'gesichtet', rating: 4.6, depth: 'reviewed' });
        seedProvider({ provider_key: 'unabhaengig', rating: 4.6, depth: 'independent' });
        seedProvider({ provider_key: 'ohne', rating: 4.6, depth: 'none' });
        const r = await suche();
        expect(r.body.providers.map((p: any) => p.public_ref)).toEqual([refOf('unabhaengig'), refOf('gesichtet'), refOf('ohne')]);
        expect(r.body.providers.map((p: any) => p.rank_basis.verification)).toEqual(['independent', 'reviewed', 'none']);
        expect(r.body.providers.map((p: any) => p.letter)).toEqual(['A', 'B', 'C']);
    });
});

describe('Anonymitaet auf dem Draht (Phase 3, ADR-0004)', () => {
    // Was ein Nutzer vor der Buchung bekommt, darf den Anbieter nicht
    // verraten: kein Schluessel, kein Name, keine Domain, keine Kontaktdaten —
    // in keiner Antwort, auch nicht als Wert in einem Freitext.
    const VERRAETER = [/provider_key/, /pseudonym_label/, /Testkanzlei/i, /Schmidt/i, /testkanzlei-schmidt/i, /test-kanzlei/, /contact_email/, /website_url/, /geheim@/];
    const sauber = (body: unknown) => {
        const text = JSON.stringify(body);
        for (const rx of VERRAETER) expect(text).not.toMatch(rx);
    };
    // Ein Freitext, der den Anbieter nennt — Altbestand, den das Netz beim Lesen faengt.
    const mitLeck = () => seedProvider({
        depth: 'independent',
        services: ['USt-Registrierung', 'Beratung durch Testkanzlei Schmidt GmbH', { title: 'OSS-Betreuung durch Schmidt', includes: ['Quartalsmeldungen', 'Fristen — siehe testkanzlei-schmidt.example'] }],
        credentials: ['Steuerberater seit 2010, siehe testkanzlei-schmidt.example'],
        work_mode: 'Remote, Kontakt: geheim@testkanzlei.example',
        pricing_table: [{ service: 'VAT', price: 'ab 900 €', note: 'HRB 12345' }],
    });

    it('Suche', async () => {
        mitLeck();
        const r = await api('/api/v1/search', { method: 'POST', auth: 'none', body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }) });
        expect(r.status).toBe(200);
        expect(r.body.providers).toHaveLength(1);
        sauber(r.body.providers);
    });

    it('Detail — Freitexte maskiert, Register-Felder internal fehlen', async () => {
        mitLeck();
        const r = await api(`/api/v1/p/${refOf('test-kanzlei')}/detail`, { auth: 'jwt' });
        expect(r.status).toBe(200);
        sauber(r.body);
        const d = r.body.detail;
        expect(d.services[1]).toBe('Beratung durch […]');
        expect(d.services[2]).toEqual({ title: 'OSS-Betreuung durch […]', includes: ['Quartalsmeldungen', 'Fristen — siehe […]'] });
        expect(d.credentials[0]).toContain('[…]');
        expect(d.work_mode).toBe('Remote, Kontakt: […]');
        expect(d.pricing_table[0].note).toBe('[…]');
        expect(d.confirmation_rate).toBeUndefined();
        expect(d.countries_supported).toBeUndefined();
        expect(d.markets).toEqual(['DE']);
        expect(d.specializations).toEqual(['Tax and VAT']);
        expect(d.descriptor).toBe('Tax and VAT · Norddeutschland');
        // 3 V3: Codes fuer die Uebersetzung im UI, die Region roh.
        expect(d.area_codes).toEqual(['tax-vat']);
        expect(d.descriptor_region).toBe('Norddeutschland');
        expect(d.rank_basis.verification).toBe('independent');
    });

    it('P10: eine Region mit Identitaet ist im Detail und in den Terminen maskiert, wie in der Suche', async () => {
        mitLeck();
        db.providers[0].region = 'Hamburg, Testkanzlei Schmidt GmbH';
        const d = await api(`/api/v1/p/${refOf('test-kanzlei')}/detail`, { auth: 'jwt' });
        expect(d.status).toBe(200);
        sauber(d.body);
        expect(d.body.detail.descriptor_region).toBe('Hamburg, […]');
        expect(d.body.detail.descriptor).toContain('Hamburg, […]');
        (db.scheduling ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: new Date().toISOString(), slot_end: new Date().toISOString(), status: 'confirmed', identity_revealed: false });
        const b = await api('/api/v1/bookings', { auth: 'jwt' });
        expect(b.status).toBe(200);
        sauber(b.body);
        expect(b.body.bookings[0].provider_region).toBe('Hamburg, […]');
        // Nach der Offenlegung steht die Region offen.
        db.scheduling[0].identity_revealed = true;
        const o = await api('/api/v1/bookings', { auth: 'jwt' });
        expect(o.body.bookings[0].provider_region).toBe('Hamburg, Testkanzlei Schmidt GmbH');
    });

    it('Bewertungen — ein Mandant, der den Anbieter nennt, verraet ihn nicht', async () => {
        mitLeck();
        (db.reviews ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', from_role: 'user', verified: true, booking_id: randomUUID(), rating: 5, body: 'Frau Schmidt von der Testkanzlei war super.', created_at: new Date().toISOString() });
        const r = await api(`/api/v1/p/${refOf('test-kanzlei')}/reviews`, { auth: 'jwt' });
        expect(r.status).toBe(200);
        sauber(r.body);
        expect(r.body.reviews[0].body).toContain('[…]');
    });

    it('Slots und Termine vor der Offenlegung', async () => {
        mitLeck();
        const slots = await api(`/api/v1/p/${refOf('test-kanzlei')}/slots`, { auth: 'jwt' });
        expect(slots.status).toBe(200);
        sauber(slots.body);
        (db.scheduling ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: new Date().toISOString(), slot_end: new Date().toISOString(), status: 'confirmed', identity_revealed: false });
        const b = await api('/api/v1/bookings', { auth: 'jwt' });
        expect(b.status).toBe(200);
        sauber(b.body);
        expect(b.body.bookings[0].provider_name).toBe('Verified Provider');
        expect(b.body.bookings[0].provider_descriptor).toBe('Tax and VAT · Norddeutschland');
        expect(b.body.bookings[0].provider_area_codes).toEqual(['tax-vat']);
        expect(b.body.bookings[0].public_ref).toBe(refOf('test-kanzlei'));
    });

    it('Termine nach der Offenlegung tragen den Namen, aber weiter keinen Schluessel', async () => {
        mitLeck();
        (db.scheduling ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: new Date().toISOString(), slot_end: new Date().toISOString(), status: 'confirmed', identity_revealed: true });
        const b = await api('/api/v1/bookings', { auth: 'jwt' });
        expect(b.body.bookings[0].provider_name).toBe('Testkanzlei Schmidt GmbH');
        expect(b.body.bookings[0].provider_website).toBe('https://testkanzlei-schmidt.example');
        expect(JSON.stringify(b.body)).not.toMatch(/provider_key|test-kanzlei/);
    });

    it('ein unbekannter oder sprechender Ref ist 404', async () => {
        seedProvider();
        expect((await api('/api/v1/p/000000000000/detail', { auth: 'jwt' })).status).toBe(404);
        expect((await api('/api/v1/p/test-kanzlei/detail', { auth: 'jwt' })).status).toBe(404);
        expect((await api('/api/v1/provider/test-kanzlei/detail', { auth: 'jwt' })).status).toBe(404);
    });

    it('Nachrichten an Nutzer tragen den Ref, nicht den Schluessel', async () => {
        seedProvider();
        (db.scheduling ??= []).push({ id: 'b1', provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: new Date(Date.now() + 86_400_000).toISOString(), slot_end: new Date(Date.now() + 90_000_000).toISOString(), status: 'confirmed', identity_revealed: true });
        const r = await api('/api/v1/scheduling/b1', { method: 'PATCH', auth: 'key', body: JSON.stringify({ status: 'cancelled' }) });
        expect(r.status).toBe(200);
        const n = (db.notifications ?? []).find((x: any) => x.type === 'booking_cancelled');
        expect(n).toBeDefined();
        expect(n.payload.providerRef).toBe(refOf('test-kanzlei'));
        expect(n.payload.providerKey).toBeUndefined();
    });
});

describe('Identitaets-Scan an den Schreibrouten (Phase 3)', () => {
    // Blockieren und benennen (Nutzer-Entscheidung 2026-09-27): ein Freitext
    // mit Firmenname, Domain oder Rechtsform wird nicht gespeichert; die
    // Antwort sagt, was wo gefunden wurde — ohne Verstoss-Sprache.
    it('PATCH /profile: Rechtsform in der Region → 422 mit Fundstelle', async () => {
        seedProvider();
        const r = await api('/api/v1/provider/test-kanzlei/profile', { method: 'PATCH', auth: 'key', body: JSON.stringify({ region: 'Hamburg, Mustermann GmbH' }) });
        expect(r.status).toBe(422);
        expect(r.body.errorCode).toBe('IDENTITY_IN_TEXT');
        expect(r.body.findings[0]).toMatchObject({ field: 'region', type: 'legal_form', match: 'Mustermann GmbH' });
        expect(r.body.message).not.toMatch(/violat|verstoss|verstoß/i);
        expect(db.providers[0].region).toBe('Norddeutschland');
    });

    it('PATCH /profile: Domain in der Preistabelle → 422; der eigene Name → own_name', async () => {
        seedProvider();
        const r = await api('/api/v1/provider/test-kanzlei/profile', { method: 'PATCH', auth: 'key', body: JSON.stringify({ pricing_table: [{ service: 'VAT', note: 'siehe beispiel.de' }] }) });
        expect(r.status).toBe(422);
        expect(r.body.findings[0].type).toBe('domain');
        const r2 = await api('/api/v1/provider/test-kanzlei/profile', { method: 'PATCH', auth: 'key', body: JSON.stringify({ region: 'Schmidt-Land' }) });
        expect(r2.status).toBe(422);
        expect(r2.body.findings[0].type).toBe('own_name');
    });

    it('PATCH /profile: sauberer Text → 200; pseudonym_label wird still ignoriert', async () => {
        seedProvider();
        const r = await api('/api/v1/provider/test-kanzlei/profile', { method: 'PATCH', auth: 'key', body: JSON.stringify({ region: 'Norditalien', pseudonym_label: 'Testkanzlei Schmidt' }) });
        expect(r.status).toBe(200);
        expect(r.body.updated).toContain('region');
        expect(r.body.updated).not.toContain('pseudonym_label');
        expect(db.providers[0].pseudonym_label).toBe('Verifizierte Steuerkanzlei · Norddeutschland');
    });

    it('PATCH /profile: active_since laeuft ueber die Bewerbung — 400 am Feld, nichts gespeichert (Punkt 3)', async () => {
        seedProvider();
        const r = await api('/api/v1/provider/test-kanzlei/profile', { method: 'PATCH', auth: 'key', body: JSON.stringify({ region: 'Hamburg', active_since: 2001 }) });
        expect(r.status).toBe(400);
        expect(r.body).toMatchObject({ errorCode: 'VALIDATION_ERROR', field: 'active_since' });
        expect(db.providers[0].active_since).toBe(2015);
        expect(db.providers[0].region).toBe('Norddeutschland');
    });

    it('POST /provider/intake: ungueltiges active_since → 400 am Feld, kein Anbieter angelegt (Punkt 3)', async () => {
        for (const bad of [15, new Date().getUTCFullYear() + 1, '2013', 2013.5]) {
            const r = await api('/api/v1/provider/intake', { method: 'POST', auth: 'key', body: JSON.stringify({ name: 'Intake Kanzlei GmbH', active_since: bad }) });
            expect(r.status, String(bad)).toBe(400);
            expect(r.body).toMatchObject({ errorCode: 'VALIDATION_ERROR', field: 'active_since' });
        }
        expect((db.providers ?? []).some((p: any) => p.name === 'Intake Kanzlei GmbH')).toBe(false);
        const ok = await api('/api/v1/provider/intake', { method: 'POST', auth: 'key', body: JSON.stringify({ name: 'Intake Kanzlei GmbH', active_since: 2012 }) });
        expect(ok.status).toBe(201);
        expect(db.providers.find((p: any) => p.name === 'Intake Kanzlei GmbH').active_since).toBe(2012);
    });
});

describe('POST /api/v1/admin/watchers/tick', () => {
    it('runs a shadow tick against an empty store without erroring', async () => {
        const r = await api('/api/v1/admin/watchers/tick', { method: 'POST', body: '{}', auth: 'key' });
        expect(r.status).toBe(200);
        expect(r.body.summary ?? r.body).toBeTruthy();
    });
});

// Systemcheck 24.11.2026: die Route, ueber die ein Mensch oder ein Lauf von
// aussen fragt, ob die Anbindungen noch antworten. Die Pruefungen selbst haelt
// dependencyCheck.test.ts; hier zaehlt, wer fragen darf und was der Status sagt.
describe('GET /api/v1/admin/readiness', () => {
    // Die "Datenbank" ist im Test der lokale JWKS-Server: er antwortet auf alles mit 200.
    beforeEach(() => { process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'; });
    afterEach(() => { delete process.env.SUPABASE_SERVICE_ROLE_KEY; delete process.env.READINESS_REQUIRED; });

    it('bleibt fuer Gaeste und fuer angemeldete Nutzer zu', async () => {
        expect((await api('/api/v1/admin/readiness', { auth: 'none' })).status).toBe(401);
        const user = await api('/api/v1/admin/readiness', { auth: 'jwt' });
        expect(user.status).toBe(403);
        expect(user.body.checks).toBeUndefined();
    });

    it('mit Server-Key: 200, je Anbindung ein Zustand, kein Geheimnis', async () => {
        const r = await api('/api/v1/admin/readiness?fresh=1');
        expect(r.status).toBe(200);
        expect(r.body.ok).toBe(true);
        expect(r.body.checks.map((c: any) => c.name)).toEqual(['database', 'stripe', 'mail', 'calendar', 'calendar_grants', 'llm']);
        expect(r.body.checks.find((c: any) => c.name === 'database').state).toBe('ok');
        expect(r.body.checks.find((c: any) => c.name === 'mail').state).toBe('not_configured');
        expect(JSON.stringify(r.body)).not.toContain('test-service-key');
    });

    it('fehlt etwas Verlangtes, antwortet die Route mit 503 und nennt es', async () => {
        process.env.READINESS_REQUIRED = 'mail';
        const r = await api('/api/v1/admin/readiness?fresh=1');
        expect(r.status).toBe(503);
        expect(r.body.ok).toBe(false);
        expect(r.body.required).toEqual(['database', 'mail']);
    });

    it('ohne ?fresh=1 kommt die zweite Antwort aus dem Zwischenspeicher', async () => {
        await api('/api/v1/admin/readiness?fresh=1');
        expect((await api('/api/v1/admin/readiness')).body.cached).toBe(true);
    });
});

// Stufe A (24.11.2026): der Szenario-Laeufer, der spaeter mit zwei echten
// Konten gegen Staging laeuft, hier gegen die echten Routen dieses Servers.
// Bricht eine Route ihre Form, faellt es hier auf und nicht erst auf Staging.
describe('Stufe A: Szenarien zwischen Nutzer und Anbieter (scripts/e2e/scenarios.mjs)', () => {
    const tokens = () => ({ user: USER_JWT, provider: signJwt({ sub: MEMBER_ID, email: 'member@complihub.test' }) });
    const run = async (level: 'smoke' | 'full') => {
        // @ts-expect-error — reines ESM-Skript ohne Typen, absichtlich ausserhalb des Workspaces
        const { runScenarios } = await import('../../../../scripts/e2e/scenarios.mjs');
        const lines: string[] = [];
        const out = await runScenarios({ apiUrl: BASE, level, tokens: tokens(), apiKey: API_KEY, providerRef: refOf('test-kanzlei'), log: (l: string) => lines.push(l) });
        return { out, lines };
    };
    beforeEach(() => { process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'; });
    afterEach(() => { delete process.env.SUPABASE_SERVICE_ROLE_KEY; });

    it('smoke: liest nur, alles bestanden, nichts geschrieben', async () => {
        seedBookable();
        seedBetaAgreement();
        const { out, lines } = await run('smoke');
        expect(lines.filter((l) => l.includes('✗'))).toEqual([]);
        expect(out).toMatchObject({ ok: true, failed: 0, skipped: 0 });
        expect(db.scheduling ?? []).toHaveLength(0);
        expect(db.user_agreement_acceptance ?? []).toHaveLength(0);
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
    });

    it('full: Annahme, Buchung, Wiederholung, vergebener Termin, Absage, und am Ende steht nichts Bestaetigtes', async () => {
        seedBookable();
        seedBetaAgreement();
        const { out, lines } = await run('full');
        expect(lines.filter((l) => l.includes('✗'))).toEqual([]);
        expect(out).toMatchObject({ ok: true, failed: 0, skipped: 0 });
        // Genau eine Buchung, genau eine Belastung, und sie ist abgesagt.
        expect(db.scheduling).toHaveLength(1);
        expect(db.scheduling[0].status).toBe('cancelled');
        expect(stripeMock.createPaymentIntent).toHaveBeenCalledTimes(1);
        expect(db.user_agreement_acceptance).toHaveLength(1);
        // Was der Laeufer hinterlaesst, ist als Test gekennzeichnet.
        expect(String(db.scheduling[0].message)).toMatch(/^\[E2E-Test\]/);
    });

    it('full: ist der Anbieter nicht buchbar, scheitert der Lauf sichtbar und bucht nichts', async () => {
        seedBookable({ bookable: false });
        seedBetaAgreement();
        const { out, lines } = await run('full');
        expect(out.ok).toBe(false);
        expect(lines.some((l) => l.includes('✗') && l.includes('PROVIDER_NOT_BOOKABLE'))).toBe(true);
        expect(db.scheduling ?? []).toHaveLength(0);
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        // Was an der Buchung haengt, ist uebersprungen und nicht als bestanden gezaehlt.
        expect(out.skipped).toBeGreaterThan(0);
    });
});

describe('Zurueckziehen und Erinnern gehoeren dem Ersteller', () => {
    const seedEngagement = (over: Record<string, any> = {}) => {
        const row = { id: randomUUID(), user_id: USER_ID, provider_key: 'test-kanzlei', country: 'DE', category: 'vat', status: 'created', created_at: new Date().toISOString(), ...over };
        (db.engagement_requests ??= []).push(row);
        return row;
    };

    it('zieht eine ABGELAUFENE Anfrage zurueck — sie war vorher eine Sackgasse', async () => {
        const e = seedEngagement({ status: 'expired' });
        const r = await api(`/api/v1/engagement/${e.id}/withdraw`, { method: 'POST', auth: 'jwt', body: '{}' });
        expect(r.status).toBe(200);
        expect(r.body.status).toBe('withdrawn');
    });

    it('weist Zurueckziehen nach der Bestaetigung weiter ab (409)', async () => {
        const e = seedEngagement({ status: 'confirmed' });
        const r = await api(`/api/v1/engagement/${e.id}/withdraw`, { method: 'POST', auth: 'jwt', body: '{}' });
        expect(r.status).toBe(409);
    });

    it('verbirgt fremde Anfragen als 404 — zurueckziehen wie erinnern', async () => {
        const fremd = seedEngagement({ user_id: randomUUID() });
        const w = await api(`/api/v1/engagement/${fremd.id}/withdraw`, { method: 'POST', auth: 'jwt', body: '{}' });
        expect(w.status).toBe(404);
        const rm = await api(`/api/v1/engagement/${fremd.id}/remind`, { method: 'POST', auth: 'jwt', body: '{}' });
        expect(rm.status).toBe(404);
        // Die Zeile ist unveraendert — nichts wurde zurueckgezogen.
        expect(db.engagement_requests.find((x: any) => x.id === fremd.id).status).toBe('created');
    });
});

describe('Pflicht-Status je Sitzung', () => {
    // Zwei Achsen, die nie verschmelzen duerfen: die GELTUNG kommt aus der
    // Engine, die BEARBEITUNG vom Nutzer. Diese Endpunkte decken die zweite ab.
    const seedSession = () => {
        const row = { id: randomUUID(), user_id: USER_ID, country: 'DE', categories: ['vat'], answers: {}, status: 'active' };
        (db.sessions ??= []).push(row);
        return row.id;
    };

    it('liefert anfangs nichts — was fehlt, ist offen', async () => {
        const id = seedSession();
        const r = await api(`/api/v1/session/${id}/obligations`);
        expect(r.status).toBe(200);
        expect(r.body.items).toEqual([]);
    });

    it('setzt einen Zustand und vergibt das Erledigt-Datum serverseitig', async () => {
        const id = seedSession();
        const put = await api(`/api/v1/session/${id}/obligations/tax-vat-registration`, {
            method: 'PUT', body: JSON.stringify({ status: 'done' }),
        });
        expect(put.status).toBe(200);
        expect(put.body.done_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);

        const list = await api(`/api/v1/session/${id}/obligations`);
        expect(list.body.items).toHaveLength(1);
        expect(list.body.items[0]).toMatchObject({ obligation_id: 'tax-vat-registration', status: 'done' });
    });

    it('ueberschreibt denselben Schluessel statt zu doppeln', async () => {
        const id = seedSession();
        await api(`/api/v1/session/${id}/obligations/prod-epr`, { method: 'PUT', body: JSON.stringify({ status: 'in_progress' }) });
        await api(`/api/v1/session/${id}/obligations/prod-epr`, { method: 'PUT', body: JSON.stringify({ status: 'done' }) });
        const list = await api(`/api/v1/session/${id}/obligations`);
        expect(list.body.items).toHaveLength(1);
        expect(list.body.items[0].status).toBe('done');
    });

    it('"open" loescht die Zeile — der Ausgangszustand braucht keinen Eintrag', async () => {
        const id = seedSession();
        await api(`/api/v1/session/${id}/obligations/prod-epr`, { method: 'PUT', body: JSON.stringify({ status: 'done' }) });
        const back = await api(`/api/v1/session/${id}/obligations/prod-epr`, { method: 'PUT', body: JSON.stringify({ status: 'open' }) });
        expect(back.status).toBe(200);
        const list = await api(`/api/v1/session/${id}/obligations`);
        expect(list.body.items).toEqual([]);
    });

    it('weist unbekannte Zustaende ab', async () => {
        const id = seedSession();
        const r = await api(`/api/v1/session/${id}/obligations/prod-epr`, { method: 'PUT', body: JSON.stringify({ status: 'erledigt-ish' }) });
        expect(r.status).toBe(400);
    });

    it('antwortet 404 fuer eine Sitzung, die es nicht gibt', async () => {
        const r = await api(`/api/v1/session/${randomUUID()}/obligations/prod-epr`, { method: 'PUT', body: JSON.stringify({ status: 'done' }) });
        expect(r.status).toBe(404);
    });

    // Empfaengerbindung (gleiches Muster wie Anfragen/Benachrichtigungen):
    // der JWT-Nutzer sieht und setzt nur Staende der EIGENEN Sitzungen.
    it('liest die eigene Sitzung per JWT', async () => {
        const id = seedSession();
        const r = await api(`/api/v1/session/${id}/obligations`, { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.items).toEqual([]);
    });

    it('verbirgt fremde Sitzungen als 404 — lesen wie schreiben', async () => {
        const fremd = { id: randomUUID(), user_id: randomUUID(), country: 'DE', categories: ['vat'], answers: {}, status: 'active' };
        (db.sessions ??= []).push(fremd);
        const read = await api(`/api/v1/session/${fremd.id}/obligations`, { auth: 'jwt' });
        expect(read.status).toBe(404);
        const write = await api(`/api/v1/session/${fremd.id}/obligations/prod-epr`, {
            method: 'PUT', auth: 'jwt', body: JSON.stringify({ status: 'done' }),
        });
        expect(write.status).toBe(404);
    });
});

describe('PATCH /api/v1/session/:id — Antworten aktualisieren (Canvas-Wahl 2B)', () => {
    const seed = (over: Record<string, any> = {}) => {
        const row = { id: randomUUID(), user_id: USER_ID, country: 'DE', markets: ['DE'], categories: ['tax-vat'], answers: { country: 'DE', note: 'alt' }, label: 'Shop', status: 'active', ...over };
        (db.sessions ??= []).push(row);
        return row;
    };

    it('ersetzt die Antworten und zieht country/markets/categories nach', async () => {
        const row = seed();
        const answers = { country: 'IT', markets: ['IT', 'ES'], categories: ['tax-vat', 'data-privacy'], note: 'neu' };
        const r = await api(`/api/v1/session/${row.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ answers }) });
        expect(r.status).toBe(200);
        const saved = db.sessions.find((x: any) => x.id === row.id);
        expect(saved.answers).toEqual(answers);
        expect(saved.country).toBe('IT');
        expect(saved.markets).toEqual(['IT', 'ES']);
        expect(saved.categories).toEqual(['tax-vat', 'data-privacy']);
        expect(saved.label).toBe('Shop');
    });

    it('nimmt nur Strings in markets/categories', async () => {
        const row = seed();
        const r = await api(`/api/v1/session/${row.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ answers: { markets: ['DE', 7, null], categories: [{ x: 1 }, 'tax-vat'] } }) });
        expect(r.status).toBe(200);
        const saved = db.sessions.find((x: any) => x.id === row.id);
        expect(saved.markets).toEqual(['DE']);
        expect(saved.categories).toEqual(['tax-vat']);
    });

    it('verbirgt fremde Sitzungen als 404 — auch fuer label/status', async () => {
        const fremd = seed({ user_id: randomUUID() });
        const r = await api(`/api/v1/session/${fremd.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ label: 'geklaut' }) });
        expect(r.status).toBe(404);
        expect(db.sessions.find((x: any) => x.id === fremd.id).label).toBe('Shop');
    });

    it('Server-Key behaelt die Betriebssicht', async () => {
        const fremd = seed({ user_id: randomUUID() });
        const r = await api(`/api/v1/session/${fremd.id}`, { method: 'PATCH', auth: 'key', body: JSON.stringify({ status: 'archived' }) });
        expect(r.status).toBe(200);
        expect(db.sessions.find((x: any) => x.id === fremd.id).status).toBe('archived');
    });
});

describe('POST /api/v1/session/:id/duplicate — Label vom Frontend, Eigentuemer-Bindung', () => {
    const seed = (over: Record<string, any> = {}) => {
        const row = { id: randomUUID(), user_id: USER_ID, country: 'DE', markets: ['DE'], categories: ['tax-vat'], answers: { country: 'DE' }, label: 'Shop', status: 'active', ...over };
        (db.sessions ??= []).push(row);
        return row;
    };

    it('uebernimmt das mitgeschickte Label', async () => {
        const row = seed();
        const r = await api(`/api/v1/session/${row.id}/duplicate`, { method: 'POST', auth: 'jwt', body: JSON.stringify({ label: 'Kopie von Shop' }) });
        expect(r.status).toBe(201);
        const copy = db.sessions.find((x: any) => x.id === r.body.id);
        expect(copy.label).toBe('Kopie von Shop');
        expect(copy.answers).toEqual({ country: 'DE' });
        expect(copy.user_id).toBe(USER_ID);
    });

    it('faellt ohne Label auf "Copy of …" zurueck', async () => {
        const row = seed();
        const r = await api(`/api/v1/session/${row.id}/duplicate`, { method: 'POST', auth: 'jwt', body: '{}' });
        expect(r.status).toBe(201);
        expect(db.sessions.find((x: any) => x.id === r.body.id).label).toBe('Copy of Shop');
    });

    it('verbirgt fremde Sitzungen als 404', async () => {
        const fremd = seed({ user_id: randomUUID() });
        const before = db.sessions.length;
        const r = await api(`/api/v1/session/${fremd.id}/duplicate`, { method: 'POST', auth: 'jwt', body: '{}' });
        expect(r.status).toBe(404);
        expect(db.sessions.length).toBe(before);
    });
});

describe('GET /api/v1/sessions — welcher Ausweis zaehlt', () => {
    // Der guest_key lebt im localStorage EINES Browsers. Wer sich am Telefon
    // anmeldet, saehe damit eine leere Liste, obwohl die Sitzungen laengst
    // seinem Konto gehoeren. Deshalb schlaegt der JWT den guest_key.
    const seed = (over: Record<string, any> = {}) => {
        const row = {
            id: randomUUID(), country: 'DE', markets: [], categories: ['vat'],
            answers: {}, status: 'active', created_at: new Date().toISOString(),
            user_id: null, guest_key: null, ...over,
        };
        (db.sessions ??= []).push(row);
        return row.id;
    };

    it('liefert angemeldet die eigenen Sitzungen — auch ohne guest_key', async () => {
        const mine = seed({ user_id: USER_ID });
        seed({ guest_key: 'fremder-schluessel-12345678' });
        const r = await api('/api/v1/sessions', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.sessions.map((s: any) => s.id)).toEqual([mine]);
    });

    it('ignoriert angemeldet einen mitgeschickten fremden guest_key', async () => {
        const mine = seed({ user_id: USER_ID });
        seed({ guest_key: 'fremder-schluessel-12345678' });
        const r = await api('/api/v1/sessions?guest_key=fremder-schluessel-12345678', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.sessions.map((s: any) => s.id)).toEqual([mine]);
    });

    it('liefert als Gast weiterhin ueber den guest_key', async () => {
        const gast = seed({ guest_key: 'gast-schluessel-abcdefgh' });
        seed({ user_id: USER_ID });
        const r = await api('/api/v1/sessions?guest_key=gast-schluessel-abcdefgh', { auth: 'none' });
        expect(r.status).toBe(200);
        expect(r.body.sessions.map((s: any) => s.id)).toEqual([gast]);
    });

    it('verlangt ohne Anmeldung und ohne guest_key eine Angabe', async () => {
        const r = await api('/api/v1/sessions', { auth: 'none' });
        expect(r.status).toBe(400);
    });
});

describe('GET /api/v1/dashboard', () => {
    // Die Kennzahlen des Arbeitsbereichs. Bis 2026-08-30 standen sie fest im
    // Frontend; ein frisches Konto sah dieselbe erfundene Lage wie jedes
    // andere. Diese Tests halten fest, dass sie aus echten Zeilen kommen.
    const seedSession = (over: Record<string, any> = {}) => {
        const row = {
            id: randomUUID(), user_id: USER_ID, country: 'DE', markets: ['FR'],
            categories: ['tax-vat'], answers: {}, status: 'active',
            created_at: new Date().toISOString(), label: null, ...over,
        };
        (db.sessions ??= []).push(row);
        return row.id;
    };

    it('verlangt eine Anmeldung — der Server-Key genuegt nicht', async () => {
        const r = await api('/api/v1/dashboard', { auth: 'key' });
        expect(r.status).toBe(401);
    });

    it('meldet fuer ein frisches Konto ehrlich null', async () => {
        const r = await api('/api/v1/dashboard', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.sessions.total).toBe(0);
        expect(r.body.sessions.items).toEqual([]);
        expect(r.body.obligations.open).toBe(0);
    });

    it('zaehlt nur eigene Sitzungen, keine fremden', async () => {
        seedSession();
        seedSession({ user_id: randomUUID() });
        seedSession({ user_id: null, guest_key: 'fremd-abcdefgh' });
        const r = await api('/api/v1/dashboard', { auth: 'jwt' });
        expect(r.body.sessions.total).toBe(1);
    });

    it('laesst archivierte Sitzungen aus', async () => {
        seedSession();
        seedSession({ status: 'archived' });
        const r = await api('/api/v1/dashboard', { auth: 'jwt' });
        expect(r.body.sessions.total).toBe(1);
    });

    it('rechnet erledigte Pflichten aus den offenen heraus', async () => {
        const id = seedSession();
        const vorher = (await api('/api/v1/dashboard', { auth: 'jwt' })).body;
        const eine = vorher.sessions.items[0];
        if (eine.total === 0) return;   // ohne Laenderprofil gibt es nichts abzuziehen

        // Eine beliebige Pflicht dieser Sitzung abhaken.
        const liste = await api(`/api/v1/session/${id}/obligations`);
        expect(liste.status).toBe(200);
        const irgendeine = 'tax-vat-registration';
        (db.session_obligation_status ??= []).push({
            session_id: id, obligation_id: irgendeine, status: 'done',
            done_at: '2026-08-30',
        });

        const nachher = (await api('/api/v1/dashboard', { auth: 'jwt' })).body;
        expect(nachher.obligations.open).toBeLessThanOrEqual(vorher.obligations.open);
    });

    it('summiert die Schweregrade auf die Zahl der offenen Pflichten', async () => {
        seedSession();
        const r = await api('/api/v1/dashboard', { auth: 'jwt' });
        const summe = Object.values(r.body.obligations.by_severity as Record<string, number>)
            .reduce((a, b) => a + b, 0);
        expect(summe).toBe(r.body.obligations.open);
    });

    it('Liste und Ergebnisseite rechnen gleich: dieselben Laender, dieselbe Zahl (Befund 14.12.2026)', async () => {
        // Der Fall der Fachpruefung: Sitz DE, Maerkte DE und UK, zwei Bereiche
        // mit je eigenem Fachland.
        const answers = {
            country: 'DE', markets: ['DE', 'UK'], categories: ['data-privacy', 'marketing-seo'],
            details: { situation: 'existing', offering: ['digital'], customers: 'consumers', channels: ['own-site'], establishment: ['DE'] },
        };
        seedSession({ country: 'DE', markets: ['DE', 'UK'], categories: answers.categories, answers });
        const dash = (await api('/api/v1/dashboard', { auth: 'jwt' })).body.sessions.items[0];
        const search = await api('/api/v1/search', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ country: 'DE', domains: answers.categories, structured_answers: answers }),
        });
        expect(search.status).toBe(200);
        expect(search.body.laws.length).toBeGreaterThan(0);
        expect(dash.total).toBe(search.body.laws.length);
        expect(dash.open).toBe(search.body.laws.length);
        expect([...dash.markets].sort()).toEqual(['DE', 'UK']);
        const lawMarkets = [...new Set((search.body.laws as Array<{ markets: string[] }>).flatMap((l) => l.markets))].sort();
        expect(lawMarkets).toEqual(['DE', 'UK']);
    });

    it('zaehlt die Pruefzeilen aus Lager- und VAT-Regeln mit, wie das Detail (Befund 15.12.2026)', async () => {
        // Sitz US, Lager in DE: die freigegebene Lagerregel fuehrt eine eigene
        // Pruefzeile, die das Detail neben den Pflichten zeigt.
        const answers = {
            country: 'US', markets: ['DE'], categories: ['tax-vat'],
            details: { situation: 'existing', offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['US'], stock: ['DE'] },
        };
        seedSession({ country: 'US', markets: ['DE'], categories: answers.categories, answers });
        const dash = (await api('/api/v1/dashboard', { auth: 'jwt' })).body;
        const item = dash.sessions.items[0];
        const search = await api('/api/v1/search', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ country: 'US', domains: answers.categories, structured_answers: answers }),
        });
        const a = search.body.assessment;
        const checks = (a.storage.locations as Array<{ checks?: unknown[] }>).reduce((n, l) => n + (l.checks?.length ?? 0), 0) + (a.vat?.checks?.length ?? 0);
        expect(checks).toBeGreaterThan(0);
        expect(item.total).toBe(search.body.laws.length + checks);
        expect(item.open).toBe(search.body.laws.length + checks);
        // Die Stufen summieren sich weiter auf die offenen Zeilen.
        expect(Object.values(item.by_severity as Record<string, number>).reduce((x, y) => x + y, 0)).toBe(item.open);
        expect(dash.obligations.open).toBe(item.open);
        expect(item.market_phase).toEqual(search.body.market_phase);
    });

    it('liefert je Sitzung die Maerkte und die offenen Pflichten nach Stufe', async () => {
        // Dashboard S2/S3 (2026-09-27): ein Kaestchen je Pflicht, nach Risiko
        // gefaerbt — die Stufen muessen sich zu "open" der Sitzung summieren.
        seedSession({ country: 'DE', markets: ['FR', 'DE'] });
        const r = await api('/api/v1/dashboard', { auth: 'jwt' });
        const s = r.body.sessions.items[0];
        // Dieselben Laender wie auf der Ergebnisseite, in deren Reihenfolge.
        expect([...s.markets].sort()).toEqual(['DE', 'FR']);
        const summe = Object.values(s.by_severity as Record<string, number>).reduce((a, b) => a + b, 0);
        expect(summe).toBe(s.open);
    });
});


describe('GET /api/v1/domain/:slug — Bereichs-Querschnitt', () => {
    // Canvas "Bereichsseite" (2026-09-13): ein Bereich ist der Querschnitt
    // ueber alle Sitzungen des Nutzers. Der Endpunkt liefert je aktiver
    // Sitzung die Pflichten DIESES Bereichs, nichts aus anderen Bereichen.
    const seedSession = (over: Record<string, any> = {}) => {
        const row = {
            id: randomUUID(), user_id: USER_ID, country: 'DE', markets: ['FR'],
            categories: ['tax-vat'], answers: {}, status: 'active',
            created_at: new Date().toISOString(), label: 'Testlauf', ...over,
        };
        (db.sessions ??= []).push(row);
        return row.id;
    };

    it('verlangt eine Anmeldung — der Server-Key genuegt nicht', async () => {
        const r = await api('/api/v1/domain/tax-vat', { auth: 'key' });
        expect(r.status).toBe(401);
    });

    it('kennt nur die acht Bereiche', async () => {
        const r = await api('/api/v1/domain/full-support', { auth: 'jwt' });
        expect(r.status).toBe(404);
    });

    it('meldet fuer ein frisches Konto ehrlich nichts', async () => {
        const r = await api('/api/v1/domain/tax-vat', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.sessions).toEqual([]);
        expect(r.body.open).toBe(0);
        expect(r.body.archived).toBe(0);
        expect(r.body.next_due_days).toBeNull();
    });

    it('liefert nur Pflichten dieses Bereichs, nur aus eigenen aktiven Sitzungen', async () => {
        seedSession({ categories: ['tax-vat', 'data-privacy'] });
        seedSession({ user_id: randomUUID() });
        seedSession({ status: 'archived' });
        const r = await api('/api/v1/domain/tax-vat', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.sessions).toHaveLength(1);
        expect(r.body.archived).toBe(1);
        const pflichten = r.body.sessions[0].obligations as Array<{ id: string; status: string; markets: string[] }>;
        // Steuern liefert die Engine fuer DE immer; Datenschutz darf hier nicht auftauchen.
        expect(pflichten.length).toBeGreaterThan(0);
        expect(pflichten.every((o) => o.id.startsWith('tax-'))).toBe(true);
        expect(pflichten.every((o) => o.status === 'open')).toBe(true);
        expect(r.body.markets).toEqual(expect.arrayContaining(['DE', 'FR']));
    });

    it('nimmt erledigte Pflichten aus der Zahl der offenen heraus, behaelt sie aber mit Stand', async () => {
        const id = seedSession();
        const vorher = (await api('/api/v1/domain/tax-vat', { auth: 'jwt' })).body;
        (db.session_obligation_status ??= []).push({
            session_id: id, obligation_id: 'tax-vat-registration', status: 'done', done_at: '2026-09-01',
        });
        const nachher = (await api('/api/v1/domain/tax-vat', { auth: 'jwt' })).body;
        // Die Liste fuehrt wie die Ergebnisseite eine Zeile je Land; der Stand
        // haengt an der Pflicht und gilt fuer alle ihre Zeilen.
        const zeilen = vorher.sessions[0].obligations.filter((o: { id: string }) => o.id === 'tax-vat-registration').length;
        expect(zeilen).toBeGreaterThan(0);
        expect(nachher.open).toBe(vorher.open - zeilen);
        const eintrag = nachher.sessions[0].obligations.find((o: { id: string }) => o.id === 'tax-vat-registration');
        expect(eintrag?.status).toBe('done');
    });
});

describe('GET /api/v1/notifications', () => {
    // Bis 2026-08-31 lieferte diese Route `event_log` mit LEEREM Filter: jedes
    // angemeldete Konto bekam alle Zeilen aller Nutzer, samt der Mailadressen
    // in den `email_sent`-Nutzlasten. Die Tests hier halten fest, dass die
    // Antwort jetzt an den Aufrufer gebunden ist.
    const seedNotification = (over: Record<string, any> = {}) => {
        const row = {
            id: randomUUID(), user_id: USER_ID, type: 'provider_replied',
            subject: 'engagement', subject_id: randomUUID(), payload: {},
            created_at: new Date().toISOString(), read_at: null, ...over,
        };
        (db.notifications ??= []).push(row);
        return row;
    };

    it('meldet fuer ein frisches Konto ein leeres Fach', async () => {
        const r = await api('/api/v1/notifications', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.notifications).toEqual([]);
        expect(r.body.unread).toBe(0);
    });

    it('zeigt eigene Zeilen und keine fremden', async () => {
        seedNotification();
        seedNotification({ user_id: randomUUID() });
        seedNotification({ user_id: randomUUID() });
        const r = await api('/api/v1/notifications', { auth: 'jwt' });
        expect(r.body.notifications).toHaveLength(1);
        expect(r.body.unread).toBe(1);
    });

    it('Partner-Glocke: needs_action folgt der Lage, nicht dem Lesen', async () => {
        seedProvider({ billing_block_reasons: ['payment_failed'], lifecycle_status: 'active' });
        (db.invoices ??= []).push({ id: 'inv-x', provider_key: 'test-kanzlei', invoice_number: 'INV-0012', status: 'open' });
        const pf = seedNotification({ type: 'payment_failed', subject: 'provider', subject_id: 'test-kanzlei', payload: { providerKey: 'test-kanzlei' }, read_at: new Date().toISOString() });
        const ir = seedNotification({ type: 'invoice_retry_scheduled', subject: 'provider', subject_id: 'test-kanzlei', payload: { providerKey: 'test-kanzlei', label: 'INV-0012' } });
        const vi = seedNotification({ type: 'verification_info_requested', subject: 'provider', subject_id: 'test-kanzlei', payload: { providerKey: 'test-kanzlei' } });
        const bc = seedNotification({ type: 'booking_created', subject: 'booking', payload: { providerKey: 'test-kanzlei' } });
        const byId = async () => Object.fromEntries((await api('/api/v1/notifications', { auth: 'jwt' })).body.notifications.map((n: any) => [n.id, n.needs_action]));
        let m = await byId();
        expect(m[pf.id]).toBe(true);           // gelesen, aber die Sperre steht noch
        expect(m[ir.id]).toBe(true);
        expect(m[vi.id]).toBe(false);          // Status ist nicht more_info_required
        expect(m[bc.id]).toBe(false);          // Information, nie handlungsbeduerftig
        db.providers[0].billing_block_reasons = [];
        db.invoices.find((i: any) => i.id === 'inv-x').status = 'paid';
        m = await byId();
        expect(m[pf.id]).toBe(false);
        expect(m[ir.id]).toBe(false);
    });

    it('gibt ohne Anmeldung nichts heraus — auch nicht dem Server-Key', async () => {
        seedNotification();
        const r = await api('/api/v1/notifications', { auth: 'key' });
        expect(r.body.notifications ?? []).toEqual([]);
    });

    it('markiert eine einzelne Zeile als gelesen', async () => {
        const n = seedNotification();
        const r = await api('/api/v1/notifications/read', {
            method: 'POST', auth: 'jwt', body: JSON.stringify({ id: n.id }),
        });
        expect(r.status).toBe(200);
        expect(r.body.marked).toBe(1);
        expect((await api('/api/v1/notifications', { auth: 'jwt' })).body.unread).toBe(0);
    });

    it('markiert keine fremde Zeile, auch wenn die id stimmt', async () => {
        const fremd = seedNotification({ user_id: randomUUID() });
        const r = await api('/api/v1/notifications/read', {
            method: 'POST', auth: 'jwt', body: JSON.stringify({ id: fremd.id }),
        });
        expect(r.body.marked).toBe(0);
        expect(db.notifications.find((n: any) => n.id === fremd.id).read_at).toBeNull();
    });

    it('laesst beim Alles-Markieren bereits gelesene Zeitpunkte stehen', async () => {
        const alt = seedNotification({ read_at: '2026-08-01T00:00:00.000Z' });
        seedNotification();
        const r = await api('/api/v1/notifications/read', {
            method: 'POST', auth: 'jwt', body: JSON.stringify({ all: true }),
        });
        expect(r.body.marked).toBe(1);
        expect(db.notifications.find((n: any) => n.id === alt.id).read_at).toBe('2026-08-01T00:00:00.000Z');
    });
});

describe('Benachrichtigungen entstehen aus Vorgaengen', () => {
    // Weg A: die Quelle zuerst. Diese Tests halten die Schreibstellen fest —
    // wer eine Benachrichtigung bekommt, und wer ausdruecklich keine.
    const seedEngagement = (over: Record<string, any> = {}) => {
        const row = {
            id: randomUUID(), user_id: USER_ID, provider_key: 'test-kanzlei',
            country: 'DE', category: 'tax-vat', structured_answers: {},
            message: 'Bitte um Angebot', status: 'delivered',
            created_at: new Date().toISOString(), ...over,
        };
        (db.engagement_requests ??= []).push(row);
        return row;
    };
    const seedToken = (engagementId: string, action: string) => {
        const token = randomUUID();
        (db.magic_link_tokens ??= []).push({
            id: randomUUID(), engagement_id: engagementId, action,
            token_hash: createHash('sha256').update(token).digest('hex'),
            expires_at: new Date(Date.now() + 3600_000).toISOString(), used_at: null,
        });
        return token;
    };

    it('benachrichtigt den Anfragenden, wenn der Anbieter zusagt', async () => {
        const eng = seedEngagement();
        const token = seedToken(eng.id, 'confirm');
        const r = await api('/api/v1/provider/confirm', {
            method: 'POST', auth: 'none', body: JSON.stringify({ engagementId: eng.id, token }),
        });
        expect(r.status).toBe(200);
        const meine = (db.notifications ?? []).filter((n: any) => n.user_id === USER_ID);
        expect(meine).toHaveLength(1);
        expect(meine[0].type).toBe('provider_confirmed');
        expect(meine[0].subject_id).toBe(eng.id);
    });

    it('benachrichtigt niemanden, wenn die Anfrage von einem Gast stammt', async () => {
        const eng = seedEngagement({ user_id: null });
        const token = seedToken(eng.id, 'decline');
        await api('/api/v1/provider/decline', {
            method: 'POST', auth: 'none', body: JSON.stringify({ engagementId: eng.id, token }),
        });
        expect(db.notifications ?? []).toEqual([]);
    });

    it('traegt keine Mailadresse in die Nutzlast — auch wenn eine danebensteht', async () => {
        const eng = seedEngagement({
            structured_answers: { requester_email: 'kunde@example.com', company: 'Muster GmbH' },
        });
        const token = seedToken(eng.id, 'confirm');
        await api('/api/v1/provider/confirm', {
            method: 'POST', auth: 'none', body: JSON.stringify({ engagementId: eng.id, token }),
        });
        const alles = JSON.stringify(db.notifications ?? []);
        expect(alles).not.toContain('kunde@example.com');
        expect(alles).not.toContain('Muster GmbH');
    });

    it('meldet die Antwort des Anbieters, aber nicht die eigene', async () => {
        const eng = seedEngagement();
        await api(`/api/v1/engagement/${eng.id}/message`, {
            method: 'POST', body: JSON.stringify({ author: 'user', body: 'Nachfrage von mir' }),
        });
        expect(db.notifications ?? []).toEqual([]);
        await api(`/api/v1/engagement/${eng.id}/message`, {
            method: 'POST', body: JSON.stringify({ author: 'provider', body: 'Antwort' }),
        });
        expect((db.notifications ?? []).map((n: any) => n.type)).toEqual(['engagement_message']);
    });

    it('schweigt, wenn der Nutzer seinen eigenen Termin verschiebt', async () => {
        seedProvider();
        const bookingId = randomUUID();
        (db.scheduling ??= []).push({
            id: bookingId, provider_key: 'test-kanzlei', user_id: USER_ID,
            slot_start: new Date(Date.now() + 86400_000).toISOString(), status: 'confirmed',
        });
        const neu = new Date(Date.now() + 172800_000).toISOString();
        const r = await api(`/api/v1/scheduling/${bookingId}`, {
            method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: neu }),
        });
        expect(r.status).toBe(200);
        expect(db.notifications ?? []).toEqual([]);
    });
});


describe('Anfragen gehoeren ihrem Ersteller', () => {
    // Bis 2026-08-31 nahm POST /engagement die user_id aus dem BODY, und
    // GET /requests lieferte mit leerem Filter die Anfragen ALLER Nutzer,
    // samt requester_email und Firmenname. POST /engagement gibt es seit
    // 2026-10-19 nicht mehr (siehe unten); die Liste bleibt festgepinnt.

    it('POST /engagement gibt es nicht mehr: 404, keine Anfrage, keine Magic-Links, keine Mail', async () => {
        // Die Route hatte keinen Client mehr, legte Anfragen an Buchung,
        // Bestaetigungstext und Abrechnung vorbei an — und gab dem Aufrufer
        // die rohen Magic-Link-Tokens des Anbieters zurueck (bestaetigen,
        // antworten, ablehnen in dessen Namen).
        seedProvider();
        const r = await api('/api/v1/engagement', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', message: 'Bitte um Angebot' }),
        });
        expect(r.status).toBe(404);
        expect(r.body).not.toHaveProperty('magicLinks');
        expect(db.engagement_requests ?? []).toEqual([]);
        expect(db.magic_link_tokens ?? []).toEqual([]);
    });

    it('POST /document/upload und /document/request-ai gibt es nicht mehr: 404, nichts gespeichert', async () => {
        // Ohne Client; nahm user_id und engagement_id aus dem Body. Nachweise
        // laufen ueber die Upload-URL der Bewerbung (packages/storage).
        const up = await api('/api/v1/document/upload', {
            method: 'POST', auth: 'jwt',
            body: JSON.stringify({ filename: 'x.txt', text: 'Max Mustermann, max@example.com', userId: randomUUID(), consentAI: true }),
        });
        expect(up.status).toBe(404);
        const ai = await api('/api/v1/document/request-ai', { method: 'POST', auth: 'jwt', body: JSON.stringify({ documentId: randomUUID() }) });
        expect(ai.status).toBe(404);
        expect(db.documents ?? []).toEqual([]);
    });

    it('listet nur die eigenen Anfragen, keine fremden', async () => {
        (db.engagement_requests ??= []).push(
            { id: randomUUID(), user_id: USER_ID, provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', structured_answers: {}, status: 'created', created_at: new Date().toISOString() },
            { id: randomUUID(), user_id: randomUUID(), provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', structured_answers: { requester_email: 'fremd@example.com' }, status: 'created', created_at: new Date().toISOString() },
        );
        const r = await api('/api/v1/requests', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.requests).toHaveLength(1);
        expect(JSON.stringify(r.body)).not.toContain('fremd@example.com');
    });

    it('laesst den Server-Schluessel weiter alles sehen (Betriebssicht)', async () => {
        (db.engagement_requests ??= []).push(
            { id: randomUUID(), user_id: USER_ID, provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', structured_answers: {}, status: 'created', created_at: new Date().toISOString() },
            { id: randomUUID(), user_id: randomUUID(), provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', structured_answers: {}, status: 'created', created_at: new Date().toISOString() },
        );
        const r = await api('/api/v1/requests', { auth: 'key' });
        expect(r.body.requests).toHaveLength(2);
    });

    // 11A (Canvas-Wahl 28.11.2026): die Alternative nach einer verpassten
    // Frist schliesst den angefragten Anbieter aus — ueber den anonymen Ref,
    // den auch die Suche traegt.
    it('traegt an jeder Anfrage den anonymen public_ref des angefragten Anbieters', async () => {
        seedProvider();
        (db.engagement_requests ??= []).push(
            { id: randomUUID(), user_id: USER_ID, provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', structured_answers: {}, status: 'confirmed', created_at: new Date().toISOString() },
            { id: randomUUID(), user_id: USER_ID, provider_key: 'unbekannt', country: 'DE', category: 'tax-vat', structured_answers: {}, status: 'created', created_at: new Date().toISOString() },
        );
        const r = await api('/api/v1/requests', { auth: 'jwt' });
        expect(r.status).toBe(200);
        const refs = r.body.requests.map((x: any) => x.provider_ref).sort();
        expect(refs).toEqual([refOf('test-kanzlei'), null].sort());
    });

    // Privacy-Befund 28.11.2026 (Checklist "Browser payload"): der
    // provider_key traegt den Namen des Anbieters. Vor der Buchung sieht das
    // Unternehmen nur Ref, Bereiche und maskierte Region — wie bei /bookings.
    it('gibt dem Unternehmen keinen provider_key und keinen Anbieternamen, nur die anonyme Sicht', async () => {
        seedProvider();
        (db.engagement_requests ??= []).push(
            { id: randomUUID(), user_id: USER_ID, provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', structured_answers: {}, status: 'created', created_at: new Date().toISOString() },
        );
        const r = await api('/api/v1/requests', { auth: 'jwt' });
        const row = r.body.requests[0];
        expect(row).not.toHaveProperty('provider_key');
        expect(JSON.stringify(r.body)).not.toMatch(/test-kanzlei|Testkanzlei|testkanzlei-schmidt|geheim@/);
        expect(row).toMatchObject({ provider_ref: refOf('test-kanzlei'), provider_area_codes: ['tax-vat'] });
        expect(typeof row.provider_descriptor).toBe('string');
        // Die Betriebssicht bleibt vollstaendig.
        const ops = await api('/api/v1/requests', { auth: 'key' });
        expect(ops.body.requests[0].provider_key).toBe('test-kanzlei');
    });

    it('der Verlauf einer eigenen Anfrage traegt ebenfalls keinen provider_key', async () => {
        seedProvider();
        const id = randomUUID();
        (db.engagement_requests ??= []).push({ id, user_id: USER_ID, provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', structured_answers: {}, status: 'created', created_at: new Date().toISOString() });
        const r = await api(`/api/v1/engagement/${id}`, { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.engagement).not.toHaveProperty('provider_key');
        expect(r.body.engagement.provider_ref).toBe(refOf('test-kanzlei'));
        expect(JSON.stringify(r.body)).not.toMatch(/test-kanzlei|Testkanzlei/);
    });
});

// ─── Phase 2: Onboarding und Verifikation ────────────────────────────────────

function seedTaxonomy() {
    db.service_categories = [];
    db.service_categories.push(
        { code: 'tax-vat', parent_code: null, label_en: 'Tax and VAT', active: true },
        { code: 'tax-vat.returns', parent_code: 'tax-vat', label_en: 'VAT returns', active: true },
        { code: 'data-privacy', parent_code: null, label_en: 'Data and Privacy', active: true },
        { code: 'legal-advisory', parent_code: null, label_en: 'Legal Support', active: true },
    );
}

/** Ein Anbieter im Entwurf mit eigenem Login — der Normalfall der Bewerbungsstrecke. */
function seedApplicant(over: Record<string, any> = {}) {
    const p = seedProvider({ provider_key: 'neue-kanzlei', name: 'Neue Kanzlei', partner_status: 'inactive', lifecycle_status: 'draft', billing_ready: false, billing_block_reasons: ['no_payment_method'], ...over });
    (db.provider_members ??= []).push({ provider_key: 'neue-kanzlei', user_id: USER_ID, role: 'owner' });
    seedTaxonomy();
    return p;
}

const own = (path: string, init: RequestInit = {}) => api(`/api/v1/provider/neue-kanzlei${path}`, { auth: 'jwt', ...init });
const ADMIN_JWT = () => signJwt({ sub: randomUUID(), app_metadata: { role: 'admin' } });
async function adminApi(path: string, init: RequestInit = {}) {
    const res = await fetch(`${BASE}${path}`, { ...init, headers: { 'content-type': 'application/json', authorization: `Bearer ${ADMIN_JWT()}`, ...(init.headers as any) } });
    return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** Fuellt das Dossier bis kurz vor dem Einreichen: Rechtsform, eine Leistung in DE, Nachweise, Annahmen. */
async function fillDossier(annahmen: string[] = ['provider_agreement', 'privacy_notice', 'billing_authorization']) {
    await own('/application', { method: 'PATCH', body: JSON.stringify({ contact_email: 'k@neue.test', entity_type: 'GmbH', registration_number: 'HRB 4711', registered_address: 'Weg 1, Hamburg', representative_name: 'Anna Beispiel' }) });
    const svc = await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'data-privacy', service_name: 'Datenschutz-Paket' }) });
    await own(`/services/${svc.body.service.id}/coverage`, { method: 'PUT', body: JSON.stringify({ countries: ['DE'] }) });
    for (const type of ['incorporation', 'insurance']) {
        const up = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: type, original_name: `${type}.pdf`, mime_type: 'application/pdf', size_bytes: 1000 }) });
        uploaded.add(up.body.file_ref);
        await own(`/evidence/${up.body.evidence_id}/confirm`, { method: 'POST', body: '{}' });
    }
    await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ evidence_type: 'vat_id', vat_id: 'DE 123456789' }) });
    for (const agreement_type of annahmen) {
        await own('/agreements', { method: 'POST', body: JSON.stringify({ agreement_type, version: '2026-09', language: 'de', accepted_by_name: 'Anna Beispiel', accepted_by_title: 'GF' }) });
    }
    return svc.body.service.id as string;
}

describe('Bewerbungsstrecke: Dossier, Leistungen, Nachweise (Phase 2)', () => {
    it('liefert das Dossier mit Kapitelstatus und ohne Reviewer-Interna', async () => {
        seedApplicant();
        const r = await own('/application');
        expect(r.status).toBe(200);
        expect(r.body.chapters.submit.ready).toBe(false);
        expect(r.body.chapters.legal.complete).toBe(false);
        expect(r.body.checklist.map((c: any) => c.type)).toEqual(['incorporation', 'vat_id', 'insurance', 'representative_identity']);
        expect(JSON.stringify(r.body)).not.toContain('stripe_customer_id');
    });

    it('schreibt Rechtsform getrennt in provider_confidential, nicht in providers', async () => {
        seedApplicant();
        const r = await own('/application', { method: 'PATCH', body: JSON.stringify({ name: 'Neue Kanzlei GmbH', registration_number: 'HRB 1' }) });
        expect(r.status).toBe(200);
        expect(db.providers[0].name).toBe('Neue Kanzlei GmbH');
        expect((db.providers[0] as any).registration_number).toBeUndefined();
        expect(db.provider_confidential[0].registration_number).toBe('HRB 1');
    });

    it('legt eine Leistung als pending_verification an und Laender als pending-Zeilen (2B)', async () => {
        seedApplicant();
        const svc = await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat.returns' }) });
        expect(svc.status).toBe(201);
        expect(svc.body.service.status).toBe('pending_verification');
        expect(svc.body.service.service_name).toBe('VAT returns');
        const cov = await own(`/services/${svc.body.service.id}/coverage`, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT', 'DE'] }) });
        expect(cov.status).toBe(200);
        expect(cov.body.coverage.map((c: any) => `${c.country_code}:${c.status}`)).toEqual(['AT:pending', 'DE:pending']);
        // Die Checkliste verlangt jetzt eine Zulassung je Land.
        const dossier = await own('/application');
        expect(dossier.body.checklist.filter((c: any) => c.type === 'professional_licence').map((c: any) => c.country_code).sort()).toEqual(['AT', 'DE']);
    });

    it('speichert „übernimmt laufende Mandate" je Land, ohne die Freigabe zu berühren', async () => {
        seedApplicant();
        const svc = await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat.returns' }) });
        const path = `/services/${svc.body.service.id}/coverage`;
        await own(path, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT'] }) });
        const set = await own(path, { method: 'PUT', body: JSON.stringify({ countries: [{ country_code: 'DE', takes_over_engagements: true }, 'AT'] }) });
        expect(set.status).toBe(200);
        const of = (b: any) => Object.fromEntries(b.coverage.map((c: any) => [c.country_code, [c.status, c.takes_over_engagements ?? null]]));
        expect(of(set.body)).toEqual({ AT: ['pending', null], DE: ['pending', true] });
        // Ein blosser Laendercode laesst die Angabe stehen.
        const keep = await own(path, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT'] }) });
        expect(of(keep.body).DE).toEqual(['pending', true]);
        const bad = await own(path, { method: 'PUT', body: JSON.stringify({ countries: [{ country_code: 'DE', takes_over_engagements: 'yes' }] }) });
        expect(bad.status).toBe(400);
        expect(bad.body.field).toBe('takes_over_engagements');
    });

    it('weist unbekannte Codes und Dubletten ab', async () => {
        seedApplicant();
        expect((await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'astrologie' }) })).status).toBe(422);
        await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat' }) });
        expect((await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat' }) })).status).toBe(409);
    });

    it('setzt das Kategorie-Kontingent durch: Essential und eine zweite Hauptkategorie → 422', async () => {
        seedApplicant();
        seedPricing();
        seedSubscription('neue-kanzlei', 'essential');
        expect((await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat' }) })).status).toBe(201);
        const zweite = await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'data-privacy' }) });
        expect(zweite.status).toBe(422);
        expect(zweite.body.errorCode).toBe('CATEGORY_ALLOWANCE');
        expect(zweite.body).toMatchObject({ allowance: 1, used: 2, plan: 'essential' });
        // Eine Unterkategorie derselben Hauptkategorie ist frei.
        expect((await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat.returns' }) })).status).toBe(201);
    });

    it('sperrt ohne Abo nicht — der Plan fehlt dann im Gate, nicht beim Eintragen', async () => {
        seedApplicant();
        expect((await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat' }) })).status).toBe(201);
        expect((await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'data-privacy' }) })).status).toBe(201);
    });

    it('stellt eine Upload-URL nur fuer erlaubte Typen und Groessen aus und bestaetigt erst, wenn die Datei da ist', async () => {
        seedApplicant();
        const zip = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'incorporation', original_name: 'a.zip', mime_type: 'application/zip', size_bytes: 10 }) });
        expect(zip.status).toBe(415);
        const gross = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'incorporation', original_name: 'a.pdf', mime_type: 'application/pdf', size_bytes: 21 * 1024 * 1024 }) });
        expect(gross.status).toBe(413);
        expect(db.provider_evidence ?? []).toHaveLength(0);

        const up = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'incorporation', original_name: 'HR Auszug (2026).pdf', mime_type: 'application/pdf', size_bytes: 1000 }) });
        expect(up.status).toBe(201);
        expect(up.body.file_ref).toBe(`neue-kanzlei/${up.body.evidence_id}/HR-Auszug-2026-.pdf`);
        expect(up.body.upload.method).toBe('PUT');
        expect(db.provider_evidence[0].upload_confirmed).toBe(false);

        const zuFrueh = await own(`/evidence/${up.body.evidence_id}/confirm`, { method: 'POST', body: '{}' });
        expect(zuFrueh.status).toBe(409);
        expect(zuFrueh.body.errorCode).toBe('UPLOAD_NOT_FOUND');

        uploaded.add(up.body.file_ref);
        const ok = await own(`/evidence/${up.body.evidence_id}/confirm`, { method: 'POST', body: '{}' });
        expect(ok.status).toBe(200);
        expect(db.provider_evidence[0]).toMatchObject({ upload_confirmed: true, size_bytes: 4321 });
    });

    it('nimmt die Steuer-ID als Angabe und laesst die Pruefung beim Menschen (P01, 05.12.2026)', async () => {
        seedApplicant();
        const r = await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ evidence_type: 'vat_id', vat_id: 'de-123456789' }) });
        expect(r.status).toBe(201);
        // VIES sagt "valid" — das ist ein Hinweis, keine Entscheidung.
        expect(r.body.evidence).toMatchObject({ source: 'registry_check', result: 'received', identifier: 'DE123456789', issuing_country: 'DE', identifier_type: 'vat' });
        expect(db.providers[0]).toMatchObject({ vat_id: 'DE123456789', vat_id_status: 'valid' });
        expect(r.body.vat.checked_by).toBe('vies');
        expect(db.provider_evidence.find((e: any) => e.identifier === 'DE123456789')).toMatchObject({ issuing_authority: 'VIES' });
        expect(db.provider_evidence.find((e: any) => e.identifier === 'DE123456789').reviewer_notes).toContain('VIES valid');
        // Zu kurz fuer eine Kennung, oder ohne erkennbares Land: abgewiesen,
        // nichts gespeichert — statt wie frueher als "abgelehnt" abgelegt.
        expect((await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ vat_id: 'XX1' }) })).status).toBe(400);
        expect((await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ vat_id: '1X-99' }) })).status).toBe(400);
        expect(db.provider_evidence.filter((e: any) => e.evidence_type === 'vat_id')).toHaveLength(1);
        // Eine Nummer ohne Kuerzel bekommt das des Ausstellungslands.
        const mitLand = await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ vat_id: '123456789', id_type: 'vat', issuing_country: 'DE' }) });
        expect(mitLand.body.evidence).toMatchObject({ identifier: 'DE123456789', issuing_country: 'DE', result: 'received' });
    });

    it('nimmt eine Steuernummer ausserhalb der EU mit Land und Art, ohne VIES zu fragen', async () => {
        seedApplicant();
        const ohneLand = await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ vat_id: '1234567890', id_type: 'tax_number' }) });
        expect(ohneLand.status).toBe(400);
        const r = await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ vat_id: '123 456 7890', id_type: 'tax_number', issuing_country: 'tr' }) });
        expect(r.status).toBe(201);
        expect(r.body.evidence).toMatchObject({ result: 'received', identifier: '1234567890', issuing_country: 'TR', identifier_type: 'tax_number', registry_reference: null });
        expect(db.providers[0]).toMatchObject({ vat_id: '1234567890', vat_id_status: 'unsupported' });
        expect((await own('/application')).body.checklist.find((c: any) => c.type === 'vat_id').state).toBe('received');
    });

    it('eine nachgeforderte Steuer-ID erfuellt die Nachfrage und meldet sich beim Pruefteam, ohne die Nummer zu nennen', async () => {
        seedApplicant();
        db.providers[0].lifecycle_status = 'more_info_required';
        const anfrage = randomUUID();
        (db.provider_evidence_requests ??= []).push({ id: anfrage, provider_key: 'neue-kanzlei', evidence_type: 'vat_id', status: 'open', message: 'Bitte Steuer-ID angeben', requested_at: new Date().toISOString() });
        const r = await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ vat_id: '9876543210', id_type: 'tax_number', issuing_country: 'TR', request_id: anfrage }) });
        expect(r.status).toBe(201);
        expect(r.body.fulfilled_requests).toEqual([anfrage]);
        expect(r.body.lifecycle_status).toBe('under_verification');
        const mails = db.event_log.filter((e: any) => e.type === 'email_outbox' && String(e.payload.kind).startsWith('admin_evidence'));
        expect(mails).toHaveLength(1);
        expect(mails[0].payload.to).toBe('provider-review@complihub360.com');
        expect(mails[0].payload.text).toContain('/admin/providers/neue-kanzlei');
        expect(JSON.stringify(mails[0].payload)).not.toContain('9876543210');
        // Ein Beleg dazu ist freiwillig und geht erst nach der Angabe.
        const beleg = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'vat_id', original_name: 'steuer.pdf', mime_type: 'application/pdf', size_bytes: 1000 }) });
        expect(beleg.status).toBe(201);
    });

    it('ein Entwurf meldet sich nicht mit jeder Datei beim Pruefteam; ohne Angabe kein Beleg zur Steuer-ID', async () => {
        seedApplicant();
        const beleg = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'vat_id', original_name: 'steuer.pdf', mime_type: 'application/pdf', size_bytes: 1000 }) });
        expect(beleg.status).toBe(409);
        await own('/evidence/registry', { method: 'POST', body: JSON.stringify({ vat_id: 'DE123456789' }) });
        expect(db.event_log.filter((e: any) => e.type === 'email_outbox' && String(e.payload.kind).startsWith('admin_evidence'))).toHaveLength(0);
    });

    it('haelt Annahmen versioniert und loest die alte Fassung ab, ohne sie zu loeschen', async () => {
        seedApplicant();
        await own('/agreements', { method: 'POST', body: JSON.stringify({ agreement_type: 'provider_agreement', version: 'v1', accepted_by_name: 'A' }) });
        await own('/agreements', { method: 'POST', body: JSON.stringify({ agreement_type: 'provider_agreement', version: 'v2', accepted_by_name: 'A' }) });
        expect(db.provider_agreement_acceptance).toHaveLength(2);
        expect(db.provider_agreement_acceptance.find((a: any) => a.version === 'v1').superseded_at).toBeTruthy();
        expect(db.provider_agreement_acceptance.find((a: any) => a.version === 'v2').superseded_at).toBeUndefined();
        expect((await own('/agreements', { method: 'POST', body: JSON.stringify({ agreement_type: 'nda', version: 'v1', accepted_by_name: 'A' }) })).status).toBe(400);
    });
});

describe('Einreichen (4C): nichts geht raus, was unvollstaendig ist', () => {
    it('nennt die fehlenden Punkte statt nur abzulehnen', async () => {
        seedApplicant();
        const r = await own('/submit', { method: 'POST', body: '{}' });
        expect(r.status).toBe(422);
        expect(r.body.errorCode).toBe('INCOMPLETE');
        expect(r.body.missing).toEqual(expect.arrayContaining(['legal.entity_type', 'services.none', 'evidence.incorporation', 'agreements.provider_agreement']));
        expect(db.providers[0].lifecycle_status).toBe('draft');
    });

    it('setzt submitted, sobald alles da ist — und nur einmal', async () => {
        seedApplicant();
        await fillDossier();
        const r = await own('/submit', { method: 'POST', body: '{}' });
        expect(r.status).toBe(200);
        expect(db.providers[0].lifecycle_status).toBe('submitted');
        expect(db.provider_review_log.some((l: any) => l.subject === 'lifecycle' && l.to_value === 'submitted' && l.actor_kind === 'provider')).toBe(true);
        const nochmal = await own('/submit', { method: 'POST', body: '{}' });
        expect(nochmal.status).toBe(409);
    });

    it('nimmt den Antrag ohne Abrechnungsermaechtigung an (4C)', async () => {
        // Gegenprobe an der echten Strecke: nur die beiden Annahmen der ersten
        // Stufe sind erteilt. Vor der Trennung war das ein 422.
        seedApplicant();
        await fillDossier(['provider_agreement', 'privacy_notice']);
        const r = await own('/submit', { method: 'POST', body: '{}' });
        expect(r.status).toBe(200);
        expect(db.providers[0].lifecycle_status).toBe('submitted');
    });

    it('das Kapitel Annahmen zaehlt nur die Einreich-Stufe', async () => {
        seedApplicant();
        await fillDossier(['provider_agreement', 'privacy_notice']);
        const r = await own('/application');
        expect(r.body.chapters.agreements.complete).toBe(true);
        expect(r.body.chapters.submit.ready).toBe(true);
    });
});

describe('Review-Arbeitsplatz (6A/7A/8A): nur Admin, Zell-Aktionen, Gate', () => {
    it('ist fuer normale Logins und Gaeste zu — auch /admin/stats', async () => {
        seedApplicant();
        expect((await api('/api/v1/admin/review/queue', { auth: 'jwt' })).status).toBe(403);
        expect((await api('/api/v1/admin/review/neue-kanzlei', { auth: 'jwt' })).status).toBe(403);
        expect((await api('/api/v1/admin/stats', { auth: 'jwt' })).status).toBe(403);
        expect((await api('/api/v1/admin/review/queue', { auth: 'none' })).status).toBe(401);
    });

    it('/admin/cockpit liest Buchungen, Tarife und Bewertungen, nicht engagement_requests', async () => {
        // 22.10.2026: vorher engagement_requests (tot) und 12 $ je Assistant-Abo.
        const iso = (dh: number) => new Date(Date.now() + dh * 3_600_000).toISOString();
        db.engagement_requests = [{ id: 'alt', status: 'replied', created_at: iso(0) }];
        db.scheduling = [{ id: 'b1', provider_key: 'studio', status: 'confirmed', slot_start: iso(5), created_at: iso(0), message: 'geheime Nachricht' }];
        db.reviews = [{ from_role: 'user', rating: 4, body: 'Freitext' }];
        db.event_log = [
            { type: 'lead.revealed', timestamp: iso(0), payload: { userId: 'u-geheim', providerKey: 'studio' } },
            { type: 'appointment_reminder_shadow', timestamp: iso(0), payload: {} },
        ];
        const r = await adminApi('/api/v1/admin/cockpit');
        expect(r.status).toBe(200);
        expect(r.body.cockpit.product).toMatchObject({ bookingsToday: 1, bookingsTotal: 1 });
        expect(r.body.cockpit.voice.reviews).toMatchObject({ count: 1, avgRating: 4 });
        expect(r.body.cockpit.events.map((e: any) => e.type)).toEqual(['lead.revealed']);
        expect(JSON.stringify(r.body)).not.toMatch(/u-geheim|geheime Nachricht|Freitext/);
        expect(r.body.cockpit).not.toHaveProperty('productEngagement');
        expect((await api('/api/v1/admin/cockpit', { auth: 'jwt' })).status).toBe(403);
    });

    it('/admin/stats liest Buchungen und Audit-Log, nicht die toten Tabellen', async () => {
        // 20.10.2026: vorher engagement_requests + documents — beide leer im Betrieb.
        const now = Date.now();
        const iso = (dh: number) => new Date(now + dh * 3_600_000).toISOString();
        db.engagement_requests = [{ id: 'alt', status: 'replied', created_at: iso(0) }];
        db.documents = [{ classification: 'x', consent_ai: true, created_at: iso(0) }];
        db.scheduling = [{ id: 'b1', provider_key: 'studio', status: 'confirmed', slot_start: iso(5), created_at: iso(0), acknowledgement_version: 'v2', shared_released_at: iso(0) }];
        db.event_log = [
            { type: 'assistant_chat', timestamp: iso(-1), payload: { redacted: true } },
            { type: 'lead.revealed', timestamp: iso(0), payload: { bookingId: 'b1', userId: 'u-geheim', providerKey: 'studio' } },
            // Shadow-Marker zaehlen nirgends mit und verdraengen nichts.
            { type: 'appointment_reminder_shadow', timestamp: iso(0), payload: { bookingId: 'b1' } },
            { type: 'sla_breach_shadow', timestamp: iso(0), payload: {} },
            // ausserhalb des Fensters
            { type: 'calendar_event_failed', timestamp: iso(-24 * 10), payload: {} },
        ];
        const r = await adminApi('/api/v1/admin/stats');
        expect(r.status).toBe(200);
        expect(r.body.bookings).toMatchObject({ today: 1, total: 1, upcoming7: 1, disclosureAuditedRate: 1 });
        expect(r.body.privacy).toMatchObject({ aiRequests7: 1, aiRedacted7: 1, reveals7: 1, customerUploads: null });
        expect(r.body.security).toMatchObject({ errorEvents7: 0 });
        expect(r.body.watchlist).toEqual([expect.objectContaining({ id: 'b1', flag: 'soon' })]);
        expect(r.body.events.map((e: any) => e.type)).not.toContain('appointment_reminder_shadow');
        expect(JSON.stringify(r.body.events)).not.toContain('u-geheim');
        expect(r.body).not.toHaveProperty('stats');
    });

    it('zeigt eingereichte Bewerbungen in der Queue mit Risiko', async () => {
        seedApplicant();
        await fillDossier();
        await own('/submit', { method: 'POST', body: '{}' });
        const q = await adminApi('/api/v1/admin/review/queue');
        expect(q.status).toBe(200);
        expect(q.body.rows).toEqual([expect.objectContaining({ kind: 'application', provider_key: 'neue-kanzlei', risk: 'medium', lifecycle_status: 'submitted' })]);
    });

    // Befund P01 (Nachtrag 17.12.2026): ein erneut eingereichter Nachweis
    // stand nur in der Mail an das Pruefpostfach, nicht in der Queue.
    it('zeigt einen erneut eingereichten Nachweis als eigene Zeile, bis darueber entschieden ist', async () => {
        seedApplicant();
        await fillDossier();
        await own('/submit', { method: 'POST', body: '{}' });
        const up = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'insurance', original_name: 'insurance-neu.pdf', mime_type: 'application/pdf', size_bytes: 1000 }) });
        uploaded.add(up.body.file_ref);
        await own(`/evidence/${up.body.evidence_id}/confirm`, { method: 'POST', body: '{}' });
        const q = await adminApi('/api/v1/admin/review/queue');
        const ev = q.body.rows.filter((r: any) => r.kind === 'evidence_submitted');
        expect(ev.find((r: any) => r.ref_id === up.body.evidence_id)).toMatchObject({ detail: 'insurance · resubmitted' });
        expect(ev.every((r: any) => r.provider_key === 'neue-kanzlei' && r.risk === 'medium' && r.due_at === null)).toBe(true);
        expect(q.body.rows.filter((r: any) => r.kind === 'application')).toHaveLength(1);
        // Das einzelne Gruendungsdokument der Bewerbung steht nicht als eigene Zeile da.
        expect(ev.some((r: any) => String(r.detail).startsWith('incorporation'))).toBe(false);
    });

    it('liefert dem Reviewer das Dossier mit signierter Download-URL je bestaetigtem Nachweis', async () => {
        seedApplicant();
        await fillDossier();
        const d = await adminApi('/api/v1/admin/review/neue-kanzlei');
        expect(d.status).toBe(200);
        const docs = d.body.evidence.filter((e: any) => e.source === 'document');
        expect(docs).toHaveLength(2);
        expect(docs.every((e: any) => e.download_url?.startsWith('https://storage.test/signed/'))).toBe(true);
        expect(d.body.evidence.find((e: any) => e.source === 'registry_check').download_url).toBeNull();
        expect(d.body.gate.ok).toBe(false);
        expect(d.body.confidential.registration_number).toBe('HRB 4711');
    });

    it('Zell-Aktion approve hebt den Service-Status; request_info legt eine Nachfrage an und setzt more_info_required', async () => {
        seedApplicant();
        const serviceId = await fillDossier();
        await own(`/services/${serviceId}/coverage`, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT'] }) });
        await own('/submit', { method: 'POST', body: '{}' });
        const cells = db.provider_service_coverage.filter((c: any) => c.service_id === serviceId);
        const de = cells.find((c: any) => c.country_code === 'DE');
        const at = cells.find((c: any) => c.country_code === 'AT');

        const ohneGrund = await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${at.id}`, { method: 'POST', body: JSON.stringify({ action: 'reject' }) });
        expect(ohneGrund.status).toBe(400);

        const ok = await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${de.id}`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
        expect(ok.status).toBe(200);
        expect(ok.body.service_status).toBe('limited');            // AT ist noch offen
        expect(db.provider_services.find((s: any) => s.id === serviceId).status).toBe('limited');

        const frage = await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${at.id}`, { method: 'POST', body: JSON.stringify({ action: 'request_info', evidence_type: 'professional_licence', reason: 'Bitte die Zulassung fuer Oesterreich nachreichen.' }) });
        expect(frage.status).toBe(201);
        expect(db.provider_evidence_requests).toEqual([expect.objectContaining({ evidence_type: 'professional_licence', country_code: 'AT', status: 'open' })]);
        expect(db.providers[0].lifecycle_status).toBe('more_info_required');
        // Der Anbieter erfaehrt es: Benachrichtigung an den Dashboard-Login, Mail im Outbox-Log.
        expect(db.notifications.some((n: any) => n.user_id === USER_ID && n.type === 'verification_info_requested' && n.subject === 'provider')).toBe(true);
        expect(db.event_log.some((e: any) => e.type === 'email_outbox' && e.payload?.kind === 'verification_info_requested')).toBe(true);
        // Der Anbieter sieht die Nachfrage im Verification Center.
        const v = await own('/verification');
        expect(v.body.open_requests).toHaveLength(1);
        expect(v.body.matrix[0].cells.map((c: any) => `${c.country_code}:${c.status}`).sort()).toEqual(['AT:pending', 'DE:approved']);
        expect(JSON.stringify(v.body.history)).not.toContain('actor_id');
    });

    it('der bestaetigte Upload erfuellt die Nachfrage und holt das Konto zurueck in die Pruefung', async () => {
        seedApplicant();
        const serviceId = await fillDossier();
        await own('/submit', { method: 'POST', body: '{}' });
        await adminApi('/api/v1/admin/review/neue-kanzlei/request', { method: 'POST', body: JSON.stringify({ evidence_type: 'insurance', message: 'Die Police ist nicht mehr gueltig — bitte die aktuelle.' }) });
        expect(db.providers[0].lifecycle_status).toBe('more_info_required');
        const up = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'insurance', original_name: 'police-2027.pdf', mime_type: 'application/pdf', size_bytes: 500 }) });
        uploaded.add(up.body.file_ref);
        const c = await own(`/evidence/${up.body.evidence_id}/confirm`, { method: 'POST', body: '{}' });
        expect(c.status).toBe(200);
        expect(c.body.fulfilled_requests).toHaveLength(1);
        expect(db.provider_evidence_requests[0]).toMatchObject({ status: 'fulfilled', fulfilled_evidence_id: up.body.evidence_id });
        expect(db.providers[0].lifecycle_status).toBe('under_verification');
        void serviceId;
    });

    // P01-Befund 02.12.2026: sechs Nachfragen, kein Upload an der Nachfrage, und
    // ein Upload ohne Laenderangabe haette alle auf einmal erfuellt.
    it('ein Upload an der Nachfrage beantwortet genau diese — die uebrigen bleiben offen, der Nachweis wartet auf Pruefung', async () => {
        seedApplicant();
        const serviceId = await fillDossier();
        await own(`/services/${serviceId}/coverage`, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT'] }) });
        await own('/submit', { method: 'POST', body: '{}' });
        const cells = db.provider_service_coverage.filter((c: any) => c.service_id === serviceId);
        for (const land of ['DE', 'AT']) {
            const cell = cells.find((c: any) => c.country_code === land);
            const r = await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${cell.id}`, { method: 'POST', body: JSON.stringify({ action: 'request_info', evidence_type: 'professional_licence', reason: `Bitte die Zulassung fuer ${land} nachreichen.` }) });
            expect(r.status).toBe(201);
        }
        // Der Anbieter sieht beide Nachfragen mit Land, Leistung und Hinweis.
        const vor = await own('/verification');
        expect(vor.body.open_requests.map((r: any) => [r.country_code, r.service_name, r.message])).toEqual([
            ['DE', expect.any(String), 'Bitte die Zulassung fuer DE nachreichen.'],
            ['AT', expect.any(String), 'Bitte die Zulassung fuer AT nachreichen.'],
        ]);
        expect(vor.body.answered_requests).toEqual([]);
        const at = vor.body.open_requests.find((r: any) => r.country_code === 'AT');

        // Die Mail nennt Land, Leistung und Nachweis und traegt einen Link zur Nachfrage.
        const mails = db.event_log.filter((e: any) => e.type === 'email_outbox' && e.payload?.kind === 'verification_info_requested').map((e: any) => e.payload.text as string);
        expect(mails).toHaveLength(2);
        // Die Sprache folgt dem Anbieter (hier Deutsch).
        const mailAt = mails.find((m: string) => m.includes('Land: AT'))!;
        expect(mailAt).toContain('Nachweis: Berufszulassung');
        expect(mailAt).toMatch(/Leistung: \S+/);
        expect(mailAt).toContain('Bitte die Zulassung fuer AT nachreichen.');
        expect(mailAt).toMatch(new RegExp(`https://[^\\s]+/de/provider-dashboard/verification#request-${at.id}`));
        expect(mailAt).not.toContain('→');
        expect(mailAt.startsWith('Guten Tag')).toBe(true);

        // Ein Upload ohne Laenderangabe erfuellt keine Nachfrage mit Land.
        const lose = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'professional_licence', original_name: 'irgendwas.pdf', mime_type: 'application/pdf', size_bytes: 500 }) });
        uploaded.add(lose.body.file_ref);
        const c0 = await own(`/evidence/${lose.body.evidence_id}/confirm`, { method: 'POST', body: '{}' });
        expect(c0.body.fulfilled_requests).toEqual([]);

        // Upload an der Nachfrage fuer AT.
        const up = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'professional_licence', original_name: 'zulassung-at.pdf', mime_type: 'application/pdf', size_bytes: 500, supports_countries: ['AT'] }) });
        uploaded.add(up.body.file_ref);
        const c = await own(`/evidence/${up.body.evidence_id}/confirm`, { method: 'POST', body: JSON.stringify({ request_id: at.id }) });
        expect(c.status).toBe(200);
        expect(c.body.fulfilled_requests).toEqual([at.id]);
        // DE bleibt offen, das Konto bleibt bei "Nachweis angefordert".
        expect(db.provider_evidence_requests.map((r: any) => `${r.country_code}:${r.status}`).sort()).toEqual(['AT:fulfilled', 'DE:open']);
        expect(db.providers[0].lifecycle_status).toBe('more_info_required');

        // Beide Seiten sehen den Nachweis bei seiner Nachfrage; er ist nicht akzeptiert.
        const nach = await own('/verification');
        expect(nach.body.open_requests.map((r: any) => r.country_code)).toEqual(['DE']);
        expect(nach.body.answered_requests).toEqual([expect.objectContaining({ country_code: 'AT', evidence: expect.objectContaining({ id: up.body.evidence_id, original_name: 'zulassung-at.pdf', result: 'received' }) })]);
        const admin = await adminApi('/api/v1/admin/review/neue-kanzlei');
        expect(admin.body.answered_requests).toEqual([expect.objectContaining({ country_code: 'AT', service_name: expect.any(String), evidence: expect.objectContaining({ original_name: 'zulassung-at.pdf', result: 'received' }) })]);
        expect(admin.body.open_requests.map((r: any) => r.country_code)).toEqual(['DE']);

        // Eine fremde oder unpassende Nachfrage-ID erfuellt nichts.
        const up2 = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'professional_licence', original_name: 'zulassung-de.pdf', mime_type: 'application/pdf', size_bytes: 500, supports_countries: ['DE'] }) });
        uploaded.add(up2.body.file_ref);
        const fremd = await own(`/evidence/${up2.body.evidence_id}/confirm`, { method: 'POST', body: JSON.stringify({ request_id: '00000000-0000-4000-8000-000000000000' }) });
        expect(fremd.body.fulfilled_requests).toEqual([]);
        expect(db.provider_evidence_requests.find((r: any) => r.country_code === 'DE').status).toBe('open');
    });

    it('Gate: active, wenn Nachweise geprueft, eine Zelle frei und die Annahmen da sind — Billing sperrt nicht (TKT-PROV-05)', async () => {
        seedApplicant();
        const serviceId = await fillDossier();
        await own('/submit', { method: 'POST', body: '{}' });
        await adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to: 'under_verification' }) });

        const zu = await adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to: 'active' }) });
        expect(zu.status).toBe(422);
        expect(zu.body.errorCode).toBe('GATE_NOT_MET');
        expect(zu.body.gate.missing).toEqual(expect.arrayContaining(['evidence.incorporation', 'evidence.insurance', 'evidence.representative_identity', 'coverage.none_approved']));
        // Billing taucht hier nicht auf — §21.1 sperrt die gebuehrenpflichtige
        // Buchung, nicht die Aktivierung (TKT-PROV-05). Auch nicht, solange
        // noch etwas anderes fehlt.
        expect(zu.body.gate.missing.filter((m: string) => m.startsWith('billing.'))).toEqual([]);
        expect(db.providers[0].lifecycle_status).toBe('under_verification');

        // Reviewer prueft die Dokumente und gibt die Zelle frei. Billing bleibt
        // absichtlich unbereit — es darf das Aktivieren nicht sperren (§21.1).
        for (const e of db.provider_evidence.filter((x: any) => x.source === 'document' || x.evidence_type === 'vat_id')) {
            const r = await adminApi(`/api/v1/admin/review/neue-kanzlei/evidence/${e.id}`, { method: 'POST', body: JSON.stringify({ result: 'reviewed', notes: 'passt' }) });
            expect(r.status).toBe(200);
        }
        const vertretung = await own('/evidence/upload-url', { method: 'POST', body: JSON.stringify({ evidence_type: 'representative_identity', original_name: 'vollmacht.pdf', mime_type: 'application/pdf', size_bytes: 500 }) });
        uploaded.add(vertretung.body.file_ref);
        await own(`/evidence/${vertretung.body.evidence_id}/confirm`, { method: 'POST', body: '{}' });
        await adminApi(`/api/v1/admin/review/neue-kanzlei/evidence/${vertretung.body.evidence_id}`, { method: 'POST', body: JSON.stringify({ result: 'reviewed' }) });
        const cell = db.provider_service_coverage.find((c: any) => c.service_id === serviceId);
        await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${cell.id}`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });

        // Der Anbieter steht auf billing_ready=false. Vorher stand genau das in
        // `missing`, und weil niemand das Flag setzte, ging das Gate fuer keinen
        // Anbieter je auf. Jetzt wird es GEMELDET.
        // Die Gruende sind seit 28.11.2026 die gerechneten, nicht mehr der
        // Platzhalter aus dem Fixture: Die Zustimmung zur Abrechnung in
        // fillDossier stoesst den Abgleich an, und dem Bewerber fehlen Karte,
        // Rechnungsangaben und Tarif.
        const offen = await adminApi('/api/v1/admin/review/neue-kanzlei/gate');
        expect(offen.body.gate.missing).toEqual([]);
        expect(offen.body.gate.ok).toBe(true);
        expect(offen.body.gate.billing).toEqual({ ready: false, blocks_chargeable_booking: ['not_ready', 'no_payment_method', 'incomplete_billing_info', 'inactive_subscription'] });

        // Aktivieren OHNE billing_ready anzufassen.
        const auf = await adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to: 'active' }) });
        expect(auf.status).toBe(200);
        expect(db.providers[0]).toMatchObject({ lifecycle_status: 'active', partner_status: 'active' });
        expect(db.notifications.some((n: any) => n.type === 'verification_activated')).toBe(true);
        expect(db.event_log.some((e: any) => e.type === 'email_outbox' && e.payload?.kind === 'verification_activated')).toBe(true);
    });

    it('Gate: active verlangt alle Zellen frei — sonst nur limited', async () => {
        seedApplicant();
        const serviceId = await fillDossier();
        await own(`/services/${serviceId}/coverage`, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT'] }) });
        await own('/submit', { method: 'POST', body: '{}' });
        await adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to: 'under_verification' }) });
        for (const e of db.provider_evidence.filter((x: any) => x.source === 'document' || x.evidence_type === 'vat_id')) {
            await adminApi(`/api/v1/admin/review/neue-kanzlei/evidence/${e.id}`, { method: 'POST', body: JSON.stringify({ result: 'reviewed' }) });
        }
        db.provider_evidence.push({ id: randomUUID(), provider_key: 'neue-kanzlei', evidence_type: 'representative_identity', source: 'registry_check', result: 'independently_verified', upload_confirmed: true });
        const de = db.provider_service_coverage.find((c: any) => c.service_id === serviceId && c.country_code === 'DE');
        await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${de.id}`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
        Object.assign(db.providers[0], { billing_ready: true, billing_block_reasons: [] });

        const active = await adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to: 'active' }) });
        expect(active.status).toBe(422);
        expect(active.body.errorCode).toBe('GATE_TARGET_LIMITED');
        const limited = await adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to: 'limited' }) });
        expect(limited.status).toBe(200);
        expect(db.providers[0].lifecycle_status).toBe('limited');
    });

    it('Zell-Freigabe in Steuer/Recht nur mit gepruefter Zulassung fuer das Land — sonst 422, nichts geaendert', async () => {
        seedApplicant();
        await fillDossier();
        const svc = await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat.returns' }) });
        await own(`/services/${svc.body.service.id}/coverage`, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT'] }) });
        const de = db.provider_service_coverage.find((c: any) => c.service_id === svc.body.service.id && c.country_code === 'DE');
        const vorher = { ...de };
        const logVorher = (db.provider_review_log ?? []).length;

        for (const action of ['approve', 'limit']) {
            const r = await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${de.id}`, { method: 'POST', body: JSON.stringify({ action, reason: 'nur Umsatzsteuer' }) });
            expect(r.status).toBe(422);
            expect(r.body).toMatchObject({
                errorCode: 'LICENCE_REQUIRED',
                message: 'A tax or legal service needs a reviewed license for this country before the cell can be approved.',
                area: 'tax-vat', country: 'DE',
            });
            expect(typeof r.body.correlationId).toBe('string');
        }
        expect(db.provider_service_coverage.find((c: any) => c.id === de.id)).toEqual(vorher);
        expect((db.provider_review_log ?? []).length).toBe(logVorher);

        // Hochgeladen reicht nicht, und eine AT-Zulassung deckt DE nicht.
        db.provider_evidence.push(
            { id: randomUUID(), provider_key: 'neue-kanzlei', evidence_type: 'professional_licence', source: 'document', result: 'received', upload_confirmed: true, supports_service_codes: ['tax-vat'], supports_countries: ['DE'] },
            { id: randomUUID(), provider_key: 'neue-kanzlei', evidence_type: 'professional_licence', source: 'document', result: 'reviewed', upload_confirmed: true, supports_service_codes: ['tax-vat'], supports_countries: ['AT'], expires_at: '2099-01-01' },
        );
        expect((await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${de.id}`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) })).status).toBe(422);

        // Ablehnen, Pausieren, Wiedereroeffnen bleiben ohne Zulassung moeglich.
        const at = db.provider_service_coverage.find((c: any) => c.service_id === svc.body.service.id && c.country_code === 'AT');
        expect((await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${at.id}`, { method: 'POST', body: JSON.stringify({ action: 'reject', reason: 'Keine Zulassung' }) })).status).toBe(200);
    });

    it('mit gepruefter Zulassung: 200, und die Zelle laeuft mit der Zulassung ab', async () => {
        seedApplicant();
        await fillDossier();
        const svc = await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat.returns' }) });
        await own(`/services/${svc.body.service.id}/coverage`, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT'] }) });
        const lizenz = randomUUID();
        db.provider_evidence.push({ id: lizenz, provider_key: 'neue-kanzlei', evidence_type: 'professional_licence', source: 'document', result: 'reviewed', upload_confirmed: true, supports_service_codes: ['tax-vat'], supports_countries: ['DE', 'AT'], expires_at: '2099-03-31' });
        const de = db.provider_service_coverage.find((c: any) => c.service_id === svc.body.service.id && c.country_code === 'DE');
        const at = db.provider_service_coverage.find((c: any) => c.service_id === svc.body.service.id && c.country_code === 'AT');

        const ok = await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${de.id}`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
        expect(ok.status).toBe(200);
        expect(db.provider_service_coverage.find((c: any) => c.id === de.id)).toMatchObject({ status: 'approved', expires_at: '2099-03-31' });
        expect(db.provider_review_log.some((l: any) => l.subject === 'evidence' && l.subject_id === lizenz && l.action === 'licence_for_cell' && l.to_value === `${de.id}:DE`)).toBe(true);

        // Ein frueheres Datum des Reviewers gewinnt, ein spaeteres nicht.
        await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${at.id}`, { method: 'POST', body: JSON.stringify({ action: 'limit', reason: 'nur Erklaerungen', expires_at: '2100-01-01' }) });
        expect(db.provider_service_coverage.find((c: any) => c.id === at.id)).toMatchObject({ status: 'limited', expires_at: '2099-03-31' });
        await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${at.id}`, { method: 'POST', body: JSON.stringify({ action: 'approve', expires_at: '2098-12-31' }) });
        expect(db.provider_service_coverage.find((c: any) => c.id === at.id)).toMatchObject({ status: 'approved', expires_at: '2098-12-31' });
    });

    it('Datenschutz braucht keine Zulassung; das Dossier sagt je Leistung und Zelle, was gilt', async () => {
        seedApplicant();
        const privacyId = await fillDossier();
        const svc = await own('/services', { method: 'POST', body: JSON.stringify({ service_code: 'tax-vat.returns' }) });
        await own(`/services/${svc.body.service.id}/coverage`, { method: 'PUT', body: JSON.stringify({ countries: ['DE', 'AT'] }) });
        db.provider_evidence.push({ id: randomUUID(), provider_key: 'neue-kanzlei', evidence_type: 'professional_licence', source: 'document', result: 'independently_verified', upload_confirmed: true, supports_service_codes: ['tax-vat'], supports_countries: ['DE'], expires_at: '2099-03-31' });
        db.provider_evidence.push({ id: randomUUID(), provider_key: 'neue-kanzlei', evidence_type: 'professional_licence', source: 'document', result: 'expired', upload_confirmed: true, supports_service_codes: ['tax-vat'], supports_countries: ['AT'], expires_at: '2026-01-31' });

        const privacy = db.provider_service_coverage.find((c: any) => c.service_id === privacyId);
        const frei = await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${privacy.id}`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
        expect(frei.status).toBe(200);
        expect(db.provider_service_coverage.find((c: any) => c.id === privacy.id).status).toBe('approved');

        const d = await adminApi('/api/v1/admin/review/neue-kanzlei');
        expect(d.status).toBe(200);
        const datenschutz = d.body.matrix.find((m: any) => m.service_id === privacyId);
        expect(datenschutz.regulated).toBe(false);
        expect(datenschutz.cells[0].licence).toEqual({ required: false, state: 'not_required', expires_at: null, evidence_ids: [] });
        const steuer = d.body.matrix.find((m: any) => m.service_id === svc.body.service.id);
        expect(steuer.regulated).toBe(true);
        const byLand = Object.fromEntries(steuer.cells.map((c: any) => [c.country_code, c.licence]));
        expect(byLand).toEqual({
            // `evidence_ids`: das Dokument hinter dem Stand — die Zelle fuehrt dorthin.
            DE: { required: true, state: 'reviewed', expires_at: '2099-03-31', evidence_ids: [expect.any(String)] },
            AT: { required: true, state: 'expired', expires_at: '2026-01-31', evidence_ids: [expect.any(String)] },
        });
    });

    it('verbietet Statuswechsel, die kein Reviewer setzt', async () => {
        seedApplicant();
        const r = await adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to: 'submitted' }) });
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('TRANSITION_NOT_ALLOWED');
        const ohneGrund = await adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to: 'terminated' }) });
        expect(ohneGrund.status).toBe(409); // draft → terminated ist nicht erlaubt; ein Reviewer beendet keinen Entwurf
    });
});

describe('Change-Control fuer aktive Partner (§18–20)', () => {
    /** Aktiver Partner mit einer freigegebenen Leistung und Rechtsform. */
    function seedActivePartner() {
        seedApplicant({ lifecycle_status: 'active', partner_status: 'active' });
        const svc = { id: randomUUID(), provider_key: 'neue-kanzlei', service_code: 'tax-vat', service_name: 'USt-Registrierung', status: 'approved', price_min: 1200, price_max: 2400, currency: 'EUR', completion_days_estimate: 15, exclusions: [] as string[] };
        (db.provider_services ??= []).push(svc);
        (db.provider_confidential ??= []).push({ provider_key: 'neue-kanzlei', entity_type: 'GmbH', representative_name: 'Anna Beispiel' });
        return svc;
    }
    const changes = () => (db.provider_change_requests ?? []) as any[];

    it('haelt eine Preiserhoehung zurueck — Nutzer sehen weiter den alten Preis', async () => {
        const svc = seedActivePartner();
        const r = await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_min: 1000, price_max: 2600 }) });
        expect(r.status).toBe(200);
        expect(r.body.updated).toEqual(['price_min']);
        expect(r.body.held).toEqual(['price_max']);
        expect(svc).toMatchObject({ price_min: 1000, price_max: 2400 });
        expect(changes().map((c) => `${c.effect}:${c.field_path}:${c.status}`).sort()).toEqual(['applied:price_min:submitted', 'held:price_max:submitted']);
        expect(changes().find((c) => c.effect === 'held')).toMatchObject({ service_id: svc.id, deadline_class: 'before_effective_date', old_value: { price_max: 2400 }, new_value: { price_max: 2600 } });
    });

    it('fuehrt einen offenen Vorgang fort statt einen zweiten anzulegen — ein Speichern mit Live-Werten zieht nichts zurueck', async () => {
        const svc = seedActivePartner();
        await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600 }) });
        await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2800, exclusions: ['Buchhaltung'] }) });
        const held = changes().filter((c) => c.effect === 'held');
        expect(held).toHaveLength(1);
        expect(held[0]).toMatchObject({ old_value: { price_max: 2400, exclusions: [] }, new_value: { price_max: 2800, exclusions: ['Buchhaltung'] } });
        // Die Oberflaeche schickt das ganze Kapitel, auch mit Live-Werten.
        const ganzes = await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_min: 1200, price_max: 2400, exclusions: [], description: 'Neu' }) });
        expect(ganzes.body.held.sort()).toEqual(['exclusions', 'price_max']);
        expect(held[0].status).toBe('submitted');
        expect(held[0].new_value).toEqual({ price_max: 2800, exclusions: ['Buchhaltung'] });
    });

    it('uebernimmt einen neuen Firmennamen und die Vertretung sofort, mit Pruefvorgang', async () => {
        seedActivePartner();
        const r = await own('/application', { method: 'PATCH', body: JSON.stringify({ name: 'Neue Kanzlei Partner GmbH', representative_name: 'Ben Beispiel', languages: ['de'] }) });
        expect(r.status).toBe(200);
        expect(r.body.held).toEqual([]);
        expect(db.providers[0].name).toBe('Neue Kanzlei Partner GmbH');
        expect(db.provider_confidential[0].representative_name).toBe('Ben Beispiel');
        expect(changes()).toEqual([expect.objectContaining({ effect: 'applied', field_path: 'name,representative_name', change_type: 'legal_name,responsible_professional', applied_at: expect.any(String) })]);
    });

    it('„Aktiv seit": neues Jahr gilt sofort, mit Pruefvorgang; geleert heisst nicht mehr anzeigen (Punkt 3)', async () => {
        seedActivePartner();
        db.providers[0].active_since = 2013;
        const r = await own('/application', { method: 'PATCH', body: JSON.stringify({ active_since: 2010 }) });
        expect(r.status).toBe(200);
        expect(db.providers[0].active_since).toBe(2010);
        expect(changes()).toEqual([expect.objectContaining({ effect: 'applied', field_path: 'active_since', change_type: 'track_record' })]);
        const leer = await own('/application', { method: 'PATCH', body: JSON.stringify({ active_since: null }) });
        expect(leer.status).toBe(200);
        expect(db.providers[0].active_since).toBeNull();
    });

    it('„Aktiv seit": kein Jahr von 1900 bis heute → 400 am Feld, der alte Wert bleibt (Punkt 3)', async () => {
        seedActivePartner();
        db.providers[0].active_since = 2013;
        for (const bad of [15, 1899, new Date().getUTCFullYear() + 1, '2013', 2013.5, true]) {
            const r = await own('/application', { method: 'PATCH', body: JSON.stringify({ name: 'Neue Kanzlei GmbH', active_since: bad }) });
            expect(r.status, String(bad)).toBe(400);
            expect(r.body).toMatchObject({ errorCode: 'VALIDATION_ERROR', field: 'active_since' });
        }
        expect(db.providers[0].active_since).toBe(2013);
        expect(changes()).toHaveLength(0);
    });

    it('legt vor der Aktivierung keinen Vorgang an', async () => {
        seedApplicant();
        await own('/application', { method: 'PATCH', body: JSON.stringify({ name: 'X GmbH', registration_number: 'HRB 1' }) });
        expect(changes()).toHaveLength(0);
    });

    it('Pruefteam gibt frei: der wartende Wert geht live — ein ueberholter Vorgang wird nicht uebernommen', async () => {
        const svc = seedActivePartner();
        await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600 }) });
        const id = changes()[0].id;
        const detail = await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`);
        expect(detail.status).toBe(200);
        expect(detail.body).toMatchObject({ live: { price_max: 2400 }, stale: false, service: { id: svc.id } });

        // Inzwischen hat jemand den Live-Wert geaendert (z. B. eine Senkung).
        svc.price_max = 2300;
        const ueberholt = await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', body: JSON.stringify({ decision: 'approve' }) });
        expect(ueberholt.status).toBe(409);
        expect(ueberholt.body.errorCode).toBe('STALE_CHANGE');
        expect(svc.price_max).toBe(2300);

        svc.price_max = 2400;
        const ok = await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', body: JSON.stringify({ decision: 'approve' }) });
        expect(ok.status).toBe(200);
        expect(svc.price_max).toBe(2600);
        expect(changes()[0]).toMatchObject({ status: 'applied', applied_at: expect.any(String) });
        const nochmal = await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', body: JSON.stringify({ decision: 'approve' }) });
        expect(nochmal.status).toBe(409);
    });

    it('Ablehnen braucht eine Begruendung, die der Partner liest', async () => {
        const svc = seedActivePartner();
        await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600 }) });
        const id = changes()[0].id;
        expect((await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', body: JSON.stringify({ decision: 'reject' }) })).status).toBe(400);
        expect((await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', body: JSON.stringify({ decision: 'reject', note: 'Bitte die neue Preisbasis erläutern.' }) })).status).toBe(200);
        expect(svc.price_max).toBe(2400);
        const liste = await own('/changes');
        expect(liste.body.changes[0]).toMatchObject({ status: 'rejected', reviewer_note: 'Bitte die neue Preisbasis erläutern.' });
        expect(liste.body.changes[0].reviewer_id).toBeUndefined();
    });

    it('ein uebernommener Wert laesst sich nicht ablehnen, nur nachpruefen', async () => {
        seedActivePartner();
        await own('/application', { method: 'PATCH', body: JSON.stringify({ name: 'Neu GmbH' }) });
        const id = changes()[0].id;
        expect((await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', body: JSON.stringify({ decision: 'reject', note: 'x' }) })).status).toBe(400);
        const nach = await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', body: JSON.stringify({ decision: 'require_reverification', note: 'Bitte neuen Registerauszug hochladen.' }) });
        expect(nach.status).toBe(200);
        expect(changes()[0]).toMatchObject({ status: 'under_review', requires_reverification: true });
    });

    it('der Partner zieht nur zurueck, was noch wartet', async () => {
        const svc = seedActivePartner();
        await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_min: 1000, price_max: 2600 }) });
        const held = changes().find((c) => c.effect === 'held');
        const applied = changes().find((c) => c.effect === 'applied');
        expect((await own(`/changes/${applied.id}`, { method: 'DELETE' })).status).toBe(409);
        expect((await own(`/changes/${held.id}`, { method: 'DELETE' })).status).toBe(200);
        expect(held.status).toBe('withdrawn');
    });

    it('ein wesentliches Ereignis pausiert nur die gewaehlten Leistungen; das Pruefteam setzt sie zurueck', async () => {
        const svc = seedActivePartner();
        const zweite = { id: randomUUID(), provider_key: 'neue-kanzlei', service_code: 'data-privacy', service_name: 'DSGVO', status: 'limited' };
        db.provider_services.push(zweite);
        const morgen = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
        const zukunft = await own('/material-event', { method: 'POST', body: JSON.stringify({ event_type: 'insurance_lost', occurred_on: morgen, service_ids: 'all' }) });
        expect(zukunft.status).toBe(400);
        // Punkt 2: das Feld steht im Fehler, der Client vergleicht keinen Text
        expect(zukunft.body).toMatchObject({ errorCode: 'VALIDATION_ERROR', field: 'occurred_on' });
        expect((await own('/material-event', { method: 'POST', body: JSON.stringify({ event_type: 'insurance_lost', occurred_on: '2026-09-30' }) })).status).toBe(400);

        const r = await own('/material-event', { method: 'POST', body: JSON.stringify({ event_type: 'insurance_lost', occurred_on: '2026-09-30', service_ids: [svc.id] }) });
        expect(r.status).toBe(201);
        expect(r.body.paused_service_ids).toEqual([svc.id]);
        expect(svc.status).toBe('paused');
        expect(zweite.status).toBe('limited');
        const ev = changes()[0];
        expect(ev).toMatchObject({ effect: 'pause', deadline_class: 'immediate_24h', event_type: 'insurance_lost', affected_service_ids: [svc.id] });

        const q = await adminApi('/api/v1/admin/review/queue');
        expect(q.body.rows).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'change_request', risk: 'high', detail: 'insurance_lost', ref_id: ev.id })]));

        expect((await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${ev.id}`, { method: 'POST', body: JSON.stringify({ decision: 'approve' }) })).status).toBe(400);
        expect((await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${ev.id}`, { method: 'POST', body: JSON.stringify({ decision: 'resume' }) })).status).toBe(200);
        expect(svc.status).toBe('approved');
    });

    it('E-Mail aendern: Fehler tragen Code und Feld, die Oberflaeche braucht keinen Text (Punkt 2)', async () => {
        seedActivePartner();
        const p = (db.providers as any[]).find((x) => x.provider_key === 'neue-kanzlei');
        p.contact_email = 'kanzlei@neue-kanzlei.example';
        const kaputt = await own('/change-email', { method: 'POST', body: JSON.stringify({ new_email: 'kanzlei@' }) });
        expect(kaputt.status).toBe(400);
        expect(kaputt.body).toMatchObject({ errorCode: 'VALIDATION_ERROR', field: 'new_email' });
        const gleich = await own('/change-email', { method: 'POST', body: JSON.stringify({ new_email: 'Kanzlei@neue-kanzlei.example' }) });
        expect(gleich.status).toBe(409);
        expect(gleich.body.errorCode).toBe('SAME_ADDRESS');
    });

    it('ein wesentliches Ereignis: erst die Meldung, dann die Pause; ein zweiter Versuch legt keine zweite an (Punkt 2)', async () => {
        // Vorher pausierte der Server zuerst und schrieb die Meldung danach.
        // Scheiterte das Schreiben, waren Leistungen pausiert, ohne dass das
        // Pruefteam davon wusste; der zweite Versuch legte eine zweite an.
        const svc = seedActivePartner();
        const { supabaseApi } = await import('../supabase.js');
        const orig = supabaseApi.update.bind(supabaseApi);
        const update = vi.spyOn(supabaseApi, 'update').mockImplementation(async (table: string, ...rest: any[]) => {
            if (table === 'provider_services' && !update.mock.calls.slice(0, -1).some((c) => c[0] === 'provider_services')) throw new Error('Supabase update failed: timeout');
            return (orig as any)(table, ...rest);
        });
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            const body = JSON.stringify({ event_type: 'insurance_lost', occurred_on: '2026-09-30', service_ids: [svc.id] });
            const erst = await own('/material-event', { method: 'POST', body });
            expect(erst.status).toBe(500);
            // Die Meldung steht, auch wenn das Pausieren scheiterte
            expect(changes()).toHaveLength(1);
            expect(changes()[0]).toMatchObject({ status: 'submitted', affected_service_ids: [svc.id] });
            expect(changes()[0].old_value.services).toEqual([{ id: svc.id, status: 'approved' }]);

            const zweit = await own('/material-event', { method: 'POST', body });
            expect(zweit.status).toBe(201);
            expect(zweit.body.change_request_id).toBe(changes()[0].id);
            expect(svc.status).toBe('paused');
            expect(changes()).toHaveLength(1);
            // Der alte Stand bleibt der vom ersten Versuch
            expect(changes()[0].old_value.services).toEqual([{ id: svc.id, status: 'approved' }]);

            // Noch ein Versuch nach Erfolg: weiter genau eine Meldung
            const dritt = await own('/material-event', { method: 'POST', body });
            expect(dritt.status).toBe(201);
            expect(changes()).toHaveLength(1);
            expect(changes()[0].new_value.users_notified_at).toBeTruthy();
        } finally { update.mockRestore(); log.mockRestore(); }
    });

    it('dry_run sagt vorher, was wartet und was sofort gilt — ohne zu schreiben (B V2)', async () => {
        const svc = seedActivePartner();
        const r = await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, completion_days_estimate: 10, capacity_status: 'limited', dry_run: true }) });
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ dry_run: true, instant: ['capacity_status'] });
        expect(r.body.held).toEqual([{ field: 'price_max', old: 2400, new: 2600, change_type: 'pricing' }]);
        expect(r.body.review.map((f: any) => f.field)).toEqual(['completion_days_estimate']);
        expect(svc).toMatchObject({ price_max: 2400, completion_days_estimate: 15 });
        expect(changes()).toHaveLength(0);
    });

    it('der Partner erfaehrt die Entscheidung per Mail, mit der Begruendung (§26)', async () => {
        const svc = seedActivePartner();
        db.providers[0].contact_email = 'kanzlei@neue.test';
        db.providers[0].languages = ['de'];
        await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600 }) });
        await adminApi(`/api/v1/admin/review/neue-kanzlei/change/${changes()[0].id}`, { method: 'POST', body: JSON.stringify({ decision: 'reject', note: 'Bitte die Preisbasis nennen.' }) });
        const mail = db.event_log.find((e) => e.type === 'email_outbox' && e.payload.kind === 'change_rejected');
        expect(mail.payload).toMatchObject({ to: 'kanzlei@neue.test', subject: 'Ihre Änderung wurde nicht übernommen' });
        expect(mail.payload.text).toContain('Hinweis unseres Prüfteams: Bitte die Preisbasis nennen.');
        expect(mail.payload.text).toContain('ein Mensch antwortet Ihnen');
    });

    it('eine Pause erreicht nur Nutzer mit Termin im pausierten Bereich — per Mail und als Flag an ihren Terminen (F V1)', async () => {
        const svc = seedActivePartner();
        const morgen = new Date(Date.now() + 86400_000).toISOString();
        const andererNutzer = randomUUID();
        (db.users ??= []).push({ id: USER_ID, email: 'test@complihub.test' }, { id: andererNutzer, email: 'datenschutz@kunde.test' });
        (db.engagement_requests ??= []).push(
            { id: randomUUID(), user_id: USER_ID, provider_key: 'neue-kanzlei', category: 'tax-vat', country: 'de', created_at: new Date().toISOString() },
            { id: randomUUID(), user_id: andererNutzer, provider_key: 'neue-kanzlei', category: 'data-privacy', country: 'es', created_at: new Date().toISOString() },
        );
        (db.scheduling ??= []).push(
            { id: randomUUID(), provider_key: 'neue-kanzlei', user_id: USER_ID, slot_start: morgen, slot_end: morgen, status: 'confirmed' },
            { id: randomUUID(), provider_key: 'neue-kanzlei', user_id: andererNutzer, slot_start: morgen, slot_end: morgen, status: 'confirmed' },
        );
        const r = await own('/material-event', { method: 'POST', body: JSON.stringify({ event_type: 'insurance_lost', occurred_on: '2026-09-30', service_ids: [svc.id] }) });
        expect(r.body.users_notified).toBe(1);
        const mails = db.event_log.filter((e) => e.type === 'email_outbox' && e.payload.kind === 'booking_provider_paused');
        expect(mails.map((m) => m.payload.to)).toEqual(['test@complihub.test']);
        expect(mails[0].payload.text).toContain('kostenfrei absagen');
        expect(mails[0].payload.text).not.toMatch(/Versicherung|insurance/i);

        const termine = await api('/api/v1/bookings', { auth: 'jwt' });
        expect(termine.body.bookings.map((b: any) => b.provider_paused)).toEqual([true]);
    });

    it('ist fuer normale Logins zu', async () => {
        const svc = seedActivePartner();
        await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600 }) });
        const id = changes()[0].id;
        expect((await api(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { auth: 'jwt' })).status).toBe(403);
        expect((await api(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', auth: 'jwt', body: JSON.stringify({ decision: 'approve' }) })).status).toBe(403);
    });

    describe('„Gilt ab": geplante Konditionen (A V2, E V2, D V2)', () => {
        const inDays = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
        const ab = inDays(30);
        const decide = (id: string, body: Record<string, unknown>) =>
            adminApi(`/api/v1/admin/review/neue-kanzlei/change/${id}`, { method: 'POST', body: JSON.stringify(body) });
        const tick = async (shadow = false) => {
            process.env.WATCHERS_SHADOW = shadow ? 'true' : 'false';
            try { return await api('/api/v1/admin/watchers/tick', { method: 'POST', body: '{}' }); } finally { delete process.env.WATCHERS_SHADOW; }
        };

        it('weist ein Datum heute, in der Vergangenheit, zu weit voraus oder ohne Change-Control ab', async () => {
            const svc = seedActivePartner();
            for (const [d, reason] of [[inDays(0), 'past'], [inDays(-3), 'past'], ['01.01.2027', 'format'], [inDays(400), 'too_far']] as const) {
                const r = await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, effective_at: d }) });
                expect(r.status).toBe(400);
                expect(r.body).toMatchObject({ errorCode: 'EFFECTIVE_DATE_INVALID', reason });
            }
            svc.status = 'pending_verification';
            const offen = await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, effective_at: ab }) });
            expect(offen.status).toBe(422);
            expect(changes()).toHaveLength(0);
        });

        it('in beide Richtungen: Erhoehung wartet mit Datum, Senkung ist ohne Pruefung geplant — nichts geht sofort live', async () => {
            const svc = seedActivePartner();
            const probe = await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_min: 1000, price_max: 2600, effective_at: ab, dry_run: true }) });
            expect(probe.body).toMatchObject({ instant: [], held: [{ field: 'price_max' }], scheduled: [{ field: 'price_min' }], effective_at: `${ab}T00:00:00.000Z` });
            expect(changes()).toHaveLength(0);

            const r = await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_min: 1000, price_max: 2600, effective_at: ab }) });
            expect(r.status).toBe(200);
            expect(r.body).toMatchObject({ updated: [], held: ['price_max'], scheduled: ['price_min'] });
            expect(svc).toMatchObject({ price_min: 1200, price_max: 2400 });
            const held = changes().find((c) => c.status === 'submitted');
            const plan = changes().find((c) => c.status === 'approved');
            expect(held).toMatchObject({ effect: 'held', field_path: 'price_max', effective_at: `${ab}T00:00:00.000Z` });
            expect(plan).toMatchObject({ effect: 'held', field_path: 'price_min', applied_at: null, effective_at: `${ab}T00:00:00.000Z` });
            expect(plan.reviewed_at ?? null).toBeNull();
            // Queue: das Datum ist die Frist; das ungepruefte Geplante steht nicht darin.
            const q = await adminApi('/api/v1/admin/review/queue');
            const rows = q.body.rows.filter((x: any) => x.kind === 'change_request');
            expect(rows.map((x: any) => [x.ref_id, x.due_at])).toEqual([[held.id, held.effective_at]]);
        });

        it('Freigabe vor dem Datum plant ein und nennt das Datum in der Mail; der Waechter uebernimmt am Datum', async () => {
            const svc = seedActivePartner();
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, effective_at: ab }) });
            const c = changes()[0];
            const ok = await decide(c.id, { decision: 'approve' });
            expect(ok.status).toBe(200);
            expect(ok.body.scheduled_for).toBe(c.effective_at);
            expect(c).toMatchObject({ status: 'approved', applied_at: null });
            expect(svc.price_max).toBe(2400);
            const mail = db.event_log.find((e) => e.type === 'email_outbox' && e.payload.kind === 'change_approved_scheduled');
            expect(mail.payload.subject).toContain(ab.slice(0, 4));

            // Noch nicht faellig: der Lauf laesst den Vorgang stehen.
            expect((await tick()).body.summary.scheduledChangesApplied).toBe(0);
            // Faellig — Shadow zaehlt nur.
            c.effective_at = new Date(Date.now() - 60_000).toISOString();
            expect((await tick(true)).body.summary.scheduledChangesApplied).toBe(1);
            expect(svc.price_max).toBe(2400);
            const live = await tick();
            expect(live.body.summary).toMatchObject({ scheduledChangesApplied: 1, scheduledChangesStale: 0 });
            expect(svc.price_max).toBe(2600);
            expect(c).toMatchObject({ status: 'applied', applied_at: expect.any(String) });
            // Geprueft war er schon — kein Folgevorgang.
            expect(changes()).toHaveLength(1);
        });

        it('eine geplante Senkung wird am Datum uebernommen und dann wie jede Senkung nachgeprueft', async () => {
            const svc = seedActivePartner();
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_min: 1000, effective_at: ab }) });
            const plan = changes()[0];
            plan.effective_at = new Date(Date.now() - 60_000).toISOString();
            await tick();
            expect(svc.price_min).toBe(1000);
            expect(plan.status).toBe('applied');
            expect(changes().find((c) => c.effect === 'applied')).toMatchObject({ status: 'submitted', field_path: 'price_min', old_value: { price_min: 1200 }, new_value: { price_min: 1000 } });
        });

        it('ueberholt am Datum: nichts wird ueberschrieben, der Vorgang geht zurueck in die Pruefung', async () => {
            const svc = seedActivePartner();
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, effective_at: ab }) });
            const c = changes()[0];
            await decide(c.id, { decision: 'approve' });
            svc.price_max = 2500;
            c.effective_at = new Date(Date.now() - 60_000).toISOString();
            expect((await tick()).body.summary.scheduledChangesStale).toBe(1);
            expect(svc.price_max).toBe(2500);
            expect(c.status).toBe('under_review');
        });

        it('Freigabe nach dem Datum gilt ab der Freigabe, nie rueckwirkend', async () => {
            const svc = seedActivePartner();
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, effective_at: ab }) });
            const c = changes()[0];
            c.effective_at = new Date(Date.now() - 86400_000).toISOString();
            const before = Date.now();
            await decide(c.id, { decision: 'approve' });
            expect(svc.price_max).toBe(2600);
            expect(c.status).toBe('applied');
            expect(new Date(c.effective_at).getTime()).toBeGreaterThanOrEqual(before - 1000);
            expect(db.event_log.some((e) => e.payload?.kind === 'change_approved')).toBe(true);
        });

        it('der Partner zieht eine geplante Aenderung bis zum Datum zurueck', async () => {
            const svc = seedActivePartner();
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, effective_at: ab }) });
            const c = changes()[0];
            await decide(c.id, { decision: 'approve' });
            expect((await own(`/changes/${c.id}`, { method: 'DELETE' })).status).toBe(200);
            expect(c.status).toBe('withdrawn');
            await tick();
            expect(svc.price_max).toBe(2400);
        });

        it('das letzte Speichern eines Feldes gewinnt — ein ueberholter geplanter Wert faellt heraus', async () => {
            const svc = seedActivePartner();
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_min: 1000, completion_days_estimate: 10, effective_at: ab }) });
            const plan = changes()[0];
            // Jetzt sofort: 1100 statt 1000 ab Datum.
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_min: 1100 }) });
            expect(svc.price_min).toBe(1100);
            expect(plan).toMatchObject({ status: 'approved', field_path: 'completion_days_estimate', new_value: { completion_days_estimate: 10 } });
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ completion_days_estimate: 12 }) });
            expect(plan.status).toBe('withdrawn');
        });

        it('ein neues Datum ersetzt das alte; „ab sofort" nimmt es weg', async () => {
            const svc = seedActivePartner();
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, effective_at: ab }) });
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2700, effective_at: inDays(60) }) });
            const held = changes().filter((c) => c.status === 'submitted');
            expect(held).toHaveLength(1);
            expect(held[0]).toMatchObject({ new_value: { price_max: 2700 }, effective_at: `${inDays(60)}T00:00:00.000Z` });
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2700 }) });
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2650 }) });
            expect(held[0]).toMatchObject({ new_value: { price_max: 2650 }, effective_at: null });
        });

        it('Nutzer sehen nur Freigegebenes, neutral in der Detailansicht', async () => {
            const svc = seedActivePartner();
            db.providers[0].countries_supported = ['DE'];
            (db.matchable_provider_services ??= []).push({ service_id: svc.id, provider_key: 'neue-kanzlei', service_code: 'tax-vat', service_name: 'USt-Registrierung', area_code: 'tax-vat', country_code: 'DE', price_min: 1200, price_max: 2400, currency: 'EUR', provider_availability: 'available', bookable_chargeable: true, provider_lifecycle_status: 'active' });
            await own(`/services/${svc.id}`, { method: 'PATCH', body: JSON.stringify({ price_max: 2600, effective_at: ab }) });
            const vorher = await api(`/api/v1/p/${refOf('neue-kanzlei')}/detail`, { auth: 'jwt' });
            expect(vorher.status).toBe(200);
            expect(vorher.body.detail.planned_prices).toEqual([]);
            await decide(changes()[0].id, { decision: 'approve' });
            const nachher = await api(`/api/v1/p/${refOf('neue-kanzlei')}/detail`, { auth: 'jwt' });
            expect(nachher.body.detail.planned_prices).toEqual([{ service_name: 'USt-Registrierung', effective_at: `${ab}T00:00:00.000Z`, currency: 'EUR', price_min: 1200, price_max: 2600 }]);
        });
    });
});

describe('Watcher: Nachweis-Ablauf', () => {
    it('warnt 30 Tage vorher einmal und setzt bei Ablauf reverification_due mit Frist', async () => {
        seedApplicant({ lifecycle_status: 'active', partner_status: 'active' });
        const bald = new Date(Date.now() + 10 * 86400_000).toISOString().slice(0, 10);
        const vorbei = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
        db.provider_evidence = [
            { id: 'e-bald', provider_key: 'neue-kanzlei', evidence_type: 'insurance', source: 'document', result: 'reviewed', upload_confirmed: true, expires_at: bald },
            { id: 'e-vorbei', provider_key: 'neue-kanzlei', evidence_type: 'professional_licence', source: 'document', result: 'reviewed', upload_confirmed: true, expires_at: vorbei },
        ];
        process.env.WATCHERS_SHADOW = 'false';
        try {
            const r1 = await api('/api/v1/admin/watchers/tick', { method: 'POST', body: '{}' });
            expect(r1.body.summary).toMatchObject({ evidenceExpiringNotices: 1, evidenceExpired: 1, reverificationDue: 1 });
            expect(db.provider_evidence.find((e: any) => e.id === 'e-vorbei').result).toBe('expired');
            expect(db.providers[0].lifecycle_status).toBe('reverification_due');
            expect(db.providers[0].reverification_grace_until).toBeTruthy();
            expect(db.notifications.filter((n: any) => n.type === 'evidence_expiring')).toHaveLength(1);
            const r2 = await api('/api/v1/admin/watchers/tick', { method: 'POST', body: '{}' });
            expect(r2.body.summary).toMatchObject({ evidenceExpiringNotices: 0, evidenceExpired: 0, reverificationDue: 0 });
        } finally {
            delete process.env.WATCHERS_SHADOW;
        }
    });
});

// ─── „Request This Market“ (Zustand marketUnavailable) ───────────────────────
// Entscheidung 2026-09-27: anfragen darf jeder, ein Update gibt es nur mit
// Konto, und fuer Gaeste speichern wir keine Adresse. Die Identitaet kommt
// allein aus dem geprueften JWT.

describe('POST /api/v1/market-requests', () => {
    const post = (body: Record<string, unknown>, auth: 'none' | 'jwt' = 'none') =>
        api('/api/v1/market-requests', { method: 'POST', auth, body: JSON.stringify(body) });

    it('lets a guest request a market the engine does not cover — one row, no address', async () => {
        const res = await post({ market: 'br', domains: ['tax-vat', 'data-privacy'], guest_key: 'guest-abc-123' });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ ok: true, market: 'BR', notify: false });

        const rows = db.market_requests ?? [];
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ requester_key: 'guest:guest-abc-123', guest_key: 'guest-abc-123', user_id: null, market: 'BR', notify: false });
        expect(Object.keys(rows[0])).not.toContain('email');
        // Das Protokoll zaehlt den Markt, nicht den Gast.
        const ev = (db.event_log ?? []).find((e) => e.type === 'market_requested');
        expect(ev?.payload).toEqual({ market: 'BR', account: false, notify: false });
    });

    it('counts a person once per market — asking again updates the row', async () => {
        await post({ market: 'BR', domains: ['tax-vat'], guest_key: 'guest-abc-123' });
        await post({ market: 'BR', domains: ['tax-vat', 'environment'], guest_key: 'guest-abc-123' });
        const rows = db.market_requests ?? [];
        expect(rows).toHaveLength(1);
        expect(rows[0].domains).toEqual(['tax-vat', 'environment']);
    });

    it('refuses an availability update for a guest — we would need an address', async () => {
        const res = await post({ market: 'BR', guest_key: 'guest-abc-123', notify: true });
        expect(res.status).toBe(403);
        expect(res.body.errorCode).toBe('NOTIFY_REQUIRES_ACCOUNT');
        expect(db.market_requests ?? []).toHaveLength(0);
    });

    it('takes the account from the token, never from the body', async () => {
        const someoneElse = randomUUID();
        const res = await post({ market: 'AR', notify: true, user_id: someoneElse, guest_key: 'guest-abc-123' }, 'jwt');
        expect(res.status).toBe(200);
        expect(res.body.notify).toBe(true);
        const rows = db.market_requests ?? [];
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ requester_key: `user:${USER_ID}`, user_id: USER_ID, guest_key: null, notify: true });
    });

    it('says so when the market is already covered', async () => {
        const res = await post({ market: 'DE', guest_key: 'guest-abc-123' });
        expect(res.status).toBe(409);
        expect(res.body.errorCode).toBe('MARKET_COVERED');
        expect(db.market_requests ?? []).toHaveLength(0);
    });

    it('rejects a malformed market, a missing guest key and unknown areas', async () => {
        expect((await post({ market: 'Brazil', guest_key: 'guest-abc-123' })).status).toBe(400);
        expect((await post({ market: 'BR' })).status).toBe(400);
        expect((await post({ market: 'BR', guest_key: 'a b' })).status).toBe(400);
        await post({ market: 'BR', domains: ['tax-vat', 'not-a-domain', 42], guest_key: 'guest-abc-123' });
        expect((db.market_requests ?? [])[0].domains).toEqual(['tax-vat']);
    });

    it('keeps the language of the request for the update, and only the four we write', async () => {
        await post({ market: 'AR', notify: true, locale: 'de-DE' }, 'jwt');
        await post({ market: 'BR', notify: true, locale: 'fr' }, 'jwt');
        const byMarket = Object.fromEntries((db.market_requests ?? []).map((r) => [r.market, r.locale]));
        expect(byMarket).toEqual({ AR: 'de', BR: null });
    });

    it('takes an update for provider coverage in an assessed market — with an account', async () => {
        const res = await post({ market: 'DE', domains: ['tax-vat'], reason: 'provider_coverage', notify: true, locale: 'en' }, 'jwt');
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ ok: true, market: 'DE', notify: true, reason: 'provider_coverage' });
        const rows = db.market_requests ?? [];
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ requester_key: `user:${USER_ID}`, market: 'DE', domains: ['tax-vat'], notify: true, reason: 'provider_coverage' });
        expect(Object.keys(rows[0])).not.toContain('email');
    });

    it('refuses an update for provider coverage to a guest', async () => {
        const res = await post({ market: 'DE', domains: ['tax-vat'], reason: 'provider_coverage', notify: true, guest_key: 'guest-abc-123' });
        expect(res.status).toBe(403);
        expect(res.body.errorCode).toBe('NOTIFY_REQUIRES_ACCOUNT');
        expect(db.market_requests ?? []).toHaveLength(0);
    });

    it('a second coverage request for the same market keeps the first area and the update', async () => {
        await post({ market: 'DE', domains: ['tax-vat'], reason: 'provider_coverage', notify: true }, 'jwt');
        await post({ market: 'DE', domains: ['data-privacy'], reason: 'provider_coverage' }, 'jwt');
        const rows = db.market_requests ?? [];
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ domains: ['tax-vat', 'data-privacy'], notify: true, reason: 'provider_coverage' });
    });

    it('answers broken JSON with 400 and a reference', async () => {
        const res = await api('/api/v1/market-requests', { method: 'POST', auth: 'none', body: '{broken' });
        expect(res.status).toBe(400);
        expect(res.body.errorCode).toBe('INVALID_JSON');
        expect(typeof res.body.correlationId).toBe('string');
    });
});

// ─── Markt-Update: der Versand (Watcher) ─────────────────────────────────────
// "Email me when <market> is covered" (F3). Abgedeckt heisst: die Engine hat ein
// Laenderprofil. BR hat keins, DE schon — eine DE-Zeile steht hier fuer einen
// Markt, der nach der Anfrage in die Engine gekommen ist (ueber die API laesst
// sie sich nicht anlegen, die antwortet 409).

describe('Watcher: Markt-Update', () => {
    const OTHER = '00000000-0000-4000-8000-0000000000b2';
    const seed = () => {
        db.auth_users = [
            { id: USER_ID, email: 'jana@example.com', email_confirmed_at: '2026-09-01T00:00:00Z' },
            { id: OTHER, email: 'offen@example.com', email_confirmed_at: null },
        ];
        db.market_requests = [
            { id: 'mr-de', requester_key: `user:${USER_ID}`, user_id: USER_ID, guest_key: null, market: 'DE', notify: true, notified_at: null, locale: 'de' },
            { id: 'mr-br', requester_key: `user:${USER_ID}`, user_id: USER_ID, guest_key: null, market: 'BR', notify: true, notified_at: null, locale: 'de' },
            { id: 'mr-nl-no', requester_key: `user:${USER_ID}`, user_id: USER_ID, guest_key: null, market: 'NL', notify: false, notified_at: null, locale: null },
            { id: 'mr-nl-guest', requester_key: 'guest:guest-abc-123', user_id: null, guest_key: 'guest-abc-123', market: 'NL', notify: false, notified_at: null, locale: null },
        ];
    };
    const tick = () => api('/api/v1/admin/watchers/tick', { method: 'POST', body: '{}' });
    const mails = () => (db.event_log ?? []).filter((e) => e.payload?.kind === 'market_covered');

    it('mails once, in the language of the request, only for a covered market someone asked an update for', async () => {
        seed();
        process.env.WATCHERS_SHADOW = 'false';
        try {
            const r1 = await tick();
            expect(r1.body.summary.marketCoveredNotices).toBe(1);
            const sent = mails();
            expect(sent).toHaveLength(1);
            expect(sent[0].type).toBe('email_outbox');
            expect(sent[0].payload).toMatchObject({ requestId: 'mr-de', market: 'DE', to: 'jana@example.com' });
            expect(sent[0].payload.subject).toBe('Deutschland ist jetzt auf CompliHub360 abgedeckt');
            expect(sent[0].payload.text).toContain('/de/wizard');
            expect(db.market_requests.find((r: any) => r.id === 'mr-de').notified_at).toBeTruthy();
            // Nicht abgedeckt, kein Update gewuenscht, Gast: nichts.
            for (const id of ['mr-br', 'mr-nl-no', 'mr-nl-guest']) {
                expect(db.market_requests.find((r: any) => r.id === id).notified_at).toBeNull();
            }
            const r2 = await tick();
            expect(r2.body.summary.marketCoveredNotices).toBe(0);
            expect(mails()).toHaveLength(1);
        } finally {
            delete process.env.WATCHERS_SHADOW;
        }
    });

    it('does not mail a row another tick has already claimed', async () => {
        seed();
        db.market_requests.find((r: any) => r.id === 'mr-de').notified_at = '2026-10-01T08:00:00Z';
        process.env.WATCHERS_SHADOW = 'false';
        try {
            await tick();
            expect(mails()).toHaveLength(0);
        } finally {
            delete process.env.WATCHERS_SHADOW;
        }
    });

    it('sends one mail when two passes run at the same time (claim before send)', async () => {
        seed();
        const { runMarketCoverageTick } = await import('../watchers.js');
        const { supabaseApi } = await import('../supabase.js');
        // Der Testspeicher gibt Objekt-Referenzen heraus; eine echte Datenbank
        // liefert einen Schnappschuss. Ohne Kopie saehe der zweite Durchlauf
        // die Aenderung des ersten und der Claim bliebe ungeprueft.
        const original = supabaseApi.select.bind(supabaseApi);
        const spy = vi.spyOn(supabaseApi, 'select').mockImplementation(async (...args: Parameters<typeof original>) =>
            JSON.parse(JSON.stringify(await original(...args))));
        try {
            // Beide lesen dieselbe offene Zeile; nur einer bekommt den Claim.
            const [a, b] = await Promise.all([runMarketCoverageTick(false), runMarketCoverageTick(false)]);
            expect(a.notices + b.notices).toBe(1);
            expect(mails()).toHaveLength(1);
        } finally {
            spy.mockRestore();
        }
    });

    it('writes to no unconfirmed address — and does not try again', async () => {
        seed();
        db.market_requests = [{ id: 'mr-x', requester_key: `user:${OTHER}`, user_id: OTHER, guest_key: null, market: 'DE', notify: true, notified_at: null, locale: null }];
        process.env.WATCHERS_SHADOW = 'false';
        try {
            await tick();
            await tick();
            const ev = mails();
            expect(ev).toHaveLength(1);
            expect(ev[0].type).toBe('email_skipped_no_address');
            expect(JSON.stringify(ev[0].payload)).not.toContain('offen@example.com');
        } finally {
            delete process.env.WATCHERS_SHADOW;
        }
    });

    it('says what happened and what is possible now — no pressure, one mail only', async () => {
        const { renderMarketCoveredMail } = await import('../mailer.js');
        const en = renderMarketCoveredMail('BR', null);
        expect(en.subject).toBe('Brazil is now covered on CompliHub360');
        expect(en.text).toContain('which requirements may apply');
        expect(en.text).toContain('/en/wizard');
        expect(en.text).toContain('This is the only email we send about this request.');
        expect(renderMarketCoveredMail('BR', 'tr').subject).toBe('Brezilya artık CompliHub360\'ta kapsanıyor');
        // Abgenommen 01.10.2026 (Nutzer, nach der echten Mail auf Staging):
        // wortgleich halten — eine Aenderung braucht eine neue Abnahme.
        const url = (loc: string) => `${(process.env.PUBLIC_APP_URL || 'https://staging.complihub360.com').replace(/\/$/, '')}/${loc}/wizard`;
        expect(en.text).toBe([
            'You asked us to let you know when we cover Brazil. We do now.',
            '',
            'You can create a Risk Map for Brazil and see which requirements may apply to your business.',
            '',
            `→ Create a Risk Map: ${url('en')}`,
            '',
            'This is the only email we send about this request.',
        ].join('\n'));
        const de = renderMarketCoveredMail('DE', 'de');
        expect(de.subject).toBe('Deutschland ist jetzt auf CompliHub360 abgedeckt');
        expect(de.text).toBe([
            'Sie hatten uns gebeten, Ihnen Bescheid zu geben, sobald wir Deutschland abdecken. Das ist jetzt der Fall.',
            '',
            'Sie können eine Risk Map für Deutschland erstellen und sehen, welche Anforderungen für Ihr Unternehmen gelten können.',
            '',
            `→ Risk Map erstellen: ${url('de')}`,
            '',
            'Dies ist die einzige E-Mail, die wir zu dieser Anfrage senden.',
        ].join('\n'));
        expect(renderMarketCoveredMail('BR', 'xx').subject).toBe(en.subject);
    });

    // ─── Zweig provider_coverage (Canvas C2, "Request More Coverage") ──────
    const providerMails = () => (db.event_log ?? []).filter((e) => e.payload?.kind === 'provider_covered');
    const seedCoverageRequest = () => {
        db.auth_users = [{ id: USER_ID, email: 'jana@example.com', email_confirmed_at: '2026-09-01T00:00:00Z' }];
        db.market_requests = [
            { id: 'mr-cov', requester_key: `user:${USER_ID}`, user_id: USER_ID, guest_key: null, market: 'DE', domains: ['tax-vat', 'data-privacy'], notify: true, notified_at: null, locale: 'de', reason: 'provider_coverage' },
            { id: 'mr-cov-no', requester_key: 'user:00000000-0000-4000-8000-0000000000c3', user_id: '00000000-0000-4000-8000-0000000000c3', guest_key: null, market: 'DE', domains: ['tax-vat'], notify: false, notified_at: null, locale: null, reason: 'provider_coverage' },
        ];
    };

    it('provider coverage: no mail while no verified provider covers a requested area there — and never the market mail', async () => {
        seedCoverageRequest();
        // Ein Anbieter in DE, aber fuer einen anderen Bereich; einer fuer tax-vat, aber in AT.
        seedProvider({ provider_key: 'nur-umwelt', areas: ['environment'], countries_supported: ['DE'] });
        seedProvider({ provider_key: 'nur-at', areas: ['tax-vat'], countries_supported: ['AT'] });
        process.env.WATCHERS_SHADOW = 'false';
        try {
            const r = await tick();
            expect(r.body.summary.providerCoveredNotices).toBe(0);
            expect(r.body.summary.marketCoveredNotices).toBe(0);
            expect(providerMails()).toHaveLength(0);
            expect(mails()).toHaveLength(0);
            expect(db.market_requests.find((x: any) => x.id === 'mr-cov').notified_at).toBeNull();
        } finally {
            delete process.env.WATCHERS_SHADOW;
        }
    });

    it('provider coverage: mails exactly once after a verified provider appears', async () => {
        seedCoverageRequest();
        process.env.WATCHERS_SHADOW = 'false';
        try {
            await tick();
            expect(providerMails()).toHaveLength(0);
            seedProvider({ provider_key: 'neu-de', areas: ['tax-vat'], countries_supported: ['DE'] });
            const r1 = await tick();
            expect(r1.body.summary.providerCoveredNotices).toBe(1);
            const r2 = await tick();
            expect(r2.body.summary.providerCoveredNotices).toBe(0);
            const sent = providerMails();
            expect(sent).toHaveLength(1);
            expect(sent[0].type).toBe('email_outbox');
            expect(sent[0].payload).toMatchObject({ requestId: 'mr-cov', market: 'DE', to: 'jana@example.com' });
            // Nur der abgedeckte Bereich, auf Englisch (EN zuerst), Link auf die Risk Maps.
            expect(sent[0].payload.subject).toBe('Verified provider coverage for Tax and VAT in Germany');
            expect(sent[0].payload.text).toContain('/en/dashboard/sessions');
            expect(JSON.stringify(sent[0].payload)).not.toContain('neu-de');
            expect(db.market_requests.find((x: any) => x.id === 'mr-cov').notified_at).toBeTruthy();
            // Ohne bestelltes Update: nichts.
            expect(db.market_requests.find((x: any) => x.id === 'mr-cov-no').notified_at).toBeNull();
            expect(mails()).toHaveLength(0);
        } finally {
            delete process.env.WATCHERS_SHADOW;
        }
    });

    it('provider coverage: two passes at the same time send one mail (claim before send)', async () => {
        seedCoverageRequest();
        seedProvider({ provider_key: 'neu-de', areas: ['tax-vat'], countries_supported: ['DE'] });
        const { runMarketCoverageTick } = await import('../watchers.js');
        const { supabaseApi } = await import('../supabase.js');
        const original = supabaseApi.select.bind(supabaseApi);
        const spy = vi.spyOn(supabaseApi, 'select').mockImplementation(async (...args: Parameters<typeof original>) =>
            JSON.parse(JSON.stringify(await original(...args))));
        try {
            const [a, b] = await Promise.all([runMarketCoverageTick(false), runMarketCoverageTick(false)]);
            expect(a.providerNotices + b.providerNotices).toBe(1);
            expect(providerMails()).toHaveLength(1);
        } finally {
            spy.mockRestore();
        }
    });

    it('provider coverage: shadow mode only marks', async () => {
        seedCoverageRequest();
        seedProvider({ provider_key: 'neu-de', areas: ['tax-vat'], countries_supported: ['DE'] });
        await tick();
        await tick();
        expect(providerMails()).toHaveLength(0);
        expect((db.event_log ?? []).filter((e) => e.type === 'provider_covered_notice_shadow')).toHaveLength(1);
        expect(db.market_requests.find((x: any) => x.id === 'mr-cov').notified_at).toBeNull();
    });

    it('provider coverage: says what is covered, what happens next, and that this is the only mail (copy not yet approved)', async () => {
        const { renderProviderCoveredMail } = await import('../mailer.js');
        const url = `${(process.env.PUBLIC_APP_URL || 'https://staging.complihub360.com').replace(/\/$/, '')}/en/dashboard/sessions`;
        const alle = renderProviderCoveredMail({ market: 'DE', requested: ['Tax and VAT'], covered: ['Tax and VAT'], locale: 'en' });
        expect(alle.subject).toBe('Verified provider coverage for Tax and VAT in Germany');
        expect(alle.text).toBe([
            'You asked us to let you know when a verified provider covers Tax and VAT in Germany. This is now the case.',
            '',
            'You can review your provider options in your Risk Map. Nothing is shared with a provider until you choose one and book.',
            '',
            `→ Open my Risk Maps: ${url}`,
            '',
            'This is the only email we send about this request.',
        ].join('\n'));
        const teil = renderProviderCoveredMail({ market: 'DE', requested: ['Tax and VAT', 'Data and Privacy'], covered: ['Tax and VAT'], locale: 'tr' });
        expect(teil.subject).toBe('Verified provider coverage for Tax and VAT in Germany');
        expect(teil.text.split('\n')[0]).toBe('You asked us to let you know when a verified provider covers Tax and VAT, Data and Privacy in Germany. This is now the case for Tax and VAT.');
    });

    it('in shadow mode only marks — no mail, the row stays open', async () => {
        seed();
        await tick();
        await tick();
        expect(mails()).toHaveLength(0);
        expect((db.event_log ?? []).filter((e) => e.type === 'market_covered_notice_shadow')).toHaveLength(1);
        expect(db.market_requests.find((r: any) => r.id === 'mr-de').notified_at).toBeNull();
    });
});

/** Monatsschritt mit Kuerzung — spiegelt addMonths aus subscriptions.ts. */
function addMonthsIso(dateIso: string, months: number): string {
    const [y, m, d] = dateIso.slice(0, 10).split('-').map(Number);
    const t = m - 1 + months;
    const ty = y + Math.floor(t / 12);
    const tm = ((t % 12) + 12) % 12;
    const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
    return `${ty}-${String(tm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

// ─── Ein Abo kann entstehen (TKT-PROV-07) ────────────────────────────────────
// Bis zum 2026-10-01 hatte `provider_subscriptions` keinen Schreiber: kein
// Checkout, keine Admin-Zuweisung. Weil `billingReadiness` ein laufendes Abo
// verlangt, war damit niemand buchbar. Diese Tests nageln den Weg hinein fest —
// und die beiden Grenzen, die dabei nicht verrutschen durften: kein stiller
// Tarifwechsel, und ein Tarif macht allein noch nicht buchbar.

describe('Abo-Schreiber — Tarifwahl, Admin-Zuweisung, Periode', () => {
    it('GET /subscription zeigt vorher kein Abo, aber die waehlbaren Tarife', async () => {
        seedProvider();
        seedPricing();
        const r = await api('/api/v1/provider/test-kanzlei/subscription');
        expect(r.status).toBe(200);
        expect(r.body.subscription).toBeNull();
        expect(r.body.plans.map((p: any) => p.code)).toEqual(['essential', 'growth', 'global']);
        expect(r.body.plans[1]).toMatchObject({ monthly_cents: 9900, annual_cents: 99000, currency: 'USD' });
    });

    it('die Tarifwahl legt das Abo an, mit Periode, Herkunft und Protokolleintrag', async () => {
        seedProvider();
        seedPricing();
        const r = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'growth', cadence: 'monthly' }),
        });
        expect(r.status).toBe(201);
        expect(r.body.subscription).toMatchObject({ plan_code: 'growth', cadence: 'monthly', status: 'active' });

        const row = db.provider_subscriptions[0];
        expect(row).toMatchObject({ provider_key: 'test-kanzlei', plan_code: 'growth', source: 'provider_self_serve', status: 'active' });
        // Der Stub setzt keine Spalten-Defaults: hier undefined, in Postgres
        // NULL. `openRow` prueft auf falsy, beides traegt.
        expect(row.ended_at ?? null).toBeNull();
        // Beim Monatsabo fallen Zyklusende und Verlaengerung zusammen; beim
        // Jahresabo nicht (eigener Test unten).
        expect(row.current_period_end).toBe(row.renewal_date);
        expect(row.current_period_end > row.current_period_start).toBe(true);

        // Der Anbieter sieht den Vorgang in seiner eigenen Historie.
        expect(db.provider_review_log.map((l: any) => [l.subject, l.action, l.to_value]))
            .toContainEqual(['subscription', 'subscription_started', 'growth/monthly']);
        expect(db.event_log.map((e: any) => e.type)).toContain('provider_subscription_started');
    });

    it('ADR-0008 C2: ein Neustart mitten im Zyklus nimmt den Rabattzaehler mit', async () => {
        seedProvider();
        seedPricing();
        const heute = new Date().toISOString().slice(0, 10);
        const vor5 = new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10);
        // Das vorige Abo: sofort beendet (Admin-Weg), drei rabattierte Leads verbraucht.
        (db.provider_subscriptions ??= []).push({ id: 'old', provider_key: 'test-kanzlei', plan_code: 'growth', cadence: 'monthly', status: 'ended', ended_at: new Date().toISOString(), current_period_start: vor5, current_period_end: addMonthsIso(vor5, 1), started_at: vor5 });
        (db.provider_discount_counter ??= []).push({ provider_key: 'test-kanzlei', cycle_start: vor5, used: 3 });
        const r = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'growth', cadence: 'monthly' }),
        });
        expect(r.status).toBe(201);
        expect(db.provider_discount_counter.find((c: any) => c.cycle_start === heute)).toMatchObject({ provider_key: 'test-kanzlei', used: 3 });
        expect(db.event_log.map((e: any) => e.type)).toContain('discount_counter_carried');
    });

    it('Jahresabo: der Zyklus bleibt ein MONAT, nur die Verlaengerung liegt ein Jahr weiter', async () => {
        // Die erste Fassung dieses PRs hat hier einen ein Jahr langen Zyklus
        // gesetzt. Weil `cycleStartFor` den Rabattzaehler am Zyklusbeginn
        // festmacht, haette der Anbieter seine 15 % auf die ersten sechs Leads
        // dann einmal im JAHR bekommen statt im Monat — zu seinen Lasten.
        // Spec B: "The counter resets on the monthly billing-cycle date."
        seedProvider();
        seedPricing();
        const r = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'global', cadence: 'annual' }),
        });
        expect(r.status).toBe(201);
        const row = db.provider_subscriptions[0];
        const { current_period_start: s, current_period_end: e, renewal_date: ren } = row;

        // Zyklus: genau ein Monat.
        expect(e).toBe(addMonthsIso(s, 1));
        // Verlaengerung: ein Jahr — und damit NICHT das Zyklusende.
        expect(ren).toBe(addMonthsIso(s, 12));
        expect(ren).not.toBe(e);
    });

    it('ein zweites Abo wird abgelehnt — ein Wechsel laeuft ueber die Vormerkung', async () => {
        // Die Tarifwahl bleibt der EINTRITT. Ein Wechsel geht seit ADR-0006
        // (B2) ueber `/subscription/schedule` und wirkt zum
        // Verlaengerungstermin — nicht ueber ein zweites Abo, das sofort
        // gaelte und eine Pro-rata-Regel erfinden muesste.
        seedProvider();
        seedPricing();
        await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'essential', cadence: 'monthly' }),
        });
        const second = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'global', cadence: 'monthly' }),
        });
        expect(second.status).toBe(409);
        expect(second.body.errorCode).toBe('SUBSCRIPTION_EXISTS');
        expect(db.provider_subscriptions).toHaveLength(1);
        expect(db.provider_subscriptions[0].plan_code).toBe('essential');
    });

    it('weist einen unbekannten Tarif und eine unbekannte Zahlweise ab', async () => {
        seedProvider();
        seedPricing();
        const a = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'platinum', cadence: 'monthly' }),
        });
        expect(a.status).toBe(400);
        expect(a.body.errorCode).toBe('UNKNOWN_PLAN');
        const b = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'growth', cadence: 'weekly' }),
        });
        expect(b.status).toBe(400);
        expect(db.provider_subscriptions ?? []).toHaveLength(0);
    });

    // ─── Vormerken ueber die Route (ADR-0006 B2/C2) ─────────────────────────

    it('eine offene Rechnung darf die Kuendigung NICHT blockieren', async () => {
        // Der Punkt, an dem eine Sperre zur Falle wuerde: Wer nicht kuendigen
        // kann, solange er im Zahlungsrueckstand ist, zahlt weiter fuer etwas,
        // das er verlassen will. Die Sperre gilt der BUCHUNG, nicht dem
        // Ausgang. Deshalb hier bewusst der haerteste Zustand: nicht buchbar,
        // Rechnung ueberfaellig, letzte Belastung gescheitert.
        seedProvider({
            billing_ready: false,
            billing_block_reasons: ['overdue_invoice', 'payment_failed'],
        });
        seedPricing();
        seedSubscription('test-kanzlei', 'growth', { current_period_start: '2026-10-01', started_at: '2026-10-01T00:00:00Z' });
        (db.provider_invoices ??= []).push({
            id: randomUUID(), provider_key: 'test-kanzlei', status: 'open',
            due_at: '2026-01-01', total_cents: 9900,
        });

        const r = await api('/api/v1/provider/test-kanzlei/subscription/schedule', {
            method: 'POST', body: JSON.stringify({ action: 'cancellation' }),
        });
        expect(r.status).toBe(200);
        expect(r.body.scheduled.action).toBe('cancellation');

        const row = db.provider_subscriptions[0];
        expect(row.scheduled_action).toBe('cancellation');
        // Und das Abo laeuft bis zum Stichtag weiter — Status unveraendert.
        expect(row.status).toBe('active');
        expect(row.ended_at ?? null).toBeNull();
    });

    it('merkt einen Wechsel zum Stichtag vor und nimmt ihn wieder zurueck', async () => {
        seedProvider();
        seedPricing();
        seedSubscription('test-kanzlei', 'essential', { current_period_start: '2026-10-01', started_at: '2026-10-01T00:00:00Z' });

        const vor = await api('/api/v1/provider/test-kanzlei/subscription/schedule', {
            method: 'POST', body: JSON.stringify({ action: 'plan_change', plan_code: 'global', cadence: 'annual' }),
        });
        expect(vor.status).toBe(200);
        expect(vor.body.scheduled).toMatchObject({ action: 'plan_change', plan_code: 'global', cadence: 'annual' });

        // Der laufende Tarif ist unangetastet — und der GET zeigt beides.
        const sicht = await api('/api/v1/provider/test-kanzlei/subscription');
        expect(sicht.body.subscription.plan_code).toBe('essential');
        expect(sicht.body.scheduled).toMatchObject({ action: 'plan_change', plan_code: 'global' });

        const zurueck = await api('/api/v1/provider/test-kanzlei/subscription/schedule', {
            method: 'POST', body: JSON.stringify({ action: 'withdraw' }),
        });
        expect(zurueck.status).toBe(200);
        expect((await api('/api/v1/provider/test-kanzlei/subscription')).body.scheduled).toBeNull();
    });

    it('lehnt ein Downgrade unter die genutzten Hauptkategorien ab — mit Zahlen', async () => {
        seedProvider();
        seedPricing();
        seedSubscription('test-kanzlei', 'growth', { current_period_start: '2026-10-01', started_at: '2026-10-01T00:00:00Z' });
        // Zwei freigegebene Hauptkategorien; Essential traegt eine.
        (db.provider_services ??= []).push(
            { id: randomUUID(), provider_key: 'test-kanzlei', service_code: 'vat-reg', status: 'approved' },
            { id: randomUUID(), provider_key: 'test-kanzlei', service_code: 'customs-decl', status: 'approved' },
        );
        (db.service_categories ??= []).push(
            { code: 'vat-reg', parent_code: 'tax-vat', label_en: 'VAT registration' },
            { code: 'customs-decl', parent_code: 'customs', label_en: 'Customs declaration' },
            { code: 'tax-vat', parent_code: null, label_en: 'Tax & VAT' },
            { code: 'customs', parent_code: null, label_en: 'Customs' },
        );

        const r = await api('/api/v1/provider/test-kanzlei/subscription/schedule', {
            method: 'POST', body: JSON.stringify({ action: 'plan_change', plan_code: 'essential', cadence: 'monthly' }),
        });
        expect(r.status).toBe(409);
        expect(r.body).toMatchObject({ errorCode: 'ALLOWANCE_TOO_SMALL', allowance: 1, used: 2 });
        // Nichts vorgemerkt — eine Absage hinterlaesst keinen halben Zustand.
        expect(db.provider_subscriptions[0].scheduled_action ?? null).toBeNull();
    });

    it('weist eine unbekannte Aktion ab', async () => {
        seedProvider(); seedPricing();
        seedSubscription('test-kanzlei', 'growth', { current_period_start: '2026-10-01' });
        const r = await api('/api/v1/provider/test-kanzlei/subscription/schedule', {
            method: 'POST', body: JSON.stringify({ action: 'kuendige_sofort' }),
        });
        expect(r.status).toBe(400);
        expect(db.provider_subscriptions[0].scheduled_action ?? null).toBeNull();
    });

    it('ein Tarif allein macht noch nicht buchbar — die Zahlungsmethode fehlt weiter', async () => {
        // Die Grenze aus TKT-PROV-05: das Abo ist EINE von sieben Bedingungen.
        // Waere das anders, wuerde ein bezahlter Tarif Buchbarkeit kaufen.
        seedProvider({ billing_ready: false, billing_block_reasons: ['inactive_subscription'] });
        seedPricing();
        const r = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'growth', cadence: 'monthly' }),
        });
        expect(r.status).toBe(201);
        const p = db.providers.find((x: any) => x.provider_key === 'test-kanzlei');
        expect(p.billing_ready).toBe(false);
        expect(p.billing_block_reasons).toContain('no_payment_method');
        expect(p.billing_block_reasons).not.toContain('inactive_subscription');
    });

    it.each([['terminated'], ['suspended']])(
        'ein %s Konto kann keinen Tarif beginnen — auch nicht per Admin-Zuweisung', async (status) => {
        // Geld von einem Konto zu nehmen, das nicht vermittelt werden kann,
        // waere Geld fuer nichts: "Businesses should not pay for services they
        // do not need."
        seedProvider({ lifecycle_status: status });
        seedPricing();
        const self = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'growth', cadence: 'monthly' }),
        });
        expect(self.status).toBe(409);
        expect(self.body.errorCode).toBe('PROVIDER_NOT_ELIGIBLE');

        const admin = await api('/api/v1/admin/provider-subscriptions', {
            method: 'POST', body: JSON.stringify({ provider_key: 'test-kanzlei', action: 'start', plan_code: 'growth', cadence: 'monthly' }),
        });
        expect(admin.status).toBe(409);
        expect(admin.body.errorCode).toBe('PROVIDER_NOT_ELIGIBLE');
        expect(db.provider_subscriptions ?? []).toHaveLength(0);
    });

    it.each([['draft'], ['submitted'], ['paused']])(
        'ein %s Konto darf dagegen einen Tarif beginnen — Abrechnung und Aktivierung sind zwei Achsen', async (status) => {
        seedProvider({ lifecycle_status: status });
        seedPricing();
        const r = await api('/api/v1/provider/test-kanzlei/subscription', {
            method: 'POST', body: JSON.stringify({ plan_code: 'essential', cadence: 'monthly' }),
        });
        expect(r.status).toBe(201);
    });

    it('Admin-Zuweisung: beenden und neu beginnen sind zwei sichtbare Vorgaenge', async () => {
        seedProvider();
        seedPricing();
        const start = await api('/api/v1/admin/provider-subscriptions', {
            method: 'POST', body: JSON.stringify({ provider_key: 'test-kanzlei', action: 'start', plan_code: 'essential', cadence: 'monthly' }),
        });
        expect(start.status).toBe(201);
        expect(db.provider_subscriptions[0].source).toBe('admin');

        // Ohne Beenden kein Wechsel — auch nicht fuer den Admin.
        const blocked = await api('/api/v1/admin/provider-subscriptions', {
            method: 'POST', body: JSON.stringify({ provider_key: 'test-kanzlei', action: 'start', plan_code: 'growth', cadence: 'monthly' }),
        });
        expect(blocked.status).toBe(409);

        const ended = await api('/api/v1/admin/provider-subscriptions', {
            method: 'POST', body: JSON.stringify({ provider_key: 'test-kanzlei', action: 'end', reason: 'Umstellung auf Growth' }),
        });
        expect(ended.status).toBe(200);
        expect(ended.body.ended_plan).toBe('essential');
        // 'ended' und ended_at gehoeren zusammen — die Tabelle verlangt das.
        expect(db.provider_subscriptions[0].status).toBe('ended');
        expect(db.provider_subscriptions[0].ended_at).toBeTruthy();

        const again = await api('/api/v1/admin/provider-subscriptions', {
            method: 'POST', body: JSON.stringify({ provider_key: 'test-kanzlei', action: 'start', plan_code: 'growth', cadence: 'annual' }),
        });
        expect(again.status).toBe(201);
        expect(db.provider_subscriptions).toHaveLength(2);
        expect(db.provider_review_log.filter((l: any) => l.subject === 'subscription')).toHaveLength(3);
    });

    it('Beenden ohne laufendes Abo ist ein 409, kein stiller Erfolg', async () => {
        seedProvider();
        seedPricing();
        const r = await api('/api/v1/admin/provider-subscriptions', {
            method: 'POST', body: JSON.stringify({ provider_key: 'test-kanzlei', action: 'end' }),
        });
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('NO_SUBSCRIPTION');
    });

    it('die Admin-Zuweisung ist nicht fuer einen angemeldeten Anbieter offen', async () => {
        seedProvider();
        seedPricing();
        const r = await api('/api/v1/admin/provider-subscriptions', {
            auth: 'jwt', method: 'POST',
            body: JSON.stringify({ provider_key: 'test-kanzlei', action: 'start', plan_code: 'global', cadence: 'monthly' }),
        });
        expect(r.status).toBe(403);
        expect(db.provider_subscriptions ?? []).toHaveLength(0);
    });

    it('der Waechter-Pass rollt den Zyklus eines JAHRESabos monatlich weiter', async () => {
        // Der Fall, der vorher falsch war: zwoelf Zyklen im Jahr, nicht einer.
        // Der Verlaengerungstermin wird dabei vom Abo-Beginn aus gerechnet.
        seedProvider();
        seedPricing();
        seedSubscription('test-kanzlei', 'global', {
            cadence: 'annual', current_period_start: '2026-08-05', current_period_end: '2026-09-05',
            started_at: '2026-08-05T00:00:00Z', renewal_date: '2027-08-05',
        });
        const { runSubscriptionPeriodTick } = await import('../subscriptions.js');
        const r = await runSubscriptionPeriodTick(false, new Date('2026-11-20T00:00:00Z'));
        expect(r.rolled).toBe(1);
        expect(db.provider_subscriptions[0]).toMatchObject({
            current_period_start: '2026-11-05', current_period_end: '2026-12-05',
            renewal_date: '2027-08-05',
        });
    });

    it('der Waechter-Pass rollt eine abgelaufene Periode weiter', async () => {
        seedProvider();
        seedPricing();
        seedSubscription('test-kanzlei', 'growth', {
            current_period_start: '2026-01-01', current_period_end: '2026-02-01', started_at: '2026-01-01T00:00:00Z',
        });
        const { runSubscriptionPeriodTick } = await import('../subscriptions.js');
        const r = await runSubscriptionPeriodTick(false, new Date('2026-03-15T00:00:00Z'));
        expect(r.rolled).toBe(1);
        expect(db.provider_subscriptions[0]).toMatchObject({ current_period_start: '2026-03-01', current_period_end: '2026-04-01' });
        expect(db.event_log.map((e: any) => e.type)).toContain('provider_subscription_period_rolled');
    });

    it('der Waechter-Pass laesst ein beendetes Abo in Ruhe', async () => {
        seedProvider();
        seedPricing();
        seedSubscription('test-kanzlei', 'growth', {
            current_period_start: '2026-01-01', current_period_end: '2026-02-01',
            status: 'ended', ended_at: '2026-02-01T00:00:00Z',
        });
        const { runSubscriptionPeriodTick } = await import('../subscriptions.js');
        const r = await runSubscriptionPeriodTick(false, new Date('2026-03-15T00:00:00Z'));
        expect(r.rolled).toBe(0);
        expect(db.provider_subscriptions[0].current_period_end).toBe('2026-02-01');
    });

    it('Shadow zaehlt, schreibt aber nicht', async () => {
        seedProvider();
        seedPricing();
        seedSubscription('test-kanzlei', 'growth', {
            current_period_start: '2026-01-01', current_period_end: '2026-02-01',
        });
        const { runSubscriptionPeriodTick } = await import('../subscriptions.js');
        const r = await runSubscriptionPeriodTick(true, new Date('2026-03-15T00:00:00Z'));
        expect(r.rolled).toBe(1);
        expect(db.provider_subscriptions[0].current_period_end).toBe('2026-02-01');
    });
});

// ─── Kontakt (contact.ts) ────────────────────────────────────────────────────
// Oeffentlich, eigenes Limit, und ohne CONTACT_INBOX/RESEND_API_KEY ehrlich 503.

describe('POST /api/v1/contact', () => {
    beforeEach(async () => { (await import('../contact.js')).resetContactLimit(); });
    const msg = { lane: 'support', locale: 'en', name: 'Jana', email: 'jana@example.com', message: 'Hallo' };

    it('ist ohne Anmeldung erreichbar und sagt 503, solange kein Postfach konfiguriert ist', async () => {
        const res = await api('/api/v1/contact', { method: 'POST', auth: 'none', body: JSON.stringify(msg) });
        expect(res.status).toBe(503);
        expect(res.body.errorCode).toBe('CONTACT_UNAVAILABLE');
        expect(typeof res.body.correlationId).toBe('string');
        const ev = (db.event_log ?? []).find((e) => e.type === 'contact_unavailable');
        expect(JSON.stringify(ev?.payload)).not.toContain('jana');
    });

    it('prueft vor allem anderen die Eingabe', async () => {
        const res = await api('/api/v1/contact', { method: 'POST', auth: 'none', body: JSON.stringify({ ...msg, email: 'x' }) });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('email');
    });

    it('bremst nach fuenf Nachrichten', async () => {
        for (let i = 0; i < 5; i++) await api('/api/v1/contact', { method: 'POST', auth: 'none', body: JSON.stringify(msg) });
        const res = await api('/api/v1/contact', { method: 'POST', auth: 'none', body: JSON.stringify(msg) });
        expect(res.status).toBe(429);
    });
});

// ─── Phase 5: Anwesenheit, No-Show, Neubuchung, Guthaben (Spec B, ADR-0007) ──
describe('Phase 5 — Anwesenheit, Widerspruch, Neubuchung, Guthaben', () => {
    const past = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
    const dayStr = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
    const attendance = (id: string, body: Record<string, unknown>) => api(`/api/v1/provider/test-kanzlei/bookings/${id}/attendance`, { method: 'PATCH', auth: 'key', body: JSON.stringify(body) });
    const tick = (shadow = false) => { process.env.WATCHERS_SHADOW = shadow ? 'true' : 'false'; return api('/api/v1/admin/watchers/tick', { method: 'POST', body: '{}', auth: 'key' }).finally(() => { delete process.env.WATCHERS_SHADOW; }); };

    function seedLedger(over: Record<string, any> = {}) {
        const row = { id: randomUUID(), kind: 'charge', provider_key: 'test-kanzlei', user_id: USER_ID, booking_id: null, area_code: 'tax-vat', subcategories: [], countries: ['DE'], computed_band: 2, band_version: 1, standard_fee_cents: 14900, plan_code_at_charge: 'growth', plan_version_at_charge: 1, discount_sequence: 1, discount_pct: 10, final_fee_cents: 13410, currency: 'USD', payment_status: 'pending', policy_version: 'lead-fee-policy-v1', created_at: past(48), ...over };
        (db.provider_lead_ledger ??= []).push(row);
        (db.provider_lead_ledger_payment_events ??= []).push({ ledger_id: row.id, status: 'captured', stripe_ref: 'pi_x', created_at: past(48) });
        return row;
    }
    function seedBooking(over: Record<string, any> = {}) {
        const row = { id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: past(3), slot_end: past(2.5), status: 'confirmed', lead_charged: true, identity_revealed: true, message: null, reschedule_count: 0, dispute_status: 'none', created_at: past(72), ...over };
        (db.scheduling ??= []).push(row);
        return row;
    }
    function seedUsers() { (db.users ??= []).push({ id: USER_ID, email: 'jana@example.com', language: 'de' }); }

    it('Anbieter meldet attended → completed, Zaehler, Event', async () => {
        const p = seedProvider({ completed_count: 3 }); seedMember();
        const b = seedBooking();
        const r = await attendance(b.id, { outcome: 'attended' });
        expect(r.status).toBe(200);
        expect(db.scheduling[0].status).toBe('completed');
        expect(p.completed_count).toBe(4);
        expect(db.event_log.some((e) => e.type === 'attendance_reported')).toBe(true);
    });

    it('Anbieter meldet Nutzer-No-Show → no_show_by user, 14-Tage-Frist, Nutzer informiert (neutral, ohne Gebuehr)', async () => {
        seedProvider(); seedMember(); seedUsers();
        const b = seedBooking();
        const r = await attendance(b.id, { outcome: 'user_no_show' });
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ status: 'no_show', no_show_by: 'user', rebook_deadline: dayStr(14), dispute_hours: 48 });
        expect(db.scheduling[0]).toMatchObject({ status: 'no_show', no_show_by: 'user', rebook_deadline: dayStr(14), dispute_status: 'none' });
        expect(db.scheduling[0].lead_charged).toBe(true);
        expect(db.event_log.some((e) => e.type === 'booking_user_no_show')).toBe(true);
        expect(db.notifications).toEqual([expect.objectContaining({ user_id: USER_ID, type: 'no_show_reported' })]);
        const mail = db.event_log.find((e) => e.type === 'email_outbox' && e.payload?.kind === 'no_show_user');
        expect(mail?.payload?.to).toBe('jana@example.com');
        expect(String(mail?.payload?.text)).not.toMatch(/\$|USD|Gebühr|fee/i);
    });

    it('Anwesenheit nur nach dem Slot und nur fuer bestaetigte Termine', async () => {
        seedProvider();
        const b = seedBooking({ slot_start: future(1), slot_end: future(1) });
        expect((await attendance(b.id, { outcome: 'attended' })).status).toBe(409);
        expect((await attendance(b.id, { outcome: 'nonsense' })).status).toBe(400);
    });

    it('Plattformfehler → cancelled by system, Frist ohne Guthaben, kein Vorfall', async () => {
        seedProvider(); seedMember();
        const b = seedBooking();
        const r = await attendance(b.id, { outcome: 'platform_failure', note: 'Video-Link tot' });
        expect(r.status).toBe(200);
        expect(db.scheduling[0]).toMatchObject({ status: 'cancelled', cancelled_by: 'system', no_show_by: 'platform', rebook_deadline: dayStr(14) });
        expect(db.provider_performance_incidents ?? []).toHaveLength(0);
    });

    it('Nutzer meldet Anbieter-No-Show → Vorfall, Anbieter informiert, kein Guthaben', async () => {
        seedProvider(); seedMember();
        const b = seedBooking();
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'no_show' }) });
        expect(r.status).toBe(200);
        expect(db.scheduling[0]).toMatchObject({ status: 'no_show', no_show_by: 'provider' });
        expect(db.provider_performance_incidents).toEqual([expect.objectContaining({ provider_key: 'test-kanzlei', booking_id: b.id, kind: 'no_show', source: 'user_report' })]);
        expect(db.notifications).toEqual([expect.objectContaining({ user_id: MEMBER_ID, type: 'performance_incident' })]);
        expect(db.scheduling[0].rebook_deadline).toBeUndefined();
    });

    it('Widerspruch binnen 48 h → open; danach 409; Admin entscheidet upheld → Vorfall statt Guthaben', async () => {
        seedProvider(); seedMember();
        const b = seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(10), rebook_deadline: dayStr(13) });
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ action: 'dispute', note: 'Ich war da, der Link ging nicht' }) });
        expect(r.status).toBe(200);
        expect(db.scheduling[0].dispute_status).toBe('open');
        expect(db.notifications).toEqual([expect.objectContaining({ user_id: MEMBER_ID, type: 'dispute_opened' })]);
        expect((await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ action: 'dispute' }) })).body.errorCode).toBe('ALREADY_DISPUTED');

        const late = seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(50), rebook_deadline: dayStr(12) });
        expect((await api(`/api/v1/scheduling/${late.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ action: 'dispute' }) })).body.errorCode).toBe('DISPUTE_WINDOW_CLOSED');

        expect((await api(`/api/v1/admin/bookings/${b.id}/dispute`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ resolution: 'upheld' }) })).status).toBe(403);
        const adm = await api(`/api/v1/admin/bookings/${b.id}/dispute`, { method: 'PATCH', auth: 'key', body: JSON.stringify({ resolution: 'upheld', note: 'Link nachweislich defekt' }) });
        expect(adm.status).toBe(200);
        expect(db.scheduling[0]).toMatchObject({ dispute_status: 'upheld', no_show_by: 'provider' });
        expect(db.scheduling[0].credit_decided_at).toBeTruthy();
        expect(db.provider_performance_incidents).toEqual([expect.objectContaining({ booking_id: b.id, source: 'admin' })]);
    });

    it('Neubuchung in der Frist: neue Zeile am selben Lead, keine zweite Gebuehr, Frist erledigt', async () => {
        seedProvider(); seedMember();
        const ledger = seedLedger();
        const snap = { email: 'test@complihub.test', company_name: 'Profilfirma GmbH', message: null, topic: { area_code: 'tax-vat', countries: ['DE'] } };
        const b = seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(10), rebook_deadline: dayStr(13), lead_ledger_id: ledger.id, acknowledgement_version: 'booking-ack-v1', shared_fields: ['email', 'company_name', 'message'], shared_snapshot: snap });
        const target = future(3);
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: target }) });
        expect(r.status).toBe(201);
        expect(r.body).toMatchObject({ status: 'confirmed', slot_start: target, rebooked_from: b.id });
        const neu = db.scheduling.find((x) => x.id === r.body.id);
        // Schritt 4 (Pruefung H1): die Neubuchung teilt dasselbe, was bestaetigt wurde.
        expect(neu.shared_snapshot).toEqual(snap);
        expect(neu).toMatchObject({ status: 'confirmed', lead_ledger_id: ledger.id, rebooked_from: b.id, lead_charged: false, acknowledgement_version: 'booking-ack-v1' });
        expect(db.scheduling[0].credit_decided_at).toBeTruthy();
        expect(db.provider_lead_ledger).toHaveLength(1);
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        expect(db.event_log.some((e) => e.type === 'booking_rebooked')).toBe(true);
        expect(db.notifications).toEqual([expect.objectContaining({ user_id: MEMBER_ID, type: 'booking_created' })]);
        // 23.10.2026: auch die Neubuchung legt erst nach dem Audit offen.
        expect(db.event_log.find((e) => e.type === 'lead.revealed' && e.payload.bookingId === neu.id)?.payload).toMatchObject({ rebookedFrom: b.id, sharedFields: ['email', 'company_name', 'message'] });
        expect(neu.shared_released_at).toBeTruthy();
    });

    it('Neubuchung, deren Audit scheitert: der Termin steht, die Daten bleiben beim Anbieter zu', async () => {
        // Befund Pruefung 23.10.: rebookWithoutFee setzte identity_revealed und
        // kopierte den Schnappschuss — ohne Audit, auch wenn die alte Buchung
        // nie freigegeben war.
        seedProvider(); seedMember();
        const ledger = seedLedger();
        const b = seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(10), rebook_deadline: dayStr(13), lead_ledger_id: ledger.id, acknowledgement_version: 'booking-ack-v1', shared_fields: ['email'], shared_snapshot: { email: 'test@complihub.test' }, shared_released_at: null, sharing_confirmed_at: null });
        const { supabaseApi } = await import('../supabase.js');
        const realInsert = supabaseApi.insert;
        const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any, o?: any) => {
            if (table === 'event_log' && data?.type === 'lead.revealed') throw new Error('event_log unavailable');
            return realInsert(table, data, o);
        });
        let r: any;
        try { r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: future(3) }) }); } finally { spy.mockRestore(); }
        expect(r.status).toBe(201);
        const neu = db.scheduling.find((x) => x.id === r.body.id);
        expect(neu.shared_released_at ?? null).toBeNull();
        // Kein erfundenes Bestaetigungsdatum: war keins da, kommt keins dazu.
        expect(neu.sharing_confirmed_at).toBeNull();
    }, 15_000);

    it('Umbuchung: zweimal ja, das dritte Mal 409 RESCHEDULE_LIMIT', async () => {
        seedProvider();
        const b = seedBooking({ slot_start: future(1), slot_end: future(1), reschedule_count: 1 });
        expect((await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: future(2) }) })).status).toBe(200);
        expect(db.scheduling[0].reschedule_count).toBe(2);
        const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ slot_start: future(3) }) });
        expect(r.status).toBe(409);
        expect(r.body).toMatchObject({ errorCode: 'RESCHEDULE_LIMIT', limit: 2 });
    });

    it('Mehrfachbuchung: derselbe Nutzer beim selben Anbieter binnen 30 Tagen zahlt keine zweite Gebuehr', async () => {
        const { session } = seedBookable();
        const first = await book(standardBody(session));
        expect(first.status).toBe(201);
        expect(db.provider_lead_ledger).toHaveLength(1);
        stripeMock.createPaymentIntent.mockClear();
        const second = await book(standardBody(session, { slot_start: new Date(Date.now() + 9 * 86_400_000).toISOString() }));
        expect(second.status).toBe(201);
        expect(second.body.booking.rebooked_from).toBe(first.body.booking.id);
        expect(db.provider_lead_ledger).toHaveLength(1);
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        const zweite = db.scheduling.find((x) => x.id === second.body.booking.id);
        expect(zweite).toMatchObject({ lead_ledger_id: db.provider_lead_ledger[0].id, rebooked_from: first.body.booking.id, lead_charged: true });
        expect(db.event_log.some((e) => e.type === 'booking_linked_to_lead')).toBe(true);
        expect(db.event_log.filter((e) => e.type === 'provider_lead_charged')).toHaveLength(1);
        // Der Zaehler steht weiter auf dem Stand der ersten Buchung.
        expect(db.provider_discount_counter[0].used).toBe(1);
    });

    it('Frist abgelaufen ohne Neubuchung → 30 % Guthaben, Ledger-Credit, Event, Anbieter informiert — und nur einmal', async () => {
        seedProvider(); seedMember(); seedUsers();
        const ledger = seedLedger();
        const b = seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(15 * 24), rebook_deadline: dayStr(-1), lead_ledger_id: ledger.id });
        // Shadow: nur Marker.
        const sh = await tick(true);
        expect(sh.body.summary).toMatchObject({ creditsIssued: 1, rebookDeadlinesClosed: 1 });
        expect(db.provider_credits ?? []).toHaveLength(0);
        expect(db.event_log.some((e) => e.type === 'rebook_deadline_closed_shadow')).toBe(true);
        // Live.
        const live = await tick(false);
        expect(live.body.summary).toMatchObject({ creditsIssued: 1, rebookDeadlinesClosed: 1 });
        expect(db.provider_credits).toEqual([expect.objectContaining({ provider_key: 'test-kanzlei', amount_cents: 4023, reason: 'user_no_rebook_30pct', ledger_id: ledger.id, booking_id: b.id })]);
        expect(db.provider_lead_ledger.find((l) => l.kind === 'credit')).toMatchObject({ refers_to: ledger.id, final_fee_cents: 4023, booking_id: b.id });
        expect(db.event_log.find((e) => e.type === 'lead.credit_issued')?.payload).toMatchObject({ bookingId: b.id, creditCents: 4023, pct: 30 });
        expect(db.notifications.some((n) => n.user_id === MEMBER_ID && n.type === 'credit_issued')).toBe(true);
        expect(db.event_log.some((e) => e.type === 'email_outbox' && e.payload?.kind === 'credit_issued_provider')).toBe(true);
        expect(db.scheduling[0].credit_decided_at).toBeTruthy();
        // Zweiter Lauf: nichts mehr.
        const again = await tick(false);
        expect(again.body.summary).toMatchObject({ creditsIssued: 0, rebookDeadlinesClosed: 0 });
        expect(db.provider_credits).toHaveLength(1);
    });

    // ─── B13: Anbieter-No-Show wird nie stumm verschluckt ───────────────────
    it('B13: scheitert der Vorfall nach der No-Show-Meldung des Nutzers, bleibt die 200 — aber die Luecke steht im Protokoll', async () => {
        seedProvider(); seedMember();
        const b = seedBooking({ status: 'completed', slot_start: past(5), slot_end: past(4.5) });
        const { supabaseApi } = await import('../supabase.js');
        const realInsert = supabaseApi.insert;
        const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
            if (table === 'provider_performance_incidents') throw new Error('incidents table locked');
            return realInsert(table, data);
        });
        try {
            const r = await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'no_show' }) });
            expect(r.status).toBe(200);
        } finally { spy.mockRestore(); }
        expect(db.scheduling[0].status).toBe('no_show');
        expect(db.event_log.find((e) => e.type === 'provider_no_show_record_failed')?.payload).toMatchObject({ bookingId: b.id, providerKey: 'test-kanzlei' });
        expect(db.provider_performance_incidents ?? []).toHaveLength(0);
    });

    // ─── B6: Guthaben vor der Frist ─────────────────────────────────────────
    it('B6: wirft der Guthaben-Insert, bleibt die Frist offen und der naechste Tick holt das Guthaben nach', async () => {
        seedProvider(); seedMember(); seedUsers();
        const ledger = seedLedger();
        const b = seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(15 * 24), rebook_deadline: dayStr(-1), lead_ledger_id: ledger.id });
        const { supabaseApi } = await import('../supabase.js');
        const realInsert = supabaseApi.insert;
        const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
            if (table === 'provider_credits') throw new Error('connection reset');
            return realInsert(table, data);
        });
        try {
            const r = await tick(false);
            expect(r.body.summary).toMatchObject({ creditsIssued: 0, rebookDeadlinesClosed: 0 });
        } finally { spy.mockRestore(); }
        // Vorher: credit_decided_at gesetzt, Guthaben weg. Jetzt: Frist offen, nichts verloren.
        expect(db.scheduling[0].credit_decided_at).toBeUndefined();
        expect(db.provider_credits ?? []).toHaveLength(0);
        expect((db.notifications ?? []).filter((n) => n.type === 'credit_issued')).toHaveLength(0);
        const r2 = await tick(false);
        expect(r2.body.summary).toMatchObject({ creditsIssued: 1, rebookDeadlinesClosed: 1 });
        expect(db.provider_credits).toEqual([expect.objectContaining({ booking_id: b.id, amount_cents: 4023 })]);
        expect(db.scheduling[0].credit_decided_at).toBeTruthy();
    });

    it('B6: Guthaben steht schon (Abbruch nach dem Insert) → Frist wird geschlossen, nichts doppelt, keine zweite Meldung', async () => {
        seedProvider(); seedMember(); seedUsers();
        const ledger = seedLedger();
        const b = seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(15 * 24), rebook_deadline: dayStr(-1), lead_ledger_id: ledger.id });
        (db.provider_credits ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', amount_cents: 4023, currency: 'USD', reason: 'user_no_rebook_30pct', ledger_id: ledger.id, booking_id: b.id, created_at: past(1) });
        const { supabaseApi } = await import('../supabase.js');
        const realInsert = supabaseApi.insert;
        // Der Test-Store kennt keinen Unique-Index — die Verletzung kommt hier von Hand.
        const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
            if (table === 'provider_credits' && (db.provider_credits ?? []).some((c: any) => c.booking_id === data.booking_id && c.amount_cents > 0)) {
                throw new Error('duplicate key value violates unique constraint "provider_credits_booking_uq" (23505)');
            }
            return realInsert(table, data);
        });
        try {
            const r = await tick(false);
            expect(r.body.summary).toMatchObject({ creditsIssued: 1, rebookDeadlinesClosed: 1 });
        } finally { spy.mockRestore(); }
        expect(db.provider_credits).toHaveLength(1);
        expect(db.scheduling[0].credit_decided_at).toBeTruthy();
        expect((db.notifications ?? []).filter((n) => n.type === 'credit_issued')).toHaveLength(0);
        expect(db.event_log.find((e) => e.type === 'lead.credit_issued')?.payload).toMatchObject({ bookingId: b.id, resumed: true });
    });

    it('Nutzer-Absage mit Lead-Gebuehr oeffnet die Neubuchungsfrist, ohne No-Show zu werden', async () => {
        seedProvider(); seedMember();
        const ledger = seedLedger();
        const b = seedBooking({ slot_start: future(2), slot_end: future(2), lead_ledger_id: ledger.id });
        const ohneLead = seedBooking({ slot_start: future(3), slot_end: future(3) });
        await api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'cancelled' }) });
        await api(`/api/v1/scheduling/${ohneLead.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'cancelled' }) });
        expect(b).toMatchObject({ status: 'cancelled', cancelled_by: 'user', rebook_deadline: dayStr(14), rebook_reminders_sent: 0 });
        expect(b.no_show_by ?? null).toBeNull();
        expect(ohneLead.rebook_deadline ?? null).toBeNull();
        // In der Frist: keine Erinnerung an den Nutzer (bewusste Absage).
        const r = await tick(false);
        expect(r.body.summary).toMatchObject({ rebookReminders: 0, creditsIssued: 0 });
        expect((db.notifications ?? []).some((n: any) => n.type === 'rebook_reminder')).toBe(false);
    });

    it('Frist nach Nutzer-Absage abgelaufen → 30 % Guthaben mit eigenem Satz fuer den Anbieter', async () => {
        seedProvider(); seedMember(); seedUsers();
        const ledger = seedLedger();
        const b = seedBooking({ status: 'cancelled', cancelled_by: 'user', cancelled_at: past(15 * 24), rebook_deadline: dayStr(-1), lead_ledger_id: ledger.id });
        const live = await tick(false);
        expect(live.body.summary).toMatchObject({ creditsIssued: 1, rebookDeadlinesClosed: 1 });
        expect(db.provider_credits).toEqual([expect.objectContaining({ amount_cents: 4023, booking_id: b.id })]);
        expect(db.provider_credits[0].note).toContain('cancelled by user');
        expect(db.notifications.find((n: any) => n.type === 'credit_issued')?.payload).toMatchObject({ amount: '4023', label: 'cancelled' });
        const mail = db.event_log.find((e: any) => e.type === 'email_outbox' && e.payload?.kind === 'credit_issued_provider');
        expect(mail?.payload?.text).toMatch(/abgesagt|cancelled/);
        expect(mail?.payload?.text).not.toMatch(/nicht erschienen|did not attend/);
    });

    it('Frist abgelaufen nach Plattformfehler oder offenem Widerspruch → kein Guthaben', async () => {
        seedProvider(); seedMember();
        const l1 = seedLedger(); const l2 = seedLedger();
        seedBooking({ status: 'cancelled', no_show_by: 'platform', no_show_reported_at: past(15 * 24), rebook_deadline: dayStr(-1), lead_ledger_id: l1.id });
        seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(15 * 24), rebook_deadline: dayStr(-1), lead_ledger_id: l2.id, dispute_status: 'open' });
        const live = await tick(false);
        expect(live.body.summary).toMatchObject({ creditsIssued: 0, rebookDeadlinesClosed: 1 });
        expect(db.provider_credits ?? []).toHaveLength(0);
        expect(db.scheduling[0].credit_decided_at).toBeTruthy();
        expect(db.scheduling[1].credit_decided_at).toBeUndefined();
    });

    it('Neubuchungs-Erinnerung an Tag 1, je einmal; Terminerinnerung T-24h und T-1h an beide Seiten', async () => {
        seedProvider(); seedMember(); seedUsers();
        seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(26), rebook_deadline: dayStr(13), rebook_reminders_sent: 0 });
        const soon = seedBooking({ slot_start: new Date(Date.now() + 23 * 3_600_000).toISOString(), slot_end: new Date(Date.now() + 23.5 * 3_600_000).toISOString(), reminder_24h_sent: false, reminder_1h_sent: false });
        const r1 = await tick(false);
        expect(r1.body.summary).toMatchObject({ rebookReminders: 1, appointmentReminders: 1 });
        expect(db.scheduling[0].rebook_reminders_sent).toBe(1);
        expect(db.scheduling[1]).toMatchObject({ reminder_24h_sent: true, reminder_1h_sent: false });
        expect(db.notifications.filter((n) => n.type === 'appointment_reminder').map((n) => n.user_id).sort()).toEqual([MEMBER_ID, USER_ID].sort());
        expect(db.event_log.filter((e) => e.type === 'email_outbox' && String(e.payload?.kind).startsWith('appointment_reminder')).map((e) => e.payload?.kind).sort()).toEqual(['appointment_reminder_provider', 'appointment_reminder_user']);
        const r2 = await tick(false);
        expect(r2.body.summary).toMatchObject({ rebookReminders: 0, appointmentReminders: 0 });
        // Eine Stunde vorher: die zweite Stufe.
        soon.slot_start = new Date(Date.now() + 50 * 60_000).toISOString(); soon.slot_end = new Date(Date.now() + 80 * 60_000).toISOString();
        const r3 = await tick(false);
        expect(r3.body.summary.appointmentReminders).toBe(1);
        expect(db.scheduling[1].reminder_1h_sent).toBe(true);
    });

    it('Buchungslisten tragen die Phase-5-Felder, nie Geld auf dem Nutzer-Draht', async () => {
        seedProvider(); seedMember();
        seedBooking({ status: 'no_show', no_show_by: 'user', no_show_reported_at: past(10), rebook_deadline: dayStr(13) });
        const prov = await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'key' });
        expect(prov.body.bookings[0]).toMatchObject({ no_show_by: 'user', dispute_status: 'none', rebook_deadline: dayStr(13), reschedule_limit: 2, attendance_reportable: false, rebook_open: true });
        const user = await api('/api/v1/bookings', { auth: 'jwt' });
        expect(user.body.bookings[0]).toMatchObject({ no_show_by: 'user', dispute_status: 'none', rebook_deadline: dayStr(13), rebook_open: true });
        expect(user.body.bookings[0].dispute_open_until).toBeTruthy();
        // Nur Schlüsselnamen prüfen: Werte wie randomUUID()-IDs enthalten sonst zufällig „fee“.
        expect(JSON.stringify(user.body)).not.toMatch(/"\w*(fee|band|ledger|credit)\w*":/i);
    });

    it('Monatslauf mit provider-Filter rechnet nur diesen Anbieter ab', async () => {
        seedProvider({ billing_ready: true }); seedPricing();
        seedSubscription('test-kanzlei', 'growth', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
        seedSubscription('andere-kanzlei', 'essential', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
        const body = (extra: object) => JSON.stringify({ period: new Date().toISOString().slice(0, 7), dry_run: true, ...extra });
        const alle = await api('/api/v1/admin/billing/run', { method: 'POST', auth: 'key', body: body({}) });
        expect(alle.body.results.map((r: any) => r.provider).sort()).toEqual(['andere-kanzlei', 'test-kanzlei']);
        const einer = await api('/api/v1/admin/billing/run', { method: 'POST', auth: 'key', body: body({ provider: 'test-kanzlei' }) });
        expect(einer.body).toMatchObject({ only_provider: 'test-kanzlei', providers: 1 });
        expect(einer.body.results.map((r: any) => r.provider)).toEqual(['test-kanzlei']);
        const kaputt = await api('/api/v1/admin/billing/run', { method: 'POST', auth: 'key', body: body({ provider: 'DROP TABLE' }) });
        expect(kaputt.status).toBe(400);
        // Vertippt (dahlman statt dahlmann): rot statt „0 Anbieter, nichts abgerechnet".
        const vertippt = await api('/api/v1/admin/billing/run', { method: 'POST', auth: 'key', body: body({ provider: 'test-kanzle' }) });
        expect(vertippt.status).toBe(404);
        expect(vertippt.body.errorCode).toBe('PROVIDER_NOT_FOUND');
    });

    // ─── B7: Monatslauf in Schritten, wieder aufnehmbar, je Anbieter abgesichert ───
    describe('Monatslauf (B7): DB-Zeile vor dem Finalisieren, Wiederaufnahme statt zweiter Rechnung, ein Fehler stoppt nicht alle', () => {
        const period = () => new Date().toISOString().slice(0, 7);
        const live = (extra: object = {}) => api('/api/v1/admin/billing/run', { method: 'POST', auth: 'key', body: JSON.stringify({ period: period(), dry_run: false, ...extra }) });
        /** Ein kleiner Stripe: legt Rechnungen an, zaehlt Aufrufe, kann an einer Stelle scheitern. */
        function fakeStripe(opts: { failOn?: RegExp; failFor?: string } = {}) {
            const invoices = new Map<string, { id: string; status: string; items: number }>();
            const calls: string[] = [];
            let n = 0;
            stripeMock.stripeRequest.mockImplementation(async (method: string, path: string, params: any) => {
                calls.push(`${method} ${path}`);
                if (opts.failOn?.test(path) && (!opts.failFor || JSON.stringify(params ?? {}).includes(opts.failFor) || path.includes(opts.failFor))) throw new Error(`stripe down at ${path}`);
                if (method === 'POST' && path === 'invoices') { const id = `in_test_${++n}`; invoices.set(id, { id, status: 'draft', items: 0 }); return { id }; }
                if (method === 'POST' && path === 'invoiceitems') { invoices.get(String(params.invoice))!.items++; return { id: 'ii_x' }; }
                const m = /^invoices\/(in_[a-z0-9_]+)(?:\/(finalize|send))?$/.exec(path);
                if (m) {
                    const inv = invoices.get(m[1])!;
                    if (m[2] === 'finalize') { inv.status = 'open'; return { id: inv.id, number: `CH-${inv.id}`, status: 'open', total: 9900, due_date: 1800000000, hosted_invoice_url: 'https://pay.example/x', invoice_pdf: 'https://pay.example/x.pdf' }; }
                    if (m[2] === 'send') return { id: inv.id };
                    return { id: inv.id, status: inv.status, total: inv.status === 'open' ? 9900 : 0, lines: { data: new Array(inv.items).fill({}) }, number: inv.status === 'open' ? `CH-${inv.id}` : undefined, due_date: 1800000000 };
                }
                throw new Error(`unmocked stripe call: ${path}`);
            });
            return { invoices, calls };
        }
        function zweiAbos() {
            seedProvider({ billing_ready: true, stripe_customer_id: 'cus_test' }); seedPricing();
            seedProvider({ provider_key: 'andere-kanzlei', name: 'Andere Kanzlei', stripe_customer_id: 'cus_andere' });
            seedSubscription('test-kanzlei', 'growth', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
            seedSubscription('andere-kanzlei', 'growth', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
        }

        it('Happy Path: Zeile steht als draft VOR dem Finalisieren und wird danach open', async () => {
            zweiAbos();
            const { calls } = fakeStripe();
            const { supabaseApi } = await import('../supabase.js');
            const seen: string[] = [];
            const realInsert = supabaseApi.insert;
            const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
                if (table === 'invoices') seen.push(`insert:${data.status}:${calls.filter((c) => /finalize/.test(c)).length}`);
                return realInsert(table, data);
            });
            try {
                const r = await live({ provider: 'test-kanzlei' });
                expect(r.status).toBe(200);
                expect(r.body.errors).toBe(0);
                expect(r.body.results[0]).toMatchObject({ provider: 'test-kanzlei', invoice: 'CH-in_test_1', total_cents: 9900 });
            } finally { spy.mockRestore(); }
            // Der Insert kam als draft, bevor irgendein finalize lief.
            expect(seen).toEqual(['insert:draft:0']);
            expect(db.invoices).toHaveLength(1);
            expect(db.invoices[0]).toMatchObject({ status: 'open', invoice_number: 'CH-in_test_1', stripe_invoice_id: 'in_test_1', hosted_invoice_url: 'https://pay.example/x' });
            expect(calls.filter((c) => c === 'POST invoices')).toHaveLength(1);
            expect(calls).toContain('POST invoices/in_test_1/send');
        });

        it('Abbruch nach dem Stripe-Create: der naechste Lauf nimmt den draft auf — keine zweite Stripe-Rechnung', async () => {
            zweiAbos();
            const first = fakeStripe({ failOn: /invoiceitems/ });
            const r1 = await live({ provider: 'test-kanzlei' });
            expect(r1.status).toBe(200);
            expect(r1.body.errors).toBe(1);
            expect(r1.body.results[0]).toMatchObject({ provider: 'test-kanzlei', error: 'issue_failed' });
            expect(db.invoices).toHaveLength(1);
            expect(db.invoices[0]).toMatchObject({ status: 'draft', stripe_invoice_id: 'in_test_1' });
            expect(db.event_log.map((e: any) => e.type)).toContain('invoice_run_failed');
            // Entwuerfe sind fuer den Anbieter keine Rechnung.
            const list = await api('/api/v1/provider/test-kanzlei/invoices', { auth: 'key' });
            expect(list.body.invoices).toHaveLength(0);
            // Zweiter Lauf: Stripe ist wieder da.
            const second = fakeStripe();
            second.invoices.set('in_test_1', { id: 'in_test_1', status: 'draft', items: 0 });
            const r2 = await live({ provider: 'test-kanzlei' });
            expect(r2.body.errors).toBe(0);
            expect(r2.body.results[0]).toMatchObject({ provider: 'test-kanzlei', invoice: 'CH-in_test_1', resumed: true });
            expect(second.calls.filter((c) => c === 'POST invoices')).toHaveLength(0);
            expect(second.calls.filter((c) => c === 'POST invoiceitems')).toHaveLength(1);
            expect(db.invoices).toHaveLength(1);
            expect(db.invoices[0].status).toBe('open');
            void first;
        });

        it('Abbruch nach dem Finalisieren: Wiederaufnahme schickt nicht noch einmal, zieht nur die Zeile nach', async () => {
            zweiAbos();
            fakeStripe({ failOn: /\/send$/ });
            // send schlaegt fehl → Rechnung ist finalisiert, Zeile wird trotzdem open (send-Fehler ist nicht fatal).
            const r1 = await live({ provider: 'test-kanzlei' });
            expect(r1.body.errors).toBe(0);
            expect(db.invoices[0].status).toBe('open');
            expect(db.event_log.map((e: any) => e.type)).toContain('invoice_send_failed');
            // Simuliere den Fall „finalisiert, aber Update der Zeile kam nicht an": Zeile wieder auf draft.
            db.invoices[0].status = 'draft';
            const again = fakeStripe();
            again.invoices.set('in_test_1', { id: 'in_test_1', status: 'open', items: 2 });
            const r2 = await live({ provider: 'test-kanzlei' });
            expect(r2.body.results[0]).toMatchObject({ resumed: true, invoice: 'CH-in_test_1' });
            expect(again.calls).not.toContain('POST invoices/in_test_1/send');
            expect(again.calls).not.toContain('POST invoices/in_test_1/finalize');
            expect(db.invoices[0].status).toBe('open');
        });

        it('ein Anbieter scheitert, der andere wird trotzdem abgerechnet', async () => {
            zweiAbos();
            fakeStripe({ failOn: /^invoices$/, failFor: 'andere-kanzlei' });
            const r = await live();
            expect(r.status).toBe(200);
            expect(r.body.errors).toBe(1);
            const byKey = Object.fromEntries(r.body.results.map((x: any) => [x.provider, x]));
            expect(byKey['andere-kanzlei']).toMatchObject({ error: 'issue_failed' });
            expect(byKey['test-kanzlei']).toMatchObject({ invoice: expect.stringMatching(/^CH-in_test_/) });
            expect(db.invoices.filter((i: any) => i.status === 'open')).toHaveLength(1);
        });

        it('Guthaben wird bei Wiederaufnahme nur einmal verbraucht', async () => {
            zweiAbos();
            (db.provider_credits ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', amount_cents: 2000, currency: 'USD', reason: 'user_no_rebook_30pct', created_at: new Date().toISOString() });
            fakeStripe({ failOn: /finalize/ });
            await live({ provider: 'test-kanzlei' });
            expect(db.invoices[0].status).toBe('draft');
            expect(db.invoices[0].line_items).toHaveLength(2);
            expect(db.provider_credits.filter((c: any) => c.reason === 'consumed')).toHaveLength(0);
            const second = fakeStripe();
            second.invoices.set('in_test_1', { id: 'in_test_1', status: 'draft', items: 2 });
            await live({ provider: 'test-kanzlei' });
            expect(db.provider_credits.filter((c: any) => c.reason === 'consumed')).toHaveLength(1);
            expect(db.provider_credits.find((c: any) => c.reason === 'consumed').amount_cents).toBe(-2000);
            // Ein dritter Lauf: schon ausgestellt, nichts doppelt.
            const r3 = await live({ provider: 'test-kanzlei' });
            expect(r3.body.results[0]).toMatchObject({ skipped: 'already invoiced' });
            expect(db.provider_credits.filter((c: any) => c.reason === 'consumed')).toHaveLength(1);
        });
    });

    it('Monatslauf verrechnet Guthaben bis zur Rechnungssumme (dry_run) und zeigt es in der Vorschau', async () => {
        seedProvider({ billing_ready: true }); seedPricing(); seedSubscription('test-kanzlei', 'growth', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
        (db.provider_credits ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', amount_cents: 4023, currency: 'USD', reason: 'user_no_rebook_30pct', created_at: past(1) });
        const run = await api('/api/v1/admin/billing/run', { method: 'POST', auth: 'key', body: JSON.stringify({ period: new Date().toISOString().slice(0, 7), dry_run: true }) });
        expect(run.status).toBe(200);
        const r0 = run.body.results.find((x: any) => x.provider === 'test-kanzlei');
        expect(r0).toMatchObject({ dry_run: true, credit_applied_cents: 4023, total_cents: 9900 - 4023 });
        expect(r0.lines).toHaveLength(2);
        expect(r0.lines[1].amount_cents).toBe(-4023);
        const prev = await api('/api/v1/provider/test-kanzlei/billing/preview', { auth: 'key' });
        expect(prev.body).toMatchObject({ credit_balance_cents: 4023, credit_applied_cents: 4023 });
        expect(prev.body.total_after_credit_cents).toBe(prev.body.total_cents - 4023);
        expect(prev.body.credits).toHaveLength(1);
    });
});

// ─── Kalender verbinden (Nylas Hosted Auth, nylasAuth.ts) ────────────────────

describe('Phase 6 — Performance aus Fakten, Ranking ohne Annahmen, Serien-No-Shows, Verfuegbarkeit', () => {
    const past = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
    function bk(over: Record<string, any> = {}) {
        const row = { id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: past(72), slot_end: past(71.5), status: 'completed', lead_charged: true, identity_revealed: true, dispute_status: 'none', created_at: past(100), ...over };
        (db.scheduling ??= []).push(row);
        return row;
    }
    function review(rating: number, categories: string[] = []) {
        (db.reviews ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', from_role: 'user', to_role: 'provider', verified: true, booking_id: randomUUID(), rating, categories, created_at: past(1) });
    }
    const perf = (q = '') => api(`/api/v1/provider/test-kanzlei/performance${q}`, { auth: 'key' });

    it('GET performance: Fakten je Anbieter, Quoten ab 5, Verlauf ab enhanced, CSV erst ab advanced', async () => {
        seedProvider(); seedPricing(); seedSubscription('test-kanzlei', 'growth', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
        bk(); bk(); bk(); bk({ status: 'no_show', no_show_by: 'user' }); bk({ status: 'no_show', no_show_by: 'provider' }); bk({ status: 'cancelled', cancelled_by: 'provider' });
        bk({ status: 'confirmed', slot_start: future(2), slot_end: future(2) });
        (db.provider_performance_incidents ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', booking_id: randomUUID(), kind: 'no_show', source: 'user_report', recorded_at: past(5) });
        review(5, ['would_use_again']); review(4);
        const r = await perf();
        expect(r.status).toBe(200);
        expect(r.body.performance).toMatchObject({ bookings: 6, rates_shown: true, attended: { count: 3, rate: 0.5, of: 6 }, user_no_show: { count: 1 }, provider_no_show: { count: 1 }, cancelled_by_provider: { count: 1 }, upcoming: 1 });
        expect(r.body.performance.incidents).toMatchObject({ count: 1, alert_at: 2, pause_at: 3 });
        expect(r.body.performance.rating).toEqual({ average: 4.5, count: 2, min_count: 5 });
        expect(r.body.analytics).toEqual({ level: 'enhanced', trends: true, export: false });
        expect(r.body.trends.area[0]).toMatchObject({ key: 'unknown', bookings: 6 });
        expect(JSON.stringify(r.body)).not.toMatch(/trust|score/i);
        expect((await perf('?format=csv')).status).toBe(403);
    });

    it('Essential sieht dieselben Fakten ohne Verlauf; Global bekommt den CSV-Export ohne Nutzerdaten', async () => {
        seedProvider(); seedPricing(); seedSubscription('test-kanzlei', 'essential', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
        bk(); bk({ status: 'no_show', no_show_by: 'user' });
        const basic = await perf();
        expect(basic.body.analytics.level).toBe('basic');
        expect(basic.body.trends).toBeUndefined();
        expect(basic.body.performance.bookings).toBe(2);
        db.provider_subscriptions[0].plan_code = 'global';
        const adv = await perf();
        expect(adv.body.analytics).toEqual({ level: 'advanced', trends: true, export: true });
        expect(adv.body.performance.bookings).toBe(2);
        const res = await fetch(`${BASE}/api/v1/provider/test-kanzlei/performance?format=csv`, { headers: { 'x-api-key': API_KEY } });
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('text/csv');
        const csv = await res.text();
        expect(csv.split('\n')[0]).toBe('booking_id,slot_start,status,no_show_by,cancelled_by,dispute_status,area_code,country');
        expect(csv).not.toContain(USER_ID);
    });

    it('GET overview: Zustand, naechste Termine, Kontingent, Belastungen, Guthaben, Aufgaben', async () => {
        seedProvider({ billing_ready: true, nylas_grant_id: 'g1', lifecycle_status: 'active' }); seedPricing();
        seedSubscription('test-kanzlei', 'growth', { current_period_start: '2020-01-01', started_at: '2020-01-01T00:00:00Z' });
        (db.provider_discount_counter ??= []).push({ provider_key: 'test-kanzlei', cycle_start: '2020-01-01', used: 2 });
        const l = { id: randomUUID(), kind: 'charge', provider_key: 'test-kanzlei', final_fee_cents: 13410, currency: 'USD', payment_status: 'pending', created_at: past(48) };
        (db.provider_lead_ledger ??= []).push(l);
        (db.provider_lead_ledger_payment_events ??= []).push({ ledger_id: l.id, status: 'captured', created_at: past(48) });
        (db.provider_credits ??= []).push({ provider_key: 'test-kanzlei', amount_cents: 4023, currency: 'USD', reason: 'user_no_rebook_30pct' });
        bk({ status: 'confirmed', slot_start: past(3), slot_end: past(2.5) });
        bk({ status: 'confirmed', slot_start: future(2), slot_end: future(2) });
        bk({ status: 'no_show', no_show_by: 'user', dispute_status: 'open' });
        (db.provider_evidence ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', evidence_type: 'insurance', expires_at: future(20) });
        const r = await api('/api/v1/provider/test-kanzlei/overview', { auth: 'key' });
        expect(r.status).toBe(200);
        expect(r.body.status).toMatchObject({ verified: true, billing_ready: true, booking_open: true, calendar_connected: true });
        expect(r.body.plan).toMatchObject({ code: 'growth', analytics_level: 'enhanced', discount: { count: 3, used: 2, remaining: 1 } });
        expect(r.body.leads).toMatchObject({ count: 1, final_cents: 13410 });
        expect(r.body.credit_balance_cents).toBe(4023);
        expect(r.body.upcoming).toHaveLength(1);
        expect(r.body.report_open).toBe(1);
        expect(r.body.tasks.map((t: any) => t.kind)).toEqual(['attendance_report', 'dispute_open', 'evidence_expiring']);
    });

    it('Serien-No-Shows: zwei Vorfaelle → Hinweis, drei → Buchungspause mit Einspruch; Sichtbarkeit bleibt', async () => {
        seedProvider({ depth: 'independent' }); seedMember();
        const report = async () => { const b = bk({ status: 'confirmed' }); return api(`/api/v1/scheduling/${b.id}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'no_show' }) }); };
        expect((await report()).status).toBe(200);
        expect(db.event_log.filter((e) => e.type === 'provider_serial_no_show')).toHaveLength(0);
        expect((await report()).status).toBe(200);
        expect(db.event_log.filter((e) => e.type === 'provider_serial_no_show')).toEqual([expect.objectContaining({ payload: expect.objectContaining({ state: 'alert', count: 2 }) })]);
        expect(db.notifications.some((n) => n.type === 'serial_no_show_alert' && n.user_id === MEMBER_ID)).toBe(true);
        expect(db.event_log.some((e) => e.type === 'email_outbox' && e.payload?.kind === 'serial_no_show_alert_provider')).toBe(true);
        expect(db.providers[0].booking_paused_at ?? null).toBeNull();

        expect((await report()).status).toBe(200);
        expect(db.providers[0].booking_paused_at).toBeTruthy();
        expect(db.provider_enforcement_actions).toEqual([expect.objectContaining({ provider_key: 'test-kanzlei', action: 'booking_pause', source: 'auto_no_show' })]);
        expect(db.notifications.some((n) => n.type === 'booking_paused')).toBe(true);
        expect(db.event_log.some((e) => e.type === 'admin_alert' && e.payload?.kind === 'provider_serial_no_show')).toBe(true);

        // Sichtbar bleibt er; nur Slots und Buchung sind zu.
        const search = await api('/api/v1/search', { method: 'POST', auth: 'none', body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }) });
        expect(search.body.providers).toHaveLength(1);
        const slots = await api(`/api/v1/p/${refOf('test-kanzlei')}/slots`, { auth: 'jwt' });
        expect(slots.body).toMatchObject({ slots: [], booking_open: false, reason: 'paused' });
        const detail = await api(`/api/v1/p/${refOf('test-kanzlei')}/detail`, { auth: 'jwt' });
        expect(detail.body.detail.bookable_chargeable).toBe(false);
        const perfR = await perf();
        expect(perfR.body.enforcement).toMatchObject({ action: 'booking_pause', incident_count: 3 });

        // Einspruch: einmal ja, zweimal 409; ohne Text 400.
        const actionId = db.provider_enforcement_actions[0].id;
        expect((await api(`/api/v1/provider/test-kanzlei/enforcement/${actionId}/appeal`, { method: 'POST', auth: 'key', body: JSON.stringify({}) })).status).toBe(400);
        expect((await api(`/api/v1/provider/test-kanzlei/enforcement/${actionId}/appeal`, { method: 'POST', auth: 'key', body: JSON.stringify({ note: 'Zwei der drei Nutzer waren im falschen Raum' }) })).status).toBe(200);
        expect((await api(`/api/v1/provider/test-kanzlei/enforcement/${actionId}/appeal`, { method: 'POST', auth: 'key', body: JSON.stringify({ note: 'nochmal' }) })).body.errorCode).toBe('ALREADY_APPEALED');
        expect(db.event_log.some((e) => e.type === 'admin_alert' && e.payload?.kind === 'enforcement_appeal')).toBe(true);

        // Admin hebt auf: Pause weg, Anbieter informiert; JWT darf das nicht.
        expect((await api(`/api/v1/admin/providers/test-kanzlei/enforcement/${actionId}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ decision: 'lifted' }) })).status).toBe(403);
        const adm = await api(`/api/v1/admin/providers/test-kanzlei/enforcement/${actionId}`, { method: 'PATCH', auth: 'key', body: JSON.stringify({ decision: 'lifted', note: 'Einspruch berechtigt' }) });
        expect(adm.status).toBe(200);
        expect(db.providers[0].booking_paused_at ?? null).toBeNull();
        expect(db.provider_enforcement_actions[0]).toMatchObject({ decision: 'lifted' });
        expect(db.notifications.some((n) => n.type === 'enforcement_decided')).toBe(true);
        expect((await api(`/api/v1/p/${refOf('test-kanzlei')}/slots`, { auth: 'jwt' })).body.booking_open).toBe(true);
    });

    it('Buchung waehrend der Pause: 409 BOOKING_PAUSED ohne Grund auf dem Nutzer-Draht, kein Stripe-Aufruf', async () => {
        const { session } = seedBookable({ booking_paused_at: past(1) });
        const r = await book(standardBody(session));
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('BOOKING_PAUSED');
        expect(JSON.stringify(r.body)).not.toMatch(/no.?show|incident|Vorfall/i);
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
    });

    it('Nutzer mit zwei gemeldeten No-Shows: ein Admin-Hinweis, kein Gate', async () => {
        seedProvider(); seedMember(); (db.users ??= []).push({ id: USER_ID, email: 'jana@example.com', language: 'de' });
        const attendance = (id: string) => api(`/api/v1/provider/test-kanzlei/bookings/${id}/attendance`, { method: 'PATCH', auth: 'key', body: JSON.stringify({ outcome: 'user_no_show' }) });
        const a = bk({ status: 'confirmed' }); const b = bk({ status: 'confirmed' });
        expect((await attendance(a.id)).status).toBe(200);
        await new Promise((r) => setTimeout(r, 20));
        expect(db.event_log.filter((e) => e.type === 'admin_alert' && e.payload?.kind === 'user_serial_no_show')).toHaveLength(0);
        expect((await attendance(b.id)).status).toBe(200);
        await new Promise((r) => setTimeout(r, 20));
        expect(db.event_log.filter((e) => e.type === 'admin_alert' && e.payload?.kind === 'user_serial_no_show')).toEqual([expect.objectContaining({ payload: expect.objectContaining({ userId: USER_ID, count: 2 }) })]);
        // Der Nutzer kann weiter buchen — kein Gate.
        expect(db.users[0].blocked ?? null).toBeNull();
    });

    it('Verfuegbarkeit: Fenster und Zeitzone, Slots folgen ihnen; Abwesend sperrt die Slots', async () => {
        seedProvider(); seedMember('test-kanzlei', USER_ID);
        const patch = (body: Record<string, unknown>) => api('/api/v1/provider/test-kanzlei/availability', { method: 'PATCH', auth: 'jwt', body: JSON.stringify(body) });
        expect((await patch({ hours: { mon: [{ from: '09:15', to: '12:00' }] } })).status).toBe(400);
        expect((await patch({ timezone: 'Mars/Olympus' })).status).toBe(400);
        const r = await patch({ hours: { mon: [{ from: '09:00', to: '10:00' }], tue: [{ from: '09:00', to: '10:00' }], wed: [{ from: '09:00', to: '10:00' }], thu: [{ from: '09:00', to: '10:00' }], fri: [{ from: '09:00', to: '10:00' }] }, timezone: 'Europe/Madrid' });
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ timezone: 'Europe/Madrid', booking_paused_at: null });
        expect(db.providers[0].availability_hours.mon).toEqual([{ from: '09:00', to: '10:00' }]);
        const slots = await api(`/api/v1/p/${refOf('test-kanzlei')}/slots`, { auth: 'jwt' });
        expect(slots.body.booking_open).toBe(true);
        // Zwei Slots je Werktag ueber 14 Tage, nie mehr als 10 Werktage.
        expect(slots.body.slots.length).toBeGreaterThanOrEqual(18);
        expect(slots.body.slots.length).toBeLessThanOrEqual(20);
        for (const iso of slots.body.slots) {
            const local = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
            expect(['09:00', '09:30']).toContain(local);
        }
        expect((await patch({ status: 'ooo', until: future(5) })).status).toBe(200);
        expect((await api(`/api/v1/p/${refOf('test-kanzlei')}/slots`, { auth: 'jwt' })).body).toMatchObject({ slots: [], booking_open: false, reason: 'ooo' });
    });

    it('Ranking ohne Annahmen: der Anbieter ohne Daten steht neutral, nicht vor dem mit Fakten; rank_basis nennt es', async () => {
        seedProvider({ depth: 'independent', provider_key: 'ohne-daten', rating: null, completed_count: 0 });
        seedProvider({ depth: 'independent', provider_key: 'mit-fakten', rating: null, completed_count: 0 });
        for (let i = 0; i < 6; i++) bk({ provider_key: 'mit-fakten' });
        for (const rt of [5, 4, 5]) (db.reviews ??= []).push({ id: randomUUID(), provider_key: 'mit-fakten', from_role: 'user', to_role: 'provider', verified: true, booking_id: randomUUID(), rating: rt, created_at: past(1) });
        const r = await api('/api/v1/search', { method: 'POST', auth: 'none', body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }) });
        expect(r.status).toBe(200);
        expect(r.body.providers).toHaveLength(2);
        const first = r.body.providers[0]; const second = r.body.providers[1];
        expect(first.rank_basis).toMatchObject({ completed: 6, bookings: 6, incidents: 0, neutral: [] });
        expect(second.rank_basis).toMatchObject({ completed: 0, bookings: 0, neutral: ['rating', 'completion'] });
        expect(JSON.stringify(r.body)).not.toMatch(/confirmation_rate":0\.8|response_hours":7/);
    });

    // Wizard-Audit, Plan-Effekte (Entscheidung 23.10.2026): "neutral" heisst
    // "ohne Daten". Wer noch nie buchbar war, hat keine Buchungen und steht
    // damit neutral, ohne Abzug. Wer frueher buchbar war, behaelt seine echte
    // Bilanz — gute wie schlechte. Der Zahlungsstatus (`bookable_chargeable`)
    // beruehrt den Rang nie (§14).
    describe('Plan-Effekt: der Zahlungsstatus ist kein Ranking-Merkmal', () => {
        const suche = () => api('/api/v1/search', { method: 'POST', auth: 'none', body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }) });
        const reviewFor = (key: string, rating: number) => (db.reviews ??= []).push({ id: randomUUID(), provider_key: key, from_role: 'user', to_role: 'provider', verified: true, booking_id: randomUUID(), rating, created_at: past(1) });

        it('noch nie buchbar: neutral wie ein buchbarer ohne Daten, kein Abzug', async () => {
            seedProvider({ provider_key: 'zahlt', rating: null, completed_count: 0 });
            seedProvider({ provider_key: 'zahlt-nicht', rating: null, completed_count: 0, bookable: false });
            const r = await suche();
            const byRef = new Map(r.body.providers.map((p: any) => [p.public_ref, p]));
            expect(byRef.get(refOf('zahlt-nicht')).rank_basis).toEqual(byRef.get(refOf('zahlt')).rank_basis);
            expect(byRef.get(refOf('zahlt-nicht')).rank_basis.neutral).toEqual(['rating', 'completion']);
            expect(byRef.get(refOf('zahlt-nicht')).match).toBe(byRef.get(refOf('zahlt')).match);
        });

        it('noch nie buchbar, aber tiefer geprueft: steht vor dem buchbaren — die Buchbarkeit zieht nichts ab', async () => {
            seedProvider({ provider_key: 'buchbar', rating: null, completed_count: 0, depth: 'none' });
            seedProvider({ provider_key: 'geprueft', rating: null, completed_count: 0, depth: 'independent', bookable: false });
            const r = await suche();
            expect(r.body.providers.map((p: any) => p.public_ref)).toEqual([refOf('geprueft'), refOf('buchbar')]);
        });

        // Die Reihenfolge des Anlegens ist absichtlich so gewaehlt, dass ein
        // Gleichstand (Qualitaet auf neutral gezwungen) den Test faellt: bei
        // gleichem Score behaelt die Liste die Reihenfolge der Daten.
        it('frueher buchbar, gute Bilanz: sie bleibt in der Zahlungspause und hebt ihn', async () => {
            seedProvider({ provider_key: 'neu', rating: null, completed_count: 0 });
            seedProvider({ provider_key: 'pausiert', rating: null, completed_count: 0, bookable: false });
            for (let i = 0; i < 6; i++) bk({ provider_key: 'pausiert' });
            for (const rt of [5, 5, 4]) reviewFor('pausiert', rt);
            const r = await suche();
            expect(r.body.providers.map((p: any) => p.public_ref)).toEqual([refOf('pausiert'), refOf('neu')]);
            expect(r.body.providers[0].rank_basis).toMatchObject({ completed: 6, bookings: 6, neutral: [] });
        });

        it('frueher buchbar, schlechte Bilanz: kuendigen setzt sie nicht auf neutral zurueck', async () => {
            seedProvider({ provider_key: 'pausiert', rating: null, completed_count: 0, bookable: false });
            seedProvider({ provider_key: 'neu', rating: null, completed_count: 0 });
            for (let i = 0; i < 3; i++) bk({ provider_key: 'pausiert' });
            for (let i = 0; i < 3; i++) bk({ provider_key: 'pausiert', status: 'no_show', no_show_by: 'provider' });
            for (const rt of [2, 1, 2]) reviewFor('pausiert', rt);
            const r = await suche();
            expect(r.body.providers.map((p: any) => p.public_ref)).toEqual([refOf('neu'), refOf('pausiert')]);
        });
    });
});

describe('Kalender: Nylas Hosted Auth', () => {
    const member = () => (db.provider_members ??= []).push({ provider_key: 'test-kanzlei', user_id: USER_ID, role: 'owner' });
    const configure = () => {
        process.env.NYLAS_API_KEY = 'nyk_test';
        process.env.NYLAS_CLIENT_ID = 'client-123';
        process.env.NYLAS_CALLBACK_URI = 'https://api.test/api/v1/nylas/callback';
        process.env.PUBLIC_APP_URL = 'https://app.test';
    };
    const unconfigure = () => { delete process.env.NYLAS_CLIENT_ID; delete process.env.NYLAS_CALLBACK_URI; };
    const callback = (qs: string) => fetch(`${BASE}/api/v1/nylas/callback?${qs}`, { redirect: 'manual' });

    afterAll(() => {
        for (const k of ['NYLAS_API_KEY', 'NYLAS_CLIENT_ID', 'NYLAS_CALLBACK_URI']) delete process.env[k];
    });

    beforeEach(() => {
        nylasAuthMock.exchangeCode.mockReset();
        nylasAuthMock.revokeGrant.mockReset().mockResolvedValue(true);
    });

    it('Status ohne Konfiguration und ohne Kalender', async () => {
        unconfigure();
        seedProvider(); member();
        const res = await api('/api/v1/provider/test-kanzlei/calendar', { auth: 'jwt' });
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ configured: false, connected: false, email: null });
        const c = await api('/api/v1/provider/test-kanzlei/calendar/connect', { method: 'POST', auth: 'jwt', body: '{}' });
        expect(c.status).toBe(503);
        expect(c.body.errorCode).toBe('CALENDAR_NOT_CONFIGURED');
    });

    it('fremder Anbieter: 404 auf Status und Verbinden', async () => {
        configure();
        seedProvider();
        expect((await api('/api/v1/provider/test-kanzlei/calendar', { auth: 'jwt' })).status).toBe(404);
        expect((await api('/api/v1/provider/test-kanzlei/calendar/connect', { method: 'POST', auth: 'jwt', body: '{}' })).status).toBe(404);
    });

    it('verbinden: Auth-URL, Rueckweg speichert Grant und Adresse, Status zeigt sie', async () => {
        configure();
        seedProvider(); member();
        const c = await api('/api/v1/provider/test-kanzlei/calendar/connect', { method: 'POST', auth: 'jwt', body: JSON.stringify({ locale: 'de' }) });
        expect(c.status).toBe(200);
        const url = new URL(c.body.url);
        expect(url.pathname).toBe('/v3/connect/auth');
        const state = url.searchParams.get('state')!;

        nylasAuthMock.exchangeCode.mockResolvedValue({ grantId: 'grant-1', email: 'kalender@testkanzlei.example' });
        const back = await callback(`code=abc&state=${encodeURIComponent(state)}`);
        expect(back.status).toBe(302);
        expect(back.headers.get('location')).toBe('https://app.test/de/provider-dashboard/settings?calendar=connected');
        expect(db.providers[0]).toMatchObject({ nylas_grant_id: 'grant-1', nylas_calendar_id: 'kalender@testkanzlei.example' });
        expect((db.event_log ?? []).some((e) => e.type === 'calendar_connected')).toBe(true);

        const st = await api('/api/v1/provider/test-kanzlei/calendar', { auth: 'jwt' });
        expect(st.body).toEqual({ configured: true, connected: true, email: 'kalender@testkanzlei.example' });
    });

    it('Rueckweg ohne gueltigen state oder abgelehnt: nichts gespeichert, zurueck mit failed', async () => {
        configure();
        seedProvider();
        const forged = await callback('code=abc&state=erfunden.signatur');
        expect(forged.status).toBe(302);
        expect(forged.headers.get('location')).toContain('calendar=failed');
        expect(nylasAuthMock.exchangeCode).not.toHaveBeenCalled();
        const { signState } = await vi.importActual<typeof import('../nylasAuth.js')>('../nylasAuth.js');
        const denied = await callback(`error=access_denied&state=${encodeURIComponent(signState('test-kanzlei', 'en'))}`);
        expect(denied.headers.get('location')).toContain('calendar=failed');
        expect(db.providers[0].nylas_grant_id ?? null).toBeNull();
    });

    it('Tausch scheitert: failed, nichts gespeichert', async () => {
        configure();
        seedProvider();
        const { signState } = await vi.importActual<typeof import('../nylasAuth.js')>('../nylasAuth.js');
        nylasAuthMock.exchangeCode.mockResolvedValue(null);
        const back = await callback(`code=abc&state=${encodeURIComponent(signState('test-kanzlei', 'tr'))}`);
        expect(back.headers.get('location')).toBe('https://app.test/tr/provider-dashboard/settings?calendar=failed');
        expect(db.providers[0].nylas_grant_id ?? null).toBeNull();
    });

    it('trennen: widerruft bei Nylas und leert die Felder', async () => {
        configure();
        seedProvider({ nylas_grant_id: 'grant-1', nylas_calendar_id: 'k@x.de' }); member();
        const res = await api('/api/v1/provider/test-kanzlei/calendar', { method: 'DELETE', auth: 'jwt' });
        expect(res.status).toBe(200);
        expect(nylasAuthMock.revokeGrant).toHaveBeenCalledWith('grant-1');
        expect(db.providers[0]).toMatchObject({ nylas_grant_id: null, nylas_calendar_id: null });
    });
});

// ─── Pausiert = nicht in neuen Ergebnissen, nicht buchbar (Canvas C2, 10.10.2026)
// Bis hierher versprach die Oberflaeche „umgeleitet, Ranking eingefroren",
// der Server liess den Anbieter sichtbar und buchbar und halbierte seinen Rang.
// Jetzt gilt das Versprechen: raus aus Suche, Slots und Buchung — ohne Abzug.
describe('Slots: `calendar_checked` sagt, ob der Kalender geantwortet hat', () => {
    const slots = () => api(`/api/v1/p/${refOf('test-kanzlei')}/slots`, { auth: 'jwt' });
    const sec = (iso: string) => Math.floor(Date.parse(iso) / 1000);

    beforeEach(() => { nylasMock.on = true; nylasMock.fetchBusy.mockReset(); });
    afterEach(() => { nylasMock.on = false; vi.restoreAllMocks(); });

    it('zieht die Belegung ab und meldet true, wenn der Kalender antwortet', async () => {
        seedProvider({ nylas_grant_id: 'grant-1', nylas_calendar_id: 'k@x.de' });
        nylasMock.fetchBusy.mockResolvedValue([]);
        const frei = await slots();
        expect(frei.body.calendar_checked).toBe(true);
        expect(frei.body.slots.length).toBeGreaterThan(1);
        expect(nylasMock.fetchBusy).toHaveBeenCalledWith('grant-1', 'k@x.de', expect.any(Number), expect.any(Number));

        // Ein Termin quer zum Raster macht genau den ersten Slot unbuchbar.
        const erster = frei.body.slots[0];
        nylasMock.fetchBusy.mockResolvedValue([{ start: sec(erster) + 300, end: sec(erster) + 900 }]);
        const belegt = await slots();
        expect(belegt.body.calendar_checked).toBe(true);
        expect(belegt.body.slots).toEqual(frei.body.slots.slice(1));
    });

    it('meldet false und schreibt einen Fehler ins Log, wenn der Kalender nicht antwortet — die Slots bleiben stehen', async () => {
        seedProvider({ nylas_grant_id: 'grant-1', nylas_calendar_id: 'k@x.de' });
        nylasMock.fetchBusy.mockResolvedValue([]);
        const mitKalender = await slots();

        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        nylasMock.fetchBusy.mockResolvedValue(null);
        const r = await slots();
        expect(r.status).toBe(200);
        expect(r.body.calendar_checked).toBe(false);
        expect(r.body.booking_open).toBe(true);
        // Lieber ein Slot zu viel als eine leere Buchungsseite.
        expect(r.body.slots).toEqual(mitKalender.body.slots);
        const zeile = log.mock.calls.map((c) => String(c[0])).find((l) => l.includes('ERR_CALENDAR_BUSY'));
        expect(zeile).toBeDefined();
        expect(JSON.parse(zeile!)).toMatchObject({ level: 'error', errorCode: 'ERR_CALENDAR_BUSY', providerKey: 'test-kanzlei' });
    });

    it('meldet false ohne verbundenen Kalender und fragt Nylas dann nicht', async () => {
        seedProvider();
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const r = await slots();
        expect(r.body.calendar_checked).toBe(false);
        expect(r.body.slots.length).toBeGreaterThan(0);
        expect(nylasMock.fetchBusy).not.toHaveBeenCalled();
        // Kein Kalender ist kein Fehler.
        expect(log.mock.calls.some((c) => String(c[0]).includes('ERR_CALENDAR_BUSY'))).toBe(false);
    });
});

describe('availability = ooo — pausiert', () => {
    const suche = () => api('/api/v1/search', {
        method: 'POST',
        body: JSON.stringify({ country: 'DE', structured_answers: { markets: ['DE'], domains: ['tax-vat'] } }),
    });

    it('fehlt in /search; die Gegenprobe ohne Pause erscheint', async () => {
        seedProvider({ provider_key: 'pausiert', availability: 'ooo' });
        seedProvider({ provider_key: 'da', availability: 'available' });
        const r = await suche();
        expect(r.status).toBe(200);
        expect(r.body.providers.map((p: any) => p.public_ref)).toEqual([refOf('da')]);
    });

    it('kommt nach dem Fortsetzen mit unveraendertem Rang zurueck — kein Abzug', async () => {
        // Phase 6 (ADR-0009): das Ranking liest die Bewertung aus verifizierten
        // Reviews nach Buchung, nicht aus der Spalte — und erst ab fuenf. Der
        // Unterschied steht deshalb in den Reviews, nicht in `rating`.
        seedProvider({ provider_key: 'schwaecher', rating: null });
        const staerker = seedProvider({ provider_key: 'staerker', rating: null, availability: 'ooo' });
        const gestern = new Date(Date.now() - 86_400_000).toISOString();
        for (let i = 0; i < 5; i++) {
            (db.reviews ??= []).push({ id: randomUUID(), provider_key: 'staerker', from_role: 'user', to_role: 'provider', verified: true, booking_id: randomUUID(), rating: 5, created_at: gestern });
            db.reviews.push({ id: randomUUID(), provider_key: 'schwaecher', from_role: 'user', to_role: 'provider', verified: true, booking_id: randomUUID(), rating: 3, created_at: gestern });
        }
        expect((await suche()).body.providers).toHaveLength(1);
        staerker.availability = 'available';
        const r = await suche();
        expect(r.body.providers.map((p: any) => p.public_ref)).toEqual([refOf('staerker'), refOf('schwaecher')]);
    });

    it('liefert keine Slots, die Gegenprobe ohne Pause schon', async () => {
        seedProvider({ availability: 'ooo' });
        const r = await api(`/api/v1/p/${refOf('test-kanzlei')}/slots`, { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ slots: [], paused: true });
        db.providers[0].availability = 'available';
        const frei = await api(`/api/v1/p/${refOf('test-kanzlei')}/slots`, { auth: 'jwt' });
        expect(frei.body.slots.length).toBeGreaterThan(0);
        expect(frei.body.paused).toBeUndefined();
    });

    it('Buchung: 409 PROVIDER_PAUSED, keine Belastung, keine Buchung', async () => {
        const { session } = seedBookable({ availability: 'ooo' });
        const r = await book(standardBody(session));
        expect(r.status).toBe(409);
        expect(r.body.errorCode).toBe('PROVIDER_PAUSED');
        expect(JSON.stringify(r.body)).not.toMatch(/Testkanzlei|provider_key/);
        expect(stripeMock.createPaymentIntent).not.toHaveBeenCalled();
        expect(db.provider_lead_ledger ?? []).toHaveLength(0);
        expect(db.scheduling ?? []).toHaveLength(0);
    });
});

// ─── Privacy Critical Acceptance Tests (Checklist v1.0, EN-Launch Schritt 4) ─
// Je Test die Nummer der Checkliste. #1 und #7 belegt "Anonymitaet auf dem
// Draht" oben, #6 die Fehlerzweige der Buchung, #5 gibt es erst mit dem
// Feature "Alternative available". Hier: was am 10.10.2026 fehlte.
describe('Privacy Critical Tests (Checklist v1.0)', () => {
    const asUser = (jwt: string, path: string, init: RequestInit = {}) =>
        api(path, { ...init, auth: 'none', headers: { authorization: `Bearer ${jwt}`, ...(init.headers as any) } });
    const PROFILE_JWT = signJwt({ sub: USER_ID, email: 'test@complihub.test', user_metadata: { company_name: 'Profilfirma GmbH' } });
    const settle = () => new Promise((r) => setTimeout(r, 20));
    const denied = () => (db.event_log ?? []).filter((e) => e.type === 'access_denied');

    it('#5 Alternative: nach verpasster Frist bleibt die Alternative anonym, und nichts geht an sie', async () => {
        seedProvider();
        seedProvider({ provider_key: 'zweite-kanzlei', public_ref: refOf('zweite-kanzlei'), name: 'Zweite Kanzlei Berlin GmbH', contact_email: 'zweite@kanzlei.example', website_url: 'https://zweite-kanzlei.example', pseudonym_label: 'Verifizierte Steuerberatung · Berlin' });
        const past = new Date(Date.now() - 3_600_000).toISOString();
        (db.engagement_requests ??= []).push({ id: randomUUID(), user_id: USER_ID, provider_key: 'test-kanzlei', country: 'DE', category: 'tax-vat', structured_answers: { company: 'Profilfirma GmbH' }, status: 'confirmed', sla_reply_deadline: past, created_at: past });
        const requestsBefore = db.engagement_requests.length;

        const mine = await api('/api/v1/requests', { auth: 'jwt' });
        const current = mine.body.requests[0].provider_ref;
        const search = await api('/api/v1/search', { method: 'POST', auth: 'jwt', body: JSON.stringify({ country: 'DE', domains: ['tax-vat'], structured_answers: { domains: ['tax-vat'] } }) });
        expect(search.status).toBe(200);
        const alternative = search.body.providers.find((p: any) => p.public_ref !== current);
        expect(alternative?.public_ref).toBe(refOf('zweite-kanzlei'));
        // Anonym auf dem Draht, nicht nur im UI versteckt.
        expect(JSON.stringify(search.body)).not.toMatch(/Zweite Kanzlei|zweite@kanzlei|zweite-kanzlei\.example/);
        // Vorschlagen teilt nichts: keine neue Anfrage, keine Buchung.
        expect(db.engagement_requests).toHaveLength(requestsBefore);
        expect(db.scheduling ?? []).toHaveLength(0);
    });

    it('#2 vor der Buchung: Website-Link 403, das Detail anonym — und der Versuch steht im Log', async () => {
        seedProvider();
        const r = await api(`/api/v1/p/${refOf('test-kanzlei')}/website`, { auth: 'jwt' });
        expect(r.status).toBe(403);
        const d = await api(`/api/v1/p/${refOf('test-kanzlei')}/detail`, { auth: 'jwt' });
        expect(d.body.detail.revealed).toBe(false);
        expect(JSON.stringify(d.body)).not.toMatch(/Testkanzlei|testkanzlei-schmidt|geheim@/);
        await settle();
        expect(denied()).toEqual([expect.objectContaining({ payload: expect.objectContaining({ resource: 'provider_reveal', userId: USER_ID, status: 403 }) })]);
    });

    it('#2b nach der Buchung: Website-Link zaehlt und nennt die Adresse als JSON (kein 302 — neuer Tab ohne Token)', async () => {
        seedProvider();
        const bookingId = randomUUID();
        (db.scheduling ??= []).push({ id: bookingId, provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: inAWeek(), slot_end: inAWeek(), status: 'confirmed', identity_revealed: true });
        const r = await api(`/api/v1/p/${refOf('test-kanzlei')}/website`, { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body).toEqual({ url: 'https://testkanzlei-schmidt.example' });
        expect((db.event_log ?? []).filter((e) => e.type === 'provider_website_outclick')).toEqual([
            expect.objectContaining({ payload: { providerKey: 'test-kanzlei', userId: USER_ID, bookingId } }),
        ]);
        const ohne = await api(`/api/v1/p/${refOf('test-kanzlei')}/website`, { auth: 'none' });
        expect(ohne.status).toBe(401);
        await settle();
        expect(denied()).toEqual([]);
    });

    it('#3 nach der Buchung: der Buchende sieht das Profil offen, ein anderer weiter anonym (A1)', async () => {
        const { invalidateVisibility } = await import('../anonymity.js');
        invalidateVisibility();
        (db.provider_field_visibility ??= []).push(
            { field_path: 'providers.name', visibility_class: 'revealed' },
            { field_path: 'providers.website_url', visibility_class: 'revealed' },
            { field_path: 'providers.contact_email', visibility_class: 'revealed' },
        );
        seedProvider({ work_mode: 'Remote, Kontakt: geheim@testkanzlei.example' });
        (db.scheduling ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: inAWeek(), slot_end: inAWeek(), status: 'confirmed', identity_revealed: true });
        const own = await api(`/api/v1/p/${refOf('test-kanzlei')}/detail`, { auth: 'jwt' });
        expect(own.body.detail).toMatchObject({ revealed: true, name: 'Testkanzlei Schmidt GmbH', website_url: 'https://testkanzlei-schmidt.example', contact_email: 'geheim@testkanzlei.example', work_mode: 'Remote, Kontakt: geheim@testkanzlei.example' });
        const fremd = await asUser(signJwt({ sub: randomUUID(), email: 'x@y.example' }), `/api/v1/p/${refOf('test-kanzlei')}/detail`);
        expect(fremd.body.detail.revealed).toBe(false);
        expect(JSON.stringify(fremd.body)).not.toMatch(/Testkanzlei|testkanzlei-schmidt|geheim@/);
        invalidateVisibility();
    });

    it('#4 mehrere Treffer, eine Buchung: nur der gebuchte Anbieter erfaehrt davon', async () => {
        const { session } = seedBookable();
        const OTHER_MEMBER = randomUUID();
        seedProvider({ provider_key: 'andere-kanzlei', name: 'Andere Kanzlei AG', contact_email: 'andere@kanzlei.example' });
        seedMember('andere-kanzlei', OTHER_MEMBER);
        const r = await book(standardBody(session));
        expect(r.status).toBe(201);
        await settle();
        expect(db.scheduling.map((b) => b.provider_key)).toEqual(['test-kanzlei']);
        expect((db.notifications ?? []).every((n) => n.user_id === MEMBER_ID)).toBe(true);
        const mails = (db.event_log ?? []).filter((e) => e.type === 'email_outbox');
        expect(mails.length).toBeGreaterThan(0);
        expect(JSON.stringify(mails)).not.toMatch(/andere-kanzlei|andere@kanzlei/);
        expect(JSON.stringify(db.notifications ?? [])).not.toContain(OTHER_MEMBER);
    });

    it('#6 Belastung abgelehnt: keine Nutzerdaten in Mitteilung, Mail oder Ereignis', async () => {
        const { session } = seedBookable();
        stripeMock.createPaymentIntent.mockResolvedValue({ ok: false, kind: 'card', reason: 'card_declined', stripeRef: 'pi_fail', detail: 'generic_decline' });
        const r = await asUser(PROFILE_JWT, '/api/v1/scheduling', { method: 'POST', body: JSON.stringify(standardBody(session, { message: 'Geheime Nachricht' })) });
        expect(r.status).toBe(409);
        await settle();
        const spur = JSON.stringify({ n: db.notifications ?? [], e: db.event_log ?? [] });
        expect(spur).not.toMatch(/test@complihub\.test|Profilfirma|Geheime Nachricht/);
        expect(db.scheduling ?? []).toHaveLength(0);
    });

    it('#8 fremde Buchung und fremde Sitzung: abgewiesen und protokolliert; eine unbekannte ID nicht', async () => {
        seedProvider();
        const fremdeBuchung = randomUUID();
        (db.scheduling ??= []).push({ id: fremdeBuchung, provider_key: 'test-kanzlei', user_id: randomUUID(), slot_start: inAWeek(), slot_end: inAWeek(), status: 'confirmed', identity_revealed: true });
        const b = await api(`/api/v1/scheduling/${fremdeBuchung}`, { method: 'PATCH', auth: 'jwt', body: JSON.stringify({ status: 'cancelled' }) });
        expect(b.status).toBe(403);
        const fremdeSitzung = seedSession({ user_id: randomUUID() });
        const s = await api(`/api/v1/session/${fremdeSitzung.id}/obligations`, { auth: 'jwt' });
        expect(s.status).toBe(404);
        const unbekannt = await api(`/api/v1/session/${randomUUID()}/obligations`, { auth: 'jwt' });
        expect(unbekannt.status).toBe(404);
        await settle();
        const log = denied().map((e) => e.payload);
        expect(log).toEqual([
            expect.objectContaining({ resource: 'booking', target: fremdeBuchung, status: 403, userId: USER_ID }),
            expect.objectContaining({ resource: 'session', target: fremdeSitzung.id, status: 404, userId: USER_ID }),
        ]);
        // Keine E-Mail, kein Name im Protokoll.
        expect(JSON.stringify(log)).not.toMatch(/@|Testkanzlei/);
    });

    it('#9 Datenminimierung: der Dialog zeigt, die Buchung haelt fest, der Anbieter liest dieselben Werte (B1)', async () => {
        const { session } = seedBookable();
        // Eine aeltere Anfrage nennt eine ANDERE Firma — bis B1 hat der Anbieter diese gesehen.
        (db.engagement_requests ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, category: 'tax-vat', country: 'DE', structured_answers: { company: 'Anfragefirma KG' }, created_at: '2026-09-30T08:00:00Z' });
        const ack = await asUser(PROFILE_JWT, '/api/v1/acknowledgement?lang=en');
        expect(ack.body.shared_preview).toEqual({ email: 'test@complihub.test', company_name: 'Profilfirma GmbH' });
        const r = await asUser(PROFILE_JWT, '/api/v1/scheduling', { method: 'POST', body: JSON.stringify(standardBody(session)) });
        expect(r.status).toBe(201);
        const snap = { email: 'test@complihub.test', company_name: 'Profilfirma GmbH', message: 'Erstgespräch', topic: { area_code: 'tax-vat', countries: ['DE'] } };
        expect(r.body.booking.shared_snapshot).toEqual(snap);
        expect(db.scheduling[0].shared_snapshot).toEqual(snap);
        (db.users ??= []).push({ id: USER_ID, email: 'test@complihub.test' });
        const memberJwt = signJwt({ sub: MEMBER_ID, email: 'member@kanzlei.example' });
        const p = await asUser(memberJwt, '/api/v1/provider/test-kanzlei/bookings');
        expect(p.status).toBe(200);
        expect(p.body.bookings[0]).toMatchObject({ user_email: 'test@complihub.test', user_company: 'Profilfirma GmbH', message: 'Erstgespräch' });
        expect(JSON.stringify(p.body.bookings[0])).not.toContain('Anfragefirma');
    });

    it('P4: der Ersteller und der Server-Key sehen die Anfrage weiter vollstaendig', async () => {
        seedProvider(); seedMember();
        const engId = randomUUID();
        (db.engagement_requests ??= []).push({ id: engId, provider_key: 'test-kanzlei', user_id: USER_ID, session_id: 'sess-1', requester_email: 'ich@firma.example', category: 'tax-vat', country: 'DE', structured_answers: { company: 'Eigene Firma', turnover: 'high' }, created_at: '2026-10-01T08:00:00Z' });
        const eigene = await api(`/api/v1/engagement/${engId}`, { auth: 'jwt' });
        expect(eigene.status).toBe(200);
        expect(eigene.body.engagement).toMatchObject({ user_id: USER_ID, session_id: 'sess-1', requester_email: 'ich@firma.example', structured_answers: { company: 'Eigene Firma', turnover: 'high' } });
        const server = await api(`/api/v1/engagement/${engId}`, { auth: 'key' });
        expect(server.body.engagement.requester_email).toBe('ich@firma.example');
        // Die Anbieterseite: Inhalt ja, Identitaet nein — auch nicht ueber structured_answers.
        const memberJwt = signJwt({ sub: MEMBER_ID, email: 'member@kanzlei.example' });
        const anbieter = await asUser(memberJwt, `/api/v1/engagement/${engId}`);
        expect(anbieter.body.engagement.structured_answers).toEqual({ turnover: 'high' });
        expect(JSON.stringify(anbieter.body)).not.toMatch(/ich@firma|Eigene Firma|sess-1/);
    });

    it('#8 Anfrage-Thread: nur Ersteller und Anbieter-Mitglieder, und jeder nur als die eigene Seite', async () => {
        seedProvider(); seedMember();
        const engId = randomUUID();
        (db.engagement_requests ??= []).push({ id: engId, provider_key: 'test-kanzlei', user_id: randomUUID(), category: 'tax-vat', country: 'DE', structured_answers: { company: 'Fremde Firma' }, created_at: '2026-10-01T08:00:00Z' });
        // Ein fremder Nutzer liest nicht und schreibt nicht — auch nicht als "provider".
        const lesen = await api(`/api/v1/engagement/${engId}`, { auth: 'jwt' });
        expect(lesen.status).toBe(404);
        expect(JSON.stringify(lesen.body)).not.toContain('Fremde Firma');
        const schreiben = await api(`/api/v1/engagement/${engId}/message`, { method: 'POST', auth: 'jwt', body: JSON.stringify({ author: 'provider', body: 'Hallo' }) });
        expect(schreiben.status).toBe(404);
        expect(db.engagement_messages ?? []).toHaveLength(0);
        // Das Mitglied des Anbieters liest und schreibt als Anbieter, nicht als Nutzer.
        const memberJwt = signJwt({ sub: MEMBER_ID, email: 'member@kanzlei.example' });
        const alsAnbieter = await asUser(memberJwt, `/api/v1/engagement/${engId}`);
        expect(alsAnbieter.status).toBe(200);
        // P4: die Anbieterseite sieht die Anfrage ohne Identitaet des Nutzers — Offenlegung ist Sache der Buchung.
        expect(alsAnbieter.body.engagement).toMatchObject({ id: engId, provider_key: 'test-kanzlei', category: 'tax-vat', country: 'DE' });
        expect(alsAnbieter.body.engagement.user_id).toBeUndefined();
        expect(alsAnbieter.body.engagement.session_id).toBeUndefined();
        expect(alsAnbieter.body.engagement.requester_email).toBeUndefined();
        expect(alsAnbieter.body.engagement.structured_answers.company).toBeUndefined();
        expect(JSON.stringify(alsAnbieter.body)).not.toContain('Fremde Firma');
        expect((await asUser(memberJwt, `/api/v1/engagement/${engId}/message`, { method: 'POST', body: JSON.stringify({ author: 'user', body: 'x' }) })).status).toBe(404);
        expect((await asUser(memberJwt, `/api/v1/engagement/${engId}/message`, { method: 'POST', body: JSON.stringify({ author: 'provider', body: 'Antwort' }) })).status).toBe(201);
        await settle();
        expect(denied().map((e) => e.payload.resource)).toEqual(['engagement', 'engagement', 'engagement']);
    });

    it('#8 Anbieter-Bereich: protokolliert nur, wenn es den Anbieter gibt', async () => {
        seedProvider();
        expect((await api('/api/v1/provider/test-kanzlei/bookings', { auth: 'jwt' })).status).toBe(404);
        expect((await api('/api/v1/provider/gibt-es-nicht/bookings', { auth: 'jwt' })).status).toBe(404);
        await settle();
        expect(denied().map((e) => e.payload.target)).toEqual(['test-kanzlei']);
    });

    it('#3 Detail mit Server-Key ohne Nutzer: anonym, kein Fehler (Pruefung M1)', async () => {
        seedProvider();
        const r = await api(`/api/v1/p/${refOf('test-kanzlei')}/detail`, { auth: 'key' });
        expect(r.status).toBe(200);
        expect(r.body.detail.revealed).toBe(false);
    });

    it('#10 Nachweis: Nutzer, Anbieter, Felder, Bestaetigung und Zeit stehen an der Buchung und im Ereignis', async () => {
        const { session } = seedBookable();
        const r = await asUser(PROFILE_JWT, '/api/v1/scheduling', { method: 'POST', body: JSON.stringify(standardBody(session)) });
        expect(r.status).toBe(201);
        const row = db.scheduling[0];
        expect(row).toMatchObject({ user_id: USER_ID, provider_key: 'test-kanzlei', shared_fields: ['email', 'company_name', 'message'], acknowledgement_version: 'booking-ack-v1' });
        expect(Date.parse(row.sharing_confirmed_at)).not.toBeNaN();
        expect(row.shared_snapshot).toBeTruthy();
        const ev = db.event_log.find((e) => e.type === 'lead.revealed');
        expect(ev.payload).toMatchObject({ bookingId: row.id, sharedFields: ['email', 'company_name', 'message'] });
    });
});

// ─── Phase 7 — Enterprise-API (ADR-0010) ─────────────────────────────────────
//
// Was hier bewiesen wird: ein Schluessel sieht nur den eigenen Anbieter und
// nur Buchungen nach der Offenlegung; ohne Scope 403; ueber dem Limit 429;
// unter Global 403 API_NOT_ELIGIBLE; der Klartext steht nirgends in der
// Datenbank; die alte Fassung gilt nach der Rotation 24 h weiter.
describe('Phase 7 — Enterprise-API: Schluessel, Scopes, Leads, Ereignisse, Limit', () => {
    const MEMBER_JWT = signJwt({ sub: MEMBER_ID, email: 'member@kanzlei.example' });
    const asJwt = (jwt: string, path: string, init: RequestInit = {}) =>
        api(path, { ...init, auth: 'none', headers: { authorization: `Bearer ${jwt}`, ...(init.headers as any) } });
    const asKey = async (key: string, path: string, init: RequestInit = {}) => {
        const res = await fetch(`${BASE}${path}`, { ...init, headers: { 'content-type': 'application/json', authorization: `Bearer ${key}`, ...(init.headers as any) } });
        return { status: res.status, body: await res.json().catch(() => ({})), headers: res.headers };
    };
    const settle = () => new Promise((r) => setTimeout(r, 30));

    function seedGlobal(planCode = 'global') {
        const p = seedProvider(); seedMember(); seedPricing(); seedSubscription('test-kanzlei', planCode);
        return p;
    }
    const requestBody = () => JSON.stringify({ name: 'CRM-Sync', use_case: 'Leads in unser CRM spiegeln', contact_email: 'it@kanzlei.example', requested_scopes: ['leads:read', 'leads:write', 'events:read', 'billing:read'], accept_terms: true });

    /** Antrag → Freigabe → Schluessel. Liefert Klartext und Client-Zeile. */
    async function activeKey(scopes = ['leads:read', 'leads:write', 'events:read', 'billing:read'], limit?: number) {
        const req = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'POST', body: requestBody() });
        expect(req.status).toBe(201);
        const id = req.body.client.id;
        const ok = await api(`/api/v1/admin/api-clients/${id}`, { method: 'PATCH', body: JSON.stringify({ action: 'approve', scopes, rate_limit_per_minute: limit }) });
        expect(ok.status).toBe(200);
        const k = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access/key', { method: 'POST', body: '{}' });
        expect(k.status).toBe(201);
        return { key: k.body.key as string, client: db.api_clients.find((c) => c.id === id) };
    }

    function seedLead(over: Record<string, any> = {}) {
        const row = { id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, slot_start: '2026-11-02T09:00:00Z', slot_end: '2026-11-02T09:30:00Z', status: 'confirmed', lead_charged: true, identity_revealed: true, shared_released_at: '2026-10-01T10:00:00Z', shared_fields: ['email', 'company_name', 'message'], message: 'Bitte USt-Registrierung NL', created_at: '2026-10-01T10:00:00Z', ...over };
        (db.scheduling ??= []).push(row);
        return row;
    }

    it('Essential sieht die Funktion als nicht berechtigt und bekommt beim Antrag 403 ohne Angebot', async () => {
        seedGlobal('essential');
        const g = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access');
        expect(g.status).toBe(200);
        expect(g.body).toMatchObject({ eligible: false, plan_code: 'essential', client: null });
        const r = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'POST', body: requestBody() });
        expect(r.status).toBe(403);
        expect(r.body.errorCode).toBe('API_NOT_ELIGIBLE');
        expect(JSON.stringify(r.body).toLowerCase()).not.toMatch(/upgrade|global|jetzt/);
        expect(db.api_clients ?? []).toHaveLength(0);
    });

    it('Antrag: Pflichtfelder, Nutzungsbedingungen, nur beantragbare Scopes — availability:write nicht', async () => {
        seedGlobal();
        const ohne = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'POST', body: JSON.stringify({ name: 'x', use_case: 'y', contact_email: 'it@kanzlei.example', requested_scopes: ['leads:read'] }) });
        expect(ohne.status).toBe(400); expect(ohne.body.errorCode).toBe('TERMS_NOT_ACCEPTED');
        const falsch = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'POST', body: JSON.stringify({ name: 'x', use_case: 'y', contact_email: 'it@kanzlei.example', requested_scopes: ['availability:write'], accept_terms: true }) });
        expect(falsch.status).toBe(400);
        const ok = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'POST', body: requestBody() });
        expect(ok.status).toBe(201);
        expect(ok.body.client).toMatchObject({ status: 'requested', requested_scopes: ['leads:read', 'leads:write', 'events:read', 'billing:read'], scopes: [], terms_version: 'api-terms-v1' });
        // Staging 2026-10-14: der Antrag schickte `scopes: null` und lief in das
        // NOT NULL der Tabelle — der Test-Store kennt keine Constraints, also
        // steht die Zeile hier woertlich: leeres Array, nie null.
        expect(db.api_clients[0].scopes).toEqual([]);
        expect(db.api_clients[0].scopes).not.toBeNull();
        expect(db.event_log.some((e) => e.type === 'api_access_requested')).toBe(true);
        expect(db.event_log.some((e) => e.type === 'admin_alert' && e.payload.kind === 'api_access_requested')).toBe(true);
        const zweit = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'POST', body: requestBody() });
        expect(zweit.status).toBe(409);
        // Vor der Freigabe gibt es keinen Schluessel.
        const k = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access/key', { method: 'POST', body: '{}' });
        expect(k.status).toBe(409); expect(k.body.errorCode).toBe('API_CLIENT_NOT_APPROVED');
    });

    it('Fremder Login sieht den Antrag eines anderen Anbieters nicht (404), Admin-Routen nur mit Admin', async () => {
        seedGlobal();
        const fremd = await asJwt(USER_JWT, '/api/v1/provider/test-kanzlei/api-access');
        expect(fremd.status).toBe(404);
        const liste = await asJwt(USER_JWT, '/api/v1/admin/api-access');
        expect(liste.status).toBe(403);
    });

    it('Freigabe: Team vergibt Scopes und Limit, Anbieter wird benachrichtigt; Schluessel einmal im Klartext, gespeichert nur der Hash', async () => {
        seedGlobal();
        const { key, client } = await activeKey(['leads:read', 'events:read'], 30);
        await settle();
        expect(key).toMatch(/^chk_live_[0-9a-f]{48}$/);
        expect(client).toMatchObject({ status: 'active', scopes: ['leads:read', 'events:read'], rate_limit_per_minute: 30 });
        expect(client.key_prefix).toMatch(/^chk_live_[0-9a-f]{4}…$/);
        expect(JSON.stringify(db)).not.toContain(key);
        expect((db.notifications ?? []).some((n) => n.type === 'api_access_decided' && n.user_id === MEMBER_ID)).toBe(true);
        const g = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access');
        expect(g.body.client.key_prefix).toBe(client.key_prefix);
        expect(JSON.stringify(g.body)).not.toContain('key_hash');
        // Admin-Liste traegt Tarif und Anbieter, aber ebenfalls keinen Hash.
        const liste = await api('/api/v1/admin/api-access');
        expect(liste.status).toBe(200);
        expect(liste.body.clients[0]).toMatchObject({ provider_key: 'test-kanzlei', plan_code: 'global', eligible: true, status: 'active' });
        expect(JSON.stringify(liste.body)).not.toContain(client.key_hash);
    });

    it('/ext/me antwortet dem Schluessel; ein Schluessel darf keine anderen Routen rufen; ein falscher bekommt 401', async () => {
        seedGlobal();
        const { key } = await activeKey();
        const me = await asKey(key, '/api/v1/ext/me');
        expect(me.status).toBe(200);
        expect(me.body).toMatchObject({ client: { name: 'CRM-Sync' }, provider: { provider_key: 'test-kanzlei' }, plan_code: 'global' });
        expect(me.headers.get('x-ratelimit-limit')).toBe('120');
        const fremd = await asKey(key, '/api/v1/provider/test-kanzlei/bookings');
        expect(fremd.status).toBe(403); expect(fremd.body.errorCode).toBe('API_ROUTE_FORBIDDEN');
        const falsch = await asKey('chk_live_' + '0'.repeat(48), '/api/v1/ext/me');
        expect(falsch.status).toBe(401); expect(falsch.body.errorCode).toBe('INVALID_API_KEY');
        await settle();
        expect((db.api_request_log ?? []).length).toBeGreaterThanOrEqual(2);
        expect(db.api_request_log[0]).toMatchObject({ provider_key: 'test-kanzlei', method: 'GET', route: '/api/v1/ext/me', status: 200 });
    });

    it('Leads: nur nach Offenlegung, nur freigegebene Felder, nie der fremde Anbieter', async () => {
        seedGlobal();
        (db.users ??= []).push({ id: USER_ID, email: 'jana@example.com' });
        (db.engagement_requests ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', user_id: USER_ID, created_at: '2026-09-30T00:00:00Z', structured_answers: { company: 'Jana Trading GmbH' } });
        const offen = seedLead();
        seedLead({ id: randomUUID(), identity_revealed: false, shared_released_at: null, status: 'pending' });          // vor der Offenlegung
        seedLead({ id: randomUUID(), shared_fields: ['company_name'], message: 'geheim', created_at: '2026-10-02T10:00:00Z' }); // nur Firma freigegeben
        (db.scheduling ??= []).push({ id: randomUUID(), provider_key: 'andere-kanzlei', user_id: USER_ID, slot_start: '2026-11-03T09:00:00Z', status: 'confirmed', identity_revealed: true, shared_released_at: '2026-10-03T00:00:00Z', shared_fields: ['email'], created_at: '2026-10-03T00:00:00Z' });
        const { key } = await activeKey();
        const r = await asKey(key, '/api/v1/ext/leads');
        expect(r.status).toBe(200);
        expect(r.body.leads).toHaveLength(2);
        expect(r.body.leads[0]).toMatchObject({ id: offen.id, contact: { email: 'jana@example.com', company: 'Jana Trading GmbH', message: 'Bitte USt-Registrierung NL' }, ext_status: null });
        expect(r.body.leads[1].contact).toEqual({ email: null, company: 'Jana Trading GmbH', message: null });
        const text = JSON.stringify(r.body);
        expect(text).not.toContain('geheim');
        expect(text).not.toContain('andere-kanzlei');
        expect(ohneIds(text)).not.toMatch(/fee|band|ledger|stripe/i);
        // since-Filter und Seite
        const seit = await asKey(key, '/api/v1/ext/leads?since=2026-10-02T00:00:00Z');
        expect(seit.body.leads).toHaveLength(1);
        const seite = await asKey(key, '/api/v1/ext/leads?limit=1');
        expect(seite.body.leads).toHaveLength(1); expect(seite.body.next_since).toBe('2026-10-01T10:00:00Z');
        const falsch = await asKey(key, '/api/v1/ext/leads?since=gestern');
        expect(falsch.status).toBe(400);
    });

    it('Lead-Status setzen braucht leads:write; fremde oder nicht offengelegte Buchung 404', async () => {
        seedGlobal();
        const offen = seedLead();
        const verdeckt = seedLead({ id: randomUUID(), identity_revealed: false, shared_released_at: null });
        const { key } = await activeKey(['leads:read']);
        const ohne = await asKey(key, `/api/v1/ext/leads/${offen.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'contacted' }) });
        expect(ohne.status).toBe(403); expect(ohne.body).toMatchObject({ errorCode: 'API_SCOPE_FORBIDDEN', required_scope: 'leads:write' });
        await api(`/api/v1/admin/api-clients/${db.api_clients[0].id}`, { method: 'PATCH', body: JSON.stringify({ action: 'update', scopes: ['leads:read', 'leads:write'] }) });
        const ok = await asKey(key, `/api/v1/ext/leads/${offen.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'contacted' }) });
        expect(ok.status).toBe(200);
        expect(db.scheduling.find((b) => b.id === offen.id).ext_status).toBe('contacted');
        expect(db.event_log.some((e) => e.type === 'lead_ext_status_set')).toBe(true);
        const nein = await asKey(key, `/api/v1/ext/leads/${verdeckt.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'won' }) });
        expect(nein.status).toBe(404);
        const falsch = await asKey(key, `/api/v1/ext/leads/${offen.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'hot' }) });
        expect(falsch.status).toBe(400);
        const gefiltert = await asKey(key, '/api/v1/ext/leads?status=contacted');
        expect(gefiltert.body.leads.map((l: any) => l.id)).toEqual([offen.id]);
    });

    it('Ereignisse: Spec-B-Namen, nur der eigene Anbieter, nie Kontaktdaten aus der Nutzlast, since-Cursor', async () => {
        seedGlobal();
        const bid = randomUUID();
        (db.event_log ??= []).push(
            { id: randomUUID(), type: 'scheduling_confirmed', payload: { bookingId: bid, providerKey: 'test-kanzlei', userId: USER_ID, slot_start: '2026-11-02T09:00:00Z', email: 'jana@example.com' }, timestamp: '2026-10-01T10:00:00Z' },
            { id: randomUUID(), type: 'lead.revealed', payload: { bookingId: bid, providerKey: 'test-kanzlei', sharedFields: ['email'], acknowledgementVersion: 'booking-ack-v1' }, timestamp: '2026-10-01T10:00:01Z' },
            { id: randomUUID(), type: 'attendance_reported', payload: { bookingId: bid, providerKey: 'test-kanzlei', outcome: 'user_no_show', by: 'provider' }, timestamp: '2026-11-02T10:00:00Z' },
            { id: randomUUID(), type: 'lead.credit_issued', payload: { bookingId: bid, provider_key: 'test-kanzlei', creditCents: 4470, currency: 'USD', pct: 30 }, timestamp: '2026-11-17T00:00:00Z' },
            { id: randomUUID(), type: 'scheduling_confirmed', payload: { bookingId: randomUUID(), providerKey: 'andere-kanzlei' }, timestamp: '2026-11-18T00:00:00Z' },
            { id: randomUUID(), type: 'session_updated', payload: { providerKey: 'test-kanzlei' }, timestamp: '2026-11-19T00:00:00Z' },
        );
        const { key } = await activeKey();
        const r = await asKey(key, '/api/v1/ext/events');
        expect(r.status).toBe(200);
        expect(r.body.events.map((e: any) => e.type)).toEqual(['booking.created', 'lead.revealed', 'user.no_show', 'lead.credit_issued']);
        expect(r.body.events[0]).toMatchObject({ booking_id: bid, data: { slot_start: '2026-11-02T09:00:00Z' } });
        expect(r.body.events[1].data).toEqual({ shared_fields: ['email'], acknowledgement_version: 'booking-ack-v1' });
        const text = JSON.stringify(r.body);
        expect(text).not.toContain('jana@example.com');
        expect(text).not.toContain(USER_ID);
        expect(text).not.toContain('andere-kanzlei');
        const seit = await asKey(key, '/api/v1/ext/events?since=2026-11-01T00:00:00Z&limit=1');
        expect(seit.body.events.map((e: any) => e.type)).toEqual(['user.no_show']);
        expect(seit.body.next_since).toBe('2026-11-02T10:00:00Z');
    });

    it('Rechnungen und Guthaben nur mit billing:read; Antwort traegt nur Betraege und Status', async () => {
        seedGlobal();
        (db.invoices ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', invoice_number: 'CH-2026-09-0001', period: '2026-09', amount_cents: 18900, currency: 'USD', status: 'paid', line_items: [{ secret: 'intern' }], issued_at: '2026-10-01T00:00:00Z', paid_at: '2026-10-02T00:00:00Z' });
        (db.provider_credits ??= []).push({ id: randomUUID(), provider_key: 'test-kanzlei', amount_cents: 4470, currency: 'USD', reason: 'user_no_rebook_30pct', created_at: '2026-11-17T00:00:00Z' });
        const { key } = await activeKey(['leads:read']);
        expect((await asKey(key, '/api/v1/ext/invoices')).status).toBe(403);
        await api(`/api/v1/admin/api-clients/${db.api_clients[0].id}`, { method: 'PATCH', body: JSON.stringify({ action: 'update', scopes: ['billing:read'] }) });
        const inv = await asKey(key, '/api/v1/ext/invoices');
        expect(inv.status).toBe(200);
        expect(inv.body.invoices[0]).toMatchObject({ invoice_number: 'CH-2026-09-0001', amount_cents: 18900, status: 'paid' });
        expect(JSON.stringify(inv.body)).not.toContain('intern');
        const cr = await asKey(key, '/api/v1/ext/credits');
        expect(cr.body).toMatchObject({ balance_cents: 4470, currency: 'USD' });
        expect(cr.body.credits[0]).toMatchObject({ amount_cents: 4470, reason: 'user_no_rebook_30pct' });
    });

    it('Limit je Client: ueber dem Limit 429 mit Retry-After und X-RateLimit-Headern', async () => {
        seedGlobal();
        const { key } = await activeKey(['leads:read'], 3);
        for (let i = 0; i < 3; i++) expect((await asKey(key, '/api/v1/ext/me')).status).toBe(200);
        const zuviel = await asKey(key, '/api/v1/ext/me');
        expect(zuviel.status).toBe(429);
        expect(zuviel.body.errorCode).toBe('RATE_LIMIT_EXCEEDED');
        expect(Number(zuviel.headers.get('retry-after'))).toBeGreaterThan(0);
        expect(zuviel.headers.get('x-ratelimit-remaining')).toBe('0');
    });

    it('Rotation: neuer Schluessel sofort, alter noch 24 h; Widerruf durch den Anbieter beendet beide', async () => {
        seedGlobal();
        const { key: alt } = await activeKey();
        const rot = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access/key', { method: 'POST', body: '{}' });
        expect(rot.status).toBe(201);
        const neu = rot.body.key as string;
        expect(neu).not.toBe(alt);
        expect(Date.parse(rot.body.previous_key_valid_until) - Date.now()).toBeGreaterThan(23 * 3600 * 1000);
        expect((await asKey(alt, '/api/v1/ext/me')).status).toBe(200);
        expect((await asKey(neu, '/api/v1/ext/me')).status).toBe(200);
        expect(db.event_log.some((e) => e.type === 'api_key_rotated')).toBe(true);
        // Ablauf der Ueberlappung: alter Schluessel 401
        db.api_clients[0].previous_key_valid_until = new Date(Date.now() - 1000).toISOString();
        expect((await asKey(alt, '/api/v1/ext/me')).status).toBe(401);
        const weg = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'DELETE' });
        expect(weg.status).toBe(200);
        expect(db.api_clients[0]).toMatchObject({ status: 'revoked', revoked_by: 'provider', key_hash: null });
        expect((await asKey(neu, '/api/v1/ext/me')).status).toBe(401);
        // Nach dem Widerruf darf der Anbieter neu beantragen.
        const wieder = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'POST', body: requestBody() });
        expect(wieder.status).toBe(201);
    });

    it('Aussetzen braucht einen Grund und antwortet 403 API_CLIENT_SUSPENDED; Wiedereinsetzen oeffnet wieder', async () => {
        seedGlobal();
        const { key, client } = await activeKey();
        const ohne = await api(`/api/v1/admin/api-clients/${client.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'suspend' }) });
        expect(ohne.status).toBe(400);
        const aus = await api(`/api/v1/admin/api-clients/${client.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'suspend', reason: 'Abruf weit ueber dem vereinbarten Zweck' }) });
        expect(aus.status).toBe(200);
        await settle();
        expect((db.notifications ?? []).some((n) => n.type === 'api_access_suspended' && n.payload?.label === 'Abruf weit ueber dem vereinbarten Zweck')).toBe(true);
        const r = await asKey(key, '/api/v1/ext/me');
        expect(r.status).toBe(403); expect(r.body.errorCode).toBe('API_CLIENT_SUSPENDED');
        await api(`/api/v1/admin/api-clients/${client.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'reinstate' }) });
        expect((await asKey(key, '/api/v1/ext/me')).status).toBe(200);
    });

    it('Faellt das Abo unter Global, bleibt der Client gespeichert und antwortet 403 API_NOT_ELIGIBLE', async () => {
        seedGlobal();
        const { key } = await activeKey();
        db.provider_subscriptions.forEach((s: any) => { if (s.provider_key === 'test-kanzlei') s.plan_code = 'growth'; });
        const r = await asKey(key, '/api/v1/ext/me');
        expect(r.status).toBe(403); expect(r.body.errorCode).toBe('API_NOT_ELIGIBLE');
        expect(db.api_clients[0].status).toBe('active');
    });

    it('Ablehnung braucht eine Begruendung, die der Anbieter sieht', async () => {
        seedGlobal();
        const req = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access', { method: 'POST', body: requestBody() });
        const ohne = await api(`/api/v1/admin/api-clients/${req.body.client.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'reject' }) });
        expect(ohne.status).toBe(400);
        const nein = await api(`/api/v1/admin/api-clients/${req.body.client.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'reject', decision_note: 'Der Zweck ist mit den Nutzungsbedingungen nicht vereinbar.' }) });
        expect(nein.status).toBe(200);
        const g = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access');
        // Abgelehnt zaehlt nicht mehr als laufender Client — ein neuer Antrag ist moeglich.
        expect(g.body.client).toBeNull();
        expect(db.api_clients[0]).toMatchObject({ status: 'rejected', decision_note: 'Der Zweck ist mit den Nutzungsbedingungen nicht vereinbar.' });
    });

    it('Protokoll fuer den Anbieter: letzte Aufrufe, Tageszahlen, juengste Ereignisse — ohne Schluessel', async () => {
        seedGlobal();
        const { key } = await activeKey();
        (db.event_log ??= []).push({ id: randomUUID(), type: 'scheduling_confirmed', payload: { bookingId: randomUUID(), providerKey: 'test-kanzlei', slot_start: '2026-11-02T09:00:00Z' }, timestamp: '2026-10-01T10:00:00Z' });
        expect((await asKey(key, '/api/v1/ext/me')).status).toBe(200);
        await settle();
        const r = await asJwt(MEMBER_JWT, '/api/v1/provider/test-kanzlei/api-access/log');
        expect(r.status).toBe(200);
        expect(r.body.calls[0]).toMatchObject({ method: 'GET', route: '/api/v1/ext/me', status: 200 });
        expect(r.body.today.count).toBeGreaterThanOrEqual(1);
        expect(r.body.events.map((e: any) => e.type)).toEqual(['booking.created']);
        expect(JSON.stringify(r.body)).not.toContain(key);
        expect((await asJwt(USER_JWT, '/api/v1/provider/test-kanzlei/api-access/log')).status).toBe(404);
    });
});

// ─── P8: Retention-Loeschung wird auditiert ──────────────────────────────────
describe('Retention api_request_log (P8): Audit-Ereignis, Fehler zaehlen statt abbrechen', () => {
    const tage = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    it('loescht die alten Zeilen, laesst die frischen, schreibt retention_deleted mit Tabelle, Anzahl und Stichtag', async () => {
        (db.api_request_log ??= []).push(
            { id: randomUUID(), client_id: 'c1', provider_key: 'test-kanzlei', method: 'GET', route: '/ext/invoices', status: 200, at: tage(120) },
            { id: randomUUID(), client_id: 'c1', provider_key: 'test-kanzlei', method: 'GET', route: '/ext/invoices', status: 200, at: tage(95) },
            { id: randomUUID(), client_id: 'c1', provider_key: 'test-kanzlei', method: 'GET', route: '/ext/invoices', status: 200, at: tage(10) },
        );
        const { runApiRequestLogRetentionTick } = await import('../apiRoutes.js');
        expect(await runApiRequestLogRetentionTick(true)).toEqual({ deleted: 2, errors: 0 });   // Shadow zaehlt nur
        expect(db.api_request_log).toHaveLength(3);
        expect(await runApiRequestLogRetentionTick(false)).toEqual({ deleted: 2, errors: 0 });
        expect(db.api_request_log).toHaveLength(1);
        const ev = db.event_log.find((e) => e.type === 'retention_deleted');
        expect(ev?.payload).toMatchObject({ table: 'api_request_log', count: 2, errors: 0, retention_days: 90 });
        expect(typeof ev?.payload.cutoff).toBe('string');
    });
    it('ein Fehler mitten in der Schleife zaehlt und bricht nicht ab', async () => {
        const a = randomUUID(), b = randomUUID();
        (db.api_request_log ??= []).push(
            { id: a, client_id: 'c1', provider_key: 'test-kanzlei', method: 'GET', route: '/ext/invoices', status: 200, at: tage(120) },
            { id: b, client_id: 'c1', provider_key: 'test-kanzlei', method: 'GET', route: '/ext/invoices', status: 200, at: tage(100) },
        );
        const { supabaseApi } = await import('../supabase.js');
        const realRemove = supabaseApi.remove;
        const spy = vi.spyOn(supabaseApi, 'remove').mockImplementation(async (table: string, match: any) => {
            if (match.id === a) throw new Error('row locked');
            return realRemove(table, match);
        });
        try {
            const { runApiRequestLogRetentionTick } = await import('../apiRoutes.js');
            expect(await runApiRequestLogRetentionTick(false)).toEqual({ deleted: 1, errors: 1 });
        } finally { spy.mockRestore(); }
        expect(db.api_request_log.map((r: any) => r.id)).toEqual([a]);
        expect(db.event_log.find((e) => e.type === 'retention_deleted')?.payload).toMatchObject({ count: 1, errors: 1 });
    });
});

// ─── Beta-Vereinbarung (Canvas-Wahl 1A · 2A · 3A+3C · 4C, 22.10.2026) ────────

function seedBetaAgreement(over: Record<string, any> = {}) {
    const points = [{ lead: 'Das ist ein Test.', text: 'Sie nutzen eine unfertige Version.' }, { lead: 'Es kostet nichts.', text: 'Nichts wird abgebucht.' }];
    (db.user_agreements ??= []).push(
        { agreement: 'beta', version: 'beta-2026-10', language: 'en', title: 'Beta agreement', points, effective_from: '2026-10-22', ...over },
        { agreement: 'beta', version: 'beta-2026-10', language: 'de', title: 'Beta-Vereinbarung', points, effective_from: '2026-10-22', ...over },
    );
}

describe('Beta-Vereinbarung — Text, Stand, Annahme', () => {
    it('GET /agreements/beta ist oeffentlich, kennt die Sprache und faellt auf Englisch zurueck', async () => {
        seedBetaAgreement();
        const de = await api('/api/v1/agreements/beta?lang=de', { auth: 'none' });
        expect(de.status).toBe(200);
        expect(de.body).toMatchObject({ agreement: 'beta', version: 'beta-2026-10', language: 'de', title: 'Beta-Vereinbarung' });
        expect(de.body.points).toHaveLength(2);
        const tr = await api('/api/v1/agreements/beta?lang=tr', { auth: 'none' });
        expect(tr.body.language).toBe('en');
    });

    it('GET /agreements/foo ist 404, ohne Fassung 503', async () => {
        expect((await api('/api/v1/agreements/foo', { auth: 'none' })).status).toBe(404);
        expect((await api('/api/v1/agreements/beta', { auth: 'none' })).status).toBe(503);
    });

    it('GET /me/agreements verlangt einen Nutzer und meldet required, solange nichts angenommen ist', async () => {
        seedBetaAgreement();
        expect((await api('/api/v1/me/agreements', { auth: 'none' })).status).toBe(401);
        expect((await api('/api/v1/me/agreements', { auth: 'key' })).status).toBe(401);
        const r = await api('/api/v1/me/agreements', { auth: 'jwt' });
        expect(r.status).toBe(200);
        expect(r.body.agreements.beta).toMatchObject({ current_version: 'beta-2026-10', accepted_version: null, required: true });
        expect(r.body.agreements.terms).toMatchObject({ current_version: null, required: false });
    });

    it('POST /me/agreements/beta schreibt die Annahme einmal, wiederholt als replay, danach required=false', async () => {
        seedBetaAgreement();
        const r1 = await api('/api/v1/me/agreements/beta', { method: 'POST', auth: 'jwt', body: JSON.stringify({ version: 'beta-2026-10', language: 'de' }) });
        expect(r1.status).toBe(201);
        expect(r1.body).toMatchObject({ agreement: 'beta', version: 'beta-2026-10', language: 'de' });
        expect(db.user_agreement_acceptance).toEqual([expect.objectContaining({ user_id: USER_ID, agreement: 'beta', version: 'beta-2026-10', language: 'de' })]);
        expect(db.event_log.some((e) => e.type === 'agreement_accepted' && e.payload.userId === USER_ID)).toBe(true);
        const r2 = await api('/api/v1/me/agreements/beta', { method: 'POST', auth: 'jwt', body: JSON.stringify({ version: 'beta-2026-10', language: 'de' }) });
        expect(r2.status).toBe(200);
        expect(r2.body.replay).toBe(true);
        expect(db.user_agreement_acceptance).toHaveLength(1);
        const state = await api('/api/v1/me/agreements', { auth: 'jwt' });
        expect(state.body.agreements.beta).toMatchObject({ accepted_version: 'beta-2026-10', required: false, language: 'de' });
    });

    it('POST mit veralteter Fassung: 409 mit current_version, nichts geschrieben', async () => {
        seedBetaAgreement();
        const r = await api('/api/v1/me/agreements/beta', { method: 'POST', auth: 'jwt', body: JSON.stringify({ version: 'beta-2026-09' }) });
        expect(r.status).toBe(409);
        expect(r.body).toMatchObject({ errorCode: 'AGREEMENT_OUTDATED', current_version: 'beta-2026-10' });
        expect(db.user_agreement_acceptance ?? []).toHaveLength(0);
    });

    it('POST ohne version: 400; ohne Nutzer: 401; mit Sprache ohne Zeile: speichert die gelieferte Sprache', async () => {
        seedBetaAgreement();
        expect((await api('/api/v1/me/agreements/beta', { method: 'POST', auth: 'jwt', body: '{}' })).status).toBe(400);
        expect((await api('/api/v1/me/agreements/beta', { method: 'POST', auth: 'key', body: JSON.stringify({ version: 'beta-2026-10' }) })).status).toBe(401);
        const tr = await api('/api/v1/me/agreements/beta', { method: 'POST', auth: 'jwt', body: JSON.stringify({ version: 'beta-2026-10', language: 'tr' }) });
        expect(tr.status).toBe(201);
        expect(tr.body.language).toBe('en');
    });
});

// ─── Gemerkte Anbieter (Handover 1.0 §5 "Add to Selection", 24.10.2026) ─────

describe('Saved providers — merken, Liste, vergessen', () => {
    it('verlangt einen Nutzer: Gast und API-Schluessel bekommen 401', async () => {
        expect((await api('/api/v1/me/saved-providers', { auth: 'none' })).status).toBe(401);
        expect((await api('/api/v1/me/saved-providers', { auth: 'key' })).status).toBe(401);
    });

    it('merken, Liste anonym und ohne Abrechnung, vergessen', async () => {
        seedProvider();
        const ref = refOf('test-kanzlei');
        const put = await api(`/api/v1/me/saved-providers/${ref}`, { method: 'PUT', auth: 'jwt', body: '{}' });
        expect(put.status).toBe(200);
        expect(db.saved_providers).toEqual([expect.objectContaining({ user_id: USER_ID, provider_key: 'test-kanzlei' })]);
        // Zweimal merken bleibt ein Eintrag.
        await api(`/api/v1/me/saved-providers/${ref}`, { method: 'PUT', auth: 'jwt', body: '{}' });
        expect(db.saved_providers).toHaveLength(1);

        const list = await api('/api/v1/me/saved-providers', { auth: 'jwt' });
        expect(list.status).toBe(200);
        expect(list.body.providers).toHaveLength(1);
        const p = list.body.providers[0];
        expect(p).toMatchObject({ available: true, public_ref: ref, letter: 'A', title: 'Verified Provider A' });
        // ADR-0004: weder Name noch Kontakt noch Website noch Schluessel.
        const wire = JSON.stringify(list.body);
        expect(wire).not.toMatch(/Testkanzlei|testkanzlei|geheim@|provider_key|pseudonym_label/);
        // Die Liste ist kein Detail-Aufruf: kein billable Event.
        expect((db.event_log ?? []).some((e: any) => e.type === 'provider_detail_opened')).toBe(false);

        const del = await api(`/api/v1/me/saved-providers/${ref}`, { method: 'DELETE', auth: 'jwt' });
        expect(del.status).toBe(200);
        expect(db.saved_providers ?? []).toHaveLength(0);
    });

    it('nur Anbieter aus der View; unbekannter Ref 404, nichts geschrieben', async () => {
        expect((await api('/api/v1/me/saved-providers/000000000000', { method: 'PUT', auth: 'jwt', body: '{}' })).status).toBe(404);
        expect((await api('/api/v1/me/saved-providers/nicht-hex', { method: 'PUT', auth: 'jwt', body: '{}' })).status).toBe(404);
        expect(db.saved_providers ?? []).toHaveLength(0);
    });

    it('faellt ein gemerkter Anbieter aus der View, sagt die Liste das', async () => {
        seedProvider();
        await api(`/api/v1/me/saved-providers/${refOf('test-kanzlei')}`, { method: 'PUT', auth: 'jwt', body: '{}' });
        db.matchable_provider_services = [];
        const list = await api('/api/v1/me/saved-providers', { auth: 'jwt' });
        expect(list.body.providers).toEqual([expect.objectContaining({ available: false })]);
        expect(JSON.stringify(list.body)).not.toMatch(/Testkanzlei|Norddeutschland/);
    });

    it('eine volle Liste nimmt keinen weiteren an (409), statt alte still zu verlieren', async () => {
        seedProvider();
        db.saved_providers = Array.from({ length: 200 }, (_, i) => ({ user_id: USER_ID, provider_key: `alt-${i}`, session_id: null, created_at: new Date(2026, 0, 1, 0, i).toISOString() }));
        const put = await api(`/api/v1/me/saved-providers/${refOf('test-kanzlei')}`, { method: 'PUT', auth: 'jwt', body: '{}' });
        expect(put.status).toBe(409);
        expect(put.body.errorCode).toBe('SELECTION_FULL');
        expect(db.saved_providers).toHaveLength(200);
        // Schon Gemerktes nochmal merken geht auch bei voller Liste.
        db.saved_providers[0].provider_key = 'test-kanzlei';
        expect((await api(`/api/v1/me/saved-providers/${refOf('test-kanzlei')}`, { method: 'PUT', auth: 'jwt', body: '{}' })).status).toBe(200);
    });

    it('eine fremde Sitzung wird nicht mitgespeichert', async () => {
        seedProvider();
        const fremd = randomUUID();
        (db.sessions ??= []).push({ id: fremd, user_id: randomUUID() });
        await api(`/api/v1/me/saved-providers/${refOf('test-kanzlei')}`, { method: 'PUT', auth: 'jwt', body: JSON.stringify({ session_id: fremd }) });
        expect(db.saved_providers[0].session_id ?? null).toBeNull();
    });
});

// ─── Zahlungsbereitschaft: eigener Anstoss statt Auffang-Lauf (28.11.2026) ───
//
// Drei Stellen aendern einen Eingang der Zahlungsbereitschaft und stiessen den
// Abgleich nicht an: die Zustimmung zur Abrechnung, der Lifecycle-Wechsel von
// und nach paused/suspended, die Rechnungsliste. `billing_ready` stimmte dort
// erst, wenn der Watcher den Anbieter wieder aufnahm — bei pausierten Konten
// gar nicht, die laesst der Watcher aus.
//
// Je Stelle steht hier fest: (1) der Abgleich laeuft sofort, fuer genau diesen
// Anbieter — der zweite Anbieter im Test bleibt unberuehrt; (2) scheitert der
// Abgleich, steht die eigentliche Aktion trotzdem.
describe('Zahlungsbereitschaft: Anstoss bei Zustimmung, Lifecycle-Wechsel und Rechnungsliste', () => {
    const tag = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const anbieter = (key: string) => db.providers.find((p: any) => p.provider_key === key);
    const zustimmung = (key: string) => (db.provider_agreement_acceptance ??= []).push({ id: randomUUID(), provider_key: key, agreement_type: 'billing_authorization', version: '2026-09', superseded_at: null });
    /** Ein zweiter Anbieter, dem alles fehlt. Wuerde er mitgeprueft, staende danach ein Zeitstempel in seiner Zeile. */
    const unbeteiligt = () => seedProvider({ provider_key: 'andere-kanzlei', stripe_customer_id: 'cus_andere', lifecycle_status: 'active', billing_ready: true, billing_block_reasons: [], billing_synced_at: null });
    const stripeFaelltAus = async () => {
        const { StripeError } = await import('../stripe.js');
        stripeMock.getCustomerBilling.mockRejectedValue(new StripeError('customers/cus_x', 500, { error: { message: 'boom', type: 'api_error' } }));
    };
    const geprueft = () => stripeMock.getCustomerBilling.mock.calls.map((c: any[]) => c[0]);

    // ── 1. Zustimmung zur Abrechnung ─────────────────────────────────────────
    describe('Zustimmung zur Abrechnung', () => {
        const annehmen = (agreement_type: string, version = '2026-09') =>
            own('/agreements', { method: 'POST', body: JSON.stringify({ agreement_type, version, language: 'de', accepted_by_name: 'Anna Beispiel' }) });
        function ohneZustimmung() {
            seedApplicant({ stripe_customer_id: 'cus_neue', lifecycle_status: 'active', billing_ready: false, billing_block_reasons: ['withdrawn_authorization'], billing_synced_at: null });
            seedPricing(); seedSubscription('neue-kanzlei', 'growth');
            unbeteiligt();
        }

        it('die Annahme macht sofort zahlungsbereit — fuer diesen Anbieter, keinen anderen', async () => {
            ohneZustimmung();
            const r = await annehmen('billing_authorization');
            expect(r.status).toBe(201);
            expect(anbieter('neue-kanzlei')).toMatchObject({ billing_ready: true, billing_block_reasons: [] });
            expect(anbieter('neue-kanzlei').billing_synced_at).toBeTruthy();
            expect(db.event_log.filter((e: any) => e.type === 'billing_readiness_changed').map((e: any) => e.payload.providerKey)).toEqual(['neue-kanzlei']);
            expect(geprueft()).toEqual(['cus_neue']);
            expect(anbieter('andere-kanzlei').billing_synced_at).toBeNull();
        });

        it('eine neue Fassung loest die alte ab und stoesst wieder an', async () => {
            ohneZustimmung();
            await annehmen('billing_authorization', '2026-09');
            const zuerst = anbieter('neue-kanzlei').billing_synced_at;
            await new Promise((r) => setTimeout(r, 5));
            expect((await annehmen('billing_authorization', '2026-12')).status).toBe(201);
            expect(geprueft()).toEqual(['cus_neue', 'cus_neue']);
            expect(anbieter('neue-kanzlei').billing_synced_at > zuerst).toBe(true);
            expect(anbieter('neue-kanzlei')).toMatchObject({ billing_ready: true, billing_block_reasons: [] });
        });

        it('eine andere Annahme ist kein Eingang der Zahlungsbereitschaft — kein Abgleich', async () => {
            ohneZustimmung();
            expect((await annehmen('privacy_notice')).status).toBe(201);
            expect(geprueft()).toEqual([]);
            expect(anbieter('neue-kanzlei').billing_synced_at).toBeNull();
        });

        it('scheitert der Abgleich, steht die Annahme trotzdem', async () => {
            ohneZustimmung();
            await stripeFaelltAus();
            const r = await annehmen('billing_authorization');
            expect(r.status).toBe(201);
            expect(r.body.agreement).toMatchObject({ agreement_type: 'billing_authorization', version: '2026-09' });
            expect(db.provider_agreement_acceptance.filter((a: any) => a.provider_key === 'neue-kanzlei' && !a.superseded_at)).toHaveLength(1);
            expect(db.event_log.map((e: any) => e.type)).toContain('provider_agreement_accepted');
            // Der Abgleich wurde versucht; die Spalten behalten den alten Stand,
            // bis der Auffang-Lauf ihn nachholt.
            expect(geprueft()).toEqual(['cus_neue']);
            expect(anbieter('neue-kanzlei')).toMatchObject({ billing_ready: false, billing_block_reasons: ['withdrawn_authorization'] });
        });
    });

    // ── 2. Lifecycle-Wechsel von und nach paused / suspended ─────────────────
    describe('Lifecycle-Wechsel von und nach paused und suspended', () => {
        const wechsel = (to: string, reason?: string) =>
            adminApi('/api/v1/admin/review/neue-kanzlei/lifecycle', { method: 'POST', body: JSON.stringify({ to, ...(reason ? { reason } : {}) }) });
        function aktivUndBereit() {
            seedApplicant({ stripe_customer_id: 'cus_neue', lifecycle_status: 'active', partner_status: 'active', billing_ready: true, billing_block_reasons: [], billing_synced_at: null });
            seedPricing(); seedSubscription('neue-kanzlei', 'growth'); zustimmung('neue-kanzlei');
            unbeteiligt();
        }

        it.each([['paused'], ['suspended']])('nach %s: `account_paused` steht sofort in den Spalten', async (to) => {
            aktivUndBereit();
            const r = await wechsel(to, 'Auf Wunsch des Anbieters');
            expect(r.status).toBe(200);
            expect(anbieter('neue-kanzlei')).toMatchObject({ lifecycle_status: to, billing_ready: false, billing_block_reasons: ['account_paused'] });
            expect(geprueft()).toEqual(['cus_neue']);
            expect(anbieter('andere-kanzlei').billing_synced_at).toBeNull();
        });

        it('zurueck aus der Pause: der Grund faellt mit der Reaktivierung weg, nicht erst mit dem Watcher', async () => {
            // Die Reaktivierung laeuft durch das Gate — also ein vollstaendiges Dossier.
            seedApplicant({ stripe_customer_id: 'cus_neue' });
            seedPricing(); seedSubscription('neue-kanzlei', 'growth');
            const serviceId = await fillDossier();
            await own('/submit', { method: 'POST', body: '{}' });
            await wechsel('under_verification');
            for (const e of db.provider_evidence.filter((x: any) => x.source === 'document' || x.evidence_type === 'vat_id')) {
                await adminApi(`/api/v1/admin/review/neue-kanzlei/evidence/${e.id}`, { method: 'POST', body: JSON.stringify({ result: 'reviewed' }) });
            }
            db.provider_evidence.push({ id: randomUUID(), provider_key: 'neue-kanzlei', evidence_type: 'representative_identity', source: 'registry_check', result: 'independently_verified', upload_confirmed: true });
            const de = db.provider_service_coverage.find((c: any) => c.service_id === serviceId && c.country_code === 'DE');
            await adminApi(`/api/v1/admin/review/neue-kanzlei/coverage/${de.id}`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
            expect((await wechsel('active')).status).toBe(200);
            expect((await wechsel('paused', 'Auf Wunsch des Anbieters')).status).toBe(200);
            expect(anbieter('neue-kanzlei')).toMatchObject({ billing_ready: false, billing_block_reasons: ['account_paused'] });

            stripeMock.getCustomerBilling.mockClear();
            const zurueck = await wechsel('active');
            expect(zurueck.status).toBe(200);
            expect(anbieter('neue-kanzlei')).toMatchObject({ lifecycle_status: 'active', billing_ready: true, billing_block_reasons: [] });
            expect(geprueft()).toEqual(['cus_neue']);
        });

        it('ein Wechsel ohne Pause oder Sperre ist kein Eingang — kein Abgleich', async () => {
            seedApplicant({ stripe_customer_id: 'cus_neue', lifecycle_status: 'submitted', billing_synced_at: null });
            expect((await wechsel('under_verification')).status).toBe(200);
            expect(geprueft()).toEqual([]);
            expect(anbieter('neue-kanzlei').billing_synced_at).toBeNull();
        });

        it('scheitert der Abgleich, steht der Wechsel trotzdem — mit Protokoll', async () => {
            aktivUndBereit();
            await stripeFaelltAus();
            const r = await wechsel('paused', 'Auf Wunsch des Anbieters');
            expect(r.status).toBe(200);
            expect(r.body).toMatchObject({ ok: true, from: 'active', to: 'paused' });
            expect(anbieter('neue-kanzlei')).toMatchObject({ lifecycle_status: 'paused', partner_status: 'inactive' });
            expect(db.event_log.map((e: any) => e.type)).toContain('provider_lifecycle_changed');
            expect(db.provider_review_log.some((l: any) => l.action === 'transition' && l.to_value === 'paused')).toBe(true);
            expect(geprueft()).toEqual(['cus_neue']);
            // Alter Stand bleibt stehen; die Buchung ist ueber den Lifecycle ohnehin gesperrt.
            expect(anbieter('neue-kanzlei')).toMatchObject({ billing_ready: true, billing_block_reasons: [] });
            // Pausierte Konten nimmt der Watcher nicht auf — niemand holt den
            // Abgleich nach. Deshalb steht der Fehler im Protokoll, mit Anbieter
            // und Wechsel, damit ihn jemand findet und den Abgleich ausloest.
            const fehler = db.event_log.filter((e: any) => e.type === 'billing_readiness_sync_failed');
            expect(fehler).toHaveLength(1);
            expect(fehler[0].payload).toMatchObject({ providerKey: 'neue-kanzlei', cause: 'lifecycle', from: 'active', to: 'paused' });
            expect(fehler[0].payload.detail).toBeTruthy();
        });

        it('laeuft der Abgleich durch, steht kein Fehler im Protokoll', async () => {
            aktivUndBereit();
            expect((await wechsel('paused', 'Auf Wunsch des Anbieters')).status).toBe(200);
            expect(db.event_log.some((e: any) => e.type === 'billing_readiness_sync_failed')).toBe(false);
        });

        it('scheitert auch der Protokolleintrag, steht der Wechsel trotzdem', async () => {
            aktivUndBereit();
            await stripeFaelltAus();
            const { supabaseApi } = await import('../supabase.js');
            const realInsert = supabaseApi.insert;
            const spy = vi.spyOn(supabaseApi, 'insert').mockImplementation(async (table: string, data: any) => {
                if (table === 'event_log' && data?.type === 'billing_readiness_sync_failed') throw new Error('injected failure on event_log');
                return realInsert(table, data);
            });
            try {
                const r = await wechsel('suspended', 'Vorfall in Klaerung');
                expect(r.status).toBe(200);
                expect(anbieter('neue-kanzlei').lifecycle_status).toBe('suspended');
                expect(spy.mock.calls.some(([t, d]: any[]) => t === 'event_log' && d?.type === 'billing_readiness_sync_failed')).toBe(true);
            } finally { spy.mockRestore(); }
        });
    });

    // ── 3. Rechnungsliste ────────────────────────────────────────────────────
    describe('Rechnungsliste holt die Zahlung bei Stripe ab', () => {
        const liste = () => api('/api/v1/provider/test-kanzlei/invoices');
        /** Stripe kennt `in_test_1` in diesem Status; jede andere Rechnung waere ein unerwarteter Aufruf. */
        const stripeMeldet = (status: string) => stripeMock.stripeRequest.mockImplementation(async (method: string, path: string) => {
            if (method === 'GET' && path === 'invoices/in_test_1') return { status, status_transitions: { paid_at: status === 'paid' ? 1795824000 : null } };
            throw new Error(`unmocked stripe call: ${path}`);
        });
        /** Eine Rechnung, 30 Tage faellig — die Kulanzfrist (7 Tage) ist lange vorbei, sie sperrt. */
        function ueberfaellig() {
            seedProvider({ stripe_customer_id: 'cus_test', lifecycle_status: 'active', billing_ready: false, billing_block_reasons: ['overdue_invoice'], billing_synced_at: null });
            seedPricing(); seedSubscription('test-kanzlei', 'growth'); zustimmung('test-kanzlei');
            (db.invoices ??= []).push({ id: 'inv-1', provider_key: 'test-kanzlei', invoice_number: 'INV-0012', period: '2026-10', amount_cents: 9900, currency: 'USD', status: 'open', due_at: tag(-30), stripe_invoice_id: 'in_test_1' });
            unbeteiligt();
        }

        it.each([['paid'], ['void'], ['uncollectible']])('Stripe meldet %s: die Sperre faellt mit dem Oeffnen der Liste weg', async (status) => {
            ueberfaellig();
            stripeMeldet(status);
            const r = await liste();
            expect(r.status).toBe(200);
            expect(r.body.invoices[0].status).toBe(status === 'uncollectible' ? 'failed' : status);
            expect(anbieter('test-kanzlei')).toMatchObject({ billing_ready: true, billing_block_reasons: [] });
            expect(db.event_log.filter((e: any) => e.type === 'billing_readiness_changed').map((e: any) => e.payload.providerKey)).toEqual(['test-kanzlei']);
            expect(geprueft()).toEqual(['cus_test']);
            expect(anbieter('andere-kanzlei').billing_synced_at).toBeNull();
        });

        it('aendert sich keine Zeile, laeuft auch kein Abgleich — die Liste wird oft geoeffnet', async () => {
            ueberfaellig();
            stripeMeldet('open');
            const r = await liste();
            expect(r.status).toBe(200);
            expect(r.body.invoices[0].status).toBe('open');
            expect(geprueft()).toEqual([]);
            expect(anbieter('test-kanzlei')).toMatchObject({ billing_ready: false, billing_block_reasons: ['overdue_invoice'], billing_synced_at: null });
        });

        it('ohne offene Rechnung fragt die Liste weder Stripe noch den Abgleich', async () => {
            seedProvider({ stripe_customer_id: 'cus_test', lifecycle_status: 'active', billing_synced_at: null });
            (db.invoices ??= []).push({ id: 'inv-0', provider_key: 'test-kanzlei', invoice_number: 'INV-0011', period: '2026-09', status: 'paid', stripe_invoice_id: 'in_test_0' });
            const r = await liste();
            expect(r.status).toBe(200);
            expect(stripeMock.stripeRequest).not.toHaveBeenCalled();
            expect(geprueft()).toEqual([]);
            expect(anbieter('test-kanzlei').billing_synced_at).toBeNull();
        });

        it('antwortet Stripe fuer die Rechnung nicht, bleibt sie offen und es laeuft kein Abgleich', async () => {
            ueberfaellig();          // stripeRequest wirft im Standard: „unmocked stripe call"
            const r = await liste();
            expect(r.status).toBe(200);
            expect(r.body.invoices[0].status).toBe('open');
            expect(geprueft()).toEqual([]);
        });

        it('scheitert der Abgleich, kommt die Liste trotzdem — mit der bezahlten Rechnung', async () => {
            ueberfaellig();
            stripeMeldet('paid');
            await stripeFaelltAus();
            const r = await liste();
            expect(r.status).toBe(200);
            expect(r.body.invoices).toHaveLength(1);
            expect(r.body.invoices[0]).toMatchObject({ id: 'inv-1', status: 'paid' });
            expect(geprueft()).toEqual(['cus_test']);
            // Alter Stand bleibt, bis der Auffang-Lauf ihn nachholt.
            expect(anbieter('test-kanzlei')).toMatchObject({ billing_ready: false, billing_block_reasons: ['overdue_invoice'] });
        });
    });
});

describe('Admin-Cockpit (06.12.2026): Bereiche, Audit, Ausgaben', () => {
    it('ist nur fuer Admins offen', async () => {
        expect((await api('/api/v1/admin/areas/finance', { auth: 'jwt' })).status).toBe(403);
        expect((await api('/api/v1/admin/audit', { auth: 'jwt' })).status).toBe(403);
        expect((await api('/api/v1/admin/operating-costs', { auth: 'jwt', method: 'POST', body: '{}' })).status).toBe(403);
    });

    it('POST /api/events schreibt nur mit Server-Schluessel ins Protokoll', async () => {
        const body = JSON.stringify({ eventId: 'e1', eventName: 'primary_clicked', properties: {} });
        db.event_log = [];
        expect((await api('/api/events', { auth: 'jwt', method: 'POST', body })).status).toBe(403);
        expect((await adminApi('/api/events', { method: 'POST', body })).status).toBe(403);
        expect(db.event_log).toHaveLength(0);
        expect((await api('/api/events', { auth: 'key', method: 'POST', body })).status).toBe(202);
        expect(db.event_log).toHaveLength(1);
    });

    it('ein unbekannter Bereich ist 404, ein bekannter liefert Meta und Daten', async () => {
        expect((await adminApi('/api/v1/admin/areas/geheim')).status).toBe(404);
        const iso = (dh: number) => new Date(Date.now() + dh * 3_600_000).toISOString();
        db.reviews = [{ provider_key: 'studio', from_role: 'user', rating: 4, created_at: iso(-1), body: 'Freitext' }];
        db.scheduling = [{ id: 'b1', provider_key: 'studio', dispute_status: 'open', created_at: iso(-2), message: 'geheime Nachricht' }];
        const r = await adminApi('/api/v1/admin/areas/quality');
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ ok: true, area: 'quality' });
        expect(r.body.data.cases.map((c: any) => c.kind)).toContain('dispute');
        expect(r.body.data.reviews).toMatchObject({ count: 1, avgRating: 4 });
        expect(JSON.stringify(r.body)).not.toMatch(/Freitext|geheime Nachricht/);
    });

    it('eine Ausgabe wird geprueft, gespeichert, auditiert und wieder geloescht', async () => {
        const bad = await adminApi('/api/v1/admin/operating-costs', { method: 'POST', body: JSON.stringify({ booked_on: '2026-12-01', category: 'ai', vendor: 'Scaleway', amount_cents: 0 }) });
        expect(bad.status).toBe(400);
        expect(bad.body.field).toBe('amount_cents');
        const ok = await adminApi('/api/v1/admin/operating-costs', { method: 'POST', body: JSON.stringify({ booked_on: '2026-12-01', category: 'ai', vendor: 'Scaleway', amount_cents: 4200, recurrence: 'monthly' }) });
        expect(ok.status).toBe(201);
        expect(db.operating_costs).toHaveLength(1);
        expect(db.operating_costs[0]).toMatchObject({ currency: 'EUR', recurrence: 'monthly', amount_cents: 4200 });
        expect(db.event_log.map((e: any) => e.type)).toContain('operating_cost_added');
        const id = db.operating_costs[0].id;
        expect((await adminApi(`/api/v1/admin/operating-costs/${id}`, { method: 'DELETE' })).status).toBe(200);
        expect(db.operating_costs).toHaveLength(0);
        expect((await adminApi(`/api/v1/admin/operating-costs/${id}`, { method: 'DELETE' })).status).toBe(404);
    });
});
