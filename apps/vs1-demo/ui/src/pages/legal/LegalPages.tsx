import { createContext, useContext } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SiteFooter } from '../../components/home/SiteFooter';

// ─── Legal pages: Privacy Policy (Datenschutzerklärung) + Imprint (Impressum) ─
// Launch requirement (GDPR Art. 13 information duties + German Impressumspflicht).
// Structure and processing descriptions match the real system (RLS-guarded
// profiles, redaction pipeline, consent-gated AI). Operator data was filled on
// 2026-10-22 (Demet Kale, sole proprietor, Bellevue WA). The wording has NOT
// been reviewed by legal counsel — the banner says so. The Terms page keeps its
// [PLACEHOLDER]s for contract substance until counsel drafts them.

const PLACEHOLDER = (label: string) => (
  <span className="rounded bg-warning-bg px-1.5 py-0.5 font-mono text-[0.85em] text-fg ring-1 ring-inset ring-stroke-warning">
    [{label}]
  </span>
);

export function LegalShell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <>
      <main className="bg-surface">
        <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-28 md:px-6">
          {/* 28 px unter sm und Silbentrennung: „Datenschutzerklärung" ist in
              36 px rund 400 px breit und stand auf dem Telefon abgeschnitten da
              („Datenschutzerklärun", UI-Check 2026-11-29). break-words ist der
              Rueckfall fuer Browser ohne Trennwoerterbuch — lieber hart
              umbrochen als abgeschnitten. */}
          <h1 className="hyphens-auto break-words font-title text-[28px] leading-tight text-fg sm:text-4xl">{title}</h1>
          <p className="mt-3 text-[13px] text-fg-tertiary">{updated}</p>
          <div className="mt-10 space-y-10">{children}</div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

// Sprache des Fliesstexts, wenn sie von der Seitensprache abweicht. Auf /es und
// /tr stehen Datenschutz, Impressum und Cookies unter uebersetzten Ueberschriften
// noch auf Englisch (Uebersetzung wartet auf die Rechtspruefung, Audit 2026-12
// L6). Ohne lang="en" lesen Screenreader den englischen Text mit spanischer bzw.
// tuerkischer Aussprache (WCAG 3.1.2).
const BodyLangContext = createContext<string | undefined>(undefined);

export function Section({ heading, children }: { heading: string; children: React.ReactNode }) {
  const bodyLang = useContext(BodyLangContext);
  return (
    <section>
      <h2 className="text-[17px] font-semibold text-fg">{heading}</h2>
      <div lang={bodyLang} className="mt-3 space-y-3 text-[14px] leading-relaxed text-fg-secondary">{children}</div>
    </section>
  );
}

// Englischer Fliesstext fuer jede Sprache ausser DE: auf /en nichts zu tun, auf
// /es und /tr ein Hinweis oben und lang="en" an jedem Abschnittstext.
function EnglishBody({ locale, children }: { locale?: string; children: React.ReactNode }) {
  const { t } = useTranslation('legal');
  const foreign = !!locale && locale !== 'en';
  return (
    <BodyLangContext.Provider value={foreign ? 'en' : undefined}>
      {foreign && (
        <p className="rounded-lg border border-stroke bg-surface px-4 py-3 text-[13px] leading-relaxed text-fg-secondary">
          {t('englishOnly')}
        </p>
      )}
      {children}
    </BodyLangContext.Provider>
  );
}

function DraftBanner() {
  const { t } = useTranslation('legal');
  return (
    <div className="rounded-lg border border-stroke-warning bg-warning-bg px-4 py-3 text-[13px] leading-relaxed text-fg">
      {t('draftBanner')}
    </div>
  );
}

// ─── Privacy Policy ───────────────────────────────────────────────────────────

