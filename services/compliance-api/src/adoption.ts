import { IncomingMessage, ServerResponse } from "http";
import { structuredLog } from "@complihub360/types";
import { supabaseApi } from "./supabase.js";

// ─── Signup adoption (Wave A3 / backlog "Signup-Adoption") ────────────────────
// When a guest registers or signs in with real Supabase auth, the account
// claims the sessions created anonymously under their guest_key
// (localStorage `ch360_guest_key`, a client-side random UUID):
//   1. Upsert the public.users row (id = JWT sub, email = JWT email).
//   2. Set sessions.user_id on the most recent unclaimed session with that
//      guest_key — the assessment the person just made, not the browser's history.
// Requires a real user JWT — API-key (server-to-server) callers carry no user
// identity and are rejected with SIGNIN_REQUIRED.

export type AdoptIdentity = { userId: string | null; email: string | null };

// Guest keys are crypto.randomUUID() values, but stay lenient for legacy
// client-generated keys: URL-safe token, 8-100 chars.
const GUEST_KEY_RE = /^[A-Za-z0-9._-]{8,100}$/;

export function handleAuthAdopt(
    req: IncomingMessage,
    res: ServerResponse,
    correlationId: string,
    identity: AdoptIdentity,
): void {
    let raw = '';
    req.on('data', (chunk: Buffer) => { raw += chunk.toString(); if (raw.length > 8_000) req.destroy(); });
    req.on('end', async () => {
        res.setHeader('x-correlation-id', correlationId);
        try {
            if (!identity.userId) {
                res.writeHead(401, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'SIGNIN_REQUIRED', message: 'A signed-in Supabase user is required to adopt guest sessions', correlationId }));
                return;
            }

            let body: { guest_key?: unknown };
            try {
                body = JSON.parse(raw || '{}') as { guest_key?: unknown };
            } catch {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'INVALID_JSON', message: 'Invalid JSON payload', correlationId }));
                return;
            }
            const guestKey = typeof body.guest_key === 'string' ? body.guest_key.trim() : '';
            if (!GUEST_KEY_RE.test(guestKey)) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ errorCode: 'VALIDATION_ERROR', message: 'guest_key is required (8-100 URL-safe characters)', correlationId }));
                return;
            }

            // 1. Ensure the public.users row exists (id references auth.users,
            // so the verified JWT sub always satisfies the FK). Never downgrade
            // an existing role — only lift 'guest' to 'registered'.
            const existing = (await supabaseApi.select('users', { id: identity.userId }, { limit: 1 })) as
                Array<{ id: string; email: string; role: string }>;
            if (!existing.length) {
                // Concurrent adopt calls may race on the insert — the loser's
                // duplicate-key error is harmless, the row exists either way.
                await supabaseApi.insert('users', {
                    id: identity.userId,
                    email: identity.email ?? '',
                    role: 'registered',
                }).catch(() => { /* row already created by a concurrent call */ });
            } else {
                const patch: Record<string, string> = {};
                if (identity.email && identity.email !== existing[0].email) patch.email = identity.email;
                if (existing[0].role === 'guest') patch.role = 'registered';
                if (Object.keys(patch).length) {
                    await supabaseApi.update('users', { id: identity.userId }, patch);
                }
            }

            // 2. Claim the guest assessment the person just made: the most
            // recent unclaimed, non-archived session under this guest_key.
            // Until 04.12.2026 this claimed EVERY unclaimed session under the
            // key. A browser profile keeps its guest_key for good, so a new
            // account inherited every guest assessment ever made in that
            // browser — also those of someone else on a shared device
            // (Beta retest 04.12.2026, build bf04b522: 22 risk maps in a new
            // account after one guest assessment). Older guest assessments
            // stay where they are. Already-claimed rows are never re-assigned.
            const rows = (await supabaseApi.select('sessions', { guest_key: guestKey }, { order: 'created_at.desc' })) as
                Array<{ id: string; user_id: string | null; status?: string | null; created_at?: string }>;
            const latest = rows
                .filter((r) => !r.user_id && r.status !== 'archived')
                .sort((x, y) => String(y.created_at ?? '').localeCompare(String(x.created_at ?? '')))[0];
            let adopted = 0;
            if (latest) {
                const updated = (await supabaseApi.update('sessions', { id: latest.id }, { user_id: identity.userId })) as unknown[];
                adopted = updated.length;
            }

            // Event log without PII: counts only, no email / keys.
            await supabaseApi.insert('event_log', {
                type: 'sessions_adopted',
                payload: { adopted, total_for_key: rows.length },
            }).catch(() => { /* non-blocking */ });

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, adopted, correlationId }));
        } catch {
            structuredLog('error', 'Signup adoption failed', { correlationId, errorCode: 'ERR_ADOPTION', severity: 'error', route: '/api/v1/auth/adopt' });
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'The adoption could not be saved right now. Nothing was changed — please try again in a moment.', correlationId }));
        }
    });
}
