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
  /** Ob die Pflicht greift, ist offen: die Zeile traegt dann keine Warnstufe,
   *  sondern einen neutrale Beschriftung. */
  unclearLabel?: string;
  /** Fachliche Einordnung: greift die Pflicht ("Applies", "Likely applies" …). */
  stateLabel: string;
  /** Arbeitsstand des Nutzers ("In progress" …) — nur aus der angemeldeten
   *  Ansicht; steht unter der Einordnung, mit eigener Beschriftung. */
  statusLabel?: string;
  /** Die Einordnung in Worten, je eine Zeile: was darauf hindeutet, was fehlt
   *  bzw. die offene Frage, naechster Schritt. Steht unter dem Detail. */
  statusLines?: string[];
  /** Quellen der Zeile als anklickbare Links, wie in der Ansicht (Befund der
   *  Fachpruefung, 14.12.2026). Nur https-Adressen werden verlinkt. */
  links?: Array<{ label: string; url: string }>;
}

/** Ein Abschnitt der Risk Map (lib/riskMapSections) mit seinen Zeilen. */
export interface PdfSection {
  /** Uebergeordnete Gruppe ("Ihre Auswahl"). Wechselt sie, steht ihr Titel
   *  einmal ueber den Abschnitten, die sie teilen. */
  group?: string;
  groupSub?: string;
  title: string;
  sub?: string;
  rows: PdfObligation[];
}

// i18n at the render point (results namespace). Backward compatible: without
// a translator the canonical EN defaults render, exactly as before.
/** "Support you asked for": die im Wizard gewaehlten Leistungen mit ihren
 *  Laendern, Strecken und Angaben. Ein eigener Abschnitt nach den Pflichten
 *  (Vorgabe der Mitgruenderin, 15.12.2026): das sind Wuensche des Nutzers,
 *  keine Pflichten. Ohne gewaehlte Unterstuetzung entfaellt er. */
