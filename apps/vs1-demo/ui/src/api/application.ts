import { apiFetch } from './client';
import { myProviderKey } from './provider';

// ─── Bewerbungsstrecke des Anbieters (Phase 2 Onboarding) ────────────────────
// Gegenstueck zu services/compliance-api/src/providerApplication.ts. Alle
// Routen liegen unter /api/v1/provider/:key/… und damit hinter dem
// Ownership-Guard: der Schluessel kommt aus /me/provider (myProviderKey).
//
// Der Upload eines Nachweises laeuft in drei Schritten, weil das Dokument die
// API nie beruehrt: (1) Upload-URL holen — die API legt die Zeile an und
// signiert eine PUT-URL in den privaten Bucket; (2) der Browser laedt die
// Datei direkt dorthin; (3) confirm — die API prueft, dass das Objekt liegt,
// und erst dann ist die Zeile ein Nachweis.

export type LifecycleStatus =
  | 'draft' | 'submitted' | 'more_info_required' | 'under_verification' | 'approved_pending_activation'
  | 'active' | 'limited' | 'reverification_due' | 'paused' | 'suspended' | 'terminated';

export type CoverageStatus = 'pending' | 'approved' | 'rejected' | 'limited' | 'suspended' | 'expired';
export type ServiceStatus = 'draft' | 'pending_verification' | 'approved' | 'limited' | 'paused' | 'retired';
export type TaxIdType = 'vat' | 'tax_number' | 'other';
export type EvidenceType = 'incorporation' | 'vat_id' | 'insurance' | 'representative_identity' | 'professional_licence';
export type ChecklistState = 'missing' | 'uploading' | 'received' | 'reviewed' | 'rejected' | 'expired';
export type AgreementType = 'provider_agreement' | 'privacy_notice' | 'billing_authorization' | 'commercial_terms';

export interface Coverage {
  id: string;
  service_id: string;
  country_code: string;
  jurisdiction_code: string | null;
  status: CoverageStatus;
  limitations: string | null;
  approved_at: string | null;
  expires_at: string | null;
  /** Selbstauskunft: uebernimmt laufende Mandate von einem anderen Anbieter.
   *  null oder fehlend = keine Angabe (kein Nein). Nur Anzeige in der Suche. */
  takes_over_engagements?: boolean | null;
}

export interface Service {
  id: string;
  service_code: string;
  service_name: string;
  description: string | null;
  pricing_model: 'fixed' | 'hourly' | 'retainer' | 'project' | 'mixed' | null;
  price_min: number | null;
  price_max: number | null;
  currency: string | null;
  pricing_basis: string | null;
  response_time_hours: number | null;
  completion_days_estimate: number | null;
  capacity_status: 'open' | 'limited' | 'full';
  status: ServiceStatus;
  coverage: Coverage[];
  // Angaben je Leistung (serviceDetails.ts). Fehlt ein Feld, ist nichts hinterlegt.
  actions?: string[]; people_groups?: string[]; document_types?: string[]; product_groups?: string[];
  subtopics?: string[]; delivery_modes?: string[]; transport_modes?: string[]; document_actions?: string[];
}

export type DetailField = 'actions' | 'people_groups' | 'document_types' | 'product_groups' | 'subtopics' | 'delivery_modes' | 'transport_modes' | 'document_actions';
/** Welche Werte ein Feld im Bereich traegt; `card` ist die Wizard-Karte, deren Beschriftung gilt. */
/** `pair`: die Werte sind Paare `<a>:<b>` — `a` aus der Karte `card`, `b` aus `pair.card`. */
export interface DetailSpec { field: DetailField; card: string; options: string[]; pair?: { card: string }; codes?: string[]; alsoCards?: string[]; prepared?: true; decisive?: false }

export interface ChecklistItem {
  type: EvidenceType;
  source: 'document' | 'registry_check';
  service_code: string | null;
  country_code: string | null;
  required_for_submit: boolean;
  state: ChecklistState;
  evidence_id: string | null;
}

