import { describe, it, expect } from 'vitest';
import { signinLocaleLimited } from '../signinLocale.js';

// Sprachhinweis vor dem Anmeldelink (Nachtest 64007f4b): eigenes enges Limit.
describe('signinLocaleLimited', () => {
    it('erlaubt 5 Meldungen je Adresse in 10 Minuten, dann nicht mehr', () => {
        const t = 1_000_000;
        for (let i = 0; i < 5; i++) expect(signinLocaleLimited('1.1.1.1', 'a@example.com', t)).toBe(false);
        expect(signinLocaleLimited('1.1.1.1', 'a@example.com', t)).toBe(true);
        expect(signinLocaleLimited('1.1.1.1', 'a@example.com', t + 11 * 60 * 1000)).toBe(false);
    });
    it('begrenzt je IP auf 10, auch ueber verschiedene Adressen', () => {
        const t = 5_000_000;
        for (let i = 0; i < 10; i++) expect(signinLocaleLimited('2.2.2.2', `u${i}@example.com`, t)).toBe(false);
        expect(signinLocaleLimited('2.2.2.2', 'x@example.com', t)).toBe(true);
    });
});
