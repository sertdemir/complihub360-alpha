// ─── Gebrandete Buchungsmails (Fachpruefung 23.12.2026, Canvas-Wahl C) ───────
// Demet hat fuer die Buchungsbestaetigung an Nutzer und Anbieter je vier
// Sprachfassungen freigegeben, mit der Vorgabe: exakt diese Texte, keine freie
// Neuuebersetzung, gleiche Struktur und Knopfposition in EN/DE/ES/TR.
// Design: Compass, Figma-Seite „Entwurf · Benachrichtigungs-Mails · Buchung“
// (Screens-Datei, Seite 4682:2), von Aktamir am 24.12.2026 abgenommen.
//
// Datenschutz: Die Anbietermail nennt den Nutzer NICHT. Firma und Kontakt
// stehen erst im Anbieter-Dashboard; eine Mail ist kein Ort dafuer.
//
// Offen bei Demet (nicht freigegeben, deshalb bewusst schlicht):
// Anrede ohne Firmennamen, Fusszeile. Bis dahin neutrale Grussformel.

import { MAIL_LOGO_LIGHT_CID } from './mailLogo.js';

export type BrandedLocale = 'en' | 'de' | 'es' | 'tr';

interface Side {
    subject: string;
    /** Anrede mit Firmennamen (Demets Vorlage). */
    greet: (company: string) => string;
    /** Anrede ohne Firmennamen — Vorschlag, wartet auf Demets Freigabe. */
    greetFallback: string;
    cta: string;
    regards: string;
    team: string;
}

interface UserSide extends Side { body: (provider: string | null) => string }
interface ProviderSide extends Side { body: string }

// Demets freigegebene Texte, 23.12.2026, wortgleich. Nur der Platzhalter
// fuer den Anbieter hat eine Ersatzform, falls kein Name vorliegt.
export const BOOKING_BRANDED: Record<BrandedLocale, { user: UserSide; provider: ProviderSide }> = {
    en: {
        user: {
            subject: 'Your consultation is booked',
            greet: (c) => `Dear ${c},`,
            greetFallback: 'Hello,',
            body: (p) => `Congratulations on taking the next step toward finding the right compliance support for your business! Your consultation with ${p ?? 'your provider'} is confirmed.`,
            cta: 'View appointment', regards: 'Warm regards,', team: 'Your CompliHub360 Team',
        },
        provider: {
            subject: 'Congratulations on your new booked consultation!',
            greet: (c) => `Dear ${c},`,
            greetFallback: 'Hello,',
            body: 'Congratulations! You have a new consultation booked through CompliHub360. Your next potential client is waiting to meet you.',
            cta: 'View appointment', regards: 'Warm regards,', team: 'Your CompliHub360 Team',
        },
    },
    de: {
        user: {
            subject: 'Ihr Beratungstermin ist gebucht',
            greet: (c) => `Liebes Team von ${c},`,
            greetFallback: 'Guten Tag,',
            body: (p) => `herzlichen Glückwunsch! Sie haben den nächsten Schritt gemacht, um die passende Compliance-Unterstützung für Ihr Unternehmen zu finden. Ihr Beratungstermin mit ${p ?? 'Ihrem Anbieter'} ist bestätigt.`,
            cta: 'Termin ansehen', regards: 'Herzliche Grüße', team: 'Ihr CompliHub360-Team',
        },
        provider: {
            subject: 'Herzlichen Glückwunsch zu Ihrem neuen Beratungstermin!',
            greet: (c) => `Liebes Team von ${c},`,
            greetFallback: 'Guten Tag,',
            body: 'herzlichen Glückwunsch! Über CompliHub360 wurde ein neuer Beratungstermin mit Ihnen gebucht. Ihr nächster potenzieller Kunde wartet darauf, Sie kennenzulernen.',
            cta: 'Termin ansehen', regards: 'Herzliche Grüße', team: 'Ihr CompliHub360-Team',
        },
    },
    es: {
        user: {
            subject: 'Su consulta está reservada',
            greet: (c) => `Estimado equipo de ${c}:`,
            greetFallback: 'Buenos días:',
            body: (p) => `¡Enhorabuena por dar el siguiente paso para encontrar el apoyo adecuado en materia de cumplimiento normativo para su empresa! Su consulta con ${p ?? 'su proveedor'} está confirmada.`,
            cta: 'Ver cita', regards: 'Un cordial saludo,', team: 'Su equipo de CompliHub360',
        },
        provider: {
            subject: '¡Enhorabuena por su nueva cita de consulta!',
            greet: (c) => `Estimado equipo de ${c}:`,
            greetFallback: 'Buenos días:',
            body: '¡Enhorabuena! Tiene una nueva consulta reservada a través de CompliHub360. Su próximo cliente potencial está esperando conocerle.',
            cta: 'Ver cita', regards: 'Un cordial saludo,', team: 'Su equipo de CompliHub360',
        },
    },
    tr: {
        user: {
            subject: 'Danışmanlık randevunuz onaylandı',
            greet: (c) => `Sayın ${c} Ekibi,`,
            greetFallback: 'Merhaba,',
            body: (p) => `İşletmeniz için doğru uyum desteğini bulma yolunda bir sonraki adımı attığınız için sizi tebrik ederiz! ${p ?? 'Hizmet sağlayıcınız'} ile danışmanlık randevunuz onaylandı.`,
            cta: 'Randevuyu görüntüle', regards: 'Saygılarımızla,', team: 'CompliHub360 Ekibiniz',
        },
        provider: {
            subject: 'Yeni danışmanlık randevunuz için tebrikler!',
            greet: (c) => `Sayın ${c} Ekibi,`,
            greetFallback: 'Merhaba,',
            body: 'Tebrikler! CompliHub360 üzerinden yeni bir danışmanlık randevunuz oluşturuldu. Bir sonraki potansiyel müşteriniz sizinle tanışmayı bekliyor.',
            cta: 'Randevuyu görüntüle', regards: 'Saygılarımızla,', team: 'CompliHub360 Ekibiniz',
        },
    },
};

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Namen aus Profilen: getrimmt, ohne Zeilenumbrueche, begrenzt. Leer → null. */
export function cleanName(n: string | null | undefined): string | null {
    if (typeof n !== 'string') return null;
    const s = n.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120);
    return s || null;
}

