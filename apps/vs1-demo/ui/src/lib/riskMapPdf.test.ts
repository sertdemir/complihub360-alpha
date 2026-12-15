import { describe, expect, it } from 'vitest';
import { jsPDF } from 'jspdf';
import { generateRiskMapPdf, type PdfObligation } from './riskMapPdf';
import { pdfLinksOf } from '../pages/ResultsRiskMap';

// Befund der Fachpruefung (14.12.2026): die Quellen einer Zeile sind im
// nativen PDF anklickbar — dieselben Adressen wie in der Ansicht.
const row = (over: Partial<PdfObligation>): PdfObligation => ({
  severity: 'medium', title: 'VAT registration', detail: 'UStG §18', market: 'DE', due: '—', dueSub: '', stateLabel: 'Applies', ...over,
});

async function render(rows: PdfObligation[]): Promise<string> {
  let out = '';
  // jsPDF haengt seine Methoden an `API`, nicht an den Prototyp.
  const api = jsPDF.API as unknown as { save: (this: jsPDF, name: string) => unknown };
  const original = api.save;
  api.save = function (this: jsPDF) { out = this.output(); return this; };
  try {
    await generateRiskMapPdf({ sections: [{ title: 'Current actions', rows }], stats: [{ value: '1', label: 'Total' }] });
  } finally { api.save = original; }
  return out;
}

describe('riskMapPdf · anklickbare Quellen', () => {
  it('schreibt je Quelle eine Link-Anmerkung mit ihrer Adresse', async () => {
    const pdf = await render([row({ links: [
      { label: 'HMRC — VAT guidance', url: 'https://www.gov.uk/vat-registration' },
      { label: 'UStG § 18', url: 'https://www.gesetze-im-internet.de/ustg_1980/__18.html' },
    ] })]);
    expect(pdf).toContain('/URI (https://www.gov.uk/vat-registration)');
    expect(pdf).toContain('/URI (https://www.gesetze-im-internet.de/ustg_1980/__18.html)');
    expect(pdf.match(/\/Subtype \/Link/g)).toHaveLength(2);
  });

  it('verlinkt nur https-Adressen und laesst eine Zeile ohne Quelle unveraendert', async () => {
    const pdf = await render([row({ links: [{ label: 'x', url: 'javascript:alert(1)' }, { label: 'y', url: 'http://example.org' }] }), row({ title: 'No source' })]);
    expect(pdf).not.toContain('/Subtype /Link');
  });
});

describe('pdfLinksOf', () => {
  const base = { title: 't', severity: 'medium', market: 'DE', due: '—', dueSub: '', evidence: 'open', supports: [], decides: [] } as unknown as Parameters<typeof pdfLinksOf>[0];
  it('nimmt die eine Rechtsgrundlage, alle Quellen einer Regel oder die Beispielseiten einer Hinweiszeile', () => {
    expect(pdfLinksOf({ ...base, sourceLabel: 'UStG § 18', sourceUrl: 'https://a.example/' })).toEqual([{ label: 'UStG § 18', url: 'https://a.example/' }]);
    expect(pdfLinksOf({ ...base, sourceLinks: [{ label: 'Oregon DEQ', url: 'https://b.example/' }] })).toEqual([{ label: 'Oregon DEQ', url: 'https://b.example/' }]);
    expect(pdfLinksOf({ ...base, sourceUrl: 'https://a.example/', storage: { explanation: '', open: [], sources: [{ label: 'A', url: 'https://a.example/' }, { label: 'B', url: 'https://b.example/' }] } })).toHaveLength(2);
    expect(pdfLinksOf(base)).toEqual([]);
  });
});
