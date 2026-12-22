import type { IncomingMessage, ServerResponse } from 'http';
import { detailPatchFrom } from './serviceDetails.js';
import { createHash } from 'node:crypto';
import { structuredLog } from '@complihub360/types';
import { supabaseApi } from './supabase.js';
import type { Caller } from './providerAuth.js';
import { categoryAllowanceCheck, getActiveSubscription, loadPricingConfig } from './billing.js';
import { checkVatId } from './vies.js';
import { resendSender } from './contact.js';
import { sendSubmissionReceipt, type ReceiptInput } from './submissionReceipt.js';
import { sendAdminEvidenceMail, sendServicePausedMail } from './mailer.js';
import { asMailLanguage } from './mailLocale.js';
import { bookingAffected, localeFromCountry, pausedAreasByProvider, requestOf } from './changeImpact.js';
import { scanFields, type IdentityContext } from './anonymity.js';
import { readActiveSince } from './activeSince.js';
import { syncBillingReadiness } from './leadCharge.js';
import {
    EVIDENCE_ALLOWED_MIME, EVIDENCE_BUCKET, EVIDENCE_MAX_BYTES, evidenceObjectPath, objectInfo, signedUploadUrl,
} from './storage.js';
import {
    changeRow, classify, CONTROLLED_LIFECYCLE, CONTROLLED_SERVICE, MATERIAL_EVENTS, RULES, type Classification, type ClassifiedField,
} from './changeControl.js';
import { isPending, isUnreviewedPlan, parseEffectiveDate, withSchedule } from './changeSchedule.js';
import {
    areaCodeOf, evidenceChecklist, isRegulatedArea, licenceForCell, requiredEvidence, submitValidation, SUBMIT_AGREEMENTS,
    type ChecklistItem, type EvidenceType,
} from './verificationRules.js';

// ─── Die Bewerbungsstrecke des Anbieters ─────────────────────────────────────
//
// Phase 2 des Provider-Plans, Anbieterseite. Alle Routen liegen unter
// /api/v1/provider/:key/… und damit hinter dem Ownership-Guard in index.ts
// (providerAuth.ts): hier wird nicht mehr geprueft, WER fragt, nur noch, ob
// die Eingabe stimmt.
//
// Canvas-Entscheidungen, die diese Datei umsetzt:
//   1B  Dossier mit Kapiteln — GET /application liefert je Kapitel einen
//       Status und die fehlenden Punkte, nicht nur Rohdaten.
//   2B  Leistung als Stamm, Laender als Zeilen — /services und
//       /services/:id/coverage.
//   3A  Checkliste je Nachweistyp — abgeleitet (verificationRules.ts), nie
//       vom Anbieter gewaehlt.
//   4C  Zusammenfassung → Annahmen in zwei Stufen → Einreichen — /agreements
//       schreibt append-only mit Version, /submit prueft und setzt den Status.
//   5B  Freigabematrix — GET /verification.
//
// Was hier bewusst NICHT passiert: Statuswechsel ausser draft → submitted.
// Freigaben, Ablehnungen und die Aktivierung sind Sache des Reviewers
// (providerReview.ts) und laufen durch das Gate.

function json(res: ServerResponse, status: number, body: unknown) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
}

export function readJson(req: IncomingMessage, maxBytes = 256 * 1024): Promise<any> {
    return new Promise((resolve, reject) => {
        let body = '';
        let size = 0;
        req.on('data', (chunk: any) => {
            size += chunk.length;
            if (size > maxBytes) { reject(new Error('payload too large')); req.destroy(); return; }
            body += chunk.toString();
        });
        req.on('end', () => {
            try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('invalid json')); }
        });
        req.on('error', reject);
    });
}

const str = (v: unknown, max = 500): string | undefined =>
    typeof v === 'string' ? v.trim().slice(0, max) : undefined;
const strList = (v: unknown, max = 50): string[] | undefined =>
    Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => x.trim().slice(0, 200)).filter(Boolean).slice(0, max) : undefined;
const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const isCountry = (v: unknown): v is string => typeof v === 'string' && /^[A-Z]{2}$/.test(v);

// ─── Identitaet in Freitexten (Phase 3) ──────────────────────────────────────
// Was ein Nutzer vor der Buchung liest, darf den Anbieter nicht verraten.
// Gefunden wird benannt (422 mit Feld, Typ, Stelle), nicht still gespeichert.
const identityCtx = (p: any): IdentityContext => ({ providerName: p?.name ?? null, website: p?.website_url ?? null });
function rejectIdentity(res: ServerResponse, correlationId: string, findings: ReturnType<typeof scanFields>): boolean {
    if (!findings.length) return false;
    json(res, 422, {
        errorCode: 'IDENTITY_IN_TEXT',
        message: 'Please keep these texts free of names, domains and registration numbers — they stay anonymous until booking.',
        findings, correlationId,
    });
    return true;
}
/** Die Felder einer Leistung, die ein Nutzer sieht — Personenangaben (supervising_professional) sind internal und bleiben aussen vor. */
const SERVICE_TEXT_FIELDS = ['service_name', 'description', 'provider_keywords', 'deliverables', 'exclusions', 'prerequisites', 'required_user_documents', 'pricing_basis', 'min_engagement', 'additional_costs'] as const;
function serviceTexts(patch: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const k of SERVICE_TEXT_FIELDS) if (k in patch) out[k] = patch[k];
    return out;
}

/** Ein Eintrag im Entscheidungsprotokoll. Nie ueber den Vorgang hinaus werfen — das Protokoll ist Beiwerk. */
export async function reviewLog(entry: {
    providerKey: string; subject: 'evidence' | 'coverage' | 'service' | 'lifecycle' | 'request' | 'application' | 'subscription';
    subjectId?: string | null; action: string; from?: string | null; to?: string | null; reason?: string | null;
    actorId?: string | null; actorKind: 'reviewer' | 'provider' | 'system';
}): Promise<void> {
    try {
        await supabaseApi.insert('provider_review_log', {
            provider_key: entry.providerKey, subject: entry.subject, subject_id: entry.subjectId ?? null,
            action: entry.action, from_value: entry.from ?? null, to_value: entry.to ?? null,
            reason: entry.reason ?? null, actor_id: entry.actorId ?? null, actor_kind: entry.actorKind,
        });
    } catch {
        structuredLog('warn', 'Review log not written', { correlationId: 'review-log', route: entry.action, severity: 'warning', errorCode: 'ERR_REVIEW_LOG' });
    }
}

// ─── Das Dossier laden ───────────────────────────────────────────────────────

export interface Dossier {
    provider: any;
    confidential: any | null;
    services: any[];
    coverage: any[];
    evidence: any[];
    agreements: any[];          // nur die gueltigen (superseded_at IS NULL)
    requests: any[];            // offene Nachfragen, je mit service_code und service_name
    /** Beantwortete Nachfragen, deren Nachweis vorliegt und auf Pruefung wartet. */
    answeredRequests: any[];
    checklist: ChecklistItem[];
}

export async function loadDossier(providerKey: string): Promise<Dossier | null> {
    const providers = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[];
    if (!providers[0]) return null;
    const [conf, services, evidence, agreementsAll, requests] = await Promise.all([
        supabaseApi.select('provider_confidential', { provider_key: providerKey }, { limit: 1 }) as Promise<any[]>,
        supabaseApi.select('provider_services', { provider_key: providerKey }, { order: 'created_at.asc', limit: 200 }) as Promise<any[]>,
        supabaseApi.select('provider_evidence', { provider_key: providerKey }, { order: 'received_at.desc', limit: 200 }) as Promise<any[]>,
        supabaseApi.select('provider_agreement_acceptance', { provider_key: providerKey }, { order: 'accepted_at.desc', limit: 100 }) as Promise<any[]>,
        supabaseApi.select('provider_evidence_requests', { provider_key: providerKey }, { order: 'requested_at.asc', limit: 200 }) as Promise<any[]>,
    ]);
    const coverage = (await Promise.all(
        services.map((s) => supabaseApi.select('provider_service_coverage', { service_id: s.id }, { order: 'country_code.asc', limit: 200 }) as Promise<any[]>),
    )).flat();
    const agreements = agreementsAll.filter((a) => !a.superseded_at);
    const checklist = evidenceChecklist(requiredEvidence(services, coverage), evidence);
    // Jede Nachfrage nennt ihre Leistung beim Namen: der Anbieter sieht "Land,
    // Leistung, Nachweis" an der Nachfrage selbst (P01-Befund 02.12.2026).
    const named = requests.map((r) => {
        const svc = r.service_id ? services.find((x) => x.id === r.service_id) : null;
        return { ...r, service_code: svc?.service_code ?? null, service_name: svc?.service_name ?? null };
    });
    // Beantwortet, aber noch nicht geprueft: der Nachweis liegt vor und wartet.
    // Er gilt nicht als akzeptiert — das entscheidet der Reviewer am Nachweis.
    const answered = named.filter((r) => r.status === 'fulfilled' && r.fulfilled_evidence_id).flatMap((r) => {
        const e = evidence.find((x) => x.id === r.fulfilled_evidence_id);
        return e && e.result === 'received'
            ? [{ ...r, evidence: { id: e.id, original_name: e.original_name ?? null, result: e.result, uploaded_at: e.uploaded_at ?? e.received_at ?? null } }]
            : [];
    });
    return { provider: providers[0], confidential: conf[0] ?? null, services, coverage, evidence, agreements, requests: named.filter((r) => r.status === 'open'), answeredRequests: answered, checklist };
}

/**
 * Was der Anbieter von sich selbst sieht — ohne Abrechnungsinterna und ohne
 * Stripe-IDs. `billing_ready` und die Gruende kommen aus den Spalten, die
 * syncBillingReadiness (leadCharge.ts, #234) pflegt.
 */