export function PrivacyPage() {
  const { locale } = useParams();
  const { t } = useTranslation('legal');
  const de = locale === 'de';

  if (de) {
    return (
      <LegalShell title={t('privacy.title')} updated={t('privacy.updated')}>
        <DraftBanner />
        <Section heading={t('privacy.headings.controller')}>
          <p>
            Demet Kale (Einzelunternehmerin), 14645 NE 35th St, Bellevue, WA 98007, USA,{' '}
            <a href="mailto:dataprivacy@complihub360.com" className="text-fg-brand underline">dataprivacy@complihub360.com</a>.
            Verantwortliche im Sinne der DSGVO für alle auf dieser Plattform beschriebenen Verarbeitungen.
          </p>
          <p>
            Die Verantwortliche hat keine Niederlassung in der EU. Für die geschlossene Beta ist kein Vertreter nach
            Art. 27 DSGVO benannt; wir stützen uns auf die Ausnahme für gelegentliche Verarbeitung (Art. 27 Abs. 2 lit. a).
            Diese Einschätzung wird vor dem öffentlichen Start neu bewertet. Die Daten selbst werden in Frankfurt am Main
            gespeichert (Abschnitt 5); der Zugriff durch die Verantwortliche erfolgt aus den USA.
          </p>
        </Section>
        <Section heading={t('privacy.headings.data')}>
          <p>
            <strong className="text-fg">Kontodaten:</strong> E-Mail-Adresse, Rolle (Nutzer/Provider), Länderkontext,
            Einwilligungs-Status; wenn Sie ein Passwort festlegen, speichert unser Anmeldedienst davon nur einen nicht
            umkehrbaren Hashwert. <strong className="text-fg">Gast-Sitzungen:</strong> Speichern Sie ein Ergebnis, bevor Sie
            sich registrieren, legen wir Ihre Wizard-Antworten unter einer zufälligen Kennung ab, ohne Name oder E-Mail;
            registrieren Sie sich später, ordnen wir sie Ihrem Konto zu. <strong className="text-fg">Anfragedaten:</strong> Ihre strukturierten Wizard-Antworten und
            Nachrichten an Provider. <strong className="text-fg">Dokumente:</strong> Von Ihnen hochgeladene Inhalte werden vor
            der Speicherung automatisiert um personenbezogene Angaben bereinigt (Redaktions-Pipeline); gespeichert wird nur die
            bereinigte Fassung samt Redaktionsbericht. <strong className="text-fg">Protokolldaten:</strong> Sicherheits- und
            Audit-Ereignisse (z.&nbsp;B. Anfrage erstellt, Provider bestätigt, Dokument hochgeladen).
          </p>
        </Section>
        <Section heading={t('privacy.headings.purposes')}>
          <p>
            Vertragserfüllung und Vermittlung an Verified Provider (Art. 6 Abs. 1 lit. b DSGVO) · KI-gestützte Analyse Ihrer
            Dokumente ausschließlich nach ausdrücklicher Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, jederzeit widerruflich) ·
            Sicherheits-Protokollierung und Missbrauchsabwehr (Art. 6 Abs. 1 lit. f DSGVO).
          </p>
          <p>
            Sie sind weder gesetzlich noch vertraglich verpflichtet, uns Daten bereitzustellen. Den Assistenten und die
            Risk Map können Sie ohne Konto nutzen; ohne E-Mail-Adresse können wir aber kein Konto anlegen und keine Anfrage
            an einen Provider weiterleiten.
          </p>
          <p>
            Risk Map und Provider-Vorschläge berechnen wir automatisiert aus Ihren Angaben. Es sind Vorschläge: Ob und an wen
            Sie eine Anfrage richten, entscheiden Sie selbst. Eine ausschließlich automatisierte Entscheidung mit rechtlicher
            oder ähnlich erheblicher Wirkung für Sie im Sinne von Art. 22 DSGVO treffen wir nicht.
          </p>
        </Section>
        <Section heading={t('privacy.headings.ai')}>
          <p>
            KI-Funktionen verarbeiten niemals Rohdokumente. Vor jeder KI-Verarbeitung werden personenbezogene Angaben
            automatisiert entfernt oder maskiert. Zusätzlich ist jede KI-Verarbeitung technisch gesperrt, solange keine
            ausdrückliche Einwilligung für das jeweilige Dokument vorliegt und die Inhalte nicht als unbedenklich klassifiziert
            wurden. Als &bdquo;restricted&ldquo; klassifizierte Inhalte (z.&nbsp;B. Gesundheits- oder Finanzidentifikatoren)
            sind von KI-Verarbeitung ausgeschlossen.
          </p>
        </Section>
        <Section heading={t('privacy.headings.recipients')}>
          <p>
            Hosting: Hostinger (Rechenzentrum Frankfurt am Main, Deutschland) · Datenbank/Auth: Supabase (Region eu-central-1, Frankfurt) ·
            KI-Dienste: Scaleway (Generative APIs, Rechenzentrum Paris, Frankreich; offene Modelle Mistral Small und
            Qwen3-Embedding; nur bereinigte Inhalte, gemäß Abschnitt 4; Ihre Fragen verlassen die EU nicht) · E-Mail-Versand:
            Resend (USA) · Besuchszahlen: Plausible, von uns selbst auf dem Server in
            Frankfurt betrieben, ohne Cookies. Für Anbieter zusätzlich: Zahlungen über Stripe und, nur wenn Sie Ihren
            Kalender verbinden, Nylas. Mit den Dienstleistern bestehen Vereinbarungen zur Auftragsverarbeitung nach
            Art. 28 DSGVO; für Dienstleister außerhalb der EU stützen wir die Übermittlung auf die Standardvertragsklauseln
            der EU-Kommission oder das EU-US Data Privacy Framework, soweit der Dienstleister dort zertifiziert ist.
            Verified Provider erhalten Ihre Anfragedaten nur, wenn Sie eine Anfrage an sie richten.
          </p>
        </Section>
        <Section heading={t('privacy.headings.retention')}>
          <p>
            Kontodaten bis zur Löschung des Kontos · Anfragedaten für die Dauer des Mandatsverhältnisses zzgl. gesetzlicher
            Aufbewahrungsfristen · Audit- und Anfrageprotokolle der Anwendung 90 Tage · Zugriffsprotokolle des Servers 30 Tage ·
            hochgeladene Dokumente in bereinigter Fassung 90 Tage nach dem Upload, sofern Sie sie nicht früher löschen.
          </p>
        </Section>
        <Section heading={t('privacy.headings.rights')}>
          <p>
            Sie haben das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung (Art. 18),
            Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21 DSGVO) sowie das Recht, erteilte Einwilligungen jederzeit
            mit Wirkung für die Zukunft zu widerrufen. Beschwerden können Sie bei einer Datenschutz-Aufsichtsbehörde einreichen,
            insbesondere bei der Behörde an Ihrem Wohn- oder Arbeitsort. Da die Verantwortliche keine Niederlassung in der EU
            hat, gibt es keine federführende Aufsichtsbehörde.
          </p>
        </Section>
        <Section heading={t('privacy.headings.contact')}>
          <p>
            Für Datenschutzanfragen:{' '}
            <a href="mailto:dataprivacy@complihub360.com" className="text-fg-brand underline">dataprivacy@complihub360.com</a>.
          </p>
        </Section>
      </LegalShell>
    );
  }

  return (
    <LegalShell title={t('privacy.title')} updated={t('privacy.updated')}>
      <EnglishBody locale={locale}>
      <DraftBanner />
      <Section heading={t('privacy.headings.controller')}>
        <p>
          Demet Kale (sole proprietor), 14645 NE 35th St, Bellevue, WA 98007, USA,{' '}
          <a href="mailto:dataprivacy@complihub360.com" className="text-fg-brand underline">dataprivacy@complihub360.com</a>.
          Controller within the meaning of the GDPR for all processing described on this platform.
        </p>
        <p>
          The controller has no establishment in the EU. For the closed beta no representative under Art. 27 GDPR has been
          designated; we rely on the exemption for occasional processing (Art. 27(2)(a)). This assessment will be revisited
          before the public launch. The data itself is stored in Frankfurt am Main (section 5); the controller accesses it
          from the United States.
        </p>
      </Section>
      <Section heading={t('privacy.headings.data')}>
        <p>
          <strong className="text-fg">Account data:</strong> e-mail address, role (user/provider), country context, consent
          status; if you set a password, our sign-in service stores only a one-way hash of it.{' '}
          <strong className="text-fg">Guest sessions:</strong> if you save a result before you register, we store your
          wizard answers under a random identifier, without a name or e-mail address; if you register later, we link them
          to your account. <strong className="text-fg">Request data:</strong> your structured wizard answers and messages to providers.{' '}
          <strong className="text-fg">Documents:</strong> uploaded content is automatically stripped of personal identifiers
          before storage (redaction pipeline); only the sanitized version and its redaction report are stored.{' '}
          <strong className="text-fg">Log data:</strong> security and audit events (e.g. request created, provider confirmed,
          document uploaded).
        </p>
      </Section>
      <Section heading={t('privacy.headings.purposes')}>
        <p>
          Contract performance and matching with Verified Providers (Art. 6(1)(b) GDPR) · AI-assisted analysis of your documents
          only after explicit consent (Art. 6(1)(a) GDPR, revocable at any time) · security logging and abuse prevention
          (Art. 6(1)(f) GDPR).
        </p>
        <p>
          You are under no statutory or contractual obligation to provide data to us. You can use the wizard and the Risk
          Map without an account; without an e-mail address, however, we cannot create an account or pass a request on to a
          provider.
        </p>
        <p>
          We calculate the Risk Map and the provider suggestions automatically from your input. They are suggestions: whether
          and to whom you send a request is your decision. We make no decision based solely on automated processing that has
          legal or similarly significant effects on you within the meaning of Art. 22 GDPR.
        </p>
      </Section>
      <Section heading={t('privacy.headings.ai')}>
        <p>
          AI features never process raw documents. Personal identifiers are automatically removed or masked before any AI
          processing. In addition, AI processing is technically blocked unless explicit consent exists for the specific
          document and its content is classified as eligible. Content classified as &ldquo;restricted&rdquo; (e.g. health or
          financial identifiers) is excluded from AI processing.
        </p>
      </Section>
      <Section heading={t('privacy.headings.recipients')}>
        <p>
          Hosting: Hostinger (data centre Frankfurt am Main, Germany) · Database/Auth: Supabase (region eu-central-1, Frankfurt) · AI
          services: Scaleway (Generative APIs, data centre Paris, France; open models Mistral Small and Qwen3-Embedding;
          sanitized content only, per section 4; your questions do not leave the EU) · e-mail delivery: Resend (USA) · visitor counts: Plausible, self-hosted by us on the Frankfurt server, without
          cookies. For providers additionally: payments via Stripe and, only if you connect your calendar, Nylas. Data
          processing agreements under Art. 28 GDPR are in place with these providers; for providers outside the EU we rely on
          the EU Commission&apos;s standard contractual clauses or the EU-US Data Privacy Framework where the provider is
          certified. Verified Providers receive your request data only when you direct a request to them.
        </p>
      </Section>
      <Section heading={t('privacy.headings.retention')}>
        <p>
          Account data until account deletion · request data for the duration of the engagement plus statutory retention
          periods · application audit and request logs 90 days · server access logs 30 days · uploaded documents, in their
          sanitized form, 90 days after upload unless you delete them earlier.
        </p>
      </Section>
      <Section heading={t('privacy.headings.rights')}>
        <p>
          You have the right of access (Art. 15), rectification (Art. 16), erasure (Art. 17), restriction (Art. 18), data
          portability (Art. 20) and objection (Art. 21 GDPR), and the right to withdraw any consent at any time with future
          effect. You may lodge a complaint with a data protection supervisory authority, in particular the authority at your
          place of residence or work. As the controller has no establishment in the EU, there is no lead supervisory
          authority.
        </p>
      </Section>
      <Section heading={t('privacy.headings.contact')}>
        <p>
          For privacy inquiries:{' '}
          <a href="mailto:dataprivacy@complihub360.com" className="text-fg-brand underline">dataprivacy@complihub360.com</a>.
        </p>
      </Section>
      </EnglishBody>
    </LegalShell>
  );
}