export interface Evidence {
  id: string;
  evidence_type: EvidenceType;
  source: 'document' | 'registry_check';
  result: 'received' | 'reviewed' | 'independently_verified' | 'rejected' | 'expired';
  original_name: string | null;
  size_bytes: number | null;
  upload_confirmed: boolean;
  uploaded_at: string | null;
  identifier: string | null;
  /** Nur bei der Angabe zur Steuer-ID: Ausstellungsland und Art der Kennung. */
  issuing_country?: string | null;
  identifier_type?: TaxIdType | null;
  expires_at: string | null;
  supports_countries: string[];
  supports_service_codes: string[];
}

export interface Agreement {
  agreement_type: AgreementType;
  version: string;
  language: string;
  accepted_at: string;
  accepted_by_name: string | null;
}

export interface EvidenceRequest {
  id: string;
  evidence_type: string;
  service_id: string | null;
  country_code: string | null;
  message: string;
  status: 'open' | 'fulfilled' | 'withdrawn';
  requested_at: string;
  /** Die Leistung der Nachfrage beim Namen — null bei einer Nachfrage zum Konto. */
  service_code?: string | null;
  service_name?: string | null;
}

/** Eine beantwortete Nachfrage, deren Nachweis vorliegt und auf Pruefung wartet. */
export interface AnsweredRequest extends EvidenceRequest {
  evidence: { id: string; original_name: string | null; result: string; uploaded_at: string | null };
}

export interface Chapter { complete: boolean; missing: string[] }

export interface Application {
  provider: {
    provider_key: string; name: string; website_url: string | null; contact_email: string | null;
    languages: string[]; region: string | null; active_since: number | null;
    vat_id: string | null; vat_id_status: string | null; vat_id_checked_at: string | null;
    lifecycle_status: LifecycleStatus; lifecycle_status_since: string | null; lifecycle_status_reason: string | null;
    billing_ready: boolean; billing_block_reasons: string[];
  };
  confidential: {
    entity_type: string | null; registration_number: string | null; registered_address: string | null;
    operating_address: string | null; tax_number: string | null; representative_name: string | null;
    representative_title: string | null; insurance_provider: string | null; insurance_type: string | null;
    insurance_valid_until: string | null;
  } | null;
  chapters: { account: Chapter; legal: Chapter; services: Chapter; evidence: Chapter; agreements: Chapter; submit: { ready: boolean; missing: string[] } };
  services: Service[];
  checklist: ChecklistItem[];
  evidence: Evidence[];
  agreements: Agreement[];
  open_requests: EvidenceRequest[];
  answered_requests?: AnsweredRequest[];
}

export interface ApplicationPatch {
  name?: string; contact_email?: string; website_url?: string; languages?: string[]; region?: string;
  /** Punkt 3: ein Jahr von 1900 bis heute; `null` = nicht mehr anzeigen. */
  active_since?: number | null;
  entity_type?: string; registration_number?: string; registered_address?: string; operating_address?: string;
  tax_number?: string; representative_name?: string; representative_title?: string;
  insurance_provider?: string; insurance_type?: string; insurance_valid_until?: string;
}

const key = async (providerKey?: string) => providerKey ?? await myProviderKey();

export async function fetchApplication(providerKey?: string): Promise<Application> {
  return apiFetch<Application>(`/api/v1/provider/${await key(providerKey)}/application`);
}

export async function patchApplication(patch: ApplicationPatch, providerKey?: string): Promise<void> {
  await apiFetch(`/api/v1/provider/${await key(providerKey)}/application`, { method: 'PATCH', body: JSON.stringify(patch) });
}

