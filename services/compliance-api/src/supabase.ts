// Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error("DEBUG - Available process.env keys:", Object.keys(process.env).filter(k => k.startsWith('SUPABASE') || k === 'PORT' || k === 'NODE_ENV').join(', '));
    console.error("DEBUG - supabaseUrl exists?", !!supabaseUrl, "supabaseKey exists?", !!supabaseKey);
    throw new Error("Missing Supabase environment variables!");
}

const restUrl = `${supabaseUrl}/rest/v1`;

const defaultHeaders = {
    'apikey': supabaseKey,
    'Authorization': `Bearer ${supabaseKey}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
};

export const supabaseApi = {
    // `timeoutMs`: fuer Aufrufer, die auf einen Nutzer warten (Audit der
    // Offenlegung, disclosure.ts) — ohne haengt ein Insert bis zum fetch-Default.
    async insert(table: string, data: any, opts: { timeoutMs?: number } = {}) {
        const res = await fetch(`${restUrl}/${table}`, {
            method: 'POST',
            headers: defaultHeaders,
            body: JSON.stringify(data),
            ...(opts.timeoutMs ? { signal: AbortSignal.timeout(opts.timeoutMs) } : {}),
        });
        if (!res.ok) throw new Error(`Supabase insert failed: ${await res.text()}`);
        return res.json();
    },

    async update(table: string, match: any, data: any) {
        // Construct query string for matching
        const queryParams = new URLSearchParams();
        for (const [key, value] of Object.entries(match)) {
            queryParams.append(key, `eq.${value}`);
        }
        const res = await fetch(`${restUrl}/${table}?${queryParams.toString()}`, {
            method: 'PATCH',
            headers: defaultHeaders,
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error(`Supabase update failed: ${await res.text()}`);
        return res.json();
    },

    // Wie update(), aber der Aufrufer schreibt den PostgREST-Ausdruck selbst
    // ('eq.abc', 'is.null'). Gebraucht, wo 'gleich' nicht reicht — etwa
    // "alle noch ungelesenen Benachrichtigungen dieses Nutzers". Ohne das
    // muesste der Aufrufer erst lesen und dann Zeile fuer Zeile schreiben.
    async updateWhere(table: string, filters: Record<string, string>, data: any) {
        const queryParams = new URLSearchParams();
        for (const [key, expr] of Object.entries(filters)) {
            queryParams.append(key, expr);
        }
        const res = await fetch(`${restUrl}/${table}?${queryParams.toString()}`, {
            method: 'PATCH',
            headers: defaultHeaders,
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error(`Supabase updateWhere failed: ${await res.text()}`);
        return res.json();
    },

    // Wie select(), aber mit PostgREST-Ausdruecken ('gte.<iso>', 'not.like.*_shadow',
    // 'in.("a","b")'). Gebraucht, wo ein Zeitfenster gelesen werden muss: mit
    // "die letzten N Zeilen" verdraengen Shadow-Marker alle 5 Minuten echte
    // Ereignisse aus dem Fenster (Control Center, 20.10.2026).
    async selectWhere(table: string, filters: Record<string, string>, opts: { order?: string; limit?: number } = {}) {
        const queryParams = new URLSearchParams();
        for (const [key, expr] of Object.entries(filters)) queryParams.append(key, expr);
        if (opts.order) queryParams.append('order', opts.order);
        if (opts.limit) queryParams.append('limit', String(opts.limit));
        // Eine haengende Abfrage haelt sonst die ganze Antwort fest (Promise.all im
        // Cockpit); nach 10 s ist die Quelle "nicht lesbar" statt "laedt ewig".
        const res = await fetch(`${restUrl}/${table}?${queryParams.toString()}`, { method: 'GET', headers: defaultHeaders, signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`Supabase selectWhere failed: ${await res.text()}`);
        return res.json();
    },

    async select(table: string, match: any, opts: { order?: string; limit?: number; offset?: number } = {}) {
        const queryParams = new URLSearchParams();
        for (const [key, value] of Object.entries(match)) {
            queryParams.append(key, `eq.${value}`);
        }
        // Optional PostgREST ordering/limits, e.g. order: 'created_at.desc'.
        if (opts.order) queryParams.append('order', opts.order);
        if (opts.limit) queryParams.append('limit', String(opts.limit));
        if (opts.offset) queryParams.append('offset', String(opts.offset));
        const res = await fetch(`${restUrl}/${table}?${queryParams.toString()}`, {
            method: 'GET',
            headers: {
                'apikey': supabaseKey,
                'Authorization': `Bearer ${supabaseKey}`
            }
        });
        if (!res.ok) throw new Error(`Supabase select failed: ${await res.text()}`);
        return res.json();
    },

    // Insert-or-update on a unique column (PostgREST merge-duplicates upsert).
    async upsert(table: string, onConflict: string, data: any) {
        const res = await fetch(`${restUrl}/${table}?on_conflict=${onConflict}`, {
            method: 'POST',
            headers: { ...defaultHeaders, 'Prefer': 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error(`Supabase upsert failed: ${await res.text()}`);
        return res.json();
    },

    // Zeilen loeschen. Gebraucht, wo der Ausgangszustand KEINE Zeile ist —
    // etwa ein Pflicht-Status, der auf 'open' zurueckgesetzt wird.
    async remove(table: string, match: any) {
        const queryParams = new URLSearchParams();
        for (const [key, value] of Object.entries(match)) {
            queryParams.append(key, `eq.${value}`);
        }
        const res = await fetch(`${restUrl}/${table}?${queryParams.toString()}`, {
            method: 'DELETE',
            headers: defaultHeaders
        });
        if (!res.ok) throw new Error(`Supabase delete failed: ${await res.text()}`);
        return res.json();
    },

    async rpc(functionName: string, params: any) {
        const res = await fetch(`${restUrl}/rpc/${functionName}`, {
            method: 'POST',
            headers: defaultHeaders,
            body: JSON.stringify(params)
        });
        if (!res.ok) throw new Error(`Supabase RPC failed: ${await res.text()}`);
        return res.json();
    }
};