// ─── Imprint (Impressum) ──────────────────────────────────────────────────────

export function ImprintPage() {
  const { locale } = useParams();
  const { t } = useTranslation('legal');
  const de = locale === 'de';

  if (de) {
    return (
      <LegalShell title={t('imprint.title')} updated={t('imprint.updated')}>
        <DraftBanner />
        <Section heading={t('imprint.headings.provider')}>
          <p>
            Demet Kale (Einzelunternehmerin)
            <br />
            14645 NE 35th St
            <br />
            Bellevue, WA 98007
            <br />
            USA
          </p>
        </Section>
        <Section heading={t('imprint.headings.representedBy')}>
          <p>Demet Kale, Inhaberin</p>
        </Section>
        <Section heading={t('imprint.headings.contact')}>
          <p>
            E-Mail: <a href="mailto:demet@complihub360.com" className="text-fg-brand underline">demet@complihub360.com</a> ·
            Telefon: +1 954 955-2585
          </p>
        </Section>
        <Section heading={t('imprint.headings.register')}>
          <p>
            Kein Registereintrag: Einzelunternehmen nach dem Recht des US-Bundesstaats Washington. Keine
            Umsatzsteuer-Identifikationsnummer.
          </p>
        </Section>
        <Section heading={t('imprint.headings.responsible')}>
          <p>Demet Kale, Anschrift wie oben.</p>
        </Section>
        <Section heading={t('imprint.headings.dispute')}>
          {/* Kein Link zur OS-Plattform mehr: Die EU hat sie am 20.07.2025 eingestellt
              (VO (EU) 2024/3228). Audit 2026-12, L10. */}
          <p>
            Wir sind nicht verpflichtet und nicht bereit, an Streitbeilegungsverfahren vor einer
            Verbraucherschlichtungsstelle teilzunehmen.
          </p>
        </Section>
        <Section heading={t('imprint.headings.notice')}>
          <p>
            CompliHub360 ist eine Orchestrierungsplattform — keine Kanzlei. Rechts-, Steuer- und Regulierungsberatung erbringen
            Verified Provider in eigener beruflicher Verantwortung. Wir erbringen keine Rechtsberatung im Sinne von RDG/StBerG.
          </p>
        </Section>
      </LegalShell>
    );
  }

  return (
    <LegalShell title={t('imprint.title')} updated={t('imprint.updated')}>
      <EnglishBody locale={locale}>
      <DraftBanner />
      <Section heading={t('imprint.headings.provider')}>
        <p>
          Demet Kale (sole proprietor)
          <br />
          14645 NE 35th St
          <br />
          Bellevue, WA 98007
          <br />
          USA
        </p>
      </Section>
      <Section heading={t('imprint.headings.representedBy')}>
        <p>Demet Kale, owner</p>
      </Section>
      <Section heading={t('imprint.headings.contact')}>
        <p>
          E-mail: <a href="mailto:demet@complihub360.com" className="text-fg-brand underline">demet@complihub360.com</a> ·
          Phone: +1 954 955-2585
        </p>
      </Section>
      <Section heading={t('imprint.headings.register')}>
        <p>
          No register entry: sole proprietorship under the law of the US state of Washington. No VAT identification
          number.
        </p>
      </Section>
      <Section heading={t('imprint.headings.responsible')}>
        <p>Demet Kale, address as above.</p>
      </Section>
      <Section heading={t('imprint.headings.dispute')}>
        <p>
          We are neither obliged nor willing to participate in dispute resolution proceedings before a consumer arbitration
          board.
        </p>
      </Section>
      <Section heading={t('imprint.headings.notice')}>
        <p>
          CompliHub360 is an orchestration platform — not a law firm. Legal, tax, and regulatory advice is delivered by
          Verified Providers under their own professional liability.
        </p>
      </Section>
      </EnglishBody>
    </LegalShell>
  );
}

// ─── Terms of Service ─────────────────────────────────────────────────────────
// SCAFFOLD. Sections 2, 3, 4 and 7 describe the system as it actually behaves
// (orchestration not advice, Verified Providers carry their own professional
// liability, SLA windows) and can stand. Everything that is contract substance —
// entity, fees, liability caps, term, governing law — is a [PLACEHOLDER] and MUST
// be drafted by legal counsel. The entity is US-incorporated while customers are
// EU B2B, so venue and consumer-law carve-outs are not a formality.

