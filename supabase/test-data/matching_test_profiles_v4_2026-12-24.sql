-- Fiktive Testanbieter fuer die Freigabe vom 23.12.2026 (PRD04, COR04,
-- DAT04; isolierter Testmodus, Freigabe Fachpruefung + Aktamir).
--
-- KEINE Migration: nie auf die Produktion. Von Hand auf Staging bzw. Beta,
-- nachdem 20261224000000_product_review_advice.sql dort liegt.
-- Idempotent fuer den Schluessel `test-fiktiv-v4-…`; nichts sonst wird
-- beruehrt. Keine Kontaktadresse, kein Mitglied, keine Zahlung.
--
--   PRD04  Pruefung und Beratung Elektro DE: alle vier Handlungen (voll) bzw.
--          nur "Anforderungen verstehen" (Teil).
--   COR04  Laufende Meldungen mit Meldeart: Jahresabschluss DE, wirtschaftlich
--          Berechtigte US. Die V3-Profile ohne Meldeart bleiben Teiltreffer.
--   DAT04  Uebermittlung USA mit Unterstuetzung ES (die V3-Profile: DE).
--          Nachtest 64007f4b (24.12.2026): dazu ein voll passendes Profil mit
--          allen Personengruppen, fuer den positiven Volltreffer.

BEGIN;

DELETE FROM public.provider_service_routes r USING public.provider_services s
 WHERE r.service_id = s.id AND s.provider_key LIKE 'test-fiktiv-v4-%';
DELETE FROM public.provider_service_coverage c USING public.provider_services s
 WHERE c.service_id = s.id AND s.provider_key LIKE 'test-fiktiv-v4-%';
DELETE FROM public.provider_services WHERE provider_key LIKE 'test-fiktiv-v4-%';
DELETE FROM public.providers WHERE is_test AND provider_key LIKE 'test-fiktiv-v4-%';

INSERT INTO public.providers (provider_key, name, is_test, partner_status, lifecycle_status, region, billing_ready) VALUES
  ('test-fiktiv-v4-prd-review-all', 'TEST · V4 Beratung Produkte alle Handlungen DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v4-prd-review-req', 'TEST · V4 Beratung Produkte nur Anforderungen DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v4-cor-accounts-de', 'TEST · V4 Meldungen Jahresabschluss DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v4-cor-owners-us', 'TEST · V4 Meldungen wirtschaftlich Berechtigte US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v4-dat-transfer-us-es', 'TEST · V4 Übermittlung USA, Unterstützung ES', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v4-dat-transfer-full', 'TEST · V4 Übermittlung USA, Unterstützung ES, alle Personengruppen', true, 'active', 'active', 'Testregion', false);

INSERT INTO public.provider_services (provider_key, service_code, service_name, status, description, actions, product_groups, document_types, subtopics)
SELECT v.provider_key, v.code, sc.label_en, 'approved', 'Fiktive Testleistung fuer die Abnahme des Matchings', v.actions, v.product_groups, v.document_types, v.subtopics
FROM (VALUES
  ('test-fiktiv-v4-prd-review-all', 'product-compliance.review-advice', ARRAY['understand_requirements','review_current_compliance','assess_product_or_material_changes','prepare_for_another_market']::text[], ARRAY['electrical_or_electronic_products']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v4-prd-review-req', 'product-compliance.review-advice', ARRAY['understand_requirements']::text[], ARRAY['electrical_or_electronic_products']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v4-cor-accounts-de', 'corporate-structure.annual-filings', ARRAY['start_or_add_filing_support','change_provider_take_over_filings','resolve_a_filing_issue']::text[], '{}'::text[], ARRAY['annual_accounts']::text[], '{}'::text[]),
  ('test-fiktiv-v4-cor-owners-us', 'corporate-structure.annual-filings', ARRAY['start_or_add_filing_support','change_provider_take_over_filings','resolve_a_filing_issue']::text[], '{}'::text[], ARRAY['beneficial_owners']::text[], '{}'::text[]),
  ('test-fiktiv-v4-dat-transfer-us-es', 'data-privacy.transfers', '{}'::text[], '{}'::text[], '{}'::text[], ARRAY['@US']::text[])
) AS v(provider_key, code, actions, product_groups, document_types, subtopics)
JOIN public.service_categories sc ON sc.code = v.code;

INSERT INTO public.provider_services (provider_key, service_code, service_name, status, description, subtopics, people_groups)
SELECT 'test-fiktiv-v4-dat-transfer-full', sc.code, sc.label_en, 'approved', 'Fiktive Testleistung fuer die Abnahme des Matchings',
       ARRAY['@US']::text[],
       ARRAY['customers_or_potential_customers','website_or_app_users','employees_or_job_applicants','business_contacts_or_suppliers','people_whose_information_we_handle','other_people']::text[]
FROM public.service_categories sc WHERE sc.code = 'data-privacy.transfers';

INSERT INTO public.provider_service_coverage (service_id, country_code, status, approved_at)
SELECT s.id, v.country, 'approved', now()
FROM public.provider_services s JOIN (VALUES
  ('test-fiktiv-v4-prd-review-all', 'product-compliance.review-advice', 'DE'),
  ('test-fiktiv-v4-prd-review-req', 'product-compliance.review-advice', 'DE'),
  ('test-fiktiv-v4-cor-accounts-de', 'corporate-structure.annual-filings', 'DE'),
  ('test-fiktiv-v4-cor-owners-us', 'corporate-structure.annual-filings', 'US'),
  ('test-fiktiv-v4-dat-transfer-us-es', 'data-privacy.transfers', 'ES'),
  ('test-fiktiv-v4-dat-transfer-full', 'data-privacy.transfers', 'ES')
) AS v(provider_key, code, country) ON s.provider_key = v.provider_key AND s.service_code = v.code;

COMMIT;
