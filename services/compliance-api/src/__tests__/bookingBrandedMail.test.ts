import { describe, it, expect, vi } from 'vitest';
vi.mock('../supabase.js', () => ({ supabaseApi: {} }));
import { bookingProviderMailHtml, bookingUserMailHtml, bookingProviderMailText, bookingUserMailText } from '../mailer.js';
import { BOOKING_BRANDED, cleanName } from '../mailBranded.js';
import { MAIL_LOGO_LIGHT_CID } from '../mailLogo.js';

// Fachpruefung 23.12.2026: gebrandete Buchungsmails, Canvas-Wahl C (Aktamir 24.12.).
// Demets Texte sind wortgleich zu uebernehmen; diese Tests halten Struktur,
// Sprache, Datenschutz und Gebuehrenhinweis fest.
const slot = '2027-01-07T13:00:00.000Z';
const locs = ['en', 'de', 'es', 'tr'] as const;

describe('Gebrandete Bestaetigung an den Nutzer', () => {
    it.each(locs)('%s: Titel, Anrede mit Firma, Anbieter, Knopf in gleicher Struktur', (loc) => {
        const html = bookingUserMailHtml({ providerName: 'Beispiel GmbH', slotIso: slot, locale: loc, timeZone: 'Europe/Berlin', companyName: 'Acme Ltd' });
        const b = BOOKING_BRANDED[loc].user;
        expect(html).toContain(b.subject);
        expect(html).toContain(b.greet('Acme Ltd'));
        expect(html).toContain('Beispiel GmbH');
        expect(html).toContain(`>${b.cta}</a>`);
        expect(html).toContain(`/${loc}/dashboard/termine`);
        expect(html).toContain(`cid:${MAIL_LOGO_LIGHT_CID}`);
        expect(html).toContain(`lang="${loc}"`);
        expect(html).toMatch(/14:00|2:00/);
    });

    it('nutzt ohne Firmennamen eine neutrale Anrede', () => {
        const html = bookingUserMailHtml({ providerName: 'X', slotIso: slot, locale: 'de' });
        expect(html).toContain('Guten Tag,');
        expect(html).not.toContain('Liebes Team von');
    });

    it('sagt bei Testprofilen, dass niemand kommt', () => {
        expect(bookingUserMailHtml({ providerName: 'TEST · LEG-B', slotIso: slot, locale: 'en', isTest: true })).toContain('fictitious provider');
        expect(bookingUserMailHtml({ providerName: 'X', slotIso: slot, locale: 'en' })).not.toContain('fictitious');
    });

    it('maskiert HTML in Namen', () => {
        const html = bookingUserMailHtml({ providerName: '<b>Evil</b>', slotIso: slot, locale: 'en', companyName: 'A & B' });
        expect(html).not.toContain('<b>Evil</b>');
        expect(html).toContain('&lt;b&gt;Evil&lt;/b&gt;');
        expect(html).toContain('Dear A &amp; B,');
    });

    it('Betreff von Text und HTML stimmen ueberein (TR nach Demets Fassung)', () => {
        expect(bookingUserMailText({ kind: 'confirmed', providerName: 'X', slotIso: slot, locale: 'tr' }).subject).toBe(BOOKING_BRANDED.tr.user.subject);
    });
});

describe('Gebrandete Buchungsmail an den Anbieter', () => {
    it.each(locs)('%s: Demets Betreff, Anrede mit Anbietername, Weg ins Anbieter-Dashboard', (loc) => {
        const html = bookingProviderMailHtml({ slotIso: slot, locale: loc, fee: 'charged', providerName: 'Kanzlei Muster' });
        const b = BOOKING_BRANDED[loc].provider;
        expect(html).toContain(b.subject);
        expect(html).toContain(b.greet('Kanzlei Muster'));
        expect(html).toContain(`/${loc}/provider-dashboard/termine`);
        expect(bookingProviderMailText({ slotIso: slot, locale: loc }).subject).toBe(b.subject);
    });

    it('nennt keine Nutzeridentitaet und keine Zeile fuer den Mandanten', () => {
        const html = bookingProviderMailHtml({ slotIso: slot, locale: 'en', fee: 'none', providerName: 'P' });
        expect(html).not.toMatch(/Client|mailto:|>With</);
    });

    it('waehlt den Gebuehrenhinweis nach Lage', () => {
        expect(bookingProviderMailHtml({ slotIso: slot, locale: 'en', fee: 'charged' })).toContain('charged to your card');
        const test = bookingProviderMailHtml({ slotIso: slot, locale: 'en', fee: 'test' });
        expect(test).toContain('fictitious');
        expect(test).not.toContain('charged to your card');
        expect(bookingProviderMailHtml({ slotIso: slot, locale: 'de' })).toContain('keine Lead-Gebühr');
    });
});

describe('cleanName', () => {
    it('kuerzt, entfernt Umbrueche und macht Leeres zu null', () => {
        expect(cleanName('  A\nB ')).toBe('A B');
        expect(cleanName('   ')).toBeNull();
        expect(cleanName(undefined)).toBeNull();
        expect(cleanName('x'.repeat(200))).toHaveLength(120);
    });
});
