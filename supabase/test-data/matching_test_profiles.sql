-- Fiktive Testprofile fuer die Abnahme des Matchings (isolierter Testmodus).
--
-- KEINE Migration: diese Datei wird nirgends automatisch eingespielt und
-- gehoert nie auf die Produktion. Von Hand auf Staging bzw. Beta ausfuehren,
-- nachdem `20261213000000_matching_test_mode.sql` dort liegt.
--
-- Idempotent: raeumt nur Profile mit `is_test` und dem Schluessel
-- `test-fiktiv-…` ab und legt sie neu an. Echte Profile bleiben unberuehrt.
-- `billing_ready` bleibt false: ein Testprofil ist nicht buchbar. Keine
-- Kontaktadresse, keine Website — es gibt niemanden, den eine Nachricht
-- erreichen koennte.
--
-- Dieselbe Liste steht lesbar in docs/wizard/testprofile-matching-2026-12-12.md.

BEGIN;

DELETE FROM public.provider_service_routes r USING public.provider_services s, public.providers p
 WHERE r.service_id = s.id AND s.provider_key = p.provider_key AND p.is_test AND p.provider_key LIKE 'test-fiktiv-%' AND p.provider_key NOT LIKE 'test-fiktiv-v2-%' AND p.provider_key NOT LIKE 'test-fiktiv-v3-%';
DELETE FROM public.provider_service_coverage c USING public.provider_services s, public.providers p
 WHERE c.service_id = s.id AND s.provider_key = p.provider_key AND p.is_test AND p.provider_key LIKE 'test-fiktiv-%' AND p.provider_key NOT LIKE 'test-fiktiv-v2-%' AND p.provider_key NOT LIKE 'test-fiktiv-v3-%';
DELETE FROM public.provider_services s USING public.providers p
 WHERE s.provider_key = p.provider_key AND p.is_test AND p.provider_key LIKE 'test-fiktiv-%' AND p.provider_key NOT LIKE 'test-fiktiv-v2-%' AND p.provider_key NOT LIKE 'test-fiktiv-v3-%';
DELETE FROM public.providers WHERE is_test AND provider_key LIKE 'test-fiktiv-%' AND provider_key NOT LIKE 'test-fiktiv-v2-%' AND provider_key NOT LIKE 'test-fiktiv-v3-%';

