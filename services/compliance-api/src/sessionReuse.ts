import { supabaseApi } from './supabase.js';

// ─── Dieselben Antworten sind dieselbe Bewertung ─────────────────────────────
// POST /api/v1/session legt eine Sitzung an. Die Ergebnisseite ruft es bei
// jedem Aufruf ohne `?session=` — sie kann nicht wissen, ob der Aufruf davor
// (vor dem Signup, vor der Einwilligung) schon gespeichert hat. Der Server
// weiss es: gleiche Antworten vom selben Eigentuemer sind kein neuer Eintrag.

type Row = { country: string | null; markets: unknown; categories: unknown; answers: unknown };
type Stored = Row & { id: string; user_id: string | null; guest_key: string | null; status: string | null };

/** Schluesselreihenfolge spielt keine Rolle — jsonb sortiert Schluessel um,
 *  der Vergleich mit dem frisch gesendeten Objekt darf daran nicht scheitern. */
export function canonical(v: unknown): string {
    if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
    if (v && typeof v === 'object') {
        return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
    }
    return JSON.stringify(v ?? null);
}

const same = (a: Row, b: Row) =>
    (a.country ?? null) === (b.country ?? null)
    && canonical(a.markets ?? []) === canonical(b.markets ?? [])
    && canonical(a.categories ?? []) === canonical(b.categories ?? [])
    && canonical(a.answers ?? {}) === canonical(b.answers ?? {});

/** Die juengste aktive Sitzung des Aufrufers mit genau diesen Antworten.
 *  Dem Aufrufer gehoert: seine eigene (`user_id`), oder eine noch herrenlose
 *  unter seinem `guest_key`. Eine Sitzung eines ANDEREN Kontos unter demselben
 *  guest_key (gemeinsam genutzter Browser) wird nie zurueckgegeben. Archivierte
 *  zaehlen nicht: wer eine Bewertung abgelegt hat und sie neu macht, bekommt
 *  eine neue. */
export async function findSameSession(row: Row, ownerId: string | null, guestKey: string | null): Promise<Stored | null> {
    const opts = { order: 'created_at.desc', limit: 20 };
    const mine = ownerId ? (await supabaseApi.select('sessions', { user_id: ownerId }, opts)) as Stored[] : [];
    const guest = guestKey ? ((await supabaseApi.select('sessions', { guest_key: guestKey }, opts)) as Stored[]).filter((s) => !s.user_id) : [];
    return [...mine, ...guest].find((s) => s.status !== 'archived' && same(s, row)) ?? null;
}
