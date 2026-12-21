// ─── Eingereichte Nachweise, die auf eine Entscheidung warten ────────────────
// Befund P01 (Nachtrag 17.12.2026): Von einem neuen oder erneut eingereichten
// Nachweis erfuhr das Pruefteam nur per Mail an das Pruefpostfach. In der
// Pruef-Queue und im Eingang von "Heute" stand nichts. Diese Liste ist die
// gemeinsame Quelle fuer beide Stellen.
//
// Eine Zeile gibt es fuer ein hochgeladenes, bestaetigtes Dokument oder eine
// eingereichte Steuernummer (Registerabfrage), ueber die noch nicht entschieden ist (`result: 'received'`), wenn eines davon gilt:
//   - erneut eingereicht: zu dieser Nachweisart lag schon etwas vor
//     (dieselbe Regel wie bei der Mail, providerApplication.ts),
//   - es beantwortet eine Nachfrage des Pruefteams,
//   - es kam, nachdem das Konto seinen jetzigen Status erreicht hat.
// Die Dokumente einer frisch eingereichten Bewerbung erfuellen keines davon:
// fuer sie steht die Bewerbung selbst in der Queue. Entwuerfe und beendete
// Konten melden sich nicht. Mit der Entscheidung des Reviewers faellt die
// Zeile weg.

export type PendingEvidenceReason = 'resubmitted' | 'answers_request' | 'new';

export interface PendingEvidence {
    id: string;
    provider_key: string;
    evidence_type: string;
    since: string | null;
    reason: PendingEvidenceReason;
}

interface ProviderIn { provider_key: string; lifecycle_status: string; lifecycle_status_since?: string | null }
interface EvidenceIn {
    id: string; provider_key: string; evidence_type: string; source?: string | null; result?: string | null;
    upload_confirmed?: boolean | null; uploaded_at?: string | null; received_at?: string | null;
}

const SILENT = new Set(['draft', 'terminated']);
/** Zaehlt als "liegt vor": alles ausser einem Upload, der nie bestaetigt wurde. */
const present = (e: EvidenceIn): boolean => e.source !== 'document' || !!e.upload_confirmed;

export function pendingEvidence(input: { providers: ProviderIn[]; evidence: EvidenceIn[]; fulfilledEvidenceIds: Iterable<string> }): PendingEvidence[] {
    const providerOf = new Map(input.providers.map((p) => [p.provider_key, p]));
    const answers = new Set(input.fulfilledEvidenceIds);
    const out: PendingEvidence[] = [];
    for (const e of input.evidence) {
        // Auch die nachgereichte Steuernummer (Quelle registry_check) wartet auf
        // eine Entscheidung (Befund der Fachpruefung, 18.12.2026: Alder Quay,
        // "Waiting for review" beim Anbieter, aber 0 unter "Evidence").
        if (!present(e) || e.result !== 'received') continue;
        const p = providerOf.get(e.provider_key);
        if (!p || SILENT.has(p.lifecycle_status)) continue;
        const since = e.uploaded_at ?? e.received_at ?? null;
        // "Schon etwas vor" heisst frueher (oder gleichzeitig) eingegangen: sonst
        // gaelte auch das erste von zwei offenen Dokumenten als erneut eingereicht.
        const at = (x: EvidenceIn): string => String(x.received_at ?? x.uploaded_at ?? '');
        const resubmitted = input.evidence.some((x) => x.id !== e.id && x.provider_key === e.provider_key && x.evidence_type === e.evidence_type && present(x) && at(x) <= at(e));
        const afterStatus = !!since && !!p.lifecycle_status_since && Date.parse(since) > Date.parse(p.lifecycle_status_since);
        const reason: PendingEvidenceReason | null = resubmitted ? 'resubmitted' : answers.has(e.id) ? 'answers_request' : afterStatus ? 'new' : null;
        if (reason) out.push({ id: e.id, provider_key: e.provider_key, evidence_type: e.evidence_type, since, reason });
    }
    return out.sort((a, b) => String(a.since ?? '').localeCompare(String(b.since ?? '')));
}
