import { describe, expect, it } from 'vitest';
import { accountLocale, asMailLanguage, providerLocale, type LocaleDb } from '../mailLocale.js';
import { sessionPage } from '../sessionPage.js';

// Fachpruefung 22.12.2026: Mails in der gewaehlten Sprache des Kontos, nicht
// nach Land; Dashboard ueber 20 Karten hinaus.
function db(tables: Record<string, Array<Record<string, unknown>>>): LocaleDb {
    return {
        async select(table, match) {
            return (tables[table] ?? []).filter((r) => Object.entries(match).every(([k, v]) => r[k] === v));
        },
    };
}

describe('mailLocale', () => {
    it('nimmt nur die vier Produktsprachen an', () => {
        expect(asMailLanguage('de')).toBe('de');
        expect(asMailLanguage('TR-tr')).toBe('tr');
        expect(asMailLanguage('fr')).toBeNull();
        expect(asMailLanguage(undefined)).toBeNull();
    });

    it('Nutzer: Kontosprache, ohne Wahl undefined (der Mailer nimmt Englisch)', async () => {
        const d = db({ users: [{ id: 'u1', language: 'es' }, { id: 'u2', language: null }] });
        expect(await accountLocale(d, 'u1')).toBe('es');
        expect(await accountLocale(d, 'u2')).toBeUndefined();
        expect(await accountLocale(d, null)).toBeUndefined();
    });

    it('Anbieter: Kontosprache eines Mitglieds vor der Profilsprache', async () => {
        const d = db({
            provider_members: [{ provider_key: 'p1', user_id: 'm1' }, { provider_key: 'p2', user_id: 'm2' }],
            users: [{ id: 'm1', language: 'tr' }, { id: 'm2', language: null }],
        });
        expect(await providerLocale(d, 'p1', ['de'])).toBe('tr');
        expect(await providerLocale(d, 'p2', ['de'])).toBe('de');
        expect(await providerLocale(d, 'p3', null)).toBeUndefined();
    });
});

describe('sessionPage', () => {
    it('20 je Seite als Vorgabe, hoechstens 100, offset ab 0', () => {
        expect(sessionPage(new URLSearchParams(''))).toEqual({ limit: 20, offset: 0 });
        expect(sessionPage(new URLSearchParams('limit=100&offset=200'))).toEqual({ limit: 100, offset: 200 });
        expect(sessionPage(new URLSearchParams('limit=5000&offset=-3'))).toEqual({ limit: 100, offset: 0 });
        expect(sessionPage(new URLSearchParams('limit=abc'))).toEqual({ limit: 20, offset: 0 });
    });
});