export interface PdfSupport {
  title: string;
  sub: string;
  areas: Array<{ name: string; lines: Array<{ label: string; value: string }> }>;
}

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
// Heller Petrol-Tint aus dem "Gradient" des Projekts (sein erster Farbwert):
// die Flaeche hinter dem Gruppentitel. Papier traegt keinen Verlauf.
const TINT = '#EAF3F1';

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
  /** Zeilen ohne Abschnitte — der Export aus der Risk-Map-Liste. */
  obligations?: PdfObligation[];
  /** Die Abschnitte der Risk Map, in ihrer Reihenfolge — der Export direkt
   *  von der Risk Map. Hat Vorrang vor `obligations`. */
  sections?: PdfSection[];
  /** Die gewuenschte Unterstuetzung; fehlt sie oder ist sie leer, entsteht kein Abschnitt. */
  support?: PdfSupport | null;
  /** Was geprueft wurde, als fertige Zeile (Maerkte · Bereiche) — die
   *  angemeldete Ansicht kennt sie aus der Sitzung. Hat Vorrang vor `profile`. */
  scope?: string;
  /** Beschriftung des Arbeitsstands ("Your status"), wenn Zeilen einen tragen. */
  statusHeading?: string;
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
  doc.text(L('pdf.generated', 'Generated {{date}}', { date: new Date().toISOString().slice(0, 10) }), W - M, y, { align: 'right' });
  y += 40;

  doc.setDrawColor(LINE).setLineWidth(0.75).line(M, y, W - M, y);
  y += 32;

  // ── Title + scope ───────────────────────────────────────────────────────
  doc.setFont('times', 'bold').setFontSize(24).setTextColor(INK);
  doc.text(L('pdf.title', 'Your compliance Risk Map.'), M, y);
  y += 20;
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(MUTED);
  doc.text(pdfSafe(opts.scope || profileLine(opts.profile, t)), M, y, { maxWidth: W - 2 * M });
  y += 28;

  // ── Stats row ───────────────────────────────────────────────────────────
  // Drei oder vier Kacheln, je nach Ansicht: die angemeldete Risk Map fuehrt
  // drei Kennzahlen, und das PDF zaehlt wie sie.
  const tiles = opts.stats.slice(0, 4);
  const statW = (W - 2 * M - (tiles.length - 1) * 12) / Math.max(1, tiles.length);
  tiles.forEach((s, i) => {
    const x = M + i * (statW + 12);
    doc.setDrawColor(LINE).setLineWidth(0.75).roundedRect(x, y, statW, 46, 6, 6);
    doc.setFont('times', 'bold').setFontSize(16).setTextColor(PETROL_DEEP);
    doc.text(pdfSafe(s.value), x + 12, y + 20);
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(MUTED);
    doc.text(pdfSafe(s.label).toUpperCase(), x + 12, y + 34, { maxWidth: statW - 20 });
  });
  y += 70;

  // ── Obligations table ───────────────────────────────────────────────────
  // Jede Spalte bricht in ihrer eigenen Breite um. Vorher brach nur der
  // Titel um: ein langer Markt ("DE, FR, IT · planned") lief in die Frist,
  // eine lange Einordnung ueber den Seitenrand.
  const cols = { sev: M, title: M + 68, market: M + 268, due: M + 346, state: M + 420 };
  const widths = { title: cols.market - cols.title - 10, market: cols.due - cols.market - 8, due: cols.state - cols.due - 8, state: W - M - cols.state };
  const allRows = opts.sections ? opts.sections.flatMap((sec) => sec.rows) : (opts.obligations ?? []);
  const tableHead = () => {
    doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(MUTED);
    [
      L('table.priority', 'Priority'),
      L('table.obligation', 'Obligation'),
      L('table.market', 'Market'),
      L('table.due', 'Due'),
      L('table.classification', 'Classification'),
    ].forEach((h, i) => {
      doc.text(h.toUpperCase(), Object.values(cols)[i], y);
    });
    y += 8;
    doc.setDrawColor(LINE).setLineWidth(0.75).line(M, y, W - M, y);
    y += 16;
  };
  // Auf jeder neuen Seite stehen die Spaltenkoepfe wieder — eine Folgeseite
  // ohne sie ist eine Zahlenwand.
  const roomFor = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 64) {
      doc.addPage();
      y = 56;
      tableHead();
      return true;
    }
    return false;
  };

  const measure = (raw: PdfObligation) => {
    const o = {
      severity: raw.severity,
      unclearLabel: raw.unclearLabel ? pdfSafe(raw.unclearLabel) : '',
      title: pdfSafe(raw.title),
      detail: pdfSafe(raw.detail),
      market: pdfSafe(raw.market),
      due: pdfSafe(raw.due),
      dueSub: pdfSafe(raw.dueSub),
      stateLabel: pdfSafe(raw.stateLabel),
      statusLabel: raw.statusLabel ? pdfSafe(raw.statusLabel) : '',
      statusLines: (raw.statusLines ?? []).map(pdfSafe),
      links: (raw.links ?? []).filter((l) => /^https:\/\//.test(l.url) && l.label).map((l) => ({ label: pdfSafe(l.label), url: l.url })),
    };
    const split = (text: string, style: 'bold' | 'normal', size: number, width: number) =>
      (text ? doc.setFont('helvetica', style).setFontSize(size).splitTextToSize(text, width) : []) as string[];
    const title = split(o.title, 'bold', 9, widths.title);
    const detail = split(o.detail, 'normal', 7.5, widths.title);
    // Jede Zeile der Einordnung bricht fuer sich um; ein kleiner Abstand
    // trennt sie vom Detail.
    const notes = o.statusLines.map((line) => split(line, 'normal', 7.5, widths.title));
    const notesH = notes.length ? 3 + notes.reduce((n, l) => n + l.length * 9 + 2, 0) : 0;
    // Je Quelle eine Zeile; eine lange Beschriftung wird gekuerzt, nicht umbrochen —
    // der Link liegt auf genau dieser Zeile.
    const links = o.links.map((l) => ({ url: l.url, text: split(l.label, 'normal', 7.5, widths.title)[0] ?? '' })).filter((l) => l.text);
    const linksH = links.length ? 3 + links.length * 10 : 0;
    const market = split(o.market, 'normal', 8, widths.market);
    const due = split(o.due, 'normal', 8, widths.due);
    const dueSub = split(o.dueSub, 'normal', 7.5, widths.due);
    const state = split(o.stateLabel, 'normal', 8, widths.state);
    const statusHead = o.statusLabel && opts.statusHeading ? split(pdfSafe(opts.statusHeading), 'normal', 6.5, widths.state) : [];
    const status = split(o.statusLabel, 'bold', 8, widths.state);
    const stateH = state.length * 10 + (status.length ? 6 + statusHead.length * 8 + status.length * 10 : 0);
    const rowH = Math.max(30, 6 + title.length * 11 + detail.length * 9 + notesH + linksH + 6, 6 + market.length * 10 + 6, 6 + due.length * 10 + dueSub.length * 9 + 6, 6 + stateH + 6);
    return { o, title, detail, notes, links, market, due, dueSub, state, statusHead, status, rowH };
  };

  const drawRow = (m: ReturnType<typeof measure>) => {
    const { o } = m;
    // severity chip (traffic light — fill carries the level, label is white)
    if (o.unclearLabel) {
      // Offen, ob die Pflicht greift: kein Ampelton und keine Pille — die
      // Beschriftung ist in vier Sprachen laenger als die Pille breit ist.
      // Schlichter Text, der umbrechen darf.
      doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(MUTED);
      doc.text(doc.splitTextToSize(o.unclearLabel, 58) as string[], cols.sev, y, { lineHeightFactor: 9 / 7.5 });
    } else {
      doc.setFillColor(SEVERITY_FILL[o.severity]);
      doc.roundedRect(cols.sev, y - 8, 58, 14, 7, 7, 'F');
      doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor('#FFFFFF');
      doc.text(L(`priority.${priorityOf(o.severity)}`, PRIORITY_EN[priorityOf(o.severity)]).toUpperCase(), cols.sev + 29, y + 1.5, { align: 'center' });
    }

    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(INK);
    doc.text(m.title, cols.title, y, { lineHeightFactor: 11 / 9 });
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(MUTED);
    doc.text(m.detail, cols.title, y + m.title.length * 11, { lineHeightFactor: 9 / 7.5 });
    let ny = y + m.title.length * 11 + m.detail.length * 9 + 3;
    doc.setTextColor(INK);
    for (const lines of m.notes) {
      doc.text(lines, cols.title, ny, { lineHeightFactor: 9 / 7.5 });
      ny += lines.length * 9 + 2;
    }
    if (m.links.length) {
      ny += 3;
      doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(PETROL_MID);
      for (const l of m.links) {
        doc.textWithLink(l.text, cols.title, ny, { url: l.url });
        const w = doc.getTextWidth(l.text);
        doc.setDrawColor(PETROL_MID).setLineWidth(0.4).line(cols.title, ny + 1.5, cols.title + w, ny + 1.5);
        ny += 10;
      }
    }

    doc.setFontSize(8).setTextColor(INK);
    doc.text(m.market, cols.market, y, { lineHeightFactor: 10 / 8 });
    doc.text(m.due, cols.due, y, { lineHeightFactor: 10 / 8 });
    doc.setTextColor(MUTED).setFontSize(7.5);
    doc.text(m.dueSub, cols.due, y + m.due.length * 10, { lineHeightFactor: 9 / 7.5 });
    doc.setTextColor(PETROL_MID).setFontSize(8);
    doc.text(m.state, cols.state, y, { lineHeightFactor: 10 / 8 });
    if (m.status.length) {
      let sy = y + m.state.length * 10 + 6;
      // Der Arbeitsstand traegt seine eigene Beschriftung: er ist die Notiz
      // des Nutzers, nicht die Rechtslage.
      doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(MUTED);
      doc.text(m.statusHead.map((l) => l.toUpperCase()), cols.state, sy, { lineHeightFactor: 8 / 6.5 });
      sy += m.statusHead.length * 8;
      doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(INK);
      doc.text(m.status, cols.state, sy + 1, { lineHeightFactor: 10 / 8 });
    }

    y += m.rowH;
    doc.setDrawColor(LINE).setLineWidth(0.5).line(M, y - 8, W - M, y - 8);
  };

  tableHead();
  if (opts.sections) {
    let openGroup: string | undefined;
    for (const sec of opts.sections) {
      if (!sec.rows.length) continue;
      const first = measure(sec.rows[0]);
      const subLines = sec.sub
        ? doc.setFont('helvetica', 'normal').setFontSize(8).splitTextToSize(pdfSafe(sec.sub), W - 2 * M) as string[]
        : [];
      const headH = 30 + subLines.length * 10;
      // Die Abschnittszeile bleibt bei ihrer ersten Zeile — keine Ueberschrift
      // allein am Seitenende.
      const newGroup = sec.group && sec.group !== openGroup;
      const groupSub = newGroup && sec.groupSub
        ? doc.setFont('helvetica', 'normal').setFontSize(8).splitTextToSize(pdfSafe(sec.groupSub), W - 2 * M - 24) as string[]
        : [];
      const groupH = newGroup ? 30 + groupSub.length * 10 + 16 : 0;
      roomFor(groupH + headH + first.rowH + 8);
      openGroup = sec.group;
      if (newGroup) {
        // Gruppentitel auf getoenter Flaeche: er fasst die folgenden
        // Abschnitte zusammen, ohne selbst Zeilen zu fuehren.
        const boxH = 30 + groupSub.length * 10;
        doc.setFillColor(TINT).roundedRect(M, y - 10, W - 2 * M, boxH, 5, 5, 'F');
        doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(INK);
        doc.text(pdfSafe(sec.group as string), M + 12, y + 7);
        if (groupSub.length) {
          doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(PETROL_MID);
          doc.text(groupSub, M + 12, y + 19, { lineHeightFactor: 10 / 8 });
        }
        y += groupH;
      }
      doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(INK);
      const secTitle = pdfSafe(sec.title);
      doc.text(secTitle, M, y + 4);
      const tw = doc.getTextWidth(secTitle);
      doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(MUTED);
      doc.text(String(sec.rows.length), M + tw + 8, y + 4);
      if (subLines.length) {
        doc.setFontSize(8).setTextColor(MUTED);
        doc.text(subLines, M, y + 17, { lineHeightFactor: 10 / 8 });
      }
      y += headH;
      doc.setDrawColor(LINE).setLineWidth(0.5).line(M, y - 14, W - M, y - 14);
      sec.rows.forEach((raw, i) => {
        const m = i === 0 ? first : measure(raw);
        roomFor(m.rowH + 8);
        drawRow(m);
      });
      y += 10;
    }
  } else {
    let openGroup: string | undefined;
    for (const raw of allRows) {
      const m = measure(raw);
      if (raw.groupLabel && raw.groupLabel !== openGroup) {
        openGroup = raw.groupLabel;
        roomFor(26 + m.rowH);
        doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(MUTED);
        doc.text(pdfSafe(openGroup).toUpperCase(), M, y);
        y += 14;
      }
      roomFor(m.rowH + 8);
      drawRow(m);
    }
  }
  y += 16;

  // ── Support you asked for ───────────────────────────────────────────────
  // Nach den Pflichten und sichtbar von ihnen getrennt: eigene getoente
  // Kopfzeile, der Satz darunter sagt, dass diese Angaben keine Pflicht
  // entscheiden.
  const support = opts.support && opts.support.areas.some((a) => a.lines.length) ? opts.support : null;
  if (support) {
    const inner = W - 2 * M - 24;
    const subLines = doc.setFont('helvetica', 'normal').setFontSize(8).splitTextToSize(pdfSafe(support.sub), inner) as string[];
    const boxH = 30 + subLines.length * 10;
    const labelW = 190;
    const measured = support.areas.filter((a) => a.lines.length).map((a) => ({
      name: pdfSafe(a.name),
      lines: a.lines.map((l) => {
        const label = doc.setFont('helvetica', 'normal').setFontSize(8).splitTextToSize(pdfSafe(l.label), labelW - 10) as string[];
        const value = doc.setFont('helvetica', 'bold').setFontSize(8).splitTextToSize(pdfSafe(l.value), W - 2 * M - labelW) as string[];
        return { label, value, h: Math.max(label.length, value.length) * 10 + 12 };
      }),
    }));
    // Die Kopfzeile bleibt bei ihrer ersten Angabe.
    ensureRoom(boxH + 16 + 18 + (measured[0]?.lines[0]?.h ?? 0));
    doc.setFillColor(TINT).roundedRect(M, y - 10, W - 2 * M, boxH, 5, 5, 'F');
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(INK);
    doc.text(pdfSafe(support.title), M + 12, y + 7);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(PETROL_MID);
    doc.text(subLines, M + 12, y + 19, { lineHeightFactor: 10 / 8 });
    y += boxH + 16;
    for (const a of measured) {
      ensureRoom(18 + (a.lines[0]?.h ?? 0));
      doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(MUTED);
      doc.text(a.name.toUpperCase(), M, y);
      y += 14;
      for (const l of a.lines) {
        ensureRoom(l.h);
        doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(MUTED);
        doc.text(l.label, M, y, { lineHeightFactor: 10 / 8 });
        doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(INK);
        doc.text(l.value, M + labelW, y, { lineHeightFactor: 10 / 8 });
        y += l.h;
        doc.setDrawColor(LINE).setLineWidth(0.5).line(M, y - 10, W - M, y - 10);
      }
      y += 8;
    }
    y += 8;
  }

  // ── Sources ─────────────────────────────────────────────────────────────
  const found = SOURCES.filter((s) => allRows.some((o) => s.pattern.test(o.detail)));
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
