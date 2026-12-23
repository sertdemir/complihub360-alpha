-- Fiktive Testanbieter fuer die Freigabe vom 22.12.2026 (isolierter Testmodus).
--
-- KEINE Migration: nie auf die Produktion. Von Hand auf Staging bzw. Beta,
-- nachdem 20261223000000_epr_system_participation_de.sql dort liegt.
-- Idempotent fuer den Schluessel `test-fiktiv-v3-…`; nichts sonst wird
-- beruehrt. Keine Kontaktadresse, kein Mitglied, keine Zahlung.
--
-- Je Freigabe ein Voll-, ein Teil- und ein Nichttreffer (Vorgabe der
-- Fachpruefung: "Keine unbestaetigte Leistung allein fuer einen positiven Test"):
--   TAX05  Sales Tax US: voll (Registrierung + Meldungen), Teil (nur
--          Registrierung); Nicht: TEST · Nexus US (nur Schwellen, anderer Code).
--   EPR    Meldung DE: Verpackung bzw. Batterien je eigenes Profil;
--          Anforderungen DE fuer alle drei Bereiche; Systembeteiligung DE mit
--          eigenem Code; Nicht: TEST · Verpackung DE (LUCID-Registrierung).
--   COR04  Laufende Meldungen US: nur "Start" bzw. alle drei Arten; Nicht:
--          COR-C/D/E (nur Gruendung).
--   PRD    Pruefung Elektro, Unterlagen Kosmetik, Vertretung Elektro (DE):
--          Kosmetik-Pruefung ist bei keinem bestaetigt.
--   DAT04  Uebermittlung, Unterstuetzung DE: Ziel USA, Ziel UK, ohne Angabe.
--   Personen- und Stoffgruppen: Hinweise fuer Beschaeftigte; Datenblatt fuer
--          Gemische — eine andere Gruppe bleibt Teiltreffer.

BEGIN;

DELETE FROM public.provider_service_routes r USING public.provider_services s
 WHERE r.service_id = s.id AND s.provider_key LIKE 'test-fiktiv-v3-%';
DELETE FROM public.provider_service_coverage c USING public.provider_services s
 WHERE c.service_id = s.id AND s.provider_key LIKE 'test-fiktiv-v3-%';
DELETE FROM public.provider_services WHERE provider_key LIKE 'test-fiktiv-v3-%';
DELETE FROM public.providers WHERE is_test AND provider_key LIKE 'test-fiktiv-v3-%';

