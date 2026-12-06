import { structuredLog } from '@complihub360/types';
import { supabaseApi } from './supabase.js';
import type { DependencyReport } from './dependencyCheck.js';
import type { TickSummary } from './watchers.js';
import type { LlmUsageEvent } from './llm.js';

// ─── Betriebsprotokoll fürs Admin-Cockpit ─────────────────────────────────────
//
// Drei Schreiber für die Tabellen aus 20261206000000_admin_cockpit_ops.sql.
// Jeder ist "fire and forget": scheitert das Schreiben, wird es geloggt, und
// der eigentliche Lauf (Prüfung, Wächter, Modellaufruf) geht unberührt weiter.
// Ein fehlender Eintrag zeigt sich im Cockpit als Lücke im Verlauf — sichtbar,
// nicht still als "alles grün".
//
// Privacy: Hier steht nie ein Inhalt. Token-Zähler, Dauer, Modellname, Zustände.

const warn = (what: string, err: unknown) =>
    structuredLog('warn', 'Ops log write failed', { correlationId: 'ops-log', errorCode: 'OPS_LOG_WRITE_FAILED', severity: 'warn', route: what, detail: String(err).slice(0, 200) });

export function recordDependencyCheck(report: DependencyReport): Promise<void> {
    const checks = report.checks.map((c) => ({ name: c.name, state: c.state, ms: c.ms }));
    return supabaseApi.insert('dependency_checks', { checked_at: report.checkedAt, ok: report.ok, checks })
        .then(() => undefined, (err) => warn('dependency_checks', err));
}

/** Nur die Zähler, die nicht 0 sind — der Takt selbst ist die Nachricht. */
export function recordWatcherRun(watcher: string, summary: TickSummary | null, shadow: boolean): Promise<void> {
    const counts: Record<string, number> = {};
    if (summary) for (const [k, v] of Object.entries(summary)) if (typeof v === 'number' && v > 0) counts[k] = v;
    const ok = summary !== null && !summary.skipped && (summary.errors ?? 0) === 0;
    return supabaseApi.insert('watcher_runs', { watcher, ok, shadow, summary: { ...counts, ...(summary?.skipped ? { skipped: 1 } : {}) } })
        .then(() => undefined, (err) => warn('watcher_runs', err));
}

export function recordLlmUsage(u: LlmUsageEvent): void {
    void supabaseApi.insert('llm_usage', {
        operation: u.operation, model: u.model, prompt_tokens: u.promptTokens, completion_tokens: u.completionTokens,
        ms: Math.max(0, Math.round(u.ms)), ok: u.ok,
    }).catch((err) => warn('llm_usage', err));
}
