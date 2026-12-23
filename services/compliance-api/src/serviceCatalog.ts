import type { IncomingMessage, ServerResponse } from 'node:http';
import { structuredLog } from '@complihub360/types';
import { detailSpecsForCatalog } from './serviceDetails.js';

// ─── Leistungskatalog fuer die Auswahl im Anbieter-Dossier ───────────────────
//
// Befund aus dem Nachtest P01 (28.11.2026): "Add service" war ein Freitextfeld
// fuer den internen Code. Wer "tax" tippte, bekam nichts; angenommen wurde nur
// der exakte Code aus dem Beispiel. Jetzt liefert die API den Katalog, die
// Seite laesst suchen und waehlen, und gespeichert wird derselbe Code, den
// Wizard und Matching benutzen (service_categories.code).
//
//   GET /api/v1/service-catalog   (angemeldet)
//
// Die Namen kommen aus service_categories.label_en. Die SUCHBEGRIFFE unten
// sind ein erster Entwurf, damit die Suche auch Abkuerzungen und gelaeufige
// Woerter findet (auch deutsche, spanische und tuerkische). Sie sind keine
// fachliche Aussage und keine Uebersetzung der Leistungsnamen; die
// Mitgruenderin ergaenzt und korrigiert sie. Ein Code ohne Eintrag ist
// trotzdem ueber seinen Namen und seinen Bereich auffindbar.

