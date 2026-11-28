import type { OutgoingMail, SendResult } from './contact.js';

// ─── Empfangsbestaetigung nach dem Einreichen des Dossiers ───────────────────
//
// Befund aus dem Nachtest P01 (28.11.2026): Nach "Submit application" stand
// nur ein kleiner Satz neben dem Knopf, es kam keine Mail. Jetzt geht eine
// Bestaetigung an den Anbieter.
//
// Die Mail nennt KEINE Frist: eine Prueffrist ist noch nicht festgelegt, und
// eine erfundene waere eine Zusage, die niemand haelt. Sie sagt, was jetzt
// passiert (ein Mensch prueft), wo der Stand steht (Verification Center) und
// dass gerade nichts zu tun ist. Entwurf, nicht abgenommen; de, es und tr
// sind nicht von Muttersprachlern freigegeben.

type Locale = 'en' | 'de' | 'es' | 'tr';

type Strings = { subject: string; hello: string; helloName: string; intro: string; next: string; nothing: string; reply: string };

const RECEIPT: Record<Locale, Strings> = {
    en: {
        subject: 'We’ve received your details and documents for verification',
        hello: 'Hello,',
        helloName: 'Hi {name},',
        intro: 'we’ve received the company details and documents for {firm}. Your application is now with our review team.',
        next: 'A person reviews your dossier. You can follow the status at any time in the Verification Center in your provider workspace. If we need anything else, we’ll email you and note it there.',
        nothing: 'You don’t need to do anything for now.',
        reply: 'If you have a question, you can reply to this message.',
    },
    de: {
        subject: 'Ihre Angaben und Nachweise zur Verifizierung sind angekommen',
        hello: 'Guten Tag,',
        helloName: 'Guten Tag {name},',
        intro: 'die Unternehmensdaten und Nachweise für {firm} sind bei uns angekommen. Ihre Bewerbung liegt jetzt bei unserem Prüfteam.',
        next: 'Ein Mensch prüft Ihr Dossier. Den Stand sehen Sie jederzeit im Verification Center in Ihrem Anbieter-Bereich. Brauchen wir noch etwas, schreiben wir Ihnen per E-Mail und vermerken es dort.',
        nothing: 'Im Moment müssen Sie nichts weiter tun.',
        reply: 'Bei Fragen können Sie auf diese Nachricht antworten.',
    },
    es: {
        subject: 'Hemos recibido sus datos y documentos para la verificación',
        hello: 'Hola:',
        helloName: 'Hola, {name}:',
        intro: 'hemos recibido los datos de empresa y los documentos de {firm}. Su solicitud está ahora con nuestro equipo de revisión.',
        next: 'Una persona revisa su expediente. Puede seguir el estado en cualquier momento en el Verification Center de su área de proveedor. Si necesitamos algo más, le escribiremos por correo y lo anotaremos allí.',
        nothing: 'Por ahora no tiene que hacer nada.',
        reply: 'Si tiene alguna pregunta, puede responder a este mensaje.',
    },
    tr: {
        subject: 'Doğrulama için bilgilerinizi ve belgelerinizi aldık',
        hello: 'Merhaba,',
        helloName: 'Merhaba {name},',
        intro: '{firm} için şirket bilgilerini ve belgeleri aldık. Başvurunuz şimdi inceleme ekibimizde.',
        next: 'Dosyanızı bir kişi inceler. Durumu sağlayıcı alanınızdaki Verification Center’da istediğiniz zaman görebilirsiniz. Başka bir şeye ihtiyaç duyarsak size e-posta gönderir ve orada not ederiz.',
        nothing: 'Şimdilik bir şey yapmanız gerekmiyor.',
        reply: 'Bir sorunuz varsa bu mesajı yanıtlayabilirsiniz.',
    },
};

export interface ReceiptInput { to: string; firm: string; firstName: string | null; locale: string | null }

export function renderSubmissionReceipt(r: ReceiptInput, replyTo: string | null): OutgoingMail {
    const loc = (['en', 'de', 'es', 'tr'] as const).find((l) => l === (r.locale ?? '').toLowerCase().slice(0, 2)) ?? 'en';
    const t = RECEIPT[loc];
    const text = [
        r.firstName ? t.helloName.replace('{name}', r.firstName) : t.hello,
        t.intro.replace('{firm}', r.firm),
        '',
        t.next,
        '',
        t.nothing,
        '',
        t.reply,
        '',
        'CompliHub360',
    ].join('\n');
    return { to: r.to, subject: t.subject, text, ...(replyTo ? { replyTo } : {}) };
}

export interface ReceiptDeps {
    send: ((mail: OutgoingMail, from: string) => Promise<SendResult>) | null;
    mailFrom: string;
    inbox: string | null;
}

/** `true`, wenn die Mail hinausging. Die Einreichung haengt nie davon ab:
 *  sie ist gespeichert, bevor die Mail geht, und die Seite sagt, ob eine
 *  Bestaetigung unterwegs ist. */
export async function sendSubmissionReceipt(deps: ReceiptDeps, r: ReceiptInput | null): Promise<boolean> {
    if (!r || !deps.send) return false;
    try {
        return (await deps.send(renderSubmissionReceipt(r, deps.inbox), deps.mailFrom)).ok;
    } catch {
        return false;
    }
}
