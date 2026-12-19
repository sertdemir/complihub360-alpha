-- Anbieter-Personas v2 fuer den Beta-Matchingtest (Fachpruefung, Fassung 2.0
-- vom 17.12.2026): 53 fiktive Profile in neun Kategorien.
--
-- KEINE Migration. Nur von Hand auf Beta (bzw. Staging) im isolierten
-- Testmodus einspielen; nie auf die Produktion. Getrennt von den 35 Profilen
-- aus matching_test_profiles.sql: eigene Schluessel `test-fiktiv-v2-…`,
-- Namen beginnen mit "TEST · <Profil-ID>". Idempotent: raeumt nur diese
-- Schluessel ab. Keine Kontaktdaten, keine Website, nicht buchbar.
--
-- Was das Modell nicht getrennt speichern kann, steht als offen in
-- docs/wizard/anbieter-personas-v2-2026-12-18.md.

BEGIN;

DELETE FROM public.provider_service_routes r USING public.provider_services s, public.providers p
 WHERE r.service_id = s.id AND s.provider_key = p.provider_key AND p.is_test AND p.provider_key LIKE 'test-fiktiv-v2-%';
DELETE FROM public.provider_service_coverage c USING public.provider_services s, public.providers p
 WHERE c.service_id = s.id AND s.provider_key = p.provider_key AND p.is_test AND p.provider_key LIKE 'test-fiktiv-v2-%';
DELETE FROM public.provider_services s USING public.providers p
 WHERE s.provider_key = p.provider_key AND p.is_test AND p.provider_key LIKE 'test-fiktiv-v2-%';
DELETE FROM public.providers WHERE is_test AND provider_key LIKE 'test-fiktiv-v2-%';

INSERT INTO public.providers (provider_key, name, is_test, partner_status, lifecycle_status, region, billing_ready) VALUES
  ('test-fiktiv-v2-tax-a', 'TEST · TAX-A · Testanbieter 01A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-tax-b', 'TEST · TAX-B · Testanbieter 01B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-tax-c', 'TEST · TAX-C · Testanbieter 01C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-tax-d', 'TEST · TAX-D · Testanbieter 01D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-tax-e', 'TEST · TAX-E · Testanbieter 01E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-tax-f', 'TEST · TAX-F · Testanbieter 01F', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-tax-g', 'TEST · TAX-G · Testanbieter 01G', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-epr-a', 'TEST · EPR-A · Testanbieter 02A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-epr-b', 'TEST · EPR-B · Testanbieter 02B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-epr-c', 'TEST · EPR-C · Testanbieter 02C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-epr-d', 'TEST · EPR-D · Testanbieter 02D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-epr-e', 'TEST · EPR-E · Testanbieter 02E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-epr-f', 'TEST · EPR-F · Testanbieter 02F', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-env-a', 'TEST · ENV-A · Testanbieter 03A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-env-b', 'TEST · ENV-B · Testanbieter 03B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-env-c', 'TEST · ENV-C · Testanbieter 03C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-env-d', 'TEST · ENV-D · Testanbieter 03D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-env-e', 'TEST · ENV-E · Testanbieter 03E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-a', 'TEST · DAT-A · Testanbieter 04A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-b', 'TEST · DAT-B · Testanbieter 04B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-c', 'TEST · DAT-C · Testanbieter 04C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-d', 'TEST · DAT-D · Testanbieter 04D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-e', 'TEST · DAT-E · Testanbieter 04E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-f', 'TEST · DAT-F · Testanbieter 04F', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-g', 'TEST · DAT-G · Testanbieter 04G', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-h', 'TEST · DAT-H · Testanbieter 04H', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-dat-i', 'TEST · DAT-I · Testanbieter 04I', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-mkt-a', 'TEST · MKT-A · Testanbieter 05A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-mkt-b', 'TEST · MKT-B · Testanbieter 05B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-mkt-c', 'TEST · MKT-C · Testanbieter 05C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-mkt-d', 'TEST · MKT-D · Testanbieter 05D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-mkt-e', 'TEST · MKT-E · Testanbieter 05E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-cor-a', 'TEST · COR-A · Testanbieter 06A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-cor-b', 'TEST · COR-B · Testanbieter 06B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-cor-c', 'TEST · COR-C · Testanbieter 06C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-cor-d', 'TEST · COR-D · Testanbieter 06D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-cor-e', 'TEST · COR-E · Testanbieter 06E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-prd-a', 'TEST · PRD-A · Testanbieter 07A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-prd-b', 'TEST · PRD-B · Testanbieter 07B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-prd-c', 'TEST · PRD-C · Testanbieter 07C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-prd-d', 'TEST · PRD-D · Testanbieter 07D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-prd-e', 'TEST · PRD-E · Testanbieter 07E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-log-a', 'TEST · LOG-A · Testanbieter 08A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-log-b', 'TEST · LOG-B · Testanbieter 08B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-log-c', 'TEST · LOG-C · Testanbieter 08C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-log-d', 'TEST · LOG-D · Testanbieter 08D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-log-e', 'TEST · LOG-E · Testanbieter 08E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-leg-a', 'TEST · LEG-A · Testanbieter 09A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-leg-b', 'TEST · LEG-B · Testanbieter 09B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-leg-c', 'TEST · LEG-C · Testanbieter 09C', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-leg-d', 'TEST · LEG-D · Testanbieter 09D', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-leg-e', 'TEST · LEG-E · Testanbieter 09E', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v2-leg-f', 'TEST · LEG-F · Testanbieter 09F', true, 'active', 'active', 'Testregion', false);