INSERT INTO public.providers (provider_key, name, is_test, partner_status, lifecycle_status, region, billing_ready) VALUES
  ('test-fiktiv-tax-a', 'TEST · Steuer A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-tax-b', 'TEST · Steuer B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-zoll', 'TEST · Zoll', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-zoll-anmeldung', 'TEST · Zollanmeldung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-paket-de-uk', 'TEST · Paket DE nach UK', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-zoll-paket', 'TEST · Zoll und Paket', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-fracht-de-uk', 'TEST · Fracht DE nach UK', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-lager-uk', 'TEST · Lager UK', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-logistik-uk-us', 'TEST · Logistik UK und US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-marketing-mail', 'TEST · Marketing E-Mail Setup', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-marketing-mail-beratung', 'TEST · Marketing E-Mail Beratung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-marketing-cookies', 'TEST · Marketing Cookies', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-datenschutz-hinweise', 'TEST · Datenschutz Personal', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-datenschutz-website', 'TEST · Datenschutz Website', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-datenschutz-avv', 'TEST · Datenschutz AVV', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-recht-vertraege', 'TEST · Recht Vertragsprüfung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-recht-vertraege-erstellung', 'TEST · Recht Vertragserstellung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-recht-arbeit', 'TEST · Recht Arbeit', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-produkt-label', 'TEST · Kennzeichnung Kosmetik', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-produkt-label-elektro', 'TEST · Kennzeichnung Elektro', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-produkt-pruefung', 'TEST · Produkt Prüfung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-agent-us', 'TEST · Agent US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-agent-adresse-us', 'TEST · Agent und Adresse US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-verpackung-de', 'TEST · Verpackung DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-weee-batterien-de', 'TEST · WEEE und Batterien DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-sdb-de', 'TEST · Sicherheitsdatenblatt DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-sdb-etikett-de', 'TEST · Datenblatt und Etikett DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-fulfilment-us', 'TEST · Fulfilment US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-paket-kreuz', 'TEST · Paket Kreuzstrecken', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-fiskal-einfuhr-nl', 'TEST · Fiskal Einfuhr NL', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-fiskal-fernverkauf-nl', 'TEST · Fiskal Fernverkauf NL', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-schwellen-eu-de', 'TEST · Schwellen EU DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-nexus-us', 'TEST · Nexus US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-marketing-sms', 'TEST · Marketing SMS Setup', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-recht-arbeitsvertrag', 'TEST · Recht Arbeitsvertragsprüfung', true, 'active', 'active', 'Testregion', false),
  -- Zoll je Land (Fachpruefung, 16.12.2026): bestaetigt, passt nicht, nicht bestaetigt.
  ('test-fiktiv-zoll-de-uk', 'TEST · Zoll DE und UK', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-zollvertretung-de', 'TEST · Zollvertretung DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-zoll-bereich', 'TEST · Zoll nur Bereich', true, 'active', 'active', 'Testregion', false);

INSERT INTO public.provider_services (provider_key, service_code, service_name, status, description, actions, people_groups, document_types, product_groups)
SELECT v.provider_key, v.code, sc.label_en, 'approved', 'Fiktive Testleistung fuer die Abnahme des Matchings', v.actions, v.people_groups, v.document_types, v.product_groups
FROM (VALUES
  ('test-fiktiv-tax-a', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-tax-a', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-tax-b', 'tax-vat', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll', 'logistics-customs.broker', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll-anmeldung', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll-de-uk', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll-de-uk', 'logistics-customs.broker', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zollvertretung-de', 'logistics-customs.broker', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll-bereich', 'logistics-customs', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-paket-de-uk', 'logistics-customs.parcel', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll-paket', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll-paket', 'logistics-customs.broker', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-zoll-paket', 'logistics-customs.parcel', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-fracht-de-uk', 'logistics-customs.freight', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-lager-uk', 'logistics-customs.warehousing', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-lager-uk', 'logistics-customs.fulfillment', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-lager-uk', 'logistics-customs.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-logistik-uk-us', 'logistics-customs.warehousing', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-logistik-uk-us', 'logistics-customs.fulfillment', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-logistik-uk-us', 'logistics-customs.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-marketing-mail', 'marketing-seo.email-sms', ARRAY['setup_and_improvements']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-marketing-mail-beratung', 'marketing-seo.email-sms', ARRAY['review_and_advice']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-marketing-cookies', 'marketing-seo.cookies', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-datenschutz-hinweise', 'data-privacy.notices', ARRAY['review_existing_documents']::text[], ARRAY['employees_or_job_applicants']::text[], ARRAY['staff_or_recruitment_privacy_notice']::text[], '{}'::text[]),
  ('test-fiktiv-datenschutz-website', 'data-privacy.notices', ARRAY['create_new_documents']::text[], ARRAY['website_or_app_users']::text[], ARRAY['website_or_app_privacy_notice']::text[], '{}'::text[]),
  ('test-fiktiv-datenschutz-avv', 'data-privacy.dpa', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-recht-vertraege', 'legal-advisory.contracts', ARRAY['review']::text[], '{}'::text[], ARRAY['customer_or_supplier']::text[], '{}'::text[]),
  ('test-fiktiv-recht-vertraege-erstellung', 'legal-advisory.contracts', ARRAY['create_new_documents']::text[], '{}'::text[], ARRAY['customer_or_supplier']::text[], '{}'::text[]),
  ('test-fiktiv-recht-arbeit', 'legal-advisory.employment', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-produkt-label', 'product-compliance.labeling', ARRAY['review_or_update_existing_ones']::text[], '{}'::text[], '{}'::text[], ARRAY['cosmetics_or_personal_care']::text[]),
  ('test-fiktiv-produkt-label-elektro', 'product-compliance.labeling', ARRAY['create_new_labels_or_instructions']::text[], '{}'::text[], '{}'::text[], ARRAY['electrical_or_electronic_products']::text[]),
  ('test-fiktiv-produkt-pruefung', 'product-compliance.testing', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-agent-us', 'corporate-structure.registered-agent', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-agent-adresse-us', 'corporate-structure.registered-agent', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-agent-adresse-us', 'corporate-structure.registered-address', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-verpackung-de', 'product-packaging.packaging', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-weee-batterien-de', 'environment.weee', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-weee-batterien-de', 'environment.batteries', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-fulfilment-us', 'logistics-customs.fulfillment', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-paket-kreuz', 'logistics-customs.parcel', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-fiskal-einfuhr-nl', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-fiskal-einfuhr-nl', 'tax-vat.fiscal-representation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-fiskal-fernverkauf-nl', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-fiskal-fernverkauf-nl', 'tax-vat.fiscal-representation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-schwellen-eu-de', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-schwellen-eu-de', 'tax-vat.threshold-monitoring', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-nexus-us', 'tax-vat.threshold-monitoring', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-marketing-sms', 'marketing-seo.email-sms', ARRAY['setup_and_improvements']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-recht-arbeitsvertrag', 'legal-advisory.contracts', ARRAY['review']::text[], '{}'::text[], ARRAY['employment_or_contractor']::text[], '{}'::text[]),
  ('test-fiktiv-sdb-de', 'environment.safety-data-sheets', ARRAY['review_or_update_existing_materials']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-sdb-etikett-de', 'environment.safety-data-sheets', ARRAY['create_new_materials','review_or_update_existing_materials']::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-sdb-etikett-de', 'environment.hazard-labels', ARRAY['create_new_materials','review_or_update_existing_materials']::text[], '{}'::text[], '{}'::text[], '{}'::text[])
) AS v(provider_key, code, actions, people_groups, document_types, product_groups)
JOIN public.service_categories sc ON sc.code = v.code;

INSERT INTO public.provider_service_coverage (service_id, country_code, status, approved_at)
SELECT s.id, v.country, 'approved', now()
FROM public.provider_services s JOIN (VALUES
  ('test-fiktiv-tax-a', 'tax-vat.registrations', 'DE'),
  ('test-fiktiv-tax-a', 'tax-vat.returns', 'DE'),
  ('test-fiktiv-tax-b', 'tax-vat', 'DE'),
  ('test-fiktiv-zoll', 'logistics-customs.declarations', 'DE'),
  ('test-fiktiv-zoll', 'logistics-customs.broker', 'DE'),
  ('test-fiktiv-zoll-anmeldung', 'logistics-customs.declarations', 'DE'),
  ('test-fiktiv-zoll-de-uk', 'logistics-customs.declarations', 'DE'),
  ('test-fiktiv-zoll-de-uk', 'logistics-customs.declarations', 'UK'),
  ('test-fiktiv-zoll-de-uk', 'logistics-customs.broker', 'UK'),
  ('test-fiktiv-zollvertretung-de', 'logistics-customs.broker', 'DE'),
  ('test-fiktiv-zoll-bereich', 'logistics-customs', 'DE'),
  ('test-fiktiv-zoll-bereich', 'logistics-customs', 'UK'),
  ('test-fiktiv-paket-de-uk', 'logistics-customs.parcel', 'DE'),
  ('test-fiktiv-zoll-paket', 'logistics-customs.declarations', 'DE'),
  ('test-fiktiv-zoll-paket', 'logistics-customs.broker', 'DE'),
  ('test-fiktiv-zoll-paket', 'logistics-customs.parcel', 'DE'),
  ('test-fiktiv-fracht-de-uk', 'logistics-customs.freight', 'DE'),
  ('test-fiktiv-lager-uk', 'logistics-customs.warehousing', 'UK'),
  ('test-fiktiv-lager-uk', 'logistics-customs.fulfillment', 'UK'),
  ('test-fiktiv-lager-uk', 'logistics-customs.returns', 'UK'),
  ('test-fiktiv-logistik-uk-us', 'logistics-customs.warehousing', 'UK'),
  ('test-fiktiv-logistik-uk-us', 'logistics-customs.fulfillment', 'US'),
  ('test-fiktiv-logistik-uk-us', 'logistics-customs.returns', 'US'),
  ('test-fiktiv-marketing-mail', 'marketing-seo.email-sms', 'UK'),
  ('test-fiktiv-marketing-mail-beratung', 'marketing-seo.email-sms', 'UK'),
  ('test-fiktiv-marketing-cookies', 'marketing-seo.cookies', 'UK'),
  ('test-fiktiv-datenschutz-hinweise', 'data-privacy.notices', 'UK'),
  ('test-fiktiv-datenschutz-website', 'data-privacy.notices', 'UK'),
  ('test-fiktiv-datenschutz-avv', 'data-privacy.dpa', 'UK'),
  ('test-fiktiv-recht-vertraege', 'legal-advisory.contracts', 'UK'),
  ('test-fiktiv-recht-vertraege-erstellung', 'legal-advisory.contracts', 'UK'),
  ('test-fiktiv-recht-arbeit', 'legal-advisory.employment', 'UK'),
  ('test-fiktiv-produkt-label', 'product-compliance.labeling', 'DE'),
  ('test-fiktiv-produkt-label-elektro', 'product-compliance.labeling', 'DE'),
  ('test-fiktiv-produkt-pruefung', 'product-compliance.testing', 'DE'),
  ('test-fiktiv-agent-us', 'corporate-structure.registered-agent', 'US'),
  ('test-fiktiv-agent-adresse-us', 'corporate-structure.registered-agent', 'US'),
  ('test-fiktiv-agent-adresse-us', 'corporate-structure.registered-address', 'US'),
  ('test-fiktiv-verpackung-de', 'product-packaging.packaging', 'DE'),
  ('test-fiktiv-weee-batterien-de', 'environment.weee', 'DE'),
  ('test-fiktiv-weee-batterien-de', 'environment.batteries', 'DE'),
  ('test-fiktiv-fulfilment-us', 'logistics-customs.fulfillment', 'US'),
  ('test-fiktiv-paket-kreuz', 'logistics-customs.parcel', 'DE'),
  ('test-fiktiv-fiskal-einfuhr-nl', 'tax-vat.registrations', 'NL'),
  ('test-fiktiv-fiskal-einfuhr-nl', 'tax-vat.fiscal-representation', 'NL'),
  ('test-fiktiv-fiskal-fernverkauf-nl', 'tax-vat.registrations', 'NL'),
  ('test-fiktiv-fiskal-fernverkauf-nl', 'tax-vat.fiscal-representation', 'NL'),
  ('test-fiktiv-schwellen-eu-de', 'tax-vat.registrations', 'DE'),
  ('test-fiktiv-schwellen-eu-de', 'tax-vat.threshold-monitoring', 'DE'),
  ('test-fiktiv-nexus-us', 'tax-vat.threshold-monitoring', 'US'),
  ('test-fiktiv-marketing-sms', 'marketing-seo.email-sms', 'UK'),
  ('test-fiktiv-recht-arbeitsvertrag', 'legal-advisory.contracts', 'UK'),
  ('test-fiktiv-sdb-de', 'environment.safety-data-sheets', 'DE'),
  ('test-fiktiv-sdb-etikett-de', 'environment.safety-data-sheets', 'DE'),
  ('test-fiktiv-sdb-etikett-de', 'environment.hazard-labels', 'DE')
) AS v(provider_key, code, country) ON v.provider_key = s.provider_key AND v.code = s.service_code;

-- Strecken: gerichtet. DE → UK ist nicht UK → DE.
INSERT INTO public.provider_service_routes (service_id, origin_country, destination_country, status, approved_at)
SELECT s.id, v.origin, v.destination, 'approved', now()
FROM public.provider_services s JOIN (VALUES
  ('test-fiktiv-paket-de-uk', 'logistics-customs.parcel', 'DE', 'UK'),
  ('test-fiktiv-zoll-paket', 'logistics-customs.parcel', 'DE', 'UK'),
  ('test-fiktiv-fracht-de-uk', 'logistics-customs.freight', 'DE', 'UK'),
  -- Nur die NICHT angefragten Kreuzstrecken aus Fall 10 (DE → UK und NL → US).
  ('test-fiktiv-paket-kreuz', 'logistics-customs.parcel', 'DE', 'US'),
  ('test-fiktiv-paket-kreuz', 'logistics-customs.parcel', 'NL', 'UK')
) AS v(provider_key, code, origin, destination) ON v.provider_key = s.provider_key AND v.code = s.service_code;

-- Umfang (Steuern) und Kanal (Marketing) stehen im Feld `subtopics`.
UPDATE public.provider_services s SET subtopics = v.subtopics
FROM (VALUES
  ('test-fiktiv-fiskal-einfuhr-nl', 'tax-vat.fiscal-representation', ARRAY['import_vat']::text[]),
  ('test-fiktiv-fiskal-fernverkauf-nl', 'tax-vat.fiscal-representation', ARRAY['distance_sales']::text[]),
  ('test-fiktiv-schwellen-eu-de', 'tax-vat.threshold-monitoring', ARRAY['eu_vat_thresholds']::text[]),
  ('test-fiktiv-nexus-us', 'tax-vat.threshold-monitoring', ARRAY['us_sales_tax_nexus']::text[]),
  ('test-fiktiv-marketing-mail', 'marketing-seo.email-sms', ARRAY['email']::text[]),
  ('test-fiktiv-marketing-mail-beratung', 'marketing-seo.email-sms', ARRAY['email']::text[]),
  ('test-fiktiv-marketing-sms', 'marketing-seo.email-sms', ARRAY['sms_text_messages']::text[])
) AS v(provider_key, code, subtopics)
WHERE s.provider_key = v.provider_key AND s.service_code = v.code;

-- Paare aus Vertragsart und Handlung (Fachpruefung, 15.12.2026): nur ein
-- einzeln hinterlegtes Paar bestaetigt ein angefragtes Paar.
UPDATE public.provider_services s SET document_actions = v.document_actions
FROM (VALUES
  ('test-fiktiv-recht-vertraege', 'legal-advisory.contracts', ARRAY['customer_or_supplier:review']::text[]),
  ('test-fiktiv-recht-vertraege-erstellung', 'legal-advisory.contracts', ARRAY['customer_or_supplier:create_new_documents']::text[]),
  ('test-fiktiv-recht-arbeitsvertrag', 'legal-advisory.contracts', ARRAY['employment_or_contractor:review']::text[])
) AS v(provider_key, code, document_actions)
WHERE s.provider_key = v.provider_key AND s.service_code = v.code;

COMMIT;