export interface ServiceInput {
  service_code: string; service_name?: string; description?: string;
  pricing_model?: Service['pricing_model']; price_min?: number | null; price_max?: number | null; currency?: string; pricing_basis?: string;
  response_time_hours?: number | null; completion_days_estimate?: number | null; capacity_status?: Service['capacity_status'];
  actions?: string[]; people_groups?: string[]; document_types?: string[]; product_groups?: string[];
  subtopics?: string[]; delivery_modes?: string[]; transport_modes?: string[]; document_actions?: string[];
}

export async function createService(input: ServiceInput, providerKey?: string): Promise<Service> {
  const res = await apiFetch<{ ok: boolean; service: Service }>(`/api/v1/provider/${await key(providerKey)}/services`, { method: 'POST', body: JSON.stringify(input) });
  return res.service;
}

export async function patchService(serviceId: string, patch: Partial<ServiceInput>, providerKey?: string): Promise<void> {
  await apiFetch(`/api/v1/provider/${await key(providerKey)}/services/${serviceId}`, { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function removeService(serviceId: string, providerKey?: string): Promise<{ removed: boolean }> {
  return apiFetch<{ ok: boolean; removed: boolean }>(`/api/v1/provider/${await key(providerKey)}/services/${serviceId}`, { method: 'DELETE' });
}

/** Ein blosser Laendercode laesst eine gespeicherte Angabe stehen; ein Objekt
 *  mit `takes_over_engagements` setzt sie (null = keine Angabe). */
export type CoverageInput = string | { country_code: string; jurisdiction_code?: string | null; takes_over_engagements?: boolean | null };

export async function putCoverage(serviceId: string, countries: CoverageInput[], providerKey?: string): Promise<Coverage[]> {
  const res = await apiFetch<{ ok: boolean; coverage: Coverage[] }>(`/api/v1/provider/${await key(providerKey)}/services/${serviceId}/coverage`, {
    method: 'PUT', body: JSON.stringify({ countries }),
  });
  return res.coverage;
}

export interface UploadTicket {
  evidence_id: string;
  file_ref: string;
  upload: { url: string; token: string; method: 'PUT'; headers: Record<string, string>; expiresAt: string };
}

export interface EvidenceMeta {
  /** `vat_id` ist hier der freiwillige Beleg zur Steuer-ID; die Angabe selbst geht ueber submitTaxId. */
  evidence_type: EvidenceType;
  supports_service_codes?: string[];
  supports_countries?: string[];
  issuing_authority?: string;
  identifier?: string;
  issue_date?: string;
  expires_at?: string;
  /** Der Upload beantwortet genau diese Nachfrage; die uebrigen bleiben offen. */
  request_id?: string;
}

/** Schritt 1 + 2 + 3 in einem: Zeile anlegen, Datei direkt in den Bucket, bestaetigen. */
export async function uploadEvidence(file: File, meta: EvidenceMeta, providerKey?: string, onProgress?: (pct: number) => void): Promise<Evidence> {
  const k = await key(providerKey);
  const ticket = await apiFetch<UploadTicket>(`/api/v1/provider/${k}/evidence/upload-url`, {
    method: 'POST',
    body: JSON.stringify({ ...meta, original_name: file.name, mime_type: file.type, size_bytes: file.size }),
  });
  onProgress?.(10);
  const put = await fetch(ticket.upload.url, { method: 'PUT', headers: { ...ticket.upload.headers, Authorization: `Bearer ${ticket.upload.token}` }, body: file });
  if (!put.ok) throw new Error(`Upload failed (${put.status})`);
  onProgress?.(80);
  const res = await apiFetch<{ ok: boolean; evidence: Evidence }>(`/api/v1/provider/${k}/evidence/${ticket.evidence_id}/confirm`, { method: 'POST', body: JSON.stringify(meta.request_id ? { request_id: meta.request_id } : {}) });
  onProgress?.(100);
  return res.evidence;
}

export interface RegistryResult {
  evidence: Evidence;
  vat: { status: 'valid' | 'invalid' | 'unsupported' | 'unavailable'; vat_id: string; country_code: string; name: string | null; checked_at: string };
}

/** Die Steuer-ID als Angabe: Ausstellungsland, Art, Nummer. Sie steht danach
 *  auf "eingegangen", bis das Pruefteam entscheidet. Mit `request_id`
 *  beantwortet sie genau diese Nachfrage. */
export async function submitTaxId(input: { issuing_country: string; id_type: TaxIdType; number: string; request_id?: string }, providerKey?: string): Promise<RegistryResult> {
  return apiFetch<RegistryResult>(`/api/v1/provider/${await key(providerKey)}/evidence/registry`, {
    method: 'POST',
    body: JSON.stringify({ evidence_type: 'vat_id', vat_id: input.number, id_type: input.id_type, issuing_country: input.issuing_country, ...(input.request_id ? { request_id: input.request_id } : {}) }),
  });
}

export async function acceptAgreement(input: { agreement_type: AgreementType; version: string; language: string; accepted_by_name: string; accepted_by_title?: string }, providerKey?: string): Promise<void> {
  await apiFetch(`/api/v1/provider/${await key(providerKey)}/agreements`, { method: 'POST', body: JSON.stringify(input) });
}

// ─── Leistungskatalog (services/compliance-api/src/serviceCatalog.ts) ────────
// Die Auswahl im Dossier zeigt Namen; gespeichert wird `code`, derselbe Code,
// den Wizard und Matching benutzen.
export interface CatalogService { code: string; area_code: string; area_label: string; label: string; keywords: string[] }
export interface ServiceCatalog { areas: Array<{ code: string; label: string }>; services: CatalogService[]; detail_fields?: Record<string, DetailSpec[]> }

export async function fetchServiceCatalog(): Promise<ServiceCatalog> {
  return apiFetch<ServiceCatalog>('/api/v1/service-catalog');
}

export interface SubmitResult { ok: boolean; lifecycle_status?: LifecycleStatus; missing?: string[]; /** Ging die Empfangsbestaetigung per Mail hinaus? */ confirmation_sent?: boolean; confirmation_to?: string | null }

export async function submitApplication(providerKey?: string): Promise<SubmitResult> {
  return apiFetch<SubmitResult>(`/api/v1/provider/${await key(providerKey)}/submit`, { method: 'POST', body: '{}' });
}

export interface MatrixCell { coverage_id: string; country_code: string; jurisdiction_code: string | null; status: CoverageStatus; limitations: string | null; approved_at: string | null; expires_at: string | null; licence?: CellLicence }
/** Zulassung je Zelle (Entscheidung b, 11.10.2026) — aus licenceForCell im Server. */
/** `evidence_ids`: die Dokumente hinter diesem Stand (bei 'received' alle wartenden). */
export interface CellLicence { required: boolean; state: 'not_required' | 'reviewed' | 'received' | 'missing' | 'expired'; expires_at: string | null; evidence_ids?: string[] }
/** `regulated`: Leistung in einem Bereich mit Zulassungspflicht je Land (tax-vat, legal-advisory). */
export interface MatrixRow { service_id: string; service_code: string; service_name: string; status: ServiceStatus; regulated?: boolean; cells: MatrixCell[] }
export interface HistoryEntry { id: string; subject: string; subject_id: string | null; action: string; from: string | null; to: string | null; reason: string | null; actor_kind: 'reviewer' | 'provider' | 'system'; created_at: string }

export interface Verification {
  lifecycle: { status: LifecycleStatus; since: string | null; reason: string | null; reverification_due_at: string | null; grace_until: string | null };
  matrix: MatrixRow[];
  checklist: ChecklistItem[];
  open_requests: EvidenceRequest[];
  answered_requests?: AnsweredRequest[];
  history: HistoryEntry[];
}

export async function fetchVerification(providerKey?: string): Promise<Verification> {
  return apiFetch<Verification>(`/api/v1/provider/${await key(providerKey)}/verification`);
}

// ─── Change-Control (Spec A §18, Canvas-Wahl 01.10.2026) ─────────────────────
// Bei einem aktiven Partner entscheidet der Server je Feld: sofort, sofort
// mit Pruefvorgang oder wartet. Die Oberflaeche fragt vorher per dry_run
// (B V2) und zeigt offene Vorgaenge am Feld (C V1).

export interface ChangeField { field: string; old: unknown; new: unknown; change_type: string }
export interface ChangePreview { instant: string[]; review: ChangeField[]; held: ChangeField[]; scheduled?: ChangeField[]; effective_at?: string | null }
export interface SaveResult { updated: string[]; held: string[]; scheduled?: string[]; effective_at?: string | null }

/** „Gilt ab" (Canvas 04.10.2026): ein Datum YYYY-MM-DD, ab morgen. Leer = ab sofort. */
export type EffectiveDate = string | null;

export type ChangeEffect = 'held' | 'applied' | 'pause';
export type ChangeStatus = 'submitted' | 'under_review' | 'approved' | 'rejected' | 'applied' | 'withdrawn';
export interface ProviderChange {
  id: string;
  service_id: string | null;
  change_type: string;
  field_path: string | null;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  effect: ChangeEffect;
  status: ChangeStatus;
  submitted_at: string;
  reviewed_at: string | null;
  reviewer_note: string | null;
  /** Geplant ab (Tagesbeginn UTC); bei held + approved + applied_at leer: eingeplant. */
  effective_at?: string | null;
  applied_at?: string | null;
  requires_reverification?: boolean;
  event_type?: string | null;
  affected_service_ids?: string[];
}

export async function previewService(serviceId: string, patch: Partial<ServiceInput>, providerKey?: string, effectiveAt: EffectiveDate = null): Promise<ChangePreview> {
  return apiFetch<ChangePreview>(`/api/v1/provider/${await key(providerKey)}/services/${serviceId}`, { method: 'PATCH', body: JSON.stringify({ ...patch, ...(effectiveAt ? { effective_at: effectiveAt } : {}), dry_run: true }) });
}

export async function saveService(serviceId: string, patch: Partial<ServiceInput>, providerKey?: string, effectiveAt: EffectiveDate = null): Promise<SaveResult> {
  return apiFetch<SaveResult>(`/api/v1/provider/${await key(providerKey)}/services/${serviceId}`, { method: 'PATCH', body: JSON.stringify({ ...patch, ...(effectiveAt ? { effective_at: effectiveAt } : {}) }) });
}

/** Wartet oder ist eingeplant — beides steht am Feld und laesst sich zurueckziehen. */
export const isPendingChange = (c: ProviderChange): boolean =>
  c.effect === 'held' && (c.status === 'submitted' || c.status === 'under_review' || (c.status === 'approved' && !c.applied_at));

export async function fetchChanges(providerKey?: string): Promise<ProviderChange[]> {
  const res = await apiFetch<{ ok: boolean; changes: ProviderChange[] }>(`/api/v1/provider/${await key(providerKey)}/changes`);
  return res.changes;
}

export async function withdrawChange(changeId: string, providerKey?: string): Promise<void> {
  await apiFetch(`/api/v1/provider/${await key(providerKey)}/changes/${changeId}`, { method: 'DELETE' });
}

export const MATERIAL_EVENTS = ['licence_restricted', 'authority_lost', 'insurance_lost', 'security_incident', 'insolvency_or_closure', 'booking_unfulfillable', 'integrity_concern', 'account_compromised'] as const;
export type MaterialEvent = typeof MATERIAL_EVENTS[number];

export async function reportMaterialEvent(input: { event_type: MaterialEvent; occurred_on: string; service_ids: string[] | 'all'; note?: string }, providerKey?: string): Promise<{ paused_service_ids: string[] }> {
  return apiFetch<{ ok: boolean; paused_service_ids: string[] }>(`/api/v1/provider/${await key(providerKey)}/material-event`, { method: 'POST', body: JSON.stringify(input) });
}