INSERT INTO public.provider_services (provider_key, service_code, service_name, status, description, actions, people_groups, document_types, product_groups)
SELECT v.provider_key, v.code, sc.label_en, 'approved', 'Fiktive Testleistung (Personas v2) fuer die Abnahme des Matchings', v.actions, v.people_groups, v.document_types, v.product_groups
FROM (VALUES
  ('test-fiktiv-v2-tax-a', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-tax-b', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-tax-b', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-tax-c', 'tax-vat.business-income-tax', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-tax-d', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-tax-e', 'tax-vat.sales-tax', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-tax-f', 'tax-vat.payroll-tax', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-tax-g', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-epr-a', 'product-packaging.reporting', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-epr-b', 'product-packaging.reporting', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-epr-b', 'product-packaging.packaging', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-epr-c', 'product-packaging.requirements-check', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-epr-d', 'product-packaging.reporting', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-epr-e', 'product-packaging.requirements-check', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-epr-f', 'product-packaging.requirements-check', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-env-a', 'environment.safety-data-sheets', ARRAY['create_new_materials']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-env-b', 'environment.safety-data-sheets', ARRAY['create_new_materials']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-env-b', 'environment.advisory', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-env-c', 'environment.safety-data-sheets', ARRAY['create_new_materials']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-env-d', 'environment.advisory', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-env-e', 'environment.advisory', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-env-e', 'environment.hazard-labels', ARRAY['review_or_update_existing_materials']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-a', 'data-privacy.notices', ARRAY['create_new_documents']::text[], '{}'::text[], ARRAY['website_or_app_privacy_notice']::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-b', 'data-privacy.notices', ARRAY['create_new_documents']::text[], '{}'::text[], ARRAY['website_or_app_privacy_notice','staff_or_recruitment_privacy_notice']::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-c', 'data-privacy.rights-requests', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-d', 'data-privacy.transfers', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-e', 'data-privacy.breach-support', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-f', 'data-privacy.ongoing-support', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-g', 'data-privacy.rights-requests', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-h', 'data-privacy.notices', ARRAY['review_existing_documents']::text[], '{}'::text[], ARRAY['website_or_app_privacy_notice']::text[], '{}'::text[]),
  ('test-fiktiv-v2-dat-i', 'data-privacy.notices', ARRAY['create_new_documents']::text[], '{}'::text[], ARRAY['website_or_app_privacy_notice']::text[], '{}'::text[]),
  ('test-fiktiv-v2-mkt-a', 'marketing-seo.cookies', ARRAY['setup_and_improvements']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-mkt-b', 'marketing-seo.cookies', ARRAY['setup_and_improvements']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-mkt-b', 'marketing-seo.consent', ARRAY['setup_and_improvements']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-mkt-c', 'marketing-seo.advertising-claims', ARRAY['review_and_advice']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-mkt-d', 'marketing-seo.advertising-claims', ARRAY['review_and_advice']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-mkt-e', 'marketing-seo.advertising-claims', ARRAY['review_and_advice']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-cor-a', 'corporate-structure.annual-filings', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-cor-b', 'corporate-structure.annual-filings', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-cor-b', 'corporate-structure.formation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-cor-c', 'corporate-structure.formation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-cor-d', 'corporate-structure.formation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-cor-e', 'corporate-structure.formation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-prd-a', 'product-compliance.responsible-person', '{}'::text[], '{}'::text[], '{}'::text[], ARRAY['household_products_or_furniture']::text[]),
  ('test-fiktiv-v2-prd-b', 'product-compliance.testing', '{}'::text[], '{}'::text[], '{}'::text[], ARRAY['electrical_or_electronic_products']::text[]),
  ('test-fiktiv-v2-prd-b', 'product-compliance.advisory', '{}'::text[], '{}'::text[], '{}'::text[], ARRAY['electrical_or_electronic_products']::text[]),
  ('test-fiktiv-v2-prd-c', 'product-compliance.documentation', '{}'::text[], '{}'::text[], '{}'::text[], ARRAY['cosmetics_or_personal_care']::text[]),
  ('test-fiktiv-v2-prd-d', 'product-compliance.documentation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-prd-e', 'product-compliance.labeling', ARRAY['review_or_update_existing_ones']::text[], '{}'::text[], '{}'::text[], ARRAY['food_drinks_or_supplements']::text[]),
  ('test-fiktiv-v2-log-a', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-log-b', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-log-c', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-log-d', 'logistics-customs.warehousing', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-log-e', 'logistics-customs.fulfillment', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-leg-a', 'legal-advisory.contracts', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-leg-b', 'legal-advisory.contracts', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-leg-c', 'legal-advisory.intellectual-property', ARRAY['applications_or_registrations']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-leg-d', 'legal-advisory.contracts', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-leg-e', 'legal-advisory.contracts', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v2-leg-f', 'legal-advisory.regulatory', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[])
) AS v(provider_key, code, actions, people_groups, document_types, product_groups)
JOIN public.service_categories sc ON sc.code = v.code;

INSERT INTO public.provider_service_coverage (service_id, country_code, status, approved_at)
SELECT s.id, v.country, 'approved', now()
FROM public.provider_services s JOIN (VALUES
  ('test-fiktiv-v2-tax-a', 'tax-vat.returns', 'DE'),
  ('test-fiktiv-v2-tax-b', 'tax-vat.returns', 'DE'),
  ('test-fiktiv-v2-tax-b', 'tax-vat.registrations', 'DE'),
  ('test-fiktiv-v2-tax-c', 'tax-vat.business-income-tax', 'FR'),
  ('test-fiktiv-v2-tax-c', 'tax-vat.business-income-tax', 'IT'),
  ('test-fiktiv-v2-tax-c', 'tax-vat.business-income-tax', 'ES'),
  ('test-fiktiv-v2-tax-d', 'tax-vat.returns', 'UK'),
  ('test-fiktiv-v2-tax-e', 'tax-vat.sales-tax', 'US'),
  ('test-fiktiv-v2-tax-f', 'tax-vat.payroll-tax', 'NL'),
  ('test-fiktiv-v2-tax-g', 'tax-vat.returns', 'TR'),
  ('test-fiktiv-v2-epr-a', 'product-packaging.reporting', 'DE'),
  ('test-fiktiv-v2-epr-b', 'product-packaging.reporting', 'DE'),
  ('test-fiktiv-v2-epr-b', 'product-packaging.packaging', 'DE'),
  ('test-fiktiv-v2-epr-c', 'product-packaging.requirements-check', 'FR'),
  ('test-fiktiv-v2-epr-c', 'product-packaging.requirements-check', 'IT'),
  ('test-fiktiv-v2-epr-c', 'product-packaging.requirements-check', 'ES'),
  ('test-fiktiv-v2-epr-c', 'product-packaging.requirements-check', 'NL'),
  ('test-fiktiv-v2-epr-d', 'product-packaging.reporting', 'UK'),
  ('test-fiktiv-v2-epr-e', 'product-packaging.requirements-check', 'US'),
  ('test-fiktiv-v2-epr-f', 'product-packaging.requirements-check', 'TR'),
  ('test-fiktiv-v2-env-a', 'environment.safety-data-sheets', 'US'),
  ('test-fiktiv-v2-env-a', 'environment.safety-data-sheets', 'DE'),
  ('test-fiktiv-v2-env-b', 'environment.safety-data-sheets', 'US'),
  ('test-fiktiv-v2-env-b', 'environment.advisory', 'US'),
  ('test-fiktiv-v2-env-c', 'environment.safety-data-sheets', 'FR'),
  ('test-fiktiv-v2-env-c', 'environment.safety-data-sheets', 'IT'),
  ('test-fiktiv-v2-env-c', 'environment.safety-data-sheets', 'ES'),
  ('test-fiktiv-v2-env-c', 'environment.safety-data-sheets', 'NL'),
  ('test-fiktiv-v2-env-d', 'environment.advisory', 'TR'),
  ('test-fiktiv-v2-env-e', 'environment.advisory', 'UK'),
  ('test-fiktiv-v2-env-e', 'environment.hazard-labels', 'UK'),
  ('test-fiktiv-v2-dat-a', 'data-privacy.notices', 'ES'),
  ('test-fiktiv-v2-dat-b', 'data-privacy.notices', 'ES'),
  ('test-fiktiv-v2-dat-c', 'data-privacy.rights-requests', 'FR'),
  ('test-fiktiv-v2-dat-d', 'data-privacy.transfers', 'DE'),
  ('test-fiktiv-v2-dat-e', 'data-privacy.breach-support', 'NL'),
  ('test-fiktiv-v2-dat-f', 'data-privacy.ongoing-support', 'IT'),
  ('test-fiktiv-v2-dat-g', 'data-privacy.rights-requests', 'UK'),
  ('test-fiktiv-v2-dat-h', 'data-privacy.notices', 'US'),
  ('test-fiktiv-v2-dat-i', 'data-privacy.notices', 'TR'),
  ('test-fiktiv-v2-mkt-a', 'marketing-seo.cookies', 'NL'),
  ('test-fiktiv-v2-mkt-b', 'marketing-seo.cookies', 'NL'),
  ('test-fiktiv-v2-mkt-b', 'marketing-seo.consent', 'NL'),
  ('test-fiktiv-v2-mkt-c', 'marketing-seo.advertising-claims', 'DE'),
  ('test-fiktiv-v2-mkt-c', 'marketing-seo.advertising-claims', 'FR'),
  ('test-fiktiv-v2-mkt-c', 'marketing-seo.advertising-claims', 'IT'),
  ('test-fiktiv-v2-mkt-c', 'marketing-seo.advertising-claims', 'ES'),
  ('test-fiktiv-v2-mkt-d', 'marketing-seo.advertising-claims', 'UK'),
  ('test-fiktiv-v2-mkt-d', 'marketing-seo.advertising-claims', 'US'),
  ('test-fiktiv-v2-mkt-e', 'marketing-seo.advertising-claims', 'TR'),
  ('test-fiktiv-v2-cor-a', 'corporate-structure.annual-filings', 'US'),
  ('test-fiktiv-v2-cor-b', 'corporate-structure.annual-filings', 'US'),
  ('test-fiktiv-v2-cor-b', 'corporate-structure.formation', 'US'),
  ('test-fiktiv-v2-cor-c', 'corporate-structure.formation', 'DE'),
  ('test-fiktiv-v2-cor-c', 'corporate-structure.formation', 'FR'),
  ('test-fiktiv-v2-cor-c', 'corporate-structure.formation', 'IT'),
  ('test-fiktiv-v2-cor-d', 'corporate-structure.formation', 'ES'),
  ('test-fiktiv-v2-cor-d', 'corporate-structure.formation', 'NL'),
  ('test-fiktiv-v2-cor-d', 'corporate-structure.formation', 'UK'),
  ('test-fiktiv-v2-cor-e', 'corporate-structure.formation', 'TR'),
  ('test-fiktiv-v2-prd-a', 'product-compliance.responsible-person', 'DE'),
  ('test-fiktiv-v2-prd-b', 'product-compliance.testing', 'DE'),
  ('test-fiktiv-v2-prd-b', 'product-compliance.testing', 'TR'),
  ('test-fiktiv-v2-prd-b', 'product-compliance.advisory', 'DE'),
  ('test-fiktiv-v2-prd-c', 'product-compliance.documentation', 'FR'),
  ('test-fiktiv-v2-prd-c', 'product-compliance.documentation', 'IT'),
  ('test-fiktiv-v2-prd-c', 'product-compliance.documentation', 'ES'),
  ('test-fiktiv-v2-prd-d', 'product-compliance.documentation', 'NL'),
  ('test-fiktiv-v2-prd-d', 'product-compliance.documentation', 'UK'),
  ('test-fiktiv-v2-prd-e', 'product-compliance.labeling', 'US'),
  ('test-fiktiv-v2-log-a', 'logistics-customs.declarations', 'UK'),
  ('test-fiktiv-v2-log-b', 'logistics-customs.declarations', 'DE'),
  ('test-fiktiv-v2-log-b', 'logistics-customs.declarations', 'UK'),
  ('test-fiktiv-v2-log-b', 'logistics-customs.declarations', 'ES'),
  ('test-fiktiv-v2-log-c', 'logistics-customs.declarations', 'FR'),
  ('test-fiktiv-v2-log-c', 'logistics-customs.declarations', 'IT'),
  ('test-fiktiv-v2-log-d', 'logistics-customs.warehousing', 'TR'),
  ('test-fiktiv-v2-log-e', 'logistics-customs.fulfillment', 'US'),
  ('test-fiktiv-v2-log-e', 'logistics-customs.fulfillment', 'NL'),
  ('test-fiktiv-v2-leg-a', 'legal-advisory.contracts', 'UK'),
  ('test-fiktiv-v2-leg-b', 'legal-advisory.contracts', 'UK'),
  ('test-fiktiv-v2-leg-c', 'legal-advisory.intellectual-property', 'UK'),
  ('test-fiktiv-v2-leg-d', 'legal-advisory.contracts', 'US'),
  ('test-fiktiv-v2-leg-e', 'legal-advisory.contracts', 'TR'),
  ('test-fiktiv-v2-leg-f', 'legal-advisory.regulatory', 'DE'),
  ('test-fiktiv-v2-leg-f', 'legal-advisory.regulatory', 'FR'),
  ('test-fiktiv-v2-leg-f', 'legal-advisory.regulatory', 'IT'),
  ('test-fiktiv-v2-leg-f', 'legal-advisory.regulatory', 'ES'),
  ('test-fiktiv-v2-leg-f', 'legal-advisory.regulatory', 'NL')
) AS v(provider_key, code, country) ON v.provider_key = s.provider_key AND v.code = s.service_code;

-- Paare aus Vertragsart und Handlung: nur ein einzeln hinterlegtes Paar
-- bestaetigt ein angefragtes Paar.
UPDATE public.provider_services s SET document_actions = v.document_actions
FROM (VALUES
  ('test-fiktiv-v2-leg-a', 'legal-advisory.contracts', ARRAY['customer_or_supplier:review']::text[]),
  ('test-fiktiv-v2-leg-b', 'legal-advisory.contracts', ARRAY['customer_or_supplier:review','employment_or_contractor:create_new_documents']::text[]),
  ('test-fiktiv-v2-leg-d', 'legal-advisory.contracts', ARRAY['customer_or_supplier:review']::text[]),
  ('test-fiktiv-v2-leg-e', 'legal-advisory.contracts', ARRAY['customer_or_supplier:review']::text[])
) AS v(provider_key, code, document_actions)
WHERE s.provider_key = v.provider_key AND s.service_code = v.code;

-- Untergruppe bei Lebensmitteln (Nachtest 20b396a8, 18.12.2026): PRD-E ist
-- nur fuer Nahrungsergaenzungsmittel gedacht, nicht fuer Saeuglingsnahrung.
UPDATE public.provider_services SET subtopics = ARRAY['food_dietary_supplements']::text[]
 WHERE provider_key = 'test-fiktiv-v2-prd-e' AND service_code = 'product-compliance.labeling';

COMMIT;
