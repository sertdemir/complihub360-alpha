import { describe, it, expect } from 'vitest';
import { pendingEvidence } from '../evidenceInbox.js';

// Befund P01 (Nachtrag 17.12.2026): welche eingereichten Nachweise das
// Pruefteam in Queue und Eingang sieht.

const P = (lifecycle_status: string, since = '2026-12-01T10:00:00Z') => ({ provider_key: 'p', lifecycle_status, lifecycle_status_since: since });
const doc = (id: string, over: Record<string, unknown> = {}) => ({
    id, provider_key: 'p', evidence_type: 'tax_id', source: 'document', result: 'received', upload_confirmed: true, uploaded_at: '2026-11-30T09:00:00Z', received_at: '2026-11-30T09:00:00Z', ...over,
});
const run = (lifecycle: string, evidence: ReturnType<typeof doc>[], fulfilled: string[] = []) =>
    pendingEvidence({ providers: [P(lifecycle)], evidence, fulfilledEvidenceIds: fulfilled });

describe('Eingereichte Nachweise ohne Entscheidung', () => {
    it('Dokumente einer frisch eingereichten Bewerbung stehen nicht einzeln da', () => {
        expect(run('submitted', [doc('a'), doc('b', { evidence_type: 'insurance' })])).toEqual([]);
    });

    it('erneut eingereicht: zu dieser Nachweisart lag schon etwas vor', () => {
        const rows = run('under_verification', [doc('alt', { result: 'rejected' }), doc('neu', { uploaded_at: '2026-12-05T09:00:00Z', received_at: '2026-12-05T09:00:00Z' })]);
        expect(rows).toEqual([{ id: 'neu', provider_key: 'p', evidence_type: 'tax_id', since: '2026-12-05T09:00:00Z', reason: 'resubmitted' }]);
    });

    it('von zwei offenen Dokumenten derselben Art gilt nur das spaetere als erneut eingereicht', () => {
        const rows = run('under_verification', [doc('erst'), doc('zweit', { uploaded_at: '2026-12-05T09:00:00Z', received_at: '2026-12-05T09:00:00Z' })]);
        expect(rows.map((r) => [r.id, r.reason])).toEqual([['zweit', 'resubmitted']]);
    });

    it('ein nie bestaetigter frueherer Upload macht den neuen nicht zu "erneut"', () => {
        expect(run('submitted', [doc('alt', { upload_confirmed: false }), doc('neu')])).toEqual([]);
    });

    it('beantwortet eine Nachfrage: auch wenn der Status erst danach gewechselt hat', () => {
        const rows = run('under_verification', [doc('a')], ['a']);
        expect(rows.map((r) => [r.id, r.reason])).toEqual([['a', 'answers_request']]);
    });

    it('neu nach dem jetzigen Status, z. B. bei einem aktiven Konto', () => {
        const rows = run('active', [doc('a', { uploaded_at: '2026-12-10T09:00:00Z' })]);
        expect(rows.map((r) => [r.id, r.reason])).toEqual([['a', 'new']]);
    });

    it('nach der Entscheidung faellt die Zeile weg; unbestaetigte Uploads zaehlen nicht', () => {
        const late = { uploaded_at: '2026-12-10T09:00:00Z' };
        expect(run('active', [doc('a', { ...late, result: 'reviewed' }), doc('b', { ...late, upload_confirmed: false })])).toEqual([]);
    });

    it('Befund 18.12.: nachgereichte Steuernummer (Registerabfrage) eines aktiven Kontos erscheint als erneut eingereicht', () => {
        const reg = { evidence_type: 'vat_id', source: 'registry_check', uploaded_at: null };
        const rows = run('active', [
            doc('alt', { ...reg, result: 'reviewed', received_at: '2026-12-06T00:39:42Z' }),
            doc('neu', { ...reg, received_at: '2026-12-07T21:17:02Z' }),
        ]);
        expect(rows.map((r) => [r.id, r.reason])).toEqual([['neu', 'resubmitted']]);
    });

    it('Entwuerfe und beendete Konten melden sich nicht', () => {
        const ev = [doc('alt', { result: 'rejected' }), doc('neu', { uploaded_at: '2026-12-10T09:00:00Z', received_at: '2026-12-10T09:00:00Z' })];
        expect(run('draft', ev)).toEqual([]);
        expect(run('terminated', ev)).toEqual([]);
    });
});