INSERT INTO public.providers (provider_key, name, is_test, partner_status, lifecycle_status, region, billing_ready) VALUES
  ('test-fiktiv-v3-tax-sales-full', 'TEST · V3 Sales Tax voll', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-tax-sales-reg', 'TEST · V3 Sales Tax nur Registrierung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-epr-report-pkg', 'TEST · V3 EPR Meldung Verpackung DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-epr-report-bat', 'TEST · V3 EPR Meldung Batterien DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-epr-check-all', 'TEST · V3 EPR Anforderungen alle DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-epr-system-de', 'TEST · V3 Systembeteiligung DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-cor-filings-start', 'TEST · V3 Meldungen Start US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-cor-filings-all', 'TEST · V3 Meldungen alles US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-prd-test-elec', 'TEST · V3 Prüfung Elektro DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-prd-docs-cosm', 'TEST · V3 Unterlagen Kosmetik DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-prd-rp-elec', 'TEST · V3 Vertretung Elektro DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-dat-transfer-us', 'TEST · V3 Übermittlung USA, Unterstützung DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-dat-transfer-uk', 'TEST · V3 Übermittlung UK, Unterstützung DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-dat-transfer-open', 'TEST · V3 Übermittlung ohne Länderangabe DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-dat-notices-staff', 'TEST · V3 Hinweise Beschäftigte DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v3-env-sdb-formulated', 'TEST · V3 Datenblatt Gemische DE', true, 'active', 'active', 'Testregion', false);

INSERT INTO public.provider_services (provider_key, service_code, service_name, status, description, actions, people_groups, product_groups, subtopics)
SELECT v.provider_key, v.code, sc.label_en, 'approved', 'Fiktive Testleistung fuer die Abnahme des Matchings', v.actions, v.people_groups, v.product_groups, v.subtopics
FROM (VALUES
  ('test-fiktiv-v3-tax-sales-full', 'tax-vat.sales-tax', ARRAY['registration','returns']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v3-tax-sales-reg', 'tax-vat.sales-tax', ARRAY['registration']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v3-epr-report-pkg', 'product-packaging.reporting', '{}'::text[], '{}'::text[], ARRAY['packaging']::text[], '{}'::text[]),
  ('test-fiktiv-v3-epr-report-bat', 'product-packaging.reporting', '{}'::text[], '{}'::text[], ARRAY['batteries']::text[], '{}'::text[]),
  ('test-fiktiv-v3-epr-check-all', 'product-packaging.requirements-check', '{}'::text[], '{}'::text[], ARRAY['packaging','weee','batteries']::text[], '{}'::text[]),
  ('test-fiktiv-v3-epr-system-de', 'product-packaging.system-participation-de', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v3-cor-filings-start', 'corporate-structure.annual-filings', ARRAY['start_or_add_filing_support']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v3-cor-filings-all', 'corporate-structure.annual-filings', ARRAY['start_or_add_filing_support','change_provider_take_over_filings','resolve_a_filing_issue']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v3-prd-test-elec', 'product-compliance.testing', ARRAY['arrange_or_carry_out_testing','review_existing_reports_or_certificates']::text[], '{}'::text[], ARRAY['electrical_or_electronic_products']::text[], '{}'::text[]),
  ('test-fiktiv-v3-prd-docs-cosm', 'product-compliance.documentation', ARRAY['create_compliance_documents']::text[], '{}'::text[], ARRAY['cosmetics_or_personal_care']::text[], '{}'::text[]),
  ('test-fiktiv-v3-prd-rp-elec', 'product-compliance.responsible-person', ARRAY['appoint_a_new_representative','change_an_existing_representative']::text[], '{}'::text[], ARRAY['electrical_or_electronic_products']::text[], '{}'::text[]),
  ('test-fiktiv-v3-dat-transfer-us', 'data-privacy.transfers', '{}'::text[], ARRAY['customers_or_potential_customers']::text[], '{}'::text[], ARRAY['@US']::text[]),
  ('test-fiktiv-v3-dat-transfer-uk', 'data-privacy.transfers', '{}'::text[], '{}'::text[], '{}'::text[], ARRAY['@UK']::text[]),
  ('test-fiktiv-v3-dat-transfer-open', 'data-privacy.transfers', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v3-dat-notices-staff', 'data-privacy.notices', ARRAY['create_new_documents']::text[], ARRAY['employees_or_job_applicants']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v3-env-sdb-formulated', 'environment.safety-data-sheets', ARRAY['create_new_materials']::text[], '{}'::text[], ARRAY['formulated_products']::text[], '{}'::text[])
) AS v(provider_key, code, actions, people_groups, product_groups, subtopics)
JOIN public.service_categories sc ON sc.code = v.code;

INSERT INTO public.provider_service_coverage (service_id, country_code, status, approved_at)
SELECT s.id, v.country, 'approved', now()
FROM public.provider_services s JOIN (VALUES
  ('test-fiktiv-v3-tax-sales-full', 'tax-vat.sales-tax', 'US'),
  ('test-fiktiv-v3-tax-sales-reg', 'tax-vat.sales-tax', 'US'),
  ('test-fiktiv-v3-epr-report-pkg', 'product-packaging.reporting', 'DE'),
  ('test-fiktiv-v3-epr-report-bat', 'product-packaging.reporting', 'DE'),
  ('test-fiktiv-v3-epr-check-all', 'product-packaging.requirements-check', 'DE'),
  ('test-fiktiv-v3-epr-system-de', 'product-packaging.system-participation-de', 'DE'),
  ('test-fiktiv-v3-cor-filings-start', 'corporate-structure.annual-filings', 'US'),
  ('test-fiktiv-v3-cor-filings-all', 'corporate-structure.annual-filings', 'US'),
  ('test-fiktiv-v3-prd-test-elec', 'product-compliance.testing', 'DE'),
  ('test-fiktiv-v3-prd-docs-cosm', 'product-compliance.documentation', 'DE'),
  ('test-fiktiv-v3-prd-rp-elec', 'product-compliance.responsible-person', 'DE'),
  ('test-fiktiv-v3-dat-transfer-us', 'data-privacy.transfers', 'DE'),
  ('test-fiktiv-v3-dat-transfer-uk', 'data-privacy.transfers', 'DE'),
  ('test-fiktiv-v3-dat-transfer-open', 'data-privacy.transfers', 'DE'),
  ('test-fiktiv-v3-dat-notices-staff', 'data-privacy.notices', 'DE'),
  ('test-fiktiv-v3-env-sdb-formulated', 'environment.safety-data-sheets', 'DE')
) AS v(provider_key, code, country) ON s.provider_key = v.provider_key AND s.service_code = v.code;

COMMIT;

-- Fachpruefung 23.12.2026: Das Profil "Hinweise Beschaeftigte" bestaetigt auch
-- die Dokumentart, sonst bleibt die positive Kontrolle ein Teiltreffer.
UPDATE public.provider_services
   SET document_types = ARRAY['staff_or_recruitment_privacy_notice']::text[]
 WHERE provider_key = 'test-fiktiv-v3-dat-notices-staff' AND service_code = 'data-privacy.notices';
