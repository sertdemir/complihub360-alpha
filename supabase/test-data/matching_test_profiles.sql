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
-- Dieselbe Liste steht lesbar in docs/wizard/testprofile-matching-2026-12-13.md.

BEGIN;

DELETE FROM public.provider_service_coverage c USING public.provider_services s, public.providers p
 WHERE c.service_id = s.id AND s.provider_key = p.provider_key AND p.is_test AND p.provider_key LIKE 'test-fiktiv-%';
DELETE FROM public.provider_services s USING public.providers p
 WHERE s.provider_key = p.provider_key AND p.is_test AND p.provider_key LIKE 'test-fiktiv-%';
DELETE FROM public.providers WHERE is_test AND provider_key LIKE 'test-fiktiv-%';

INSERT INTO public.providers (provider_key, name, is_test, partner_status, lifecycle_status, region, billing_ready) VALUES
  ('test-fiktiv-tax-a', 'TEST · Steuer A', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-tax-b', 'TEST · Steuer B', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-zoll', 'TEST · Zoll', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-zoll-anmeldung', 'TEST · Zollanmeldung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-lager-uk', 'TEST · Lager UK', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-logistik-uk-us', 'TEST · Logistik UK und US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-marketing-mail', 'TEST · Marketing E-Mail', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-marketing-cookies', 'TEST · Marketing Cookies', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-datenschutz-hinweise', 'TEST · Datenschutz Hinweise', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-datenschutz-avv', 'TEST · Datenschutz AVV', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-recht-vertraege', 'TEST · Recht Verträge', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-recht-arbeit', 'TEST · Recht Arbeit', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-produkt-label', 'TEST · Produkt Kennzeichnung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-produkt-pruefung', 'TEST · Produkt Prüfung', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-agent-us', 'TEST · Agent US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-agent-adresse-us', 'TEST · Agent und Adresse US', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-verpackung-de', 'TEST · Verpackung DE', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-weee-batterien-de', 'TEST · WEEE und Batterien DE', true, 'active', 'active', 'Testregion', false);

WITH svc AS (
  INSERT INTO public.provider_services (provider_key, service_code, service_name, status, description)
  SELECT v.provider_key, v.code, sc.label_en, 'approved', 'Fiktive Testleistung fuer die Abnahme des Matchings'
  FROM (VALUES
    ('test-fiktiv-tax-a', 'tax-vat.registrations'),
    ('test-fiktiv-tax-a', 'tax-vat.returns'),
    ('test-fiktiv-tax-b', 'tax-vat'),
    ('test-fiktiv-zoll', 'logistics-customs.declarations'),
    ('test-fiktiv-zoll', 'logistics-customs.broker'),
    ('test-fiktiv-zoll-anmeldung', 'logistics-customs.declarations'),
    ('test-fiktiv-lager-uk', 'logistics-customs.warehousing'),
    ('test-fiktiv-lager-uk', 'logistics-customs.fulfillment'),
    ('test-fiktiv-lager-uk', 'logistics-customs.returns'),
    ('test-fiktiv-logistik-uk-us', 'logistics-customs.warehousing'),
    ('test-fiktiv-logistik-uk-us', 'logistics-customs.fulfillment'),
    ('test-fiktiv-logistik-uk-us', 'logistics-customs.returns'),
    ('test-fiktiv-marketing-mail', 'marketing-seo.email-sms'),
    ('test-fiktiv-marketing-cookies', 'marketing-seo.cookies'),
    ('test-fiktiv-datenschutz-hinweise', 'data-privacy.notices'),
    ('test-fiktiv-datenschutz-avv', 'data-privacy.dpa'),
    ('test-fiktiv-recht-vertraege', 'legal-advisory.contracts'),
    ('test-fiktiv-recht-arbeit', 'legal-advisory.employment'),
    ('test-fiktiv-produkt-label', 'product-compliance.labeling'),
    ('test-fiktiv-produkt-pruefung', 'product-compliance.testing'),
    ('test-fiktiv-agent-us', 'corporate-structure.registered-agent'),
    ('test-fiktiv-agent-adresse-us', 'corporate-structure.registered-agent'),
    ('test-fiktiv-agent-adresse-us', 'corporate-structure.registered-address'),
    ('test-fiktiv-verpackung-de', 'product-packaging.packaging'),
    ('test-fiktiv-weee-batterien-de', 'environment.weee'),
    ('test-fiktiv-weee-batterien-de', 'environment.batteries')
  ) AS v(provider_key, code)
  JOIN public.service_categories sc ON sc.code = v.code
  RETURNING id, provider_key, service_code
)
INSERT INTO public.provider_service_coverage (service_id, country_code, status, approved_at)
SELECT svc.id, v.country, 'approved', now()
FROM svc JOIN (VALUES
    ('test-fiktiv-tax-a', 'tax-vat.registrations', 'DE'),
    ('test-fiktiv-tax-a', 'tax-vat.returns', 'DE'),
    ('test-fiktiv-tax-b', 'tax-vat', 'DE'),
    ('test-fiktiv-zoll', 'logistics-customs.declarations', 'DE'),
    ('test-fiktiv-zoll', 'logistics-customs.broker', 'DE'),
    ('test-fiktiv-zoll-anmeldung', 'logistics-customs.declarations', 'DE'),
    ('test-fiktiv-lager-uk', 'logistics-customs.warehousing', 'UK'),
    ('test-fiktiv-lager-uk', 'logistics-customs.fulfillment', 'UK'),
    ('test-fiktiv-lager-uk', 'logistics-customs.returns', 'UK'),
    ('test-fiktiv-logistik-uk-us', 'logistics-customs.warehousing', 'UK'),
    ('test-fiktiv-logistik-uk-us', 'logistics-customs.fulfillment', 'US'),
    ('test-fiktiv-logistik-uk-us', 'logistics-customs.returns', 'US'),
    ('test-fiktiv-marketing-mail', 'marketing-seo.email-sms', 'UK'),
    ('test-fiktiv-marketing-cookies', 'marketing-seo.cookies', 'UK'),
    ('test-fiktiv-datenschutz-hinweise', 'data-privacy.notices', 'UK'),
    ('test-fiktiv-datenschutz-avv', 'data-privacy.dpa', 'UK'),
    ('test-fiktiv-recht-vertraege', 'legal-advisory.contracts', 'UK'),
    ('test-fiktiv-recht-arbeit', 'legal-advisory.employment', 'UK'),
    ('test-fiktiv-produkt-label', 'product-compliance.labeling', 'DE'),
    ('test-fiktiv-produkt-pruefung', 'product-compliance.testing', 'DE'),
    ('test-fiktiv-agent-us', 'corporate-structure.registered-agent', 'US'),
    ('test-fiktiv-agent-adresse-us', 'corporate-structure.registered-agent', 'US'),
    ('test-fiktiv-agent-adresse-us', 'corporate-structure.registered-address', 'US'),
    ('test-fiktiv-verpackung-de', 'product-packaging.packaging', 'DE'),
    ('test-fiktiv-weee-batterien-de', 'environment.weee', 'DE'),
    ('test-fiktiv-weee-batterien-de', 'environment.batteries', 'DE')
) AS v(provider_key, code, country) ON v.provider_key = svc.provider_key AND v.code = svc.service_code;

COMMIT;