function providerView(p: any) {
    return {
        provider_key: p.provider_key, name: p.name, website_url: p.website_url ?? null, contact_email: p.contact_email ?? null,
        languages: p.languages ?? [], region: p.region ?? null, active_since: p.active_since ?? null,
        vat_id: p.vat_id ?? null, vat_id_status: p.vat_id_status ?? null, vat_id_checked_at: p.vat_id_checked_at ?? null,
        billing_country: p.billing_country ?? null, work_mode: p.work_mode ?? null,
        lifecycle_status: p.lifecycle_status ?? 'draft', lifecycle_status_since: p.lifecycle_status_since ?? null,
        lifecycle_status_reason: p.lifecycle_status_reason ?? null,
        billing_ready: !!p.billing_ready, billing_block_reasons: p.billing_block_reasons ?? [],
    };
}

function evidenceView(e: any) {
    // file_ref bleibt drin (der Anbieter kennt seine Datei), aber nie eine URL:
    // die stellt der Reviewer je Abruf signiert aus.
    const { reviewer_id, reviewer_notes, ...rest } = e;
    void reviewer_id; void reviewer_notes;
    return rest;
}

function chapters(d: Dossier) {
    const v = submitValidation({
        provider: d.provider, confidential: d.confidential, services: d.services, coverage: d.coverage,
        checklist: d.checklist, agreements: d.agreements.map((a) => a.agreement_type),
    });
    const by = (prefix: string) => v.missing.filter((m) => m.startsWith(prefix + '.'));
    const chapter = (prefix: string) => ({ complete: by(prefix).length === 0, missing: by(prefix) });
    return {
        account: chapter('account'),
        legal: chapter('legal'),
        services: chapter('services'),
        evidence: chapter('evidence'),
        agreements: chapter('agreements'),
        submit: { ready: v.ok, missing: v.missing },
    };
}

function dossierResponse(d: Dossier, correlationId: string) {
    return {
        ok: true,
        provider: providerView(d.provider),
        confidential: d.confidential ? {
            entity_type: d.confidential.entity_type ?? null, registration_number: d.confidential.registration_number ?? null,
            registered_address: d.confidential.registered_address ?? null, operating_address: d.confidential.operating_address ?? null,
            tax_number: d.confidential.tax_number ?? null, representative_name: d.confidential.representative_name ?? null,
            representative_title: d.confidential.representative_title ?? null,
            insurance_provider: d.confidential.insurance_provider ?? null, insurance_type: d.confidential.insurance_type ?? null,
            insurance_valid_until: d.confidential.insurance_valid_until ?? null,
        } : null,
        chapters: chapters(d),
        services: d.services.map((s) => ({ ...s, coverage: d.coverage.filter((c) => c.service_id === s.id) })),
        checklist: d.checklist,
        evidence: d.evidence.map(evidenceView),
        agreements: d.agreements.map((a) => ({ agreement_type: a.agreement_type, version: a.version, language: a.language, accepted_at: a.accepted_at, accepted_by_name: a.accepted_by_name ?? null })),
        open_requests: d.requests,
        answered_requests: d.answeredRequests,
        correlationId,
    };
}

const EDITABLE_LIFECYCLE = new Set(['draft', 'more_info_required']);
const EDITABLE_AFTER_SUBMIT = new Set(['submitted', 'under_verification', 'approved_pending_activation', 'active', 'limited', 'reverification_due']);

// ─── Kapitel Konto / Rechtsform ──────────────────────────────────────────────

async function patchApplication(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string) {
    const d = await readJson(req);
    const providers = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[];
    if (!providers[0]) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }); return; }
    if (providers[0].lifecycle_status === 'terminated') {
        json(res, 409, { errorCode: 'ACCOUNT_CLOSED', message: 'This account is closed', correlationId }); return;
    }

    const pub: Record<string, unknown> = {};
    const name = str(d.name, 160); if (name) pub.name = name;
    const website = str(d.website_url, 300); if (website !== undefined) pub.website_url = website || null;
    const email = str(d.contact_email, 200); if (email) pub.contact_email = email.toLowerCase();
    const langs = strList(d.languages, 20); if (langs) pub.languages = langs;
    const region = str(d.region, 80); if (region !== undefined) pub.region = region || null;
    // Punkt 3: ein Jahr von 1900 bis heute oder null (= nicht anzeigen); alles
    // andere ist ein Fehler am Feld statt eines stillen Verwerfens.
    const since = readActiveSince(d.active_since);
    if (since === 'invalid') { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'active_since', message: 'active_since must be a year from 1900 to the current year, or null', correlationId }); return; }
    if (since) pub.active_since = since.value;
    const workMode = str(d.work_mode, 120); if (workMode !== undefined) pub.work_mode = workMode || null;
    const billingCountry = str(d.billing_country, 2); if (billingCountry && isCountry(billingCountry.toUpperCase())) pub.billing_country = billingCountry.toUpperCase();

    const conf: Record<string, unknown> = {};
    for (const k of ['entity_type', 'registration_number', 'registered_address', 'operating_address', 'tax_number',
        'representative_name', 'representative_title', 'insurance_provider', 'insurance_type'] as const) {
        const v = str(d[k], 300);
        if (v !== undefined) conf[k] = v || null;
    }
    const validUntil = str(d.insurance_valid_until, 10);
    if (validUntil !== undefined) conf.insurance_valid_until = /^\d{4}-\d{2}-\d{2}$/.test(validUntil) ? validUntil : null;

    if (!Object.keys(pub).length && !Object.keys(conf).length) {
        json(res, 400, { errorCode: 'VALIDATION_ERROR', message: 'No valid application fields', correlationId }); return;
    }
    // Region und Arbeitsweise stehen auf der anonymen Karte; der Name aus
    // demselben PATCH zaehlt schon als Kontext.
    if (rejectIdentity(res, correlationId, scanFields({ region: pub.region, work_mode: pub.work_mode }, identityCtx({ ...providers[0], ...pub })))) return;

    // Change-Control (§18): bei einem aktiven Partner entscheidet je Feld
    // changeControl.ts, ob es sofort gilt, sofort gilt und geprueft wird oder
    // wartet. Vor der Aktivierung laeuft alles durch das Review der Bewerbung.
    const controlled = CONTROLLED_LIFECYCLE.has(providers[0].lifecycle_status);
    const confRow = Object.keys(conf).length
        ? ((await supabaseApi.select('provider_confidential', { provider_key: providerKey }, { limit: 1 })) as any[])[0] ?? null
        : null;
    const pubC = classify(pub, providers[0], controlled);
    const confC = classify(conf, confRow, controlled);
    // Canvas B V2: die Oberflaeche fragt vor dem Absenden, was sofort gilt und
    // was wartet — dieselbe Regel, ohne zu schreiben.
    if (d.dry_run === true) { json(res, 200, dryRunBody(pubC, confC, correlationId)); return; }
    const now = new Date().toISOString();
    if (Object.keys(pubC.write).length) await supabaseApi.update('providers', { provider_key: providerKey }, { ...pubC.write, updated_at: now });
    if (Object.keys(confC.write).length) await supabaseApi.upsert('provider_confidential', 'provider_key', { provider_key: providerKey, ...confC.write, updated_at: now });
    const written = [...Object.keys(pubC.write), ...Object.keys(confC.write)];
    const changes = await recordChanges(providerKey, null, [...pubC.review, ...confC.review], [...pubC.held, ...confC.held], str(d.change_note, 1000) || null, caller);
    await supabaseApi.insert('event_log', { type: 'provider_application_updated', payload: { providerKey, fields: written, held: changes.held } });
    // Vor der Aktivierung, aber nach dem Einreichen: Rechtsform und
    // Vertretung bleiben eine Protokollzeile fuer das laufende Review.
    if (!controlled && EDITABLE_AFTER_SUBMIT.has(providers[0].lifecycle_status) && Object.keys(confC.write).length) {
        await reviewLog({ providerKey, subject: 'application', action: 'legal_fields_changed', to: Object.keys(confC.write).join(','), actorId: caller.userId, actorKind: 'provider' });
    }
    json(res, 200, { ok: true, updated: written, held: changes.held, change_request_ids: changes.ids, correlationId });
}

/** Antwort auf dry_run: dieselbe Aufteilung wie beim Speichern, nichts geschrieben. */
function dryRunBody(a: Classification, b: Classification | null, correlationId: string, plan: { at: string | null; scheduled: ClassifiedField[] } = { at: null, scheduled: [] }) {
    const fields = (xs: ClassifiedField[]) => xs.map((f) => ({ field: f.field, old: f.old, new: f.new, change_type: f.changeType }));
    const review = [...a.review, ...(b?.review ?? [])];
    const held = [...a.held, ...(b?.held ?? [])];
    const write = { ...a.write, ...(b?.write ?? {}) };
    const instant = Object.keys(write).filter((k) => !review.some((f) => f.field === k));
    return { ok: true, dry_run: true, instant, review: fields(review), held: fields(held), scheduled: fields(plan.scheduled), effective_at: plan.at, correlationId };
}

/**
 * Legt die Vorgaenge eines Speicherns an: einen fuer das sofort Uebernommene
 * (pruefpflichtig), einen fuer das Wartende, einen fuer das ohne Pruefung
 * Geplante ("gilt ab", guenstigere Richtung). Ein offener Vorgang derselben
 * Art und desselben Ziels wird fortgeschrieben statt verdoppelt — sonst
 * koennte das Pruefteam den aelteren Wert ueber den neueren freigeben. Das
 * Datum des Speicherns ersetzt das bisherige ("ab sofort" heisst: keins).
 *
 * Das letzte Speichern eines Feldes gewinnt: steht es noch in einem anderen
 * offenen Vorgang desselben Ziels (wartend oder geplant), faellt es dort
 * heraus; bleibt ein Vorgang leer, gilt er als zurueckgezogen.
 *
 * Ein Feld, das dem Live-Wert gleicht, ist "keine Aenderung" — nie ein
 * Zurueckziehen. Die Oberflaeche schickt beim Speichern das ganze Kapitel;
 * sonst wuerde jedes Speichern still verwerfen, was gerade wartet.
 * Zurueckgezogen wird nur ausdruecklich: DELETE /changes/:id.
 */