export function TermsPage() {
  const { locale } = useParams();
  const { t } = useTranslation('legal');
  const de = locale === 'de';

  if (de) {
    return (
      <LegalShell title={t('terms.title')} updated={t('terms.updated')}>
        <DraftBanner />
        <Section heading={t('terms.headings.scope')}>
          <p>
            Diese Bedingungen gelten zwischen Demet Kale, Einzelunternehmerin, Bellevue, WA, USA (&bdquo;CompliHub360&ldquo;) und
            Unternehmen, die die Plattform nutzen. Das Angebot richtet sich ausschließlich an Unternehmer im Sinne des
            § 14 BGB, nicht an Verbraucher. {PLACEHOLDER('Abgrenzung zu abweichenden AGB der Kundenseite')}
          </p>
        </Section>
        <Section heading={t('terms.headings.service')}>
          <p>
            CompliHub360 strukturiert Ihren Geschäftskontext über einen adaptiven Assistenten, berechnet daraus ein
            Risikoprofil auf Basis hinterlegter Quellen und vermittelt Ihnen passende Verified Provider. Gegenstand der
            Leistung ist die Orchestrierung: Strukturierung, Risikodarstellung, Vermittlung und Nachverfolgung der
            Anfrage. Die fachliche Beratung selbst ist nicht Gegenstand dieses Vertrags.
          </p>
        </Section>
        <Section heading={t('terms.headings.noAdvice')}>
          <p>
            CompliHub360 ist keine Kanzlei und keine Steuerberatungsgesellschaft. Wir erbringen keine Rechtsberatung im
            Sinne des RDG und keine Steuerberatung im Sinne des StBerG. Risikodarstellungen und Checklisten sind
            Orientierung, keine verbindliche Auskunft und kein Ersatz für eine Prüfung des Einzelfalls.
          </p>
        </Section>
        <Section heading={t('terms.headings.partners')}>
          <p>
            Verified Provider erbringen ihre Leistungen im eigenen Namen, auf eigene Rechnung und in eigener beruflicher
            Verantwortung. Der Beratungsvertrag kommt unmittelbar zwischen Ihnen und dem Partner zustande; CompliHub360
            ist daran nicht beteiligt und haftet nicht für dessen Leistung.{' '}
            {PLACEHOLDER('Prüf- und Aufnahmekriterien für Anbieter, Folgen bei Ausschluss')}
          </p>
        </Section>
        <Section heading={t('terms.headings.account')}>
          <p>{PLACEHOLDER('Registrierung, Zugangsdaten, Sperrung, Mindestalter/Vertretungsbefugnis')}</p>
        </Section>
        <Section heading={t('terms.headings.fees')}>
          <p>
            {PLACEHOLDER('Preismodell, Abrechnungszeitraum, Fälligkeit, Verzug, Steuern/Reverse-Charge, Erstattungen')}
          </p>
        </Section>
        <Section heading={t('terms.headings.sla')}>
          <p>
            Für vermittelte Anfragen überwacht die Plattform Bestätigungs- und Antwortfristen der Partner und meldet
            Überschreitungen. Die Fristen selbst sowie die Rechtsfolgen einer Überschreitung sind noch festzulegen:{' '}
            {PLACEHOLDER('Fristen, Rechtsfolgen bei Überschreitung')}
          </p>
        </Section>
        <Section heading={t('terms.headings.obligations')}>
          <p>{PLACEHOLDER('Richtigkeit der Angaben, zulässige Nutzung, Rechte an hochgeladenen Inhalten')}</p>
        </Section>
        <Section heading={t('terms.headings.liability')}>
          <p>{PLACEHOLDER('Haftungsmaßstab, Haftungshöchstgrenze, Ausschlüsse, zwingende Haftung')}</p>
        </Section>
        <Section heading={t('terms.headings.term')}>
          <p>{PLACEHOLDER('Laufzeit, Verlängerung, ordentliche und außerordentliche Kündigung, Datenexport nach Ende')}</p>
        </Section>
        <Section heading={t('terms.headings.changes')}>
          <p>{PLACEHOLDER('Änderungsvorbehalt, Ankündigungsfrist, Widerspruchsrecht')}</p>
        </Section>
        <Section heading={t('terms.headings.law')}>
          <p>
            {PLACEHOLDER('Anwendbares Recht und Gerichtsstand — beachten: Betreiberin in den USA, Kunden in der EU')}
          </p>
        </Section>
      </LegalShell>
    );
  }

  return (
    <LegalShell title={t('terms.title')} updated={t('terms.updated')}>
      <DraftBanner />
      <Section heading={t('terms.headings.scope')}>
        <p>
          These terms govern the relationship between Demet Kale, sole proprietor, Bellevue, WA, USA (&ldquo;CompliHub360&rdquo;)
          and businesses using the platform. The service is offered to businesses only, not to consumers.{' '}
          {PLACEHOLDER('treatment of conflicting customer terms')}
        </p>
      </Section>
      <Section heading={t('terms.headings.service')}>
        <p>
          CompliHub360 structures your business context through an adaptive wizard, derives a risk profile from validated
          sources, and matches you with suitable Verified Providers. What we owe is the orchestration: structuring, risk
          presentation, matching, and tracking of the request. The professional advice itself is not part of this contract.
        </p>
      </Section>
      <Section heading={t('terms.headings.noAdvice')}>
        <p>
          CompliHub360 is not a law firm and not a tax advisory firm. Risk presentations and checklists are orientation, not
          binding advice, and no substitute for an assessment of your specific case.
        </p>
      </Section>
      <Section heading={t('terms.headings.partners')}>
        <p>
          Verified Providers act in their own name, for their own account, and under their own professional liability. The
          advisory contract is concluded directly between you and the partner; CompliHub360 is not a party to it and is not
          liable for the partner&apos;s performance. {PLACEHOLDER('vetting criteria, consequences of removal')}
        </p>
      </Section>
      <Section heading={t('terms.headings.account')}>
        <p>{PLACEHOLDER('registration, credentials, suspension, authority to bind the company')}</p>
      </Section>
      <Section heading={t('terms.headings.fees')}>
        <p>{PLACEHOLDER('pricing model, billing period, due dates, late payment, taxes/reverse charge, refunds')}</p>
      </Section>
      <Section heading={t('terms.headings.sla')}>
        <p>
          For matched requests, the platform monitors partner confirmation and response windows and flags breaches. The
          windows themselves and the consequences of a breach are still to be set:{' '}
          {PLACEHOLDER('response windows, consequences of breach')}
        </p>
      </Section>
      <Section heading={t('terms.headings.obligations')}>
        <p>{PLACEHOLDER('accuracy of input, acceptable use, rights in uploaded content')}</p>
      </Section>
      <Section heading={t('terms.headings.liability')}>
        <p>{PLACEHOLDER('standard of liability, cap, exclusions, mandatory liability')}</p>
      </Section>
      <Section heading={t('terms.headings.term')}>
        <p>{PLACEHOLDER('term, renewal, termination for convenience and for cause, data export on exit')}</p>
      </Section>
      <Section heading={t('terms.headings.changes')}>
        <p>{PLACEHOLDER('right to amend, notice period, right to object')}</p>
      </Section>
      <Section heading={t('terms.headings.law')}>
        <p>
          {PLACEHOLDER('governing law and venue — note: operator based in the US, customers in the EU')}
        </p>
      </Section>
    </LegalShell>
  );
}

