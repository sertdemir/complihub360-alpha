import { describe, it, expect, vi } from 'vitest';
vi.mock('../supabase.js', () => ({ supabaseApi: {} }));
import { bookingProviderMailText } from '../mailer.js';

// Fachpruefung 23.12.2026: Die Anbieter-Mail behauptete bei jeder Buchung eine
// Abbuchung samt Stripe-Beleg, auch bei Testbuchungen ohne Belastung.
describe('Buchungsmail an den Anbieter: Gebuehrenhinweis', () => {
    const slotIso = '2026-12-24T13:00:00.000Z';
    it.each(['en', 'de', 'es', 'tr'])('Testbuchung (%s) nennt keine Abbuchung und keinen Stripe-Beleg als erfolgt', (locale) => {
        const { text } = bookingProviderMailText({ slotIso, locale, fee: 'test' });
        expect(text).not.toMatch(/charged to your card|Karte belastet|cargado a su tarjeta|kartınızdan tahsil/);
        expect(text).toMatch(/fictitious|fiktiv|ficticio|kurgusal/i);
    });
    it('erfolgte Belastung bestaetigt die Abbuchung', () => {
        expect(bookingProviderMailText({ slotIso, locale: 'en', fee: 'charged' }).text).toContain('charged to your card');
    });
    it('ohne Gebuehr kein Kartenhinweis, Rabatt bleibt', () => {
        const { text } = bookingProviderMailText({ slotIso, locale: 'en', fee: 'none' });
        expect(text).not.toContain('charged to your card');
        expect(text).toContain('10 %');
    });
    it('ohne Angabe gilt: keine Abbuchung behaupten', () => {
        expect(bookingProviderMailText({ slotIso, locale: 'de' }).text).toContain('keine Lead-Gebühr');
    });
});
