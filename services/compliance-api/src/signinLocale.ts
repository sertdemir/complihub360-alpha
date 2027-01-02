// Eigenes, enges Limit fuer den Sprachhinweis vor dem Anmeldelink: je IP 10
// und je Adresse 5 Meldungen pro 10 Minuten.
const signinLocaleHits = new Map<string, { count: number; resetAt: number }>();
export function signinLocaleLimited(ip: string, email: string, now = Date.now()): boolean {
    let limited = false;
    for (const [key, max] of [[`ip:${ip}`, 10], [`mail:${email}`, 5]] as const) {
        const e = signinLocaleHits.get(key);
        const entry = !e || now > e.resetAt ? { count: 0, resetAt: now + 10 * 60 * 1000 } : e;
        entry.count++;
        signinLocaleHits.set(key, entry);
        if (entry.count > max) limited = true;
    }
    if (signinLocaleHits.size > 50_000) signinLocaleHits.clear();
    return limited;
}
