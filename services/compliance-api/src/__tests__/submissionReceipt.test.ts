import { describe, it, expect, vi } from 'vitest';
import { renderSubmissionReceipt, sendSubmissionReceipt } from '../submissionReceipt.js';
import type { OutgoingMail } from '../contact.js';

// ─── Empfangsbestaetigung nach dem Einreichen (Befund P01, 28.11.2026) ───────
// Die Mail sagt, was jetzt passiert, und nennt keine Frist, solange keine
// festgelegt ist. Die Einreichung haengt nie am Versand.

const R = { to: 'elise@firm.example', firm: 'Alder Quay VAT Services LLC', firstName: 'Elise', locale: 'en' };

describe('renderSubmissionReceipt', () => {
    it('spricht mit dem Vornamen an, nennt die Firma und was jetzt passiert', () => {
        const m = renderSubmissionReceipt(R, 'hallo@complihub360.test');
        expect(m.to).toBe('elise@firm.example');
        expect(m.text.startsWith('Hi Elise,\nwe’ve received the company details and documents for Alder Quay VAT Services LLC.')).toBe(true);
        expect(m.text).toContain('A person reviews your dossier.');
        expect(m.text).toContain('Verification Center');
        expect(m.replyTo).toBe('hallo@complihub360.test');
    });

    it('nennt keine Frist und sagt nicht verifiziert', () => {
        for (const locale of ['en', 'de', 'es', 'tr']) {
            const text = renderSubmissionReceipt({ ...R, locale }, null).text;
            expect(text).not.toMatch(/\d+\s*(business|working|work)?\s*(days|Werktage|Tage|días|gün)/i);
            expect(text).not.toMatch(/\bverified\b|\bverifiziert\b|approved|freigegeben/i);
        }
    });

    it('bleibt ohne Vornamen neutral und faellt bei unbekannter Sprache auf Englisch', () => {
        expect(renderSubmissionReceipt({ ...R, firstName: null, locale: 'de' }, null).text.startsWith('Guten Tag,')).toBe(true);
        expect(renderSubmissionReceipt({ ...R, locale: 'fr' }, null).subject).toContain('We’ve received');
        expect(renderSubmissionReceipt({ ...R, locale: null }, null).text.startsWith('Hi Elise,')).toBe(true);
    });
});

describe('sendSubmissionReceipt', () => {
    const base = { mailFrom: 'CompliHub360 <noreply@complihub360.test>', inbox: null };

    it('meldet true nur, wenn die Mail hinausging', async () => {
        const sent: OutgoingMail[] = [];
        expect(await sendSubmissionReceipt({ ...base, send: vi.fn(async (m: OutgoingMail) => { sent.push(m); return { ok: true, status: 200 }; }) }, R)).toBe(true);
        expect(sent).toHaveLength(1);
        expect(await sendSubmissionReceipt({ ...base, send: vi.fn(async () => ({ ok: false, status: 500 })) }, R)).toBe(false);
        expect(await sendSubmissionReceipt({ ...base, send: vi.fn(async () => { throw new Error('down'); }) }, R)).toBe(false);
    });

    it('behauptet nichts ohne Versand oder ohne Adresse', async () => {
        expect(await sendSubmissionReceipt({ ...base, send: null }, R)).toBe(false);
        expect(await sendSubmissionReceipt({ ...base, send: vi.fn(async () => ({ ok: true, status: 200 })) }, null)).toBe(false);
    });
});
