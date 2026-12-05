import type { SearchProfile } from '../components/wizard/WizardContext';
import { PRIORITY_EN, priorityOf } from './priority';

// ─── Risk-map PDF export (User Flows §9 · wiring map A6) ─────────────────────
// Guest-allowed snapshot of the results overview. PII policy: only the
// whitelisted profile facts (markets · categories · business type) ever reach
// the document — never notes, e-mails, or names. Sources are resolved from the
// legal references in each obligation and listed with their official origin.

export interface PdfObligation {
  /** Section this row belongs to ("Now" / "On the radar"). A heading is drawn
   *  whenever it changes; absent on every row = no headings, as before. */
  groupLabel?: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  market: string;
  due: string;
  dueSub: string;
  stateLabel: string;
}

// i18n at the render point (results namespace). Backward compatible: without
// a translator the canonical EN defaults render, exactly as before.
export type PdfTranslate = (key: string, options: { defaultValue: string; [key: string]: unknown }) => string;

const fallbackT: PdfTranslate = (_key, { defaultValue, ...vars }) =>
  Object.entries(vars).reduce((s, [k, v]) => s.split(`{{${k}}}`).join(String(v)), defaultValue);

// Brand palette. Petrol is the brand; risk is a separate traffic light.
const INK = '#012E27';   // Logo-Ink (Compass 712:266)
const MUTED = '#6B7280';
const PETROL_DEEP = '#004D40';
const PETROL_MID = '#0F524D';
const GOLD = '#C5913B';  // Logo-Gold (Compass 712:266)
const LINE = '#E4E4E7';

// Severity chips, mirroring --color-risk-* in its LIGHT values: paper is a
// fixed white surface, so the dark-mode tones never apply here. Each fill is
// the same value the app paints, and each clears 4.5:1 against the white chip
// label (4.92-10.02). The old low chip was a pale petrol under white text at
// roughly 1.9:1 — legible on screen at a glance, gone once printed.
const SEVERITY_FILL: Record<PdfObligation['severity'], string> = {
  critical: '#7F1D1D',
  high: '#8F3110',
  medium: '#A16207',
  low: '#15803D',
};

// Curated official sources, matched against the legal refs in the details.
// `ref`/`origin` are canonical ground truth and never translated; the patterns
// also accept the localized statute abbreviations used in the translated
// details (GDPR → DSGVO/RGPD · Art. → Md.) so the sources resolve in every UI
// language.
const SOURCES: { pattern: RegExp; ref: string; origin: string }[] = [
  { pattern: /UStG §18i/, ref: 'UStG §18i (OSS)', origin: 'Umsatzsteuergesetz — gesetze-im-internet.de/ustg' },
  { pattern: /UStG §13b/, ref: 'UStG §13b (Reverse charge)', origin: 'Umsatzsteuergesetz — gesetze-im-internet.de/ustg' },
  { pattern: /VATA 1994/, ref: 'UK VATA 1994 §3', origin: 'Value Added Tax Act 1994 — legislation.gov.uk' },
  { pattern: /VerpackG/, ref: 'VerpackG Art. 9', origin: 'Verpackungsgesetz · LUCID — verpackungsregister.org' },
  { pattern: /Packaging Regs/, ref: 'UK Packaging Regs. 2023 §7', origin: 'Packaging Waste Regulations 2023 — legislation.gov.uk' },
  { pattern: /(GDPR|DSGVO|RGPD) (Art|Md)\. 6\/7/, ref: 'GDPR Art. 6 & 7', origin: 'Regulation (EU) 2016/679 — eur-lex.europa.eu' },
  { pattern: /(GDPR|DSGVO|RGPD) (Art|Md)\. 35/, ref: 'GDPR Art. 35 (DPIA)', origin: 'Regulation (EU) 2016/679 — eur-lex.europa.eu' },
  { pattern: /TTDSG §25/, ref: 'TTDSG §25', origin: 'Telekommunikation-Digitale-Dienste-Datenschutz-Gesetz — gesetze-im-internet.de' },
  { pattern: /GwG §20/, ref: 'GwG §20 Abs. 1', origin: 'Geldwäschegesetz · Transparenzregister — gesetze-im-internet.de/gwg' },
];

