// Sprache der Benachrichtigungen (Fachpruefung 22.12.2026): massgeblich ist
// die gewaehlte Sprache des Kontos, nicht das Land. Nutzer: `users.language`.
// Anbieter: die Kontosprache des ersten Mitglieds, sonst die erste
// gesprochene Sprache aus dem Profil. Ohne beides: undefined → der Mailer
// nimmt Englisch.

export const MAIL_LANGUAGES = ['en', 'de', 'es', 'tr'] as const;
export type MailLanguage = typeof MAIL_LANGUAGES[number];

export function asMailLanguage(v: unknown): MailLanguage | null {
    if (typeof v !== 'string') return null;
    const base = v.trim().toLowerCase().slice(0, 2);
    return (MAIL_LANGUAGES as readonly string[]).includes(base) ? (base as MailLanguage) : null;
}

export interface LocaleDb {
    select(table: string, match: Record<string, unknown>, opts?: { limit?: number }): Promise<unknown>;
}

export async function accountLocale(db: LocaleDb, userId: string | null | undefined): Promise<MailLanguage | undefined> {
    if (!userId) return undefined;
    try {
        const rows = (await db.select('users', { id: userId }, { limit: 1 })) as Array<{ language?: string | null }>;
        return asMailLanguage(rows[0]?.language) ?? undefined;
    } catch {
        return undefined;
    }
}

export async function providerLocale(db: LocaleDb, providerKey: string, profileLanguages?: string[] | null): Promise<MailLanguage | undefined> {
    try {
        const members = (await db.select('provider_members', { provider_key: providerKey }, { limit: 20 })) as Array<{ user_id?: string | null }>;
        for (const m of members) {
            const lang = await accountLocale(db, m.user_id);
            if (lang) return lang;
        }
    } catch { /* faellt auf das Profil zurueck */ }
    return asMailLanguage(profileLanguages?.[0]) ?? undefined;
}