// ─── Cookie & Storage Policy ──────────────────────────────────────────────────
// Unlike the other three, this page is substantive rather than a scaffold: it
// describes verifiable behaviour. The app sets no cookies at all (no
// document.cookie anywhere); it only writes localStorage/sessionStorage. The
// key list below was taken from the code and must be kept in step with it —
// grep for localStorage./sessionStorage. before editing. The one genuinely
// legal call, whether each entry is "strictly necessary" under §25 TDDDG /
// ePrivacy, is our own assessment (all necessary, no consent) and is flagged
// as such on the page; counsel has not reviewed it. The open questions for
// counsel (per-key classification, third parties, contact) are in
// docs/legal/speicher-seite-2026-10-pruefauftrag.md.

// ES und TR kamen am 06.12.2026 dazu (UI-Check 29.11.: Tabelle nur DE/EN). Der
// Fliesstext der Seite bleibt fuer ES und TR englisch wie auf den anderen
// Rechtsseiten; uebersetzt ist nur diese Tabelle, weil sie Verhalten beschreibt
// und keine Rechtsauffassung. Wortwahl nach den Sprachdateien (Knopftexte
// woertlich: common:states.actions.*, auth:setPassword.later).
type StorageLang = 'en' | 'de' | 'es' | 'tr';
const STORAGE_LANGS: readonly StorageLang[] = ['en', 'de', 'es', 'tr'];
const STORAGE_HEAD: Record<StorageLang, { key: string; storage: string; purpose: string }> = {
  en: { key: 'Key', storage: 'Storage', purpose: 'Purpose' },
  de: { key: 'Schlüssel', storage: 'Ablage', purpose: 'Zweck' },
  es: { key: 'Clave', storage: 'Almacenamiento', purpose: 'Finalidad' },
  tr: { key: 'Anahtar', storage: 'Depolama', purpose: 'Amaç' },
};