// jsPDF's built-in fonts speak WinAnsi — transliterate the Turkish glyphs
// outside it (İ ı Ş ş Ğ ğ), swap arrows, drop the rest; dashes, quotes, €, §,
// · and the Latin-1 accents (ä ç í ü …) render fine and must survive.
const TRANSLIT: Record<string, string> = { İ: 'I', ı: 'i', Ş: 'S', ş: 's', Ğ: 'G', ğ: 'g' };
function pdfSafe(s: string): string {
  return s
    .replace(/→/g, '-')
    .replace(/[İıŞşĞğ]/g, (c) => TRANSLIT[c])
    .replace(/[^\x20-\x7E\xA0-\xFF€–—‘’“”…]/g, '');
}

function profileLine(profile: SearchProfile | null | undefined, t: PdfTranslate): string {
  if (!profile) return t('pdf.profile.anonymousScope', { defaultValue: 'Anonymous assessment · example scope' });
  // PII whitelist — nothing else from the profile enters the PDF.
  const bits: string[] = [];
  if (profile.markets?.length) bits.push(`${t('pdf.profile.markets', { defaultValue: 'Markets' })}: ${profile.markets.join(' · ')}`);
  if (profile.categories?.length) bits.push(`${t('pdf.profile.domains', { defaultValue: 'Domains' })}: ${profile.categories.join(', ')}`);
  if (profile.businessTypeNote || profile.businessType) bits.push(`${t('pdf.profile.operations', { defaultValue: 'Operations' })}: ${profile.businessTypeNote || profile.businessType}`);
  return bits.length ? bits.join('   ·   ') : t('pdf.profile.anonymous', { defaultValue: 'Anonymous assessment' });
}