async function recordChanges(providerKey: string, serviceId: string | null, review: ClassifiedField[], held: ClassifiedField[], note: string | null, caller: Caller,
    plan: { at: string | null; scheduled: ClassifiedField[] } = { at: null, scheduled: [] }): Promise<{ ids: string[]; held: string[]; scheduled: string[] }> {
    const ids: string[] = [];
    if (review.length) {
        const rows = await supabaseApi.insert('provider_change_requests', changeRow(providerKey, serviceId, review, 'applied', note)) as any[];
        if (rows?.[0]?.id) ids.push(rows[0].id);
    }
    const pending = ((await supabaseApi.select('provider_change_requests', { provider_key: providerKey, effect: 'held' }, { limit: 200 })) as any[])
        .filter((c) => (c.service_id ?? null) === serviceId && isPending(c));
    const openHeld = pending.find((c) => c.status === 'submitted' || c.status === 'under_review') ?? null;
    const openPlan = pending.find(isUnreviewedPlan) ?? null;
    const names = (xs: ClassifiedField[]) => new Set(xs.map((f) => f.field));
    const touched = new Set([...names(review), ...names(held), ...names(plan.scheduled)]);

    /** Schreibt einen offenen Vorgang fort: `add` hinein, `drop` heraus. */
    const carry = async (open: any | null, add: ClassifiedField[], drop: Set<string>, insertExtra: Record<string, unknown>): Promise<string[]> => {
        if (!open) {
            if (!add.length) return [];
            const rows = await supabaseApi.insert('provider_change_requests', { ...changeRow(providerKey, serviceId, add, 'held', note), ...insertExtra, effective_at: plan.at }) as any[];
            if (rows?.[0]?.id) ids.push(rows[0].id);
            return add.map((f) => f.field);
        }
        const oldValue: Record<string, unknown> = { ...open.old_value };
        const newValue: Record<string, unknown> = { ...open.new_value };
        for (const k of drop) { delete oldValue[k]; delete newValue[k]; }
        for (const f of add) { if (!(f.field in oldValue)) oldValue[f.field] = f.old; newValue[f.field] = f.new; }
        const fieldsNow = Object.keys(newValue);
        const changed = add.length > 0 || fieldsNow.length !== Object.keys(open.new_value ?? {}).length;
        if (!changed) return fieldsNow;
        if (!fieldsNow.length) {
            await supabaseApi.update('provider_change_requests', { id: open.id }, { status: 'withdrawn', reviewed_at: new Date().toISOString() });
            await reviewLog({ providerKey, subject: serviceId ? 'service' : 'application', subjectId: serviceId, action: 'change_superseded', to: open.field_path ?? null, actorId: caller.userId, actorKind: 'provider' });
            return [];
        }
        const fields = fieldsNow.map((k) => ({ field: k, old: oldValue[k], new: newValue[k], changeType: RULES[k]?.changeType ?? 'other', deadline: RULES[k]?.deadline ?? 'within_3_business_days' })) as ClassifiedField[];
        const row = changeRow(providerKey, serviceId, fields, 'held', note ?? open.provider_note ?? null);
        await supabaseApi.update('provider_change_requests', { id: open.id }, {
            change_type: row.change_type, field_path: row.field_path, old_value: oldValue, new_value: newValue,
            deadline_class: row.deadline_class, provider_note: row.provider_note,
            // Nur wer etwas hinzufuegt, setzt Zeitpunkt und Datum neu.
            ...(add.length ? { submitted_at: row.submitted_at, effective_at: plan.at } : {}),
        });
        if (add.length) ids.push(open.id);
        return fieldsNow;
    };

    const heldFields = await carry(openHeld, held, new Set([...names(review), ...names(plan.scheduled)]), {});
    const scheduledFields = await carry(openPlan, plan.scheduled, new Set([...names(review), ...names(held)]), { status: 'approved' });
    // Freigegeben und eingeplant: nichts kommt hinzu, Ueberholtes faellt heraus.
    for (const other of pending.filter((c) => c !== openHeld && c !== openPlan)) await carry(other, [], touched, {});

    if (review.length || held.length || plan.scheduled.length) {
        await reviewLog({ providerKey, subject: serviceId ? 'service' : 'application', subjectId: serviceId, action: 'change_submitted',
            to: [...review.map((f) => f.field), ...held.map((f) => `${f.field}:held`), ...plan.scheduled.map((f) => `${f.field}:scheduled`)].join(','),
            reason: plan.at ? `effective ${plan.at.slice(0, 10)}` : null, actorId: caller.userId, actorKind: 'provider' });
    }
    return { ids, held: heldFields, scheduled: scheduledFields };
}

// ─── Aenderungen: Liste, Zurueckziehen, wesentliches Ereignis (§18) ───────────

/** Was der Partner von seinen Vorgaengen sieht — ohne Reviewer-Interna. */
function changeView(c: any) {
    const { reviewer_id, ...rest } = c;
    void reviewer_id;
    return rest;
}

async function listChanges(res: ServerResponse, correlationId: string, providerKey: string) {
    const rows = (await supabaseApi.select('provider_change_requests', { provider_key: providerKey }, { order: 'submitted_at.desc', limit: 50 })) as any[];
    json(res, 200, { ok: true, changes: rows.map(changeView), correlationId });
}

async function withdrawChange(res: ServerResponse, correlationId: string, caller: Caller, providerKey: string, changeId: string) {
    if (!isUuid(changeId)) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Change not found', correlationId }); return; }
    const c = ((await supabaseApi.select('provider_change_requests', { id: changeId, provider_key: providerKey }, { limit: 1 })) as any[])[0];
    if (!c) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Change not found', correlationId }); return; }
    // Nur was noch wartet oder geplant ist, laesst sich zurueckziehen. Ein uebernommener Wert
    // wird geaendert, indem man ihn neu speichert; ein Ereignis klaert das
    // Pruefteam mit dem Partner.
    // Geplant zaehlt mit: bis zum Datum laesst sich auch eine freigegebene
    // Aenderung zurueckziehen (Canvas C V1).
    if (!isPending(c)) {
        json(res, 409, { errorCode: 'CHANGE_NOT_WITHDRAWABLE', message: 'Only a change that is still waiting or scheduled can be withdrawn', correlationId }); return;
    }
    await supabaseApi.update('provider_change_requests', { id: changeId }, { status: 'withdrawn', reviewed_at: new Date().toISOString() });
    await reviewLog({ providerKey, subject: c.service_id ? 'service' : 'application', subjectId: c.service_id ?? null, action: 'change_withdrawn', to: c.field_path ?? null, actorId: caller.userId, actorKind: 'provider' });
    json(res, 200, { ok: true, status: 'withdrawn', correlationId });
}

/**
 * Ein wesentliches Ereignis (§18, 24 Stunden): Zulassung eingeschraenkt,
 * Versicherung entfallen, Insolvenz … Die gewaehlten Leistungen pausieren
 * sofort und fallen damit aus der Match-View; das Pruefteam entscheidet, wann
 * sie wieder laufen. `service_ids` ist Pflicht und ausdruecklich — 'all' oder
 * eine Liste, auch eine leere (ein Termin, der nicht haltbar ist, pausiert
 * keine Leistung). Wer meldet, handelt richtig: die Antwort sagt, was jetzt
 * pausiert ist, nicht was droht.
 */