const STORAGE_KEYS: ({ name: string; scope: 'local' | 'session' } & Record<StorageLang, string>)[] = [
  // Anmeldung: schreibt das Supabase-SDK selbst (lib/supabase.ts, persistSession,
  // flowType 'pkce'); „…" steht fuer die Projektkennung im Namen.
  { name: 'sb-…-auth-token', scope: 'local',
    en: 'Your sign-in. Keeps you signed in and is sent with each request so we know it is you. Removed when you sign out.',
    de: 'Ihre Anmeldung. Hält Sie angemeldet und wird bei jeder Anfrage mitgeschickt, damit wir wissen, dass Sie es sind. Wird beim Abmelden entfernt.',
    es: 'Su inicio de sesión. Mantiene su sesión iniciada y se envía con cada solicitud para que sepamos que es usted. Se elimina al cerrar sesión.',
    tr: 'Oturum bilginiz. Oturumunuzu açık tutar ve siz olduğunuzu bilmemiz için her istekle birlikte gönderilir. Çıkış yaptığınızda silinir.' },
  { name: 'sb-…-auth-token-code-verifier', scope: 'local',
    en: 'A one-time check value while you sign in with an e-mail link. Used once to complete the sign-in.',
    de: 'Ein einmaliger Prüfwert, während Sie sich per E-Mail-Link anmelden. Wird einmal verwendet, um die Anmeldung abzuschließen.',
    es: 'Un valor de comprobación de un solo uso mientras inicia sesión con un enlace por correo electrónico. Se usa una vez para completar el inicio de sesión.',
    tr: 'E-posta bağlantısıyla giriş yaparken kullanılan tek seferlik bir doğrulama değeri. Girişi tamamlamak için bir kez kullanılır.' },
  { name: 'ch360_logout_at', scope: 'local',
    en: 'When you last signed out, so other open tabs do not mistake it for an expired session. Only read for ten seconds.',
    de: 'Zeitpunkt Ihrer letzten Abmeldung, damit andere offene Tabs sie nicht für eine abgelaufene Sitzung halten. Wird nur zehn Sekunden lang ausgewertet.',
    es: 'El momento en que cerró sesión por última vez, para que otras pestañas abiertas no confundan ese cierre con una sesión caducada. Solo se tiene en cuenta durante diez segundos.',
    tr: 'En son ne zaman çıkış yaptığınız; böylece açık olan diğer sekmeler bunu süresi dolmuş bir oturum sanmaz. Yalnızca on saniye boyunca dikkate alınır.' },
  { name: 'ch360_return_to', scope: 'local',
    en: 'The page you were on when your session expired, so you return there after signing in. Deleted once used, ignored after one hour.',
    de: 'Die Seite, auf der Ihre Sitzung abgelaufen ist, damit Sie nach der Anmeldung dorthin zurückkehren. Wird nach Gebrauch gelöscht und nach einer Stunde nicht mehr beachtet.',
    es: 'La página en la que estaba cuando caducó su sesión, para que vuelva a ella después de iniciar sesión. Se elimina una vez usada y se ignora pasada una hora.',
    tr: 'Oturumunuzun süresi dolduğunda bulunduğunuz sayfa; giriş yaptıktan sonra oraya dönmeniz için. Kullanıldıktan sonra silinir, bir saat sonra dikkate alınmaz.' },
  { name: 'ch360_session_expired', scope: 'session',
    en: 'A note that your session has expired, with your e-mail address, so the sign-in page can say so and fill in the address. Cleared when you close the tab.',
    de: 'Ein Hinweis, dass Ihre Sitzung abgelaufen ist, mit Ihrer E-Mail-Adresse, damit die Anmeldeseite das sagen und die Adresse vorbelegen kann. Wird beim Schließen des Tabs verworfen.',
    es: 'Un aviso de que su sesión ha caducado, con su dirección de correo electrónico, para que la página de inicio de sesión pueda indicarlo y rellenar la dirección de antemano. Se borra al cerrar la pestaña.',
    tr: 'Oturumunuzun süresinin dolduğuna dair, e-posta adresinizi de içeren bir not; böylece giriş sayfası bunu belirtebilir ve adresi önceden doldurabilir. Sekmeyi kapattığınızda silinir.' },
  // components/user/SetPasswordPrompt.tsx (Canvas-Wahl L3-A, 28.11.2026).
  { name: 'ch360_pw_prompt_later', scope: 'local',
    en: 'A note that you chose “Later” when asked to set a password, with your account ID and the time of that sign-in, so the window stays closed until your next sign-in.',
    de: 'Ein Hinweis, dass Sie beim Festlegen eines Passworts „Später“ gewählt haben, mit Ihrer Kontokennung und dem Zeitpunkt dieser Anmeldung, damit das Fenster bis zur nächsten Anmeldung geschlossen bleibt.',
    es: 'Un aviso de que eligió «Más tarde» cuando se le pidió establecer una contraseña, con el identificador de su cuenta y el momento de ese inicio de sesión, para que la ventana permanezca cerrada hasta su próximo inicio de sesión.',
    tr: 'Şifre belirlemeniz istendiğinde “Daha sonra” seçeneğini seçtiğinize dair, hesap kimliğinizi ve o girişin zamanını içeren bir not; böylece pencere bir sonraki girişinize kadar kapalı kalır.' },
  { name: 'ch360_beta_declined', scope: 'session',
    en: 'A note that you declined the beta agreement, so the Risk Map can explain what works without it. Cleared when you dismiss the notice or close the tab.',
    de: 'Ein Hinweis, dass Sie die Beta-Vereinbarung abgelehnt haben, damit die Risk Map sagen kann, was ohne sie geht. Wird verworfen, wenn Sie den Hinweis oder den Tab schließen.',
    es: 'Un aviso de que rechazó el acuerdo de la beta, para que la Risk Map pueda explicar qué funciona sin él. Se borra cuando descarta el aviso o cierra la pestaña.',
    tr: 'Beta sözleşmesini reddettiğinize dair bir not; böylece Risk Map onsuz nelerin çalıştığını açıklayabilir. Bildirimi ya da sekmeyi kapattığınızda silinir.' },
  { name: 'ch360_last_profile', scope: 'local',
    en: 'Your most recent wizard answers, so the Risk Map can be restored when you come back.',
    de: 'Ihre zuletzt im Assistenten gemachten Angaben, damit die Risk Map beim Wiederkommen erhalten bleibt.',
    es: 'Sus respuestas más recientes en el asistente, para que su Risk Map siga disponible cuando vuelva.',
    tr: 'Sihirbazdaki en son yanıtlarınız; geri döndüğünüzde Risk Map\'iniz korunsun diye.' },
  { name: 'ch360_guest_key', scope: 'local',
    en: 'A random identifier that lets sessions be saved before you register. Not linked to a name or e-mail.',
    de: 'Eine Zufallskennung, mit der Sitzungen schon vor der Registrierung gespeichert werden. Ohne Bezug zu Name oder E-Mail.',
    es: 'Un identificador aleatorio que permite guardar sesiones antes de que se registre. No está vinculado a un nombre ni a un correo electrónico.',
    tr: 'Kaydolmadan önce oturumların kaydedilmesini sağlayan rastgele bir tanımlayıcı. Bir ad ya da e-posta ile ilişkilendirilmez.' },
  { name: 'ch360_adopted_for', scope: 'local',
    en: 'Records that a guest session has already been transferred to your account, to avoid doing it twice.',
    de: 'Hält fest, dass eine Gast-Sitzung bereits Ihrem Konto zugeordnet wurde, damit das nicht doppelt geschieht.',
    es: 'Registra que una sesión de invitado ya se ha transferido a su cuenta, para que no se transfiera dos veces.',
    tr: 'Bir misafir oturumunun hesabınıza zaten aktarıldığını kaydeder; böylece aktarım iki kez yapılmaz.' },
  { name: 'ch360_keep_waiting', scope: 'local',
    en: 'Requests for which you chose “Keep Waiting”, so that reminder stays hidden. Only in this browser.',
    de: 'Anfragen, bei denen Sie „Weiter warten“ gewählt haben, damit dieser Hinweis ausgeblendet bleibt. Nur in diesem Browser.',
    es: 'Solicitudes en las que eligió «Seguir esperando», para que ese aviso permanezca oculto. Solo en este navegador.',
    tr: '“Beklemeye devam et” seçeneğini seçtiğiniz talepler; böylece o not gizli kalır. Yalnızca bu tarayıcıda.' },
  // components/results/AreaInfoNeeded.tsx (Canvas-Wahl 5A, 28.11.2026).
  { name: 'ch360_info_later', scope: 'local',
    en: 'Areas of a Risk Map for which you chose “Do This Later”, so that note stays folded into one line. Only in this browser.',
    de: 'Bereiche einer Risk Map, bei denen Sie „Später erledigen“ gewählt haben, damit dieser Hinweis auf eine Zeile eingeklappt bleibt. Nur in diesem Browser.',
    es: 'Áreas de una Risk Map en las que eligió «Hacerlo más tarde», para que esa nota permanezca contraída en una sola línea. Solo en este navegador.',
    tr: 'Bir Risk Map içinde “Daha sonra yap” seçeneğini seçtiğiniz alanlar; böylece o not tek satıra katlanmış kalır. Yalnızca bu tarayıcıda.' },
  { name: 'ch360_booking_confirmed_<id>', scope: 'session',
    en: 'The confirmation of a booking you have just made, including your message, so the page survives a reload. Cleared when you close the tab.',
    de: 'Die Bestätigung einer gerade getätigten Buchung samt Ihrer Nachricht, damit die Seite ein Neuladen übersteht. Wird beim Schließen des Tabs verworfen.',
    es: 'La confirmación de una reserva que acaba de hacer, incluido su mensaje, para que no se pierda al recargar la página. Se borra al cerrar la pestaña.',
    tr: 'Az önce aldığınız bir randevunun, mesajınızı da içeren onayı; böylece sayfa yeniden yüklendiğinde kaybolmaz. Sekmeyi kapattığınızda silinir.' },
  { name: 'ch360-theme', scope: 'local',
    en: 'Your light/dark mode choice.',
    de: 'Ihre Auswahl zwischen hellem und dunklem Erscheinungsbild.',
    es: 'Su elección entre modo claro y oscuro.',
    tr: 'Açık ve koyu görünüm arasındaki seçiminiz.' },
  { name: 'i18nextLng', scope: 'local',
    en: 'Your language choice, so it survives a page reload.',
    de: 'Ihre Sprachwahl, damit sie einen Seitenwechsel übersteht.',
    es: 'Su elección de idioma, para que se conserve al recargar la página.',
    tr: 'Dil seçiminiz; sayfa yeniden yüklendiğinde korunması için.' },
  { name: 'ch360_assistant', scope: 'local',
    en: 'Switch for the VAT assistant, set only if you open a link carrying that parameter.',
    de: 'Schalter für den USt-Assistenten, wird nur gesetzt, wenn Sie einen Link mit diesem Parameter öffnen.',
    es: 'Interruptor del Asistente de IVA; solo se establece si abre un enlace que contiene ese parámetro.',
    tr: 'KDV Asistanı için açma/kapama anahtarı; yalnızca bu parametreyi içeren bir bağlantıyı açarsanız kaydedilir.' },
  { name: 'ch360_rule_preview', scope: 'local',
    en: 'Switch for a test view of checks that are not released yet. Set only on our test sites, and only if you open a link carrying that parameter.',
    de: 'Schalter für eine Testansicht noch nicht freigegebener Prüfpunkte. Wird nur auf unseren Testseiten gesetzt und nur, wenn Sie einen Link mit diesem Parameter öffnen.',
    es: 'Interruptor de una vista de prueba de comprobaciones que aún no están aprobadas. Solo se establece en nuestros sitios de prueba, y solo si abre un enlace que contiene ese parámetro.',
    tr: 'Henüz onaylanmamış kontrollerin test görünümü için açma/kapama anahtarı. Yalnızca test sitelerimizde ve yalnızca bu parametreyi içeren bir bağlantıyı açarsanız kaydedilir.' },
  { name: 'c360_nav_domains_open', scope: 'local',
    en: 'Whether the compliance areas in the side menu are expanded.',
    de: 'Ob die Compliance-Bereiche im Seitenmenü aufgeklappt sind.',
    es: 'Si las áreas de cumplimiento del menú lateral están desplegadas.',
    tr: 'Yan menüdeki uyum alanlarının açık olup olmadığı.' },
  { name: 'c360_chunk_reload_at', scope: 'session',
    en: 'When the page last reloaded itself after an update, so it never does so in a loop. Cleared when you close the tab.',
    de: 'Zeitpunkt, zu dem sich die Seite nach einem Update zuletzt selbst neu geladen hat, damit das nie in einer Schleife geschieht. Wird beim Schließen des Tabs verworfen.',
    es: 'El momento en que la página se recargó por sí sola por última vez tras una actualización, para que nunca lo haga en bucle. Se borra al cerrar la pestaña.',
    tr: 'Sayfanın bir güncellemeden sonra kendini en son ne zaman yeniden yüklediği; böylece bu hiçbir zaman döngüye girmez. Sekmeyi kapattığınızda silinir.' },
  { name: 'complihub360.compliance.country', scope: 'session',
    en: 'The country you selected on the compliance areas page. Cleared when you close the tab.',
    de: 'Das auf der Seite „Compliance-Bereiche" gewählte Land. Wird beim Schließen des Tabs verworfen.',
    es: 'El país que seleccionó en la página de áreas de cumplimiento. Se borra al cerrar la pestaña.',
    tr: 'Uyum alanları sayfasında seçtiğiniz ülke. Sekmeyi kapattığınızda silinir.' },
  { name: 'demo_is_logged_in, demo_user_role, demo_user_name', scope: 'local',
    en: 'Demo login state. Only written in demo mode, never in the production build. There, the role is sent along with requests.',
    de: 'Zustand des Demo-Logins. Wird nur im Demo-Modus geschrieben, nie im Produktivstand. Dort wird die Rolle bei Anfragen mitgeschickt.',
    es: 'Estado del inicio de sesión de demostración. Solo se escribe en el modo demo, nunca en la versión de producción. En ese modo, el rol se envía junto con las solicitudes.',
    tr: 'Demo girişinin durumu. Yalnızca demo modunda yazılır, canlı sürümde asla yazılmaz. Demo modunda rol, isteklerle birlikte gönderilir.' },
];