export const SERVICE_KEYWORDS: Record<string, string[]> = {
    'tax-vat.registrations': ['vat registration', 'vat number', 'vat id', 'tax registration', 'umsatzsteuer', 'ust-idnr', 'steuerliche registrierung', 'registro iva', 'kdv kaydı'],
    'tax-vat.returns': ['vat return', 'vat filing', 'tax return', 'declaration', 'umsatzsteuervoranmeldung', 'voranmeldung', 'steuererklärung', 'declaración iva', 'kdv beyannamesi'],
    'tax-vat.oss-ioss': ['oss', 'ioss', 'one stop shop', 'import one stop shop', 'distance selling', 'fernverkauf'],
    'tax-vat.fiscal-representation': ['fiscal representative', 'tax representative', 'fiskalvertreter', 'fiskalvertretung', 'representante fiscal', 'mali temsilci'],
    'tax-vat.deregistration': ['deregister', 'cancel vat', 'close vat number', 'abmeldung', 'baja iva'],
    'tax-vat.transaction-review': ['transaction review', 'invoice review', 'vat treatment', 'supply chain review', 'rechnungsprüfung'],
    'tax-vat.threshold-monitoring': ['threshold', 'distance selling threshold', 'nexus', 'sales tax nexus', 'lieferschwelle', 'umbral'],
    'product-packaging.packaging': ['packaging', 'lucid', 'verpackg', 'verpackungsgesetz', 'verpackung', 'packaging act', 'envases', 'ambalaj'],
    'product-packaging.reporting': ['epr', 'extended producer responsibility', 'epr report', 'mengenmeldung', 'volume report'],
    'product-packaging.take-back': ['take back', 'return scheme', 'rücknahme', 'recycling scheme', 'dual system', 'duales system'],
    'product-packaging.eco-fees': ['eco fee', 'eco-contribution', 'eco-participation', 'triman', 'ökobeitrag'],
    'product-packaging.authorized-rep': ['authorised representative', 'authorized representative', 'bevollmächtigter', 'representante autorizado', 'yetkili temsilci'],
    'data-privacy.assessments': ['gdpr', 'dsgvo', 'privacy audit', 'gap analysis', 'datenschutz', 'rgpd', 'kvkk'],
    'data-privacy.notices': ['privacy policy', 'privacy notice', 'datenschutzerklärung', 'política de privacidad', 'gizlilik politikası'],
    'data-privacy.ropa': ['ropa', 'record of processing', 'verarbeitungsverzeichnis', 'article 30'],
    'data-privacy.dpia': ['dpia', 'impact assessment', 'datenschutz-folgenabschätzung', 'dsfa'],
    'data-privacy.dpa': ['dpa', 'data processing agreement', 'auftragsverarbeitung', 'avv', 'processor agreement'],
    'data-privacy.transfers': ['international transfer', 'scc', 'standard contractual clauses', 'third country', 'drittland', 'transfer impact assessment'],
    'data-privacy.rights-requests': ['dsar', 'subject access request', 'right to erasure', 'auskunftsersuchen', 'betroffenenrechte'],
    'data-privacy.breach-support': ['data breach', 'breach notification', 'datenpanne', 'incident', '72 hours'],
    'marketing-seo.cookies': ['cookie', 'cookie banner', 'tracking', 'ttdsg', 'eprivacy', 'pixel'],
    'marketing-seo.consent': ['consent', 'cmp', 'consent management', 'einwilligung', 'opt-in'],
    'marketing-seo.email-sms': ['email marketing', 'newsletter', 'sms', 'can-spam', 'double opt-in', 'uwg'],
    'marketing-seo.advertising-claims': ['advertising', 'claims', 'green claims', 'misleading advertising', 'werbeaussagen', 'health claims'],
    'marketing-seo.influencer-affiliate': ['influencer', 'affiliate', 'disclosure', 'sponsored', 'werbekennzeichnung'],
    'marketing-seo.suppression': ['suppression list', 'unsubscribe', 'opt-out', 'abmeldeliste', 'do not contact'],
    'corporate-structure.formation': ['incorporation', 'company formation', 'gmbh', 'llc', 'gründung', 'constitución', 'şirket kuruluşu'],
    'corporate-structure.qualification': ['foreign qualification', 'branch', 'zweigniederlassung', 'register abroad', 'sucursal'],
    'corporate-structure.annual-filings': ['annual report', 'annual return', 'jahresabschluss', 'annual filing', 'cuentas anuales'],
    'corporate-structure.ownership-filings': ['beneficial owner', 'ubo', 'transparency register', 'transparenzregister', 'boi'],
    'corporate-structure.registered-agent': ['registered agent', 'registered office', 'zustellungsbevollmächtigter', 'domicile'],
    'corporate-structure.restructuring': ['restructuring', 'merger', 'conversion', 'umwandlung', 'reorganisation'],
    'corporate-structure.closure': ['dissolution', 'liquidation', 'wind down', 'auflösung', 'löschung'],
    'product-compliance.gpsr': ['gpsr', 'general product safety', 'produktsicherheit', 'product safety regulation'],
    'product-compliance.ce-marking': ['ce', 'ce mark', 'declaration of conformity', 'konformitätserklärung', 'ukca'],
    'product-compliance.testing': ['lab test', 'product test', 'laboratory', 'prüfung', 'prüflabor'],
    'product-compliance.documentation': ['technical file', 'technical documentation', 'technische dokumentation', 'risk assessment'],
    'product-compliance.labeling': ['label', 'labelling', 'kennzeichnung', 'etikett', 'etiquetado'],
    'product-compliance.responsible-person': ['responsible person', 'eu responsible person', 'verantwortliche person', 'eu rep', 'economic operator'],
    'product-compliance.recalls': ['recall', 'rückruf', 'safety gate', 'withdrawal', 'corrective action'],
    'logistics-customs.customs-registration': ['eori', 'customs registration', 'zollnummer', 'importer of record'],
    'logistics-customs.classification': ['hs code', 'tariff', 'taric', 'zolltarifnummer', 'classification', 'commodity code'],
    'logistics-customs.declarations': ['customs declaration', 'import declaration', 'zollanmeldung', 'atlas', 'export declaration'],
    'logistics-customs.broker': ['customs broker', 'zollagent', 'zollspediteur', 'agente de aduanas', 'gümrük müşaviri'],
    'logistics-customs.import-export': ['import', 'export', 'einfuhr', 'ausfuhr', 'incoterms', 'ddp'],
    'logistics-customs.3pl': ['3pl', 'fulfilment', 'fulfillment', 'logistics provider', 'fba'],
    'logistics-customs.warehousing': ['warehouse', 'storage', 'lager', 'lagerung', 'almacén', 'depo'],
    'environment.weee': ['weee', 'elektrog', 'electronic waste', 'elektroaltgeräte', 'ear', 'stiftung ear'],
    'environment.batteries': ['battery', 'batterien', 'battg', 'battery regulation', 'pilas'],
    'environment.reach': ['reach', 'svhc', 'rohs', 'chemicals', 'substances', 'chemikalien', 'scip'],
};