async function materialEvent(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string) {
    const d = await readJson(req);
    const eventType = str(d.event_type, 40);
    if (!eventType || !(MATERIAL_EVENTS as readonly string[]).includes(eventType)) {
        json(res, 400, { errorCode: 'VALIDATION_ERROR', message: `event_type must be one of ${MATERIAL_EVENTS.join(', ')}`, correlationId }); return;
    }
    const occurredOn = str(d.occurred_on, 10);
    if (!occurredOn || !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) || occurredOn > new Date().toISOString().slice(0, 10)) {
        json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'occurred_on', message: 'occurred_on must be a date (YYYY-MM-DD), not in the future', correlationId }); return;
    }
    if (d.service_ids !== 'all' && !(Array.isArray(d.service_ids) && d.service_ids.every(isUuid))) {
        json(res, 400, { errorCode: 'VALIDATION_ERROR', message: "service_ids must be 'all' or a list of service ids", correlationId }); return;
    }
    const services = (await supabaseApi.select('provider_services', { provider_key: providerKey }, { limit: 200 })) as any[];
    const pausable = services.filter((sv) => sv.status === 'approved' || sv.status === 'limited');
    let targets: any[];
    if (d.service_ids === 'all') targets = pausable;
    else {
        const unknown = (d.service_ids as string[]).filter((id) => !services.some((sv) => sv.id === id));
        if (unknown.length) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Service not found', unknown, correlationId }); return; }
        targets = pausable.filter((sv) => (d.service_ids as string[]).includes(sv.id));
    }
    const now = new Date().toISOString();
    // Was vorher galt, VOR dem Pausieren festgehalten — damit die Freigabe
    // genau diesen Stand wiederherstellt.
    const before = targets.map((sv) => ({ id: sv.id, status: sv.status as string }));
    // Punkt 2 (17.10.2026): erst die Meldung, dann die Pause. Vorher wurden
    // die Leistungen pausiert und die Meldung danach geschrieben — scheiterte
    // das Schreiben, waren Leistungen pausiert, ohne dass das Pruefteam davon
    // wusste, und der zweite Versuch des Anbieters legte eine zweite Meldung an.
    // Jetzt steht die Meldung zuerst. Ein erneuter Versuch fuer dasselbe
    // Ereignis und Datum innerhalb von 15 Minuten nimmt die offene Meldung
    // wieder auf: noch nicht pausierte Leistungen kommen dazu, der alte Stand
    // bleibt, wie er beim ersten Versuch war.
    const open = ((await supabaseApi.select('provider_change_requests', { provider_key: providerKey, change_type: 'material_event', status: 'submitted' }, { order: 'submitted_at.desc', limit: 20 })) as any[])
        .find((c) => c.event_type === eventType && c.occurred_on === occurredOn && Date.now() - Date.parse(c.submitted_at) < 15 * 60_000);
    let request: any;
    if (open) {
        const priorBefore: Array<{ id: string; status: string }> = open.old_value?.services ?? [];
        const mergedBefore = [...priorBefore, ...before.filter((b) => !priorBefore.some((p) => p.id === b.id))];
        const affected = mergedBefore.map((b) => b.id);
        await supabaseApi.update('provider_change_requests', { id: open.id }, {
            old_value: { services: mergedBefore },
            new_value: { ...(open.new_value ?? {}), services: affected.map((id) => ({ id, status: 'paused' })) },
            affected_service_ids: affected, pauses_affected_services: affected.length > 0,
            provider_note: str(d.note, 1000) || open.provider_note || null,
        });
        request = { ...open, affected_service_ids: affected, new_value: { ...(open.new_value ?? {}) } };
    } else {
        const rows = await supabaseApi.insert('provider_change_requests', {
            provider_key: providerKey, service_id: null, change_type: 'material_event', field_path: null,
            old_value: { services: before },
            new_value: { services: targets.map((sv) => ({ id: sv.id, status: 'paused' })) },
            deadline_class: 'immediate_24h', effect: 'pause', status: 'submitted',
            pauses_affected_services: targets.length > 0, event_type: eventType, occurred_on: occurredOn,
            affected_service_ids: targets.map((sv) => sv.id), provider_note: str(d.note, 1000) || null,
            applied_at: now, submitted_at: now,
        }) as any[];
        request = rows?.[0] ?? { id: null, affected_service_ids: targets.map((sv) => sv.id), new_value: {} };
    }
    for (const sv of targets) await supabaseApi.update('provider_services', { id: sv.id }, { status: 'paused', status_since: now, updated_at: now });
    const pausedIds: string[] = request.affected_service_ids ?? targets.map((sv) => sv.id);
    await reviewLog({ providerKey, subject: 'application', action: 'material_event', to: `${eventType}:${targets.length}`, actorId: caller.userId, actorKind: 'provider' });
    // Canvas F V1: wer einen kommenden Termin in einem pausierten Bereich hat,
    // erfaehrt es per Mail — ohne Grund, mit kostenfreier Absage und Mensch.
    let notified = 0;
    // Mails nur einmal je Meldung: ein Wiederholungsversuch nach einem Fehler
    // vor dem Versand holt sie nach, einer nach erfolgreichem Versand nicht.
    if (pausedIds.length && !request.new_value?.users_notified_at) {
        const paused = (await pausedAreasByProvider(providerKey)).get(providerKey);
        const upcoming = ((await supabaseApi.select('scheduling', { provider_key: providerKey }, { limit: 500 })) as any[])
            .filter((b) => b.slot_start > now && b.status !== 'cancelled');
        for (const b of upcoming) {
            const r = await requestOf(b.user_id ?? null, providerKey);
            if (!bookingAffected(paused, r?.category)) continue;
            const u = b.user_id ? ((await supabaseApi.select('users', { id: b.user_id }, { limit: 1 })) as any[])[0] : null;
            await sendServicePausedMail({ to: u?.email ?? null, bookingId: b.id, slotIso: b.slot_start, locale: asMailLanguage(u?.language) ?? localeFromCountry(r?.country), correlationId });
            notified++;
        }
    }
    if (request.id && pausedIds.length && !request.new_value?.users_notified_at) {
        await supabaseApi.update('provider_change_requests', { id: request.id }, { new_value: { services: pausedIds.map((id) => ({ id, status: 'paused' })), users_notified_at: new Date().toISOString() } });
    }
    await supabaseApi.insert('event_log', { type: 'provider_material_event', payload: { providerKey, eventType, paused: pausedIds, change_request_id: request.id ?? null } });
    json(res, 201, { ok: true, change_request_id: request.id ?? null, paused_service_ids: pausedIds, users_notified: notified, correlationId });
}

// ─── Leistungen (2B: Stamm) ──────────────────────────────────────────────────

const PRICING_MODELS = new Set(['fixed', 'hourly', 'retainer', 'project', 'mixed']);

function servicePatchFrom(d: any): Record<string, unknown> {
    const p: Record<string, unknown> = {};
    const name = str(d.service_name, 160); if (name) p.service_name = name;
    const desc = str(d.description, 2000); if (desc !== undefined) p.description = desc || null;
    for (const k of ['provider_keywords', 'deliverables', 'exclusions', 'prerequisites', 'required_user_documents', 'business_models', 'industries', 'company_size_bands'] as const) {
        const v = strList(d[k]); if (v) p[k] = v;
    }
    if (d.pricing_model === null || (typeof d.pricing_model === 'string' && PRICING_MODELS.has(d.pricing_model))) p.pricing_model = d.pricing_model;
    if (d.price_min === null || (typeof d.price_min === 'number' && d.price_min >= 0)) p.price_min = d.price_min;
    if (d.price_max === null || (typeof d.price_max === 'number' && d.price_max >= 0)) p.price_max = d.price_max;
    const cur = str(d.currency, 3); if (cur !== undefined) p.currency = cur ? cur.toUpperCase() : null;
    for (const k of ['pricing_basis', 'min_engagement', 'additional_costs', 'responsible_role', 'supervising_professional'] as const) {
        const v = str(d[k], 300); if (v !== undefined) p[k] = v || null;
    }
    if (d.response_time_hours === null || (Number.isInteger(d.response_time_hours) && d.response_time_hours >= 0)) p.response_time_hours = d.response_time_hours;
    if (d.completion_days_estimate === null || (Number.isInteger(d.completion_days_estimate) && d.completion_days_estimate >= 0)) p.completion_days_estimate = d.completion_days_estimate;
    if (typeof d.capacity_status === 'string' && ['open', 'limited', 'full'].includes(d.capacity_status)) p.capacity_status = d.capacity_status;
    if (typeof d.uses_subcontractors === 'boolean') p.uses_subcontractors = d.uses_subcontractors;
    return p;
}

/** Eine Angabe, die fuer den Bereich nicht vorgesehen ist, wird benannt und
 *  abgelehnt — nicht still verworfen. `true`, wenn geantwortet wurde. */
function rejectDetails(res: ServerResponse, correlationId: string, rejected: Array<{ field: string; value: string }>): boolean {
    if (!rejected.length) return false;
    json(res, 422, { errorCode: 'SERVICE_DETAIL_INVALID', message: 'A service detail is not available for this service', rejected, correlationId });
    return true;
}

/**
 * Das Kategorie-Kontingent (Spec B): Essential eine Hauptkategorie, Growth
 * bis fuenf, Global alle. Gemessen an den Bereichen der nicht stillgelegten
 * Leistungen plus dem neuen. Ohne Abo wird hier nicht gesperrt — ein Anbieter
 * soll sein Dossier fuellen koennen, bevor er zahlt.
 *
 * Bis zum 2026-10-01 stand hier, das Gate fange den Fall "kein Abo" ueber
 * `billing_ready`. Das traegt nicht mehr: Billing sperrt das Aktivieren nicht
 * mehr, es wird nur gemeldet (TKT-PROV-05). Die Spalte selbst gibt es weiter —
 * `syncBillingReadiness` (leadCharge.ts) pflegt sie —, sie entscheidet aber
 * nicht mehr ueber das Aktivieren. Ohne Abo kann ein Anbieter also aktiviert
 * werden; er ist dann nur nicht buchbar, und die Oberflaeche zeigt keinen
 * Buchen-Knopf (TKT-PROV-06). Ob ein Konto ohne Tarif ueberhaupt gelistet
 * werden soll, ist eine offene Frage im Ticket.
 */
export async function allowanceFor(providerKey: string, services: any[], extraArea?: string): Promise<{ ok: boolean; allowance: number | null; used: number; over: string[]; plan: string | null } | null> {
    const sub = await getActiveSubscription(providerKey);
    if (!sub) return null;
    const cfg = await loadPricingConfig();
    const plan = cfg.plans.find((p) => p.code === sub.planCode) ?? null;
    const areas = services.filter((s) => s.status !== 'retired').map((s) => areaCodeOf(s.service_code));
    if (extraArea) areas.push(extraArea);
    return { ...categoryAllowanceCheck(plan, areas), plan: plan?.code ?? null };
}

