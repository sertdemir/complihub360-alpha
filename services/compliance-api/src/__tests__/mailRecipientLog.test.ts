import { describe, it, expect, vi } from 'vitest';

vi.mock('../supabase.js', () => ({ supabaseApi: {} }));
import { functionalRecipient } from '../mailer.js';

// Beta-Befund vom 07.12.2026: eine Benachrichtigung ans Pruefteam kam nicht
// an, und `email_sent` konnte nicht sagen, wohin sie gegangen war.
describe('Empfaenger im Protokoll versendeter Mails', () => {
    const postfach = process.env.PROVIDER_REVIEW_MAIL_TO || 'provider-review@complihub360.com';

    it('nennt das Funktionspostfach des Pruefteams', () => {
        expect(functionalRecipient(postfach)).toEqual({ to: postfach });
    });

    it('nennt keine andere Adresse: die eines Anbieters oder Nutzers ist personenbezogen', () => {
        expect(functionalRecipient('jemand@example.com')).toEqual({});
        expect(functionalRecipient(null)).toEqual({});
    });
});