// jspdf wiegt 341 kB roh / 112 kB gzip und wurde bis 20.08. in den
// Marketing-Entry gezogen, weil dieses Modul es auf Modulebene importierte:
// /de/imprint lud den PDF-Export mit. Jetzt kommt er erst beim Klick.
// Der Typ-Import oben bleibt — er verschwindet beim Kompilieren.
export async function generateRiskMapPdf(opts: {
  obligations: PdfObligation[];
  stats: { value: string; label: string }[];
  profile?: SearchProfile | null;
  /** i18next `t` scoped to the `results` namespace. Omitted → canonical EN. */
  t?: PdfTranslate;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const t = opts.t ?? fallbackT;
  // Every translated / dynamic string goes through the WinAnsi sanitizer.
  const L = (key: string, defaultValue: string, vars?: Record<string, unknown>) =>
    pdfSafe(String(t(key, { defaultValue, ...vars })));
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;
  let y = 56;

  const ensureRoom = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 64) {
      doc.addPage();
      y = 56;
    }
  };

  // ── Header ──────────────────────────────────────────────────────────────
  // Wortmarke: "CompliHub" in Ink, "360" in Gold — wie im Logo. Gesetzt als
  // Grotesk, nicht als Serif; die Compass-Wortmarke ist eine Groteske.
  doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(INK);
  doc.text('CompliHub', M, y);
  const chWidth = doc.getTextWidth('CompliHub');
  doc.setTextColor(GOLD).text('360', M + chWidth, y);
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(GOLD);
  doc.text('Always on your side', M, y + 12);
  doc.text(L('pdf.generated', 'Generated {{date}} · staging preview', { date: new Date().toISOString().slice(0, 10) }), W - M, y, { align: 'right' });
  y += 40;

  doc.setDrawColor(LINE).setLineWidth(0.75).line(M, y, W - M, y);
  y += 32;

  // ── Title + scope ───────────────────────────────────────────────────────
  doc.setFont('times', 'bold').setFontSize(24).setTextColor(INK);
  doc.text(L('pdf.title', 'Your compliance Risk Map.'), M, y);
  y += 20;
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(MUTED);
  doc.text(pdfSafe(profileLine(opts.profile, t)), M, y);
  y += 28;

  // ── Stats row ───────────────────────────────────────────────────────────
  const statW = (W - 2 * M - 3 * 12) / 4;
  opts.stats.slice(0, 4).forEach((s, i) => {
    const x = M + i * (statW + 12);
    doc.setDrawColor(LINE).setLineWidth(0.75).roundedRect(x, y, statW, 46, 6, 6);
    doc.setFont('times', 'bold').setFontSize(16).setTextColor(PETROL_DEEP);
    doc.text(pdfSafe(s.value), x + 12, y + 20);
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(MUTED);
    doc.text(pdfSafe(s.label).toUpperCase(), x + 12, y + 34);
  });
  y += 70;

  // ── Obligations table ───────────────────────────────────────────────────
  doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(MUTED);
  const cols = { sev: M, title: M + 78, market: M + 320, due: M + 396, state: M + 460 };
  [
    L('table.priority', 'Priority'),
    L('table.obligation', 'Obligation'),
    L('table.market', 'Market'),
    L('table.due', 'Due'),
    L('table.state', 'State'),
  ].forEach((h, i) => {
    doc.text(h.toUpperCase(), Object.values(cols)[i], y);
  });
  y += 8;
  doc.setDrawColor(LINE).line(M, y, W - M, y);
  y += 16;

  let openGroup: string | undefined;
  for (const raw of opts.obligations) {
    if (raw.groupLabel && raw.groupLabel !== openGroup) {
      openGroup = raw.groupLabel;
      ensureRoom(26);
      doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(MUTED);
      doc.text(pdfSafe(openGroup).toUpperCase(), M, y);
      y += 14;
    }
    const o = {
      ...raw,
      title: pdfSafe(raw.title),
      detail: pdfSafe(raw.detail),
      market: pdfSafe(raw.market),
      due: pdfSafe(raw.due),
      dueSub: pdfSafe(raw.dueSub),
      stateLabel: pdfSafe(raw.stateLabel),
    };
    // The title wraps inside its own column: a long one otherwise runs into
    // the market column and makes both unreadable.
    const titleLines = doc.setFont('helvetica', 'bold').setFontSize(9).splitTextToSize(o.title, cols.market - cols.title - 12) as string[];
    const titleExtra = (titleLines.length - 1) * 11;
    const detailLines = doc.setFont('helvetica', 'normal').setFontSize(7.5).splitTextToSize(o.detail, 226) as string[];
    const rowH = Math.max(30, 14 + titleExtra + detailLines.length * 9);
    ensureRoom(rowH + 8);

    // severity chip (traffic light — fill carries the level, label is white)
    doc.setFillColor(SEVERITY_FILL[o.severity]);
    doc.roundedRect(cols.sev, y - 8, 58, 14, 7, 7, 'F');
    doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor('#FFFFFF');
    doc.text(L(`priority.${priorityOf(o.severity)}`, PRIORITY_EN[priorityOf(o.severity)]).toUpperCase(), cols.sev + 29, y + 1.5, { align: 'center' });

    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(INK);
    doc.text(titleLines, cols.title, y, { lineHeightFactor: 11 / 9 });
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(MUTED);
    doc.text(detailLines, cols.title, y + 11 + titleExtra);

    doc.setFontSize(8).setTextColor(INK);
    doc.text(o.market, cols.market, y);
    doc.text(o.due, cols.due, y);
    doc.setTextColor(MUTED).setFontSize(7.5);
    doc.text(o.dueSub, cols.due, y + 10);
    doc.setTextColor(PETROL_MID).setFontSize(8);
    doc.text(o.stateLabel, cols.state, y);

    y += rowH;
    doc.setDrawColor(LINE).setLineWidth(0.5).line(M, y - 8, W - M, y - 8);
  }
  y += 16;

  // ── Sources ─────────────────────────────────────────────────────────────
  const found = SOURCES.filter((s) => opts.obligations.some((o) => s.pattern.test(o.detail)));
  if (found.length) {
    ensureRoom(30 + found.length * 14);
    doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(MUTED);
    doc.text(L('pdf.sources', 'Sources').toUpperCase(), M, y);
    y += 14;
    doc.setFont('helvetica', 'normal').setFontSize(8);
    for (const s of found) {
      doc.setTextColor(INK).text(s.ref, M, y);
      doc.setTextColor(MUTED).text(s.origin, M + 150, y);
      y += 13;
    }
    y += 8;
  }

  // ── Footer on every page ────────────────────────────────────────────────
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    const H = doc.internal.pageSize.getHeight();
    doc.setDrawColor(LINE).setLineWidth(0.5).line(M, H - 48, W - M, H - 48);
    doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(MUTED);
    doc.text(
      L('pdf.disclaimer', 'CompliHub360 is an orchestration platform, not a law firm. Legal, tax and regulatory advice is delivered by Verified Providers under their own professional liability.'),
      M, H - 36, { maxWidth: W - 2 * M - 60 },
    );
    doc.text(`${p} / ${pages}`, W - M, H - 36, { align: 'right' });
  }

  doc.save('complihub360-risk-map.pdf');
}