async function createService(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string) {
    const d = await readJson(req);
    const code = str(d.service_code, 80);
    if (!code) { json(res, 400, { errorCode: 'VALIDATION_ERROR', message: 'service_code required', correlationId }); return; }
    const cat = (await supabaseApi.select('service_categories', { code }, { limit: 1 })) as any[];
    if (!cat[0] || cat[0].active === false) {
        json(res, 422, { errorCode: 'UNKNOWN_SERVICE_CODE', message: 'service_code is not in the service taxonomy', correlationId }); return;
    }
    const existing = (await supabaseApi.select('provider_services', { provider_key: providerKey }, { limit: 200 })) as any[];
    if (existing.some((s) => s.service_code === code && s.status !== 'retired')) {
        json(res, 409, { errorCode: 'SERVICE_EXISTS', message: 'This service is already listed', correlationId }); return;
    }
    const allowance = await allowanceFor(providerKey, existing, areaCodeOf(code));
    if (allowance && !allowance.ok) {
        json(res, 422, {
            errorCode: 'CATEGORY_ALLOWANCE', message: 'Your plan covers fewer main categories than this would need',
            allowance: allowance.allowance, used: allowance.used, over: allowance.over, plan: allowance.plan, correlationId,
        });
        return;
    }
    const patch = servicePatchFrom(d);
    {
        const details = detailPatchFrom(areaCodeOf(code), d);
        if (rejectDetails(res, correlationId, details.rejected)) return;
        Object.assign(patch, details.patch);
    }
    {
        const own = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[];
        if (rejectIdentity(res, correlationId, scanFields(serviceTexts(patch), identityCtx(own[0])))) return;
    }
    const row = {
        provider_key: providerKey, service_code: code,
        service_name: (patch.service_name as string) || cat[0].label_en,
        ...patch,
        status: 'pending_verification', status_since: new Date().toISOString(),
    };
    const inserted = (await supabaseApi.insert('provider_services', row)) as any[];
    await reviewLog({ providerKey, subject: 'service', subjectId: inserted[0]?.id, action: 'created', to: code, actorId: caller.userId, actorKind: 'provider' });
    json(res, 201, { ok: true, service: { ...inserted[0], coverage: [] }, correlationId });
}

async function ownService(providerKey: string, serviceId: string): Promise<any | null> {
    if (!isUuid(serviceId)) return null;
    const rows = (await supabaseApi.select('provider_services', { id: serviceId, provider_key: providerKey }, { limit: 1 })) as any[];
    return rows[0] ?? null;
}

async function patchService(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string, serviceId: string) {
    const d = await readJson(req);
    const s = await ownService(providerKey, serviceId);
    if (!s) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Service not found', correlationId }); return; }
    if (s.status === 'retired') { json(res, 409, { errorCode: 'SERVICE_RETIRED', message: 'A retired service cannot be edited', correlationId }); return; }
    if (typeof d.service_code === 'string' && d.service_code !== s.service_code) {
        json(res, 422, { errorCode: 'SERVICE_CODE_FIXED', message: 'Retire this service and add a new one to change its category', correlationId }); return;
    }
    const patch = servicePatchFrom(d);
    {
        const details = detailPatchFrom(areaCodeOf(s.service_code), d);
        if (rejectDetails(res, correlationId, details.rejected)) return;
        Object.assign(patch, details.patch);
    }
    if (!Object.keys(patch).length) { json(res, 400, { errorCode: 'VALIDATION_ERROR', message: 'No valid service fields', correlationId }); return; }
    {
        const own = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[];
        if (rejectIdentity(res, correlationId, scanFields(serviceTexts(patch), identityCtx(own[0])))) return;
    }
    // Change-Control (§18–20): eine freigegebene Leistung eines aktiven
    // Partners uebernimmt Preis, Umfang und Lieferzeit erst nach der Freigabe
    // (je nach CHANGE_POLICY auch nur, wenn es fuer Nutzer ungünstiger wird).
    // Eine neue oder noch nicht freigegebene Leistung wird als Ganzes geprueft.
    const provider = ((await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[])[0];
    const controlled = CONTROLLED_LIFECYCLE.has(provider?.lifecycle_status) && CONTROLLED_SERVICE.has(s.status);
    // "Gilt ab" (A V2): ein Datum gilt fuer alle Konditionen des Speicherns,
    // in beide Richtungen. Ohne Change-Control gibt es keinen Vorgang, der
    // ein Datum tragen koennte — dann sagt die API das, statt es zu verwerfen.
    const date = parseEffectiveDate(d.effective_at);
    if (!date.ok) {
        json(res, 400, { errorCode: 'EFFECTIVE_DATE_INVALID', reason: date.reason, message: 'effective_at must be a date (YYYY-MM-DD) after today and within a year', correlationId }); return;
    }
    if (date.at && !controlled) {
        json(res, 422, { errorCode: 'EFFECTIVE_DATE_NOT_APPLICABLE', message: 'Only an approved service of an active provider can schedule a change', correlationId }); return;
    }
    const classified = classify(patch, s, controlled);
    const { now: c, scheduled } = date.at ? withSchedule(classified) : { now: classified, scheduled: [] as ClassifiedField[] };
    const plan = { at: date.at, scheduled };
    if (d.dry_run === true) { json(res, 200, dryRunBody(c, null, correlationId, plan)); return; }
    const written = Object.keys(c.write);
    if (written.length) await supabaseApi.update('provider_services', { id: serviceId }, { ...c.write, updated_at: new Date().toISOString() });
    const changes = await recordChanges(providerKey, serviceId, c.review, c.held, str(d.change_note, 1000) || null, caller, plan);
    if (!controlled && written.length) {
        await reviewLog({ providerKey, subject: 'service', subjectId: serviceId, action: 'updated', to: written.join(','), actorId: caller.userId, actorKind: 'provider' });
    }
    json(res, 200, { ok: true, updated: written, held: changes.held, scheduled: changes.scheduled, effective_at: date.at, change_request_ids: changes.ids, correlationId });
}

async function retireService(res: ServerResponse, correlationId: string, caller: Caller, providerKey: string, serviceId: string) {
    const s = await ownService(providerKey, serviceId);
    if (!s) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Service not found', correlationId }); return; }
    const now = new Date().toISOString();
    if (s.status === 'draft' || s.status === 'pending_verification') {
        // Nie freigegeben: die Zeile darf verschwinden, Coverage kaskadiert.
        await supabaseApi.remove('provider_services', { id: serviceId });
        await reviewLog({ providerKey, subject: 'service', subjectId: serviceId, action: 'deleted', from: s.status, actorId: caller.userId, actorKind: 'provider' });
        json(res, 200, { ok: true, removed: true, correlationId });
        return;
    }
    // Einmal freigegeben, bleibt die Zeile: Buchungen zeigen auf sie.
    await supabaseApi.update('provider_services', { id: serviceId }, { status: 'retired', status_since: now, retired_at: now, updated_at: now });
    await reviewLog({ providerKey, subject: 'service', subjectId: serviceId, action: 'retired', from: s.status, to: 'retired', actorId: caller.userId, actorKind: 'provider' });
    json(res, 200, { ok: true, removed: false, status: 'retired', correlationId });
}

// ─── Laender je Leistung (2B: Zeilen) ────────────────────────────────────────

async function putCoverage(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string, serviceId: string) {
    const d = await readJson(req);
    const s = await ownService(providerKey, serviceId);
    if (!s) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Service not found', correlationId }); return; }
    if (s.status === 'retired') { json(res, 409, { errorCode: 'SERVICE_RETIRED', message: 'A retired service has no markets', correlationId }); return; }
    // `takes_over_engagements` (Anbieterwechsel, 18.12.2026): freiwillige
    // Angabe je Land, true/false/null. Fehlt der Schluessel (auch bei einem
    // blossen Laendercode), bleibt die gespeicherte Angabe unberuehrt.
    const wanted: Array<{ country_code: string; jurisdiction_code: string | null; takeover?: boolean | null }> = [];
    for (const raw of Array.isArray(d.countries) ? d.countries : []) {
        const cc = typeof raw === 'string' ? raw : raw?.country_code;
        const jur = typeof raw === 'object' && raw ? str(raw.jurisdiction_code, 20) || null : null;
        if (!isCountry(cc)) { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'country_code', message: `country_code must be ISO-2 upper case: ${String(cc)}`, correlationId }); return; }
        const hasTakeover = typeof raw === 'object' && raw !== null && 'takes_over_engagements' in raw;
        const tv = hasTakeover ? raw.takes_over_engagements : undefined;
        if (hasTakeover && tv !== null && typeof tv !== 'boolean') { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'takes_over_engagements', message: 'takes_over_engagements must be true, false or null', correlationId }); return; }
        if (!wanted.some((w) => w.country_code === cc && w.jurisdiction_code === jur)) wanted.push({ country_code: cc, jurisdiction_code: jur, ...(hasTakeover ? { takeover: tv as boolean | null } : {}) });
    }
    const current = (await supabaseApi.select('provider_service_coverage', { service_id: serviceId }, { limit: 200 })) as any[];
    const key = (c: { country_code: string; jurisdiction_code: string | null }) => `${c.country_code}/${c.jurisdiction_code ?? ''}`;
    const have = new Map(current.map((c) => [key(c), c]));
    const now = new Date().toISOString();
    const added: string[] = []; const removed: string[] = []; const withdrawn: string[] = [];

    const takeoverSet: string[] = [];
    for (const w of wanted) {
        const existing = have.get(key(w));
        if (existing) {
            // Eine Selbstauskunft ohne Pruefschritt: sie aendert weder den
            // Status der Freigabe noch die Reihenfolge in der Suche.
            if (w.takeover !== undefined && (existing.takes_over_engagements ?? null) !== w.takeover) {
                await supabaseApi.update('provider_service_coverage', { id: existing.id }, { takes_over_engagements: w.takeover, updated_at: now });
                takeoverSet.push(`${key(w)}=${w.takeover}`);
            }
            continue;
        }
        await supabaseApi.insert('provider_service_coverage', { service_id: serviceId, country_code: w.country_code, jurisdiction_code: w.jurisdiction_code, status: 'pending', ...(w.takeover !== undefined ? { takes_over_engagements: w.takeover } : {}) });
        added.push(key(w));
    }
    for (const c of current) {
        if (wanted.some((w) => key(w) === key(c))) continue;
        if (c.status === 'pending' || c.status === 'rejected') {
            await supabaseApi.remove('provider_service_coverage', { id: c.id });
            removed.push(key(c));
        } else {
            // Ein freigegebener Markt wird nicht geloescht, sondern zurueckgezogen:
            // die Freigabe bleibt nachvollziehbar, die View zeigt ihn nicht mehr.
            await supabaseApi.update('provider_service_coverage', { id: c.id }, { status: 'suspended', limitations: 'Vom Anbieter zurueckgezogen', updated_at: now });
            withdrawn.push(key(c));
        }
    }
    if (added.length || removed.length || withdrawn.length) {
        await reviewLog({ providerKey, subject: 'coverage', subjectId: serviceId, action: 'countries_set', to: wanted.map(key).join(','), reason: withdrawn.length ? `withdrawn: ${withdrawn.join(',')}` : null, actorId: caller.userId, actorKind: 'provider' });
    }
    if (takeoverSet.length) {
        await reviewLog({ providerKey, subject: 'coverage', subjectId: serviceId, action: 'takeover_set', to: takeoverSet.join(','), actorId: caller.userId, actorKind: 'provider' });
    }
    const after = (await supabaseApi.select('provider_service_coverage', { service_id: serviceId }, { order: 'country_code.asc', limit: 200 })) as any[];
    json(res, 200, { ok: true, coverage: after, added, removed, withdrawn, correlationId });
}

