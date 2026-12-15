import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import i18next from 'i18next';
import { jsPDF } from 'jspdf';
import { generateRiskMapPdf, type PdfObligation, type PdfSupport } from './riskMapPdf';
import { pdfSupportOf } from './supportPdf';
import { pdfLinksOf } from '../pages/ResultsRiskMap';

// Befund der Fachpruefung (14.12.2026): die Quellen einer Zeile sind im
// nativen PDF anklickbar — dieselben Adressen wie in der Ansicht.
const row = (over: Partial<PdfObligation>): PdfObligation => ({
  severity: 'medium', title: 'VAT registration', detail: 'UStG §18', market: 'DE', due: '—', dueSub: '', stateLabel: 'Applies', ...over,
});

async function render(rows: PdfObligation[], support?: PdfSupport | null): Promise<string> {
  let out = '';
  // jsPDF haengt seine Methoden an `API`, nicht an den Prototyp.
  const api = jsPDF.API as unknown as { save: (this: jsPDF, name: string) => unknown };
  const original = api.save;
  api.save = function (this: jsPDF) { out = this.output(); return this; };
  try {
    await generateRiskMapPdf({ sections: [{ title: 'Current actions', rows }], stats: [{ value: '1', label: 'Total' }], support });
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

// Vorgabe der Mitgruenderin (15.12.2026): "Support you asked for" steht als
// eigener Abschnitt nach den Pflichten, mit Laendern, Strecken und Angaben;
// ohne gewaehlte Unterstuetzung entfaellt er.
describe('riskMapPdf · gewuenschte Unterstuetzung', () => {
  // jsPDF schreibt den Text unkomprimiert, aber mit Escapes fuer Klammern.
  const support: PdfSupport = {
    title: 'Support you asked for', sub: 'Not decided by these answers.',
    areas: [{ name: 'Logistics', lines: [{ label: 'Export declarations country', value: 'Germany' }, { label: 'Customs representation country', value: 'United Kingdom' }] }],
  };

  it('schreibt den Abschnitt mit Bereich, Frage und Antwort nach den Pflichten', async () => {
    const pdf = await render([row({})], support);
    const at = (text: string) => pdf.indexOf(text);
    expect(at('Support you asked for')).toBeGreaterThan(at('VAT registration'));
    expect(at('LOGISTICS')).toBeGreaterThan(at('Support you asked for'));
    expect(pdf).toContain('Export declarations country');
    expect(pdf).toContain('Germany');
    expect(pdf).toContain('United Kingdom');
  });

  it('laesst den Abschnitt weg, wenn keine Unterstuetzung gewaehlt ist', async () => {
    for (const none of [undefined, null, { ...support, areas: [] }, { ...support, areas: [{ name: 'Logistics', lines: [] }] }]) {
      expect(await render([row({})], none)).not.toContain('Support you asked for');
    }
  });
});

describe('pdfSupportOf', () => {
  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const load = (ns: string) => JSON.parse(readFileSync(join(here, `../../public/locales/en/${ns}.json`), 'utf8'));
    await i18next.init({ lng: 'en', resources: { en: { results: load('results'), home: load('home'), userws: load('userws') } } });
  });

  it('gibt ohne beantwortete Fachfrage keinen Abschnitt', async () => {
    expect(await pdfSupportOf(null)).toBeNull();
    expect(await pdfSupportOf({ categories: ['product-packaging'], details: {} })).toBeNull();
    // Antworten zu einem nicht gewaehlten Bereich zaehlen nicht.
    expect(await pdfSupportOf({ categories: [], details: { domainAnswers: { E06: ['reports_and_fees'] } } })).toBeNull();
  });

  it('fuehrt je Bereich die beantworteten Fragen mit Laendern und Angaben', async () => {
    const out = await pdfSupportOf({ categories: ['logistics-customs'], details: { domainAnswers: {
      G01: ['customs_clearance'], GX_clearance: ['customs_declarations', 'customs_representation'],
      GX_declaration_direction: ['export'], GL_declarations_export: ['@DE'], GL_customs_representation: ['@GB'],
    } } });
    expect(out?.areas).toHaveLength(1);
    const values = out!.areas[0].lines.map((l) => l.value);
    expect(out!.areas[0].lines.length).toBeGreaterThanOrEqual(5);
    // Laender stehen ausgeschrieben, je Leistung in ihrer eigenen Zeile.
    expect(values.filter((v) => v === 'Germany')).toHaveLength(1);
    expect(values.filter((v) => v === 'United Kingdom')).toHaveLength(1);
    // Titel und Hinweis kommen aus den Texten der Karte an der Risk Map.
    expect(out!.title).toBe('Support you asked for');
    expect(out!.areas[0].lines.every((l) => l.label && !l.label.includes('wizard.') && !l.value.includes('wizard.'))).toBe(true);
  });
});
