import { describe, it, expect, vi } from 'vitest';
vi.mock('../supabase.js', () => ({ supabaseApi: {} }));
import { cancellationMailText } from '../mailer.js';

// Fachpruefung 64007f4b (24.12.2026): Die Absage behauptete bei einer
// kostenlosen Testbuchung eine Belastung. Sie folgt jetzt dem Gebuehrenstatus.
describe('Absage an den Anbieter: Gebuehrenhinweis', () => {
    const slotIso = '2026-12-25T13:30:00.000Z';
    it('behauptet bei Testbuchung, ohne Gebuehr und bei unbekanntem Status keine Belastung', () => {
        for (const fee of ['test', 'none', 'unknown', undefined] as const) {
            for (const locale of ['en', 'de', 'es', 'tr']) {
                const t = cancellationMailText({ slotIso, locale, fee }).text;
                expect(t).not.toMatch(/was charged at booking|fiel bei der Buchung an|se cobró en el momento|rezervasyon sırasında tahsil edildi/);
            }
        }
        expect(cancellationMailText({ slotIso, locale: 'en', fee: 'test' }).text).toContain('No lead fee was charged');
        expect(cancellationMailText({ slotIso, locale: 'de', fee: 'none' }).text).toContain('keine Lead-Gebühr');
    });
    it('nennt die Belastung nur, wenn sie erfolgt ist', () => {
        expect(cancellationMailText({ slotIso, locale: 'en', fee: 'charged' }).text).toContain('was charged at booking');
    });
});