// ─── Nachweise (3A) ──────────────────────────────────────────────────────────

const EVIDENCE_TYPES: ReadonlySet<string> = new Set<EvidenceType>(['incorporation', 'vat_id', 'insurance', 'representative_identity', 'professional_licence']);

async function evidenceUploadUrl(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string) {
    const d = await readJson(req);
    const type = str(d.evidence_type, 40);
    const name = str(d.original_name, 200);
    const mime = str(d.mime_type, 80);
    const size = typeof d.size_bytes === 'number' ? Math.floor(d.size_bytes) : NaN;
    if (!type || !EVIDENCE_TYPES.has(type)) {
        json(res, 400, { errorCode: 'VALIDATION_ERROR', message: 'evidence_type must be one of incorporation, vat_id, insurance, representative_identity, professional_licence', correlationId }); return;
    }
    // Ein Beleg zur Steuer-ID ist freiwillig und ergaenzt die Angabe. Ohne die
    // Angabe (Land, Art, Nummer) waere er ein Dokument ohne Bezug — und die
    // Checkliste zaehlte ihn trotzdem als eingereichte Steuer-ID.
    if (type === 'vat_id') {
        const own = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[];
        if (!own[0]?.vat_id) { json(res, 409, { errorCode: 'TAX_ID_REQUIRED_FIRST', message: 'Enter the tax ID before adding a document for it', correlationId }); return; }
    }
    if (!name) { json(res, 400, { errorCode: 'VALIDATION_ERROR', message: 'original_name required', correlationId }); return; }
    if (!mime || !(EVIDENCE_ALLOWED_MIME as readonly string[]).includes(mime)) {
        json(res, 415, { errorCode: 'UNSUPPORTED_MEDIA_TYPE', message: 'Accepted: PDF, PNG, JPEG', allowed: EVIDENCE_ALLOWED_MIME, correlationId }); return;
    }
    if (!Number.isFinite(size) || size <= 0 || size > EVIDENCE_MAX_BYTES) {
        json(res, 413, { errorCode: 'FILE_TOO_LARGE', message: 'Files up to 20 MB', max_bytes: EVIDENCE_MAX_BYTES, correlationId }); return;
    }
    const row: Record<string, unknown> = {
        provider_key: providerKey, evidence_type: type, source: 'document', result: 'received', upload_confirmed: false,
        original_name: name, mime_type: mime, size_bytes: size,
        issuing_authority: str(d.issuing_authority, 200) ?? null, identifier: str(d.identifier, 120) ?? null,
        covered_entity: str(d.covered_entity, 200) ?? null,
        supports_service_codes: strList(d.supports_service_codes, 20) ?? [],
        supports_countries: (strList(d.supports_countries, 60) ?? []).filter(isCountry),
    };
    for (const k of ['issue_date', 'expires_at'] as const) {
        const v = str(d[k], 10); if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) row[k] = v;
    }
    if (row.issue_date && row.expires_at && String(row.issue_date) > String(row.expires_at)) {
        json(res, 400, { errorCode: 'VALIDATION_ERROR', message: 'expires_at must not be before issue_date', correlationId }); return;
    }
    const inserted = (await supabaseApi.insert('provider_evidence', row)) as any[];
    const id = inserted[0]?.id as string;
    const path = evidenceObjectPath(providerKey, id, name);
    await supabaseApi.update('provider_evidence', { id }, { file_ref: path });
    let upload;
    try {
        upload = await signedUploadUrl(EVIDENCE_BUCKET, path);
    } catch {
        await supabaseApi.remove('provider_evidence', { id });
        structuredLog('error', 'Evidence upload URL failed', { correlationId, errorCode: 'ERR_STORAGE', severity: 'error', route: 'evidence/upload-url' });
        json(res, 503, { errorCode: 'STORAGE_UNAVAILABLE', message: 'Upload is not available right now. Nothing was saved.', correlationId });
        return;
    }
    await supabaseApi.insert('event_log', { type: 'provider_evidence_upload_started', payload: { providerKey, evidenceId: id, evidenceType: type, by: caller.userId } });
    json(res, 201, {
        ok: true, evidence_id: id, file_ref: path,
        upload: { ...upload, headers: { 'Content-Type': mime, 'x-upsert': 'false' } },
        correlationId,
    });
}

/**
 * Was nach jedem eingereichten Nachweis geschieht — Datei wie Angabe:
 * offene Nachfragen erfuellen, das Konto zurueck in die Pruefung geben und
 * das Pruefteam benachrichtigen.
 */
async function settleSubmittedEvidence(p: { providerKey: string; evidence: any; requestId: string | null; caller: Caller; now: string; correlationId: string }): Promise<{ fulfilled: string[]; lifecycle: string | null }> {
    const { providerKey, evidence: e, requestId, caller, now, correlationId } = p;
    const evidenceId = e.id as string;
    // Welche offenen Nachfragen dieser Nachweis beantwortet (P01-Befund
    // 02.12.2026). Bis dahin erfuellte ein Upload ohne Laenderangabe ALLE
    // offenen Nachfragen desselben Typs auf einmal, und die Leistung zaehlte
    // gar nicht.
    //  - Kommt der Upload von einer Nachfrage (`request_id`), beantwortet er
    //    genau diese — die uebrigen bleiben offen.
    //  - Sonst (Upload aus der Checkliste im Dossier) beantwortet er die
    //    Nachfragen, deren Land er ausdruecklich traegt. Eine Nachfrage mit
    //    Land wird nie durch einen Nachweis ohne Laenderangabe erfuellt. Die
    //    Checkliste fuehrt Zulassungen je Bereich und Land, nicht je Leistung;
    //    die Leistung grenzt hier deshalb nicht ein.
    const open = (await supabaseApi.select('provider_evidence_requests', { provider_key: providerKey, status: 'open' }, { limit: 100 })) as any[];
    const lands: string[] = e.supports_countries ?? [];
    const matches = (r: any): boolean => {
        if (r.evidence_type !== e.evidence_type) return false;
        if (requestId) return r.id === requestId;
        if (r.country_code && !lands.includes(r.country_code)) return false;
        return true;
    };
    const fulfilled: string[] = [];
    for (const r of open) {
        if (!matches(r)) continue;
        await supabaseApi.update('provider_evidence_requests', { id: r.id }, { status: 'fulfilled', fulfilled_at: now, fulfilled_evidence_id: evidenceId });
        fulfilled.push(r.id);
        await reviewLog({ providerKey, subject: 'request', subjectId: r.id, action: 'fulfilled', from: 'open', to: 'fulfilled', actorId: caller.userId, actorKind: 'provider' });
    }
    await supabaseApi.insert('event_log', { type: 'provider_evidence_uploaded', payload: { providerKey, evidenceId, evidenceType: e.evidence_type, fulfilledRequests: fulfilled.length } });

    // Waren das die letzten offenen Nachfragen, geht das Konto zurueck in die
    // Pruefung — der Reviewer sieht es wieder in der Queue.
    const providers = (await supabaseApi.select('providers', { provider_key: providerKey }, { limit: 1 })) as any[];
    const p0 = providers[0];
    let lifecycle: string | null = p0?.lifecycle_status ?? null;
    if (p0?.lifecycle_status === 'more_info_required' && fulfilled.length && open.length === fulfilled.length) {
        await supabaseApi.update('providers', { provider_key: providerKey }, { lifecycle_status: 'under_verification', lifecycle_status_reason: 'Nachgeforderte Nachweise liegen vor', updated_at: now });
        await reviewLog({ providerKey, subject: 'lifecycle', action: 'requests_fulfilled', from: 'more_info_required', to: 'under_verification', actorId: caller.userId, actorKind: 'provider' });
        lifecycle = 'under_verification';
    }

    // Befund P01 (05.12.2026): das Pruefteam erfuhr von einem neuen oder
    // erneut eingereichten Nachweis nur, wenn jemand in die Queue sah.
    // "Erneut" heisst: zu dieser Nachweisart lag schon etwas vor.
    const earlier = (await supabaseApi.select('provider_evidence', { provider_key: providerKey, evidence_type: e.evidence_type }, { limit: 50 })) as any[];
    const resubmitted = earlier.some((x) => x.id !== evidenceId && (x.source !== 'document' || x.upload_confirmed));
    // Vor dem Einreichen des Antrags gibt es noch nichts zu pruefen: ein
    // Entwurf meldet sich nicht mit jeder einzelnen Datei.
    if (p0 && p0.lifecycle_status !== 'draft') {
        await sendAdminEvidenceMail({ providerKey, providerName: p0.name ?? null, evidenceType: e.evidence_type, resubmitted, correlationId });
    }
    return { fulfilled, lifecycle };
}

