import { describe, it, expect, vi } from 'vitest';
vi.mock('../supabase.js', () => ({ supabaseApi: {} }));
import { bookingUserMailText, mailTimeZone } from '../mailer.js';

// Fachpruefung 23.12.2026: Die Bestaetigungsseite versprach eine Mail an den
// Nutzer, die es nicht gab. Diese Tests halten den Text der neuen Mail fest.
describe('Terminbestaetigung an den Nutzer', () => {
    const slot = '2026-12-24T13:00:00.000Z';

    it('nennt Anbieter, Zeit in der Zone des Browsers und den Weg zu den Terminen', () => {
        const m = bookingUserMailText({ kind: 'confirmed', providerName: 'Beispiel GmbH', slotIso: slot, locale: 'en', timeZone: 'America/Los_Angeles' });
        expect(m.subject).toBe('Your consultation is booked');
        expect(m.text).toContain('With: Beispiel GmbH');
        expect(m.text).toMatch(/5:00|05:00/);
        expect(m.text).toContain('PST');
        expect(m.text).toContain('/en/dashboard/termine');
        expect(m.text).not.toContain('fictitious');
    });

    it('schreibt in der Kontosprache und sagt bei Testprofilen, dass niemand kommt', () => {
        const m = bookingUserMailText({ kind: 'confirmed', providerName: 'TEST · LEG-B', slotIso: slot, locale: 'de', timeZone: 'Europe/Berlin', isTest: true });
        expect(m.subject).toBe('Ihr Beratungstermin ist gebucht');
        expect(m.text).toContain('14:00');
        expect(m.text).toContain('Testbuchung bei einem fiktiven Anbieter');
    });

    it('zeigt beim Verschieben die alte und die neue Zeit', () => {
        const m = bookingUserMailText({ kind: 'rescheduled', providerName: null, slotIso: '2026-12-24T13:30:00.000Z', fromIso: slot, locale: 'es', timeZone: 'UTC' });
        expect(m.subject).toBe('Su consulta tiene una nueva hora');
        expect(m.text).toContain('Antes:');
        expect(m.text).toContain('Ahora:');
    });

    it('sagt bei der Absage, dass nichts berechnet wird', () => {
        const m = bookingUserMailText({ kind: 'cancelled', providerName: 'X', slotIso: slot, locale: 'tr' });
        expect(m.subject).toBe('Danışmanlık görüşmeniz iptal edildi');
        expect(m.text).toContain('hiçbir ücret alınmaz');
        expect(m.text).toContain('/tr/dashboard/sessions');
    });

    it('faellt bei unbekannter Zone auf UTC zurueck', () => {
        expect(mailTimeZone('Mars/Olympus')).toBe('UTC');
        expect(mailTimeZone(undefined)).toBe('UTC');
        expect(mailTimeZone('Europe/Istanbul')).toBe('Europe/Istanbul');
    });
});
