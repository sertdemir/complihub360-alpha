import { describe, expect, it } from 'vitest';
import { requestedServices, uncheckedAttributes, detailCheck } from '../serviceMatch';
import { DETAIL_SPECS } from '../serviceDetails';

const opts = { prepared: true } as const;

describe('Fachpruefung 23.12.2026', () => {
  it('EPR03: verspaetete Meldungen sind die Meldeleistung', () => {
    const asks = requestedServices(['product-packaging'], { E06: ['reporting_and_fees'], E09: ['overdue_reporting'], EX_report_scope: ['batteries'] }, opts);
    expect(asks.map((a) => a.code)).toContain('product-packaging.reporting');
  });

  it('DAT04: "Not sure" beim Zielland bleibt offen, auch wenn der Anbieter Laender hinterlegt', () => {
    const answers = { D01: ['privacy_review_and_advice'], D12: ['using_data_across_countries'], DX_transfer: ['not_sure'] };
    const attrs = uncheckedAttributes(['data-privacy'], answers, opts).filter((a) => a.card === 'DX_transfer');
    expect(attrs).toHaveLength(1);
    const r = detailCheck(attrs, DETAIL_SPECS, { 'data-privacy.transfers': { subtopics: ['@US'] } });
    expect(r.listed).toEqual([]);
    expect(r.unchecked.map((u) => u.options)).toEqual([['not_sure']]);
  });

  it('DAT04: ein genanntes Zielland wird weiter gegen das Profil geprueft', () => {
    const answers = { D01: ['privacy_review_and_advice'], D12: ['using_data_across_countries'], DX_transfer: ['@US'] };
    const attrs = uncheckedAttributes(['data-privacy'], answers, opts).filter((a) => a.card === 'DX_transfer');
    const r = detailCheck(attrs, DETAIL_SPECS, { 'data-privacy.transfers': { subtopics: ['@US'] } });
    expect(r.listed.map((u) => u.options)).toEqual([['@US']]);
    expect(r.unchecked).toEqual([]);
  });
});