async function evidenceConfirm(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string, evidenceId: string) {
    const body = await readJson(req).catch(() => ({} as Record<string, unknown>));
    const requestId = isUuid(body?.request_id) ? body.request_id as string : null;
    if (!isUuid(evidenceId)) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Evidence not found', correlationId }); return; }
    const rows = (await supabaseApi.select('provider_evidence', { id: evidenceId, provider_key: providerKey }, { limit: 1 })) as any[];
    const e = rows[0];
    if (!e) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Evidence not found', correlationId }); return; }
    if (e.source !== 'document' || !e.file_ref) { json(res, 409, { errorCode: 'NOT_A_DOCUMENT', message: 'This evidence has no file', correlationId }); return; }
    if (e.upload_confirmed) { json(res, 200, { ok: true, already: true, evidence: evidenceView(e), correlationId }); return; }
    let info;
    try {
        info = await objectInfo(EVIDENCE_BUCKET, e.file_ref);
    } catch {
        json(res, 503, { errorCode: 'STORAGE_UNAVAILABLE', message: 'Could not check the upload right now. Please try again.', correlationId }); return;
    }
    if (!info) { json(res, 409, { errorCode: 'UPLOAD_NOT_FOUND', message: 'No file has arrived for this evidence yet', correlationId }); return; }
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { upload_confirmed: true, uploaded_at: now, updated_at: now };
    if (info.size !== null) patch.size_bytes = info.size;
    if (info.mimeType) patch.mime_type = info.mimeType;
    await supabaseApi.update('provider_evidence', { id: evidenceId }, patch);

    const { fulfilled, lifecycle } = await settleSubmittedEvidence({ providerKey, evidence: e, requestId, caller, now, correlationId });
    json(res, 200, { ok: true, evidence: evidenceView({ ...e, ...patch }), fulfilled_requests: fulfilled, lifecycle_status: lifecycle, correlationId });
}

const TAX_ID_TYPES = new Set(['vat', 'tax_number', 'other']);

/**
 * Die Steuer-ID als Angabe des Anbieters: Ausstellungsland, Art, Nummer.
 *
 * Beta-Befund P01 (05.12.2026), Regel des Pruefteams: die Pruefung bleibt
 * beim Menschen. VIES wird bei einer USt-IdNr. eines EU-Landes weiter gefragt,
 * aber die Auskunft ist ein Hinweis fuer den Pruefer — sie bestaetigt nichts
 * und lehnt nichts ab. Jede Angabe steht deshalb auf `received`, bis ein
 * Pruefer entscheidet. (Bis hierher bestaetigte eine gueltige VIES-Auskunft
 * die Kennung selbst, und eine Nummer mit falschem Aufbau war sofort abgelehnt.)
 */
async function evidenceRegistry(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string) {
    const d = await readJson(req);
    const type = str(d.evidence_type, 40) ?? 'vat_id';
    if (type !== 'vat_id') {
        json(res, 422, { errorCode: 'REGISTRY_UNSUPPORTED', message: 'Only the tax ID is entered here', correlationId }); return;
    }
    const raw = (str(d.vat_id, 40) ?? '').replace(/\s+/g, '').toUpperCase();
    if (raw.length < 4) { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'vat_id', message: 'vat_id required', correlationId }); return; }
    const idType = str(d.id_type, 20) ?? 'vat';
    if (!TAX_ID_TYPES.has(idType)) { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'id_type', message: 'id_type must be vat, tax_number or other', correlationId }); return; }
    const givenCountry = (str(d.issuing_country, 2) ?? '').toUpperCase();
    if (givenCountry && !isCountry(givenCountry)) { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'issuing_country', message: 'issuing_country must be ISO-2', correlationId }); return; }
    // Aeltere Aufrufe nennen kein Land: bei einer USt-IdNr. steht es vorn in der Nummer.
    if (!givenCountry && idType !== 'vat') { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'issuing_country', message: 'issuing_country required', correlationId }); return; }
    const requestId = isUuid(d.request_id) ? d.request_id as string : null;

    const now = new Date().toISOString();
    let identifier = raw;
    let issuingCountry = givenCountry;
    let vatStatus: 'valid' | 'invalid' | 'unsupported' | 'unavailable' = 'unsupported';
    let checkedBy: 'vies' | 'format' | 'none' = 'none';
    let registryName: string | null = null;
    let checkNote = 'No registry check: this kind of tax ID is not in VIES';
    if (idType === 'vat') {
        // Eine USt-IdNr. ohne Laenderkuerzel bekommt das des Ausstellungslands.
        const prefix = givenCountry === 'GR' ? 'EL' : givenCountry;
        const vat = await checkVatId(givenCountry && !/^[A-Z]{2}/.test(raw) ? prefix + raw : raw);
        identifier = vat.vatId; vatStatus = vat.status; checkedBy = vat.checkedBy; registryName = vat.name ?? null;
        if (!issuingCountry) issuingCountry = vat.countryCode === 'EL' ? 'GR' : vat.countryCode;
        checkNote = vat.checkedBy === 'format' ? 'Format check: not the pattern of a VAT ID; VIES was not queried'
            : vat.checkedBy === 'vies' ? `VIES ${vat.status} (a hint for the review, not a decision)`
            : vat.status === 'unsupported' ? 'No registry check: country is outside VIES' : 'No registry check: VIES did not answer';
    }
    if (!isCountry(issuingCountry)) { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'issuing_country', message: 'issuing_country required', correlationId }); return; }

    const inserted = (await supabaseApi.insert('provider_evidence', {
        provider_key: providerKey, evidence_type: 'vat_id', source: 'registry_check', result: 'received',
        // Befund P01 (28.11.2026): die Aufzeichnung nennt, wer wirklich geantwortet hat.
        identifier, issuing_country: issuingCountry, identifier_type: idType,
        issuing_authority: checkedBy === 'vies' ? 'VIES' : null, covered_entity: registryName,
        registry_reference: checkedBy === 'vies' ? `vies:${identifier.slice(0, 2)}:${now}` : null,
        reviewed_at: null, reviewer_notes: checkNote,
        upload_confirmed: true,
    })) as any[];
    await supabaseApi.update('providers', { provider_key: providerKey }, {
        vat_id: identifier, vat_id_status: vatStatus, vat_id_checked_at: now, updated_at: now,
        ...(idType === 'vat' && (vatStatus === 'valid' || vatStatus === 'unsupported') ? { billing_country: identifier.slice(0, 2) } : {}),
    });
    await reviewLog({ providerKey, subject: 'evidence', subjectId: inserted[0]?.id, action: 'registry_check', to: 'received', reason: checkNote, actorId: caller.userId, actorKind: 'provider' });
    await supabaseApi.insert('event_log', { type: 'provider_tax_id_submitted', payload: { providerKey, evidenceId: inserted[0]?.id, idType, issuingCountry } });
    const { fulfilled, lifecycle } = await settleSubmittedEvidence({ providerKey, evidence: inserted[0], requestId, caller, now, correlationId });
    json(res, 201, {
        ok: true, evidence: evidenceView(inserted[0]),
        vat: { status: vatStatus, checked_by: checkedBy, vat_id: identifier, country_code: issuingCountry, id_type: idType, name: registryName, checked_at: now },
        fulfilled_requests: fulfilled, lifecycle_status: lifecycle, correlationId,
    });
}

// ─── Annahmen (4A) ───────────────────────────────────────────────────────────

const AGREEMENT_TYPES = new Set(['provider_agreement', 'privacy_notice', 'billing_authorization', 'commercial_terms']);

async function acceptAgreement(req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, providerKey: string, ip: string) {
    const d = await readJson(req);
    const type = str(d.agreement_type, 40);
    const version = str(d.version, 40);
    if (!type || !AGREEMENT_TYPES.has(type)) { json(res, 400, { errorCode: 'VALIDATION_ERROR', message: 'agreement_type invalid', correlationId }); return; }
    if (!version) { json(res, 400, { errorCode: 'VALIDATION_ERROR', message: 'version required', correlationId }); return; }
    const name = str(d.accepted_by_name, 160);
    if (!name) { json(res, 400, { errorCode: 'VALIDATION_ERROR', field: 'accepted_by_name', message: 'accepted_by_name required', correlationId }); return; }
    const language = (str(d.language, 2) || 'en').toLowerCase();
    const now = new Date().toISOString();
    // Eine neue Fassung loest die alte ab, loescht sie aber nicht: der Stand zum
    // Buchungszeitpunkt bleibt belegbar (Spec A §23).
    const prior = (await supabaseApi.select('provider_agreement_acceptance', { provider_key: providerKey, agreement_type: type }, { limit: 50 })) as any[];
    for (const p of prior) {
        if (!p.superseded_at) await supabaseApi.update('provider_agreement_acceptance', { id: p.id }, { superseded_at: now });
    }
    const auditRef = `${correlationId}:${createHash('sha256').update(ip || '').digest('hex').slice(0, 16)}`;
    const inserted = (await supabaseApi.insert('provider_agreement_acceptance', {
        provider_key: providerKey, agreement_type: type, version, language, accepted_at: now,
        accepted_by_name: name, accepted_by_title: str(d.accepted_by_title, 120) ?? null,
        accepted_by_user_id: caller.userId, audit_ref: auditRef,
    })) as any[];
    await supabaseApi.insert('event_log', { type: 'provider_agreement_accepted', payload: { providerKey, agreementType: type, version, by: caller.userId } });
    // Die Zustimmung zur Abrechnung ist eine der Bedingungen der
    // Zahlungsbereitschaft. Ohne diesen Anstoss bliebe `billing_ready` stehen,
    // bis der Auffang-Lauf des Watchers den Anbieter wieder aufnimmt. Die
    // Annahme steht an dieser Stelle schon; scheitert der Abgleich, holt ihn
    // der Auffang-Lauf nach.
    if (type === 'billing_authorization') await syncBillingReadiness(providerKey).catch(() => null);
    json(res, 201, { ok: true, agreement: { agreement_type: type, version, language, accepted_at: now, accepted_by_name: name, id: inserted[0]?.id }, correlationId });
}