export interface BookingCardParts {
    month: string;   // „JAN“
    day: string;     // „7“
    headline: string; // „Thursday, 14:00 CET“
    rows: Array<[string, string]>;
}

/** Kalenderblatt und Kopfzeile in Sprache und Zone des Empfaengers. */
export function bookingCard(slotIso: string, loc: BrandedLocale, timeZone: string, rows: Array<[string, string]>): BookingCardParts {
    const d = new Date(slotIso);
    const month = new Intl.DateTimeFormat(loc, { month: 'short', timeZone }).format(d).replace('.', '').toUpperCase();
    const day = new Intl.DateTimeFormat(loc, { day: 'numeric', timeZone }).format(d).replace('.', '');
    const weekday = new Intl.DateTimeFormat(loc, { weekday: 'long', timeZone }).format(d);
    const time = new Intl.DateTimeFormat(loc, { hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short' }).format(d);
    const head = `${weekday.charAt(0).toLocaleUpperCase(loc) + weekday.slice(1)}, ${time}`;
    return { month, day, headline: head, rows };
}

// Farben aus Compass (hell): text/default #0f172a, text/brand #004D40,
// text/secondary #374151, text/tertiary #6B7280, bg/secondary #FAFAFA,
// border/default #E5E7EB, Button Primary Tinte #1B2A41 + Brass-Kante #C5913B.
// Der Verlauf ist der festgelegte „Gradient“ (CLAUDE.md, 2026-08-25); Mailclients
// ohne Verlaufs-Unterstuetzung zeigen die erste Farbe.
const SERIF = `'Young Serif',Georgia,'Times New Roman',serif`;
const SANS = `'Inclusive Sans',Helvetica,Arial,sans-serif`;
const UI = `Inter,Helvetica,Arial,sans-serif`;

export function renderBrandedBookingHtml(p: {
    loc: BrandedLocale;
    title: string;
    greeting: string;
    body: string;
    card: BookingCardParts;
    cta: { label: string; url: string };
    note?: string | null;
    regards: string;
    team: string;
}): string {
    const rows = p.card.rows.map(([k, v]) => `<tr><td width="96" valign="top" style="padding:6px 16px 6px 0;font-family:${SANS};font-size:13px;font-weight:600;color:#004D40;">${esc(k)}</td><td valign="top" style="padding:6px 0;font-family:${SANS};font-size:15px;line-height:1.45;color:#0f172a;">${esc(v)}</td></tr>`).join('');
    const note = p.note ? `<tr><td style="padding:16px 0 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background-color:#FAFAFA;border-radius:8px;padding:12px 16px;font-family:${SANS};font-size:13px;line-height:1.5;color:#374151;">${esc(p.note)}</td></tr></table></td></tr>` : '';
    return `<!doctype html><html lang="${p.loc}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(p.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Young+Serif&amp;family=Inclusive+Sans:wght@400;600&amp;family=Inter:wght@600&amp;display=swap" rel="stylesheet">
<style>@media (max-width:620px){.c-pad{padding:28px 20px 24px 20px!important}.c-title{font-size:24px!important}}</style></head>
<body style="margin:0;padding:0;background-color:#FAFAFA;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAFAFA;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
<tr><td align="center" style="padding:0 0 24px 0;"><img src="cid:${MAIL_LOGO_LIGHT_CID}" width="147" height="30" alt="CompliHub360" style="display:block;border:0;width:147px;height:30px;"></td></tr>
<tr><td class="c-pad" style="background-color:#FFFFFF;border-radius:16px;padding:36px 40px 32px 40px;box-shadow:0 1px 3px rgba(15,23,42,0.06);">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td class="c-title" align="center" style="padding:0 0 20px 0;font-family:${SERIF};font-size:28px;line-height:1.25;font-weight:400;color:#0f172a;">${esc(p.title)}</td></tr>
<tr><td style="padding:0 0 16px 0;font-family:${SANS};font-size:16px;line-height:1.6;color:#0f172a;">${esc(p.greeting)}</td></tr>
<tr><td style="padding:0 0 20px 0;font-family:${SANS};font-size:16px;line-height:1.6;color:#0f172a;">${esc(p.body)}</td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E5E7EB;border-radius:16px;border-collapse:separate;overflow:hidden;">
<tr><td style="background-color:#EAF3F1;background-image:linear-gradient(165deg,#EAF3F1 0%,#DDECE8 55%,#E9E4D3 100%);border-radius:16px 16px 0 0;padding:20px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td width="72" align="center" valign="middle" style="background-color:#FFFFFF;border-radius:12px;padding:8px 0;"><div style="font-family:${UI};font-size:11px;font-weight:600;letter-spacing:0.08em;color:#004D40;">${esc(p.card.month)}</div><div style="font-family:${SERIF};font-size:30px;line-height:1.1;color:#0f172a;">${esc(p.card.day)}</div></td>
<td valign="middle" style="padding-left:20px;font-family:${SERIF};font-size:20px;line-height:1.3;color:#0f172a;">${esc(p.card.headline)}</td>
</tr></table></td></tr>
${rows ? `<tr><td style="padding:12px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>` : ''}
</table></td></tr>
<tr><td style="padding:20px 0 0 0;"><a href="${esc(p.cta.url)}" style="display:block;background-color:#1B2A41;border-bottom:3px solid #C5913B;border-radius:6px;padding:13px 24px;text-align:center;font-family:${UI};font-size:16px;font-weight:600;color:#FFFFFF;text-decoration:none;">${esc(p.cta.label)}</a></td></tr>
${note}
<tr><td style="padding:24px 0 0 0;font-family:${SANS};font-size:16px;line-height:1.6;color:#0f172a;">${esc(p.regards)}<br>${esc(p.team)}</td></tr>
</table></td></tr>
<tr><td style="padding:20px 40px 0 40px;font-family:${SANS};font-size:12px;line-height:1.6;color:#6B7280;">CompliHub360</td></tr>
</table></td></tr></table></body></html>`;
}