// Unter sm steht jeder Eintrag als Block: Schluessel, Ablage, Zweck untereinander.
// Als dreispaltige Tabelle blieb der Zweck-Spalte auf dem Telefon die Breite
// eines Buchstabens — der Text, um den es auf dieser Seite geht, lief als
// senkrechte Zeichenkette aus dem Bild (UI-Check 2026-11-29). Es bleibt EINE
// Tabelle: die Zellen werden per CSS umgestellt, die Kopfzeile ist unter sm
// nur fuer Screenreader da, und ab sm sieht alles aus wie vorher.
function StorageTable({ lang }: { lang: StorageLang }) {
  const head = STORAGE_HEAD[lang];
  return (
    // lang: die Tabelle steht in der Sprache der Seite, auch wenn der Text drumherum englisch ist.
    <div lang={lang} className="sm:overflow-x-auto">
      <table className="block w-full border-collapse text-left text-[13px] sm:table">
        <thead className="max-sm:sr-only">
          <tr className="border-b border-stroke-subtle text-fg-tertiary">
            <th className="py-2 pr-4 font-medium">{head.key}</th>
            <th className="py-2 pr-4 font-medium">{head.storage}</th>
            <th className="py-2 font-medium">{head.purpose}</th>
          </tr>
        </thead>
        <tbody className="block sm:table-row-group">
          {STORAGE_KEYS.map((k) => (
            <tr key={k.name} className="block border-b border-stroke-subtle/60 py-3 align-top sm:table-row sm:py-0">
              <td className="block break-words font-mono text-[12px] text-fg sm:table-cell sm:py-2.5 sm:pr-4">{k.name}</td>
              <td className="block whitespace-nowrap text-[12px] text-fg-tertiary sm:table-cell sm:py-2.5 sm:pr-4 sm:text-[13px]">
                {k.scope === 'local' ? 'localStorage' : 'sessionStorage'}
              </td>
              <td className="mt-1.5 block text-fg-secondary sm:mt-0 sm:table-cell sm:py-2.5">{k[lang]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CookiePage() {
  const { locale } = useParams();
  const { t } = useTranslation('legal');
  const de = locale === 'de';

  if (de) {
    return (
      <LegalShell title={t('cookies.title')} updated={t('cookies.updated')}>
        <DraftBanner />
        <Section heading={t('cookies.headings.summary')}>
          <p>
            Diese Website setzt <strong className="text-fg">keine Cookies</strong> — weder eigene noch solche Dritter, weder
            zur Analyse noch zur Werbung. Es gibt daher auch kein Cookie-Banner. Gespeichert wird ausschließlich im lokalen
            Speicher Ihres Browsers, und zwar nur, was die Anwendung zum Funktionieren braucht.
          </p>
        </Section>
        <Section heading={t('cookies.headings.noCookies')}>
          <p>
            Wir binden kein Tracking, keine Werbenetzwerke und keine Analyse-Dienste ein, die Cookies setzen würden. Ihr
            Verhalten auf der Seite wird nicht über Sitzungen oder Websites hinweg verfolgt. Für Besuchszahlen nutzen wir
            eine selbst betriebene Plausible-Instanz: Sie setzt keine Cookies und legt nichts in Ihrem Browser ab.
          </p>
        </Section>
        <Section heading={t('cookies.headings.storage')}>
          <p>
            Die folgenden Einträge legt die Anwendung in Ihrem Browser ab. Zwei davon werden bei Anfragen mitgeschickt, weil
            das ihre Aufgabe ist: Ihre Anmeldung und die Gast-Kennung. Alle anderen verlassen Ihr Gerät nicht — außer den
            Demo-Einträgen, die es nur im Demo-Modus gibt.
          </p>
          <StorageTable lang="de" />
        </Section>
        <Section heading={t('cookies.headings.purposes')}>
          <p>
            Alle Einträge dienen dem Betrieb: Sie halten Sie angemeldet, bringen Sie nach einer abgelaufenen Sitzung an die
            richtige Stelle zurück, erhalten Ihre Eingaben über einen Seitenwechsel hinweg, merken sich Ihre Sprach- und
            Darstellungswahl und ermöglichen es, eine Sitzung schon vor der Registrierung zu speichern. Kein Eintrag dient
            der Reichweitenmessung, der Profilbildung oder der Werbung.
          </p>
        </Section>
        <Section heading={t('cookies.headings.consent')}>
          <p>
            Die Speicherung auf Ihrem Endgerät richtet sich nach § 25 TDDDG. Welche der oben genannten Einträge als
            unbedingt erforderlich sind, haben wir je Eintrag geprüft: Alle oben genannten Einträge dienen ausschließlich
            dazu, eine von Ihnen ausdrücklich gewünschte Funktion bereitzustellen (Anmeldung, Sprach- und Darstellungswahl,
            Erhalt Ihrer Eingaben, Speichern vor der Registrierung). Sie sind damit unbedingt erforderlich im Sinne von
            § 25 Abs. 2 Nr. 2 TDDDG; eine Einwilligung holen wir deshalb nicht ein. Diese Einstufung ist unsere eigene und
            nicht anwaltlich geprüft.
          </p>
        </Section>
        <Section heading={t('cookies.headings.manage')}>
          <p>
            Sie können diese Daten jederzeit selbst entfernen, indem Sie in Ihrem Browser die Website-Daten für diese Domain
            löschen (in den meisten Browsern unter Einstellungen &rsaquo; Datenschutz &rsaquo; Website-Daten). Danach
            starten Sie ohne gespeicherte Angaben und sind abgemeldet, gespeicherte Sitzungen sind über Ihr Konto weiterhin
            erreichbar. Die Einträge mit sessionStorage verschwinden ohnehin, sobald Sie den Tab schließen.
          </p>
        </Section>
        <Section heading={t('cookies.headings.thirdParty')}>
          <p>
            Wir binden keine Inhalte Dritter ein: keine Karten, keine Videos, keine Schriften von fremden Servern.
            Schriftarten und Symbole liefern wir von unserem eigenen Server aus. Beim bloßen Aufruf dieser Website geht
            Ihre IP-Adresse deshalb nur an unseren Hosting-Anbieter. Während Sie sich anmelden und solange Sie angemeldet
            sind, verbindet sich Ihr Browser zusätzlich mit unserem Anmeldedienst Supabase (Frankfurt). Für eine Zahlung
            und für die Kalenderverbindung wechseln Sie auf eine Seite von Stripe bzw. Nylas, nur wenn Sie das selbst
            auslösen (siehe Datenschutzerklärung).
          </p>
        </Section>
        <Section heading={t('cookies.headings.contact')}>
          <p>
            Fragen zu dieser Seite beantworten wir unter{' '}
            <a href="mailto:dataprivacy@complihub360.com" className="text-fg-brand underline">dataprivacy@complihub360.com</a>.
          </p>
        </Section>
      </LegalShell>
    );
  }

  return (
    <LegalShell title={t('cookies.title')} updated={t('cookies.updated')}>
      <EnglishBody locale={locale}>
      <DraftBanner />
      <Section heading={t('cookies.headings.summary')}>
        <p>
          This site sets <strong className="text-fg">no cookies</strong> — none of our own, none from third parties, none for
          analytics or advertising. That is also why you see no cookie banner. The only thing we write is your browser&apos;s
          local storage, and only what the application needs in order to work.
        </p>
      </Section>
      <Section heading={t('cookies.headings.noCookies')}>
        <p>
          We embed no tracking, no ad networks, and no analytics services that would set cookies. Your behaviour is not
          followed across sessions or across sites. For visitor numbers we use a self-hosted Plausible instance: it sets no
          cookies and stores nothing in your browser.
        </p>
      </Section>
      <Section heading={t('cookies.headings.storage')}>
        <p>
          The application stores the following entries in your browser. Two of them are sent along with requests, because
          that is their job: your sign-in and the guest key. All others stay on your device, apart from the demo entries,
          which only exist in demo mode.
        </p>
        {/* ES und TR: der Text drumherum bleibt englisch, die Tabelle steht in der Sprache der Seite. */}
        <StorageTable lang={STORAGE_LANGS.find((l) => l === locale) ?? 'en'} />
      </Section>
      <Section heading={t('cookies.headings.purposes')}>
        <p>
          Every entry serves operation: keeping you signed in, bringing you back to the right place after an expired session,
          keeping your input across a page change, remembering your language and appearance choice, and letting a session be
          saved before you register. None of them is used for audience measurement, profiling, or advertising.
        </p>
      </Section>
      <Section heading={t('cookies.headings.consent')}>
        <p>
          Storing information on your device is governed by §&nbsp;25 TDDDG (implementing the ePrivacy Directive). Which of
          the entries above count as strictly necessary we have assessed entry by entry: every entry listed serves solely
          to provide a function you explicitly asked for (signing in, language and appearance choice, keeping your input,
          saving before registration). They are therefore strictly necessary within the meaning of §&nbsp;25(2) no. 2
          TDDDG, and we do not ask for consent. This is our own assessment and has not been reviewed by legal counsel.
        </p>
      </Section>
      <Section heading={t('cookies.headings.manage')}>
        <p>
          You can remove this data yourself at any time by clearing the site data for this domain in your browser (in most
          browsers under Settings &rsaquo; Privacy &rsaquo; Site data). You will then start with nothing stored and signed out;
          sessions you saved remain reachable through your account. The sessionStorage entries disappear as soon as you close
          the tab.
        </p>
      </Section>
      <Section heading={t('cookies.headings.thirdParty')}>
        <p>
          We embed no third-party content: no maps, no videos, no fonts from external servers. Fonts and icons are
          served from our own server. Simply visiting this website therefore sends your IP address only to our hosting
          provider. While you sign in and for as long as you are signed in, your browser also connects to our sign-in
          service Supabase (Frankfurt). For a payment and for connecting a calendar you move to a Stripe or Nylas page,
          only when you start it yourself (see the privacy policy).
        </p>
      </Section>
      <Section heading={t('cookies.headings.contact')}>
        <p>
          Questions about this page:{' '}
          <a href="mailto:dataprivacy@complihub360.com" className="text-fg-brand underline">dataprivacy@complihub360.com</a>.
        </p>
      </Section>
      </EnglishBody>
    </LegalShell>
  );
}