// ─── Einreichen (4A) ─────────────────────────────────────────────────────────

async function submit(res: ServerResponse, correlationId: string, caller: Caller, providerKey: string) {
    const d = await loadDossier(providerKey);
    if (!d) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }); return; }
    const status = d.provider.lifecycle_status ?? 'draft';
    if (!EDITABLE_LIFECYCLE.has(status)) {
        json(res, 409, { errorCode: 'NOT_SUBMITTABLE', message: `An application in status ${status} cannot be submitted`, lifecycle_status: status, correlationId }); return;
    }
    const v = submitValidation({
        provider: d.provider, confidential: d.confidential, services: d.services, coverage: d.coverage,
        checklist: d.checklist, agreements: d.agreements.map((a) => a.agreement_type),
    });
    if (!v.ok) {
        json(res, 422, { errorCode: 'INCOMPLETE', message: 'A few things are still missing before we can review your application', missing: v.missing, chapters: chapters(d), correlationId }); return;
    }
    const now = new Date().toISOString();
    await supabaseApi.update('providers', { provider_key: providerKey }, {
        lifecycle_status: 'submitted', lifecycle_status_reason: status === 'more_info_required' ? 'Erneut eingereicht' : 'Antrag eingereicht', updated_at: now,
    });
    await reviewLog({ providerKey, subject: 'lifecycle', action: 'submitted', from: status, to: 'submitted', actorId: caller.userId, actorKind: 'provider' });
    await supabaseApi.insert('event_log', { type: 'provider_application_submitted', payload: { providerKey, services: d.services.length, countries: d.coverage.length, by: caller.userId } });
    // Empfangsbestaetigung (Befund P01). Die Einreichung steht schon; scheitert
    // die Mail, sagt die Antwort das, statt eine Bestaetigung zu behaupten.
    const receipt = await receiptFor(providerKey, d.provider).catch(() => null);
    const confirmationSent = await sendSubmissionReceipt({
        send: resendSender(process.env.RESEND_API_KEY),
        mailFrom: process.env.MAIL_FROM || 'CompliHub360 <onboarding@resend.dev>',
        inbox: process.env.CONTACT_INBOX?.trim() || null,
    }, receipt);
    await supabaseApi.insert('event_log', { type: confirmationSent ? 'provider_submission_receipt_sent' : 'provider_submission_receipt_failed', payload: { providerKey, hadAddress: !!receipt } }).catch(() => {});
    json(res, 200, { ok: true, lifecycle_status: 'submitted', submitted_at: now, confirmation_sent: confirmationSent, confirmation_to: confirmationSent ? receipt?.to ?? null : null, correlationId });
}

/** An wen die Bestaetigung geht: die Kontaktadresse des Anbieters, sonst die
 *  Adresse der Bewerbung. Vorname und Sprache kommen aus der Bewerbung. */
async function receiptFor(providerKey: string, provider: any): Promise<ReceiptInput | null> {
    const apps = (await supabaseApi.select('provider_applications', { provider_key: providerKey }, { limit: 1 }).catch(() => [])) as any[];
    const app = apps[0] ?? null;
    const to = (typeof provider.contact_email === 'string' && provider.contact_email.trim()) || (typeof app?.email === 'string' ? app.email : '');
    if (!to) return null;
    return { to, firm: provider.name ?? app?.firm ?? '', firstName: app?.first_name ?? null, locale: app?.locale ?? null };
}

// ─── Verification Center (5B) ────────────────────────────────────────────────

/**
 * Die Matrix Leistung × Land. `regulated` und `licence` je Zelle kommen aus
 * verificationRules (isRegulatedArea, licenceForCell) — Anbieter und Reviewer
 * sehen dieselbe Antwort auf "ist diese Zelle freigebbar".
 */
export function coverageMatrix(services: any[], coverage: any[], evidence: any[]) {
    const now = new Date();
    return services.filter((s) => s.status !== 'retired').map((s) => ({
        service_id: s.id, service_code: s.service_code, service_name: s.service_name, status: s.status,
        regulated: isRegulatedArea(s.service_code),
        cells: coverage.filter((c) => c.service_id === s.id).map((c) => {
            const lic = licenceForCell({ serviceCode: s.service_code, countryCode: c.country_code, evidence, now });
            return {
                coverage_id: c.id, country_code: c.country_code, jurisdiction_code: c.jurisdiction_code ?? null,
                status: c.status, limitations: c.limitations ?? null, approved_at: c.approved_at ?? null, expires_at: c.expires_at ?? null,
                // `evidence_ids`: die Dokumente, die diesen Stand tragen — die Zelle
                // fuehrt im Admin-Dossier direkt zu ihnen.
                licence: { required: lic.required, state: lic.state, expires_at: lic.expiresAt ?? null, evidence_ids: lic.evidenceIds ?? (lic.evidenceId ? [lic.evidenceId] : []) },
            };
        }),
    }));
}

async function verification(res: ServerResponse, correlationId: string, providerKey: string) {
    const d = await loadDossier(providerKey);
    if (!d) { json(res, 404, { errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId }); return; }
    const log = (await supabaseApi.select('provider_review_log', { provider_key: providerKey }, { order: 'created_at.desc', limit: 50 })) as any[];
    json(res, 200, {
        ok: true,
        lifecycle: {
            status: d.provider.lifecycle_status ?? 'draft', since: d.provider.lifecycle_status_since ?? null,
            reason: d.provider.lifecycle_status_reason ?? null,
            reverification_due_at: d.provider.reverification_due_at ?? null, grace_until: d.provider.reverification_grace_until ?? null,
        },
        matrix: coverageMatrix(d.services, d.coverage, d.evidence),
        checklist: d.checklist,
        open_requests: d.requests,
        answered_requests: d.answeredRequests,
        // Das Protokoll ohne Reviewer-IDs: der Anbieter sieht, WAS entschieden
        // wurde und warum, nicht wer.
        history: log.map((l) => ({ id: l.id, subject: l.subject, subject_id: l.subject_id, action: l.action, from: l.from_value, to: l.to_value, reason: l.reason, actor_kind: l.actor_kind, created_at: l.created_at })),
        correlationId,
    });
}

// ─── Router ──────────────────────────────────────────────────────────────────

const ROUTE = /^\/api\/v1\/provider\/([a-z0-9-]+)\/(application|services|evidence|agreements|submit|verification|changes|material-event)(?:\/([^/?]+))?(?:\/([^/?]+))?(?:\?.*)?$/;

/**
 * Nimmt eine Anbieter-Route an oder gibt false zurueck, damit index.ts weiter
 * durch seine Kette laeuft. Der Ownership-Guard ist bereits gelaufen.
 */
export async function handleProviderApplication(
    req: IncomingMessage, res: ServerResponse, correlationId: string, caller: Caller, ip: string,
): Promise<boolean> {
    const m = ROUTE.exec(req.url || '');
    if (!m) return false;
    const [, providerKey, section, a, b] = m;
    res.setHeader('x-correlation-id', correlationId);
    const method = req.method || 'GET';
    try {
        if (section === 'application' && !a) {
            if (method === 'GET') {
                const d = await loadDossier(providerKey);
                if (!d) json(res, 404, { errorCode: 'NOT_FOUND', message: 'Provider not found', correlationId });
                else json(res, 200, dossierResponse(d, correlationId));
                return true;
            }
            if (method === 'PATCH') { await patchApplication(req, res, correlationId, caller, providerKey); return true; }
        }
        if (section === 'services') {
            if (!a && method === 'POST') { await createService(req, res, correlationId, caller, providerKey); return true; }
            if (a && !b && method === 'PATCH') { await patchService(req, res, correlationId, caller, providerKey, a); return true; }
            if (a && !b && method === 'DELETE') { await retireService(res, correlationId, caller, providerKey, a); return true; }
            if (a && b === 'coverage' && method === 'PUT') { await putCoverage(req, res, correlationId, caller, providerKey, a); return true; }
        }
        if (section === 'evidence') {
            if (a === 'upload-url' && !b && method === 'POST') { await evidenceUploadUrl(req, res, correlationId, caller, providerKey); return true; }
            if (a === 'registry' && !b && method === 'POST') { await evidenceRegistry(req, res, correlationId, caller, providerKey); return true; }
            if (a && b === 'confirm' && method === 'POST') { await evidenceConfirm(req, res, correlationId, caller, providerKey, a); return true; }
        }
        if (section === 'agreements' && !a && method === 'POST') { await acceptAgreement(req, res, correlationId, caller, providerKey, ip); return true; }
        if (section === 'submit' && !a && method === 'POST') { await submit(res, correlationId, caller, providerKey); return true; }
        if (section === 'verification' && !a && method === 'GET') { await verification(res, correlationId, providerKey); return true; }
        if (section === 'changes' && !a && method === 'GET') { await listChanges(res, correlationId, providerKey); return true; }
        if (section === 'changes' && a && !b && method === 'DELETE') { await withdrawChange(res, correlationId, caller, providerKey, a); return true; }
        if (section === 'material-event' && !a && method === 'POST') { await materialEvent(req, res, correlationId, caller, providerKey); return true; }
        json(res, 405, { errorCode: 'METHOD_NOT_ALLOWED', message: 'Not supported on this route', correlationId });
        return true;
    } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'invalid json' || msg === 'payload too large') {
            json(res, 400, { errorCode: 'VALIDATION_ERROR', message: msg === 'invalid json' ? 'Body must be JSON' : 'Body too large', correlationId });
            return true;
        }
        structuredLog('error', 'Provider application route failed', { correlationId, errorCode: 'ERR_APPLICATION', severity: 'error', route: req.url });
        json(res, 500, { errorCode: 'INTERNAL', message: 'Request failed', correlationId });
        return true;
    }
}

export { SUBMIT_AGREEMENTS };
