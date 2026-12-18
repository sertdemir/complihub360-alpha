import { describe, it, expect, vi } from 'vitest';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('./client', async (importOriginal) => ({ ...(await importOriginal<typeof import('./client')>()), apiFetch: (...a: unknown[]) => apiFetch(...a) }));

import { runSearch } from './search';

// Fachpruefung, 18.12.2026: Das Matching rechnet mit den bestaetigten
// Antworten. Die Freitext-Frage geht nicht an die Suche.
describe('runSearch · Freitext', () => {
  it('schickt die Frage nicht mit', async () => {
    apiFetch.mockResolvedValue({ ok: true, providers: [], laws: [] });
    await runSearch({ country: 'DE', categories: ['tax-vat'], freeText: { question: 'Dutch VAT returns', intent: { area: 'tax-vat', countries: ['NL'], service: null, context: [] } } });
    const body = String((apiFetch.mock.calls[0][1] as { body: string }).body);
    expect(body).not.toContain('Dutch VAT returns');
    expect(body).not.toContain('freeText');
  });

  it('Anbieterwechsel: geht nur als Kennzeichen mit, ohne den Wortlaut', async () => {
    apiFetch.mockClear();
    apiFetch.mockResolvedValue({ ok: true, providers: [], laws: [] });
    await runSearch({ country: 'DE', categories: ['tax-vat'], freeText: { question: 'switch our VAT accountant', intent: { area: 'tax-vat', countries: [], service: null, context: ['changing_providers'] } } });
    const body = JSON.parse(String((apiFetch.mock.calls[0][1] as { body: string }).body));
    expect(body.structured_answers.takeover_requested).toBe(true);
    expect(JSON.stringify(body)).not.toContain('switch our VAT accountant');
    apiFetch.mockClear();
    await runSearch({ country: 'DE', categories: ['tax-vat'] });
    expect(JSON.parse(String((apiFetch.mock.calls[0][1] as { body: string }).body)).structured_answers.takeover_requested).toBeUndefined();
  });
});