export interface CategoryRow { code: string; parent_code: string | null; label_en: string; active?: boolean | null; sort_order?: number | null }

export interface CatalogService { code: string; area_code: string; area_label: string; label: string; keywords: string[] }
export interface Catalog { areas: Array<{ code: string; label: string }>; services: CatalogService[] }

const CODE_SHAPE = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)+$/;

/** Der Name, unter dem eine freigegebene Leistung erscheinen darf — nie ein
 *  Code. Traegt eine Zeile den Code auch als Namen (Beta-Befund 2026-12-11:
 *  "tax-vat.returns" stand als Fachgebiet auf der Anbieterkarte), gilt die
 *  Bezeichnung aus der Taxonomie. Fehlt auch die, entfaellt der Eintrag:
 *  lieber ein Fachgebiet weniger als ein interner Schluessel in der Oberflaeche. */
export function visibleServiceName(
    row: { service_name?: string | null; service_code?: string | null },
    labelByCode?: ReadonlyMap<string, string>,
): string | null {
    const looksLikeCode = (v: string) => v === row.service_code || CODE_SHAPE.test(v);
    const name = (row.service_name ?? '').trim();
    if (name && !looksLikeCode(name)) return name;
    const label = (row.service_code ? labelByCode?.get(row.service_code) ?? '' : '').trim();
    return label && !looksLikeCode(label) ? label : null;
}

/** Rein: aus den Zeilen der Taxonomie wird die Liste fuer die Auswahl.
 *  Nur aktive Unterkategorien unter einem aktiven Bereich, in Katalogreihenfolge. */
export function catalogFrom(rows: CategoryRow[], keywords: Record<string, string[]> = SERVICE_KEYWORDS): Catalog {
    const live = rows.filter((r) => r.active !== false);
    const order = (a: CategoryRow, b: CategoryRow) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.code.localeCompare(b.code);
    const areas = live.filter((r) => !r.parent_code).sort(order);
    const services: CatalogService[] = [];
    for (const area of areas) {
        for (const s of live.filter((r) => r.parent_code === area.code).sort(order)) {
            services.push({ code: s.code, area_code: area.code, area_label: area.label_en, label: s.label_en, keywords: keywords[s.code] ?? [] });
        }
    }
    return { areas: areas.map((a) => ({ code: a.code, label: a.label_en })), services };
}

export interface CatalogDb { select(table: string, match: Record<string, unknown>, opts?: { limit?: number }): Promise<unknown> }

/** `true`, wenn die URL diesem Modul gehoert. */
export async function handleServiceCatalog(req: IncomingMessage, res: ServerResponse, correlationId: string, db: CatalogDb): Promise<boolean> {
    if ((req.url || '').split('?')[0] !== '/api/v1/service-catalog') return false;
    res.setHeader('x-correlation-id', correlationId);
    const json = (status: number, body: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.method !== 'GET') { json(405, { errorCode: 'METHOD_NOT_ALLOWED', message: 'Not supported on this route', correlationId }); return true; }
    try {
        const rows = (await db.select('service_categories', {}, { limit: 500 })) as CategoryRow[];
        // detail_fields: welche Angaben je Bereich ein Anbieter zu einer Leistung
        // hinterlegen kann (serviceDetails.ts) — eine Quelle fuer Server und Seite.
        json(200, { ok: true, ...catalogFrom(rows), detail_fields: detailSpecsForCatalog(), correlationId });
    } catch {
        structuredLog('error', 'Service catalog failed', { correlationId, errorCode: 'ERR_SERVICE_CATALOG', severity: 'error', route: '/api/v1/service-catalog' });
        json(500, { errorCode: 'INTERNAL', message: 'Service catalog could not be loaded', correlationId });
    }
    return true;
}
