-- Fiktive Testanbieter V5 fuer die Closed Beta (Personas der Fachpruefung,
-- Stand 25.12.2026, Zielmaerkte FR, IT, ES, NL). Isolierter Testmodus.
--
-- KEINE Migration: nie auf die Produktion. Von Hand auf Staging bzw. Beta,
-- erst nach Freigabe durch Aktamir. Idempotent fuer `test-fiktiv-v5-…`;
-- nichts sonst wird beruehrt. Keine Kontaktadresse, kein Mitglied, keine Zahlung.
--
-- Je Land fuenf Profile mit Codes, die das Matching heute schon bedient
-- (serviceMatch.ts): Umsatzsteuer (Registrierung, Meldungen, in FR/IT/ES
-- Fiskalvertretung), EPR (Verpackung, Meldung, WEEE, Batterien), verantwortliche
-- Person und Kennzeichnung (Produktgruppen Elektro, Kosmetik, Haushalt,
-- Textil), Marken, Zoll und Lager. Dazu ein Teiltreffer: Umsatzsteuer FR nur
-- Registrierung. Kanada bekommt bewusst nichts (Entscheidung 26.12.2026).

BEGIN;

DELETE FROM public.provider_service_routes r USING public.provider_services s
 WHERE r.service_id = s.id AND s.provider_key LIKE 'test-fiktiv-v5-%';
DELETE FROM public.provider_service_coverage c USING public.provider_services s
 WHERE c.service_id = s.id AND s.provider_key LIKE 'test-fiktiv-v5-%';
DELETE FROM public.provider_services WHERE provider_key LIKE 'test-fiktiv-v5-%';
DELETE FROM public.providers WHERE is_test AND provider_key LIKE 'test-fiktiv-v5-%';

INSERT INTO public.providers (provider_key, name, is_test, partner_status, lifecycle_status, region, billing_ready) VALUES
  ('test-fiktiv-v5-vat-fr', 'TEST · V5 Umsatzsteuer FR', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-epr-fr', 'TEST · V5 EPR Verpackung, WEEE, Batterien FR', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-prd-fr', 'TEST · V5 Verantwortliche Person und Kennzeichnung FR', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-ip-fr', 'TEST · V5 Marken FR', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-log-fr', 'TEST · V5 Zoll und Lager FR', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-vat-it', 'TEST · V5 Umsatzsteuer IT', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-epr-it', 'TEST · V5 EPR Verpackung, WEEE, Batterien IT', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-prd-it', 'TEST · V5 Verantwortliche Person und Kennzeichnung IT', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-ip-it', 'TEST · V5 Marken IT', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-log-it', 'TEST · V5 Zoll und Lager IT', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-vat-es', 'TEST · V5 Umsatzsteuer ES', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-epr-es', 'TEST · V5 EPR Verpackung, WEEE, Batterien ES', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-prd-es', 'TEST · V5 Verantwortliche Person und Kennzeichnung ES', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-ip-es', 'TEST · V5 Marken ES', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-log-es', 'TEST · V5 Zoll und Lager ES', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-vat-nl', 'TEST · V5 Umsatzsteuer NL', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-epr-nl', 'TEST · V5 EPR Verpackung, WEEE, Batterien NL', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-prd-nl', 'TEST · V5 Verantwortliche Person und Kennzeichnung NL', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-ip-nl', 'TEST · V5 Marken NL', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-log-nl', 'TEST · V5 Zoll und Lager NL', true, 'active', 'active', 'Testregion', false),
  ('test-fiktiv-v5-vat-fr-reg', 'TEST · V5 Umsatzsteuer FR nur Registrierung', true, 'active', 'active', 'Testregion', false);

INSERT INTO public.provider_services (provider_key, service_code, service_name, status, description, actions, product_groups, document_types, subtopics)
SELECT v.provider_key, v.code, sc.label_en, 'approved', 'Fiktive Testleistung fuer die Closed Beta', v.actions, v.product_groups, v.document_types, v.subtopics
FROM (VALUES
  ('test-fiktiv-v5-vat-fr', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-fr', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-fr', 'tax-vat.fiscal-representation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-fr', 'product-packaging.packaging', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-fr', 'product-packaging.reporting', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-fr', 'environment.weee', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-fr', 'environment.batteries', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-prd-fr', 'product-compliance.responsible-person', '{}'::text[], ARRAY['electrical_or_electronic_products','cosmetics','household_products_or_furniture','clothing_textiles_or_footwear']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-prd-fr', 'product-compliance.labeling', '{}'::text[], ARRAY['electrical_or_electronic_products','cosmetics','household_products_or_furniture','clothing_textiles_or_footwear']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-ip-fr', 'legal-advisory.intellectual-property', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-log-fr', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-log-fr', 'logistics-customs.warehousing', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-it', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-it', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-it', 'tax-vat.fiscal-representation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-it', 'product-packaging.packaging', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-it', 'product-packaging.reporting', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-it', 'environment.weee', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-it', 'environment.batteries', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-prd-it', 'product-compliance.responsible-person', '{}'::text[], ARRAY['electrical_or_electronic_products','cosmetics','household_products_or_furniture','clothing_textiles_or_footwear']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-prd-it', 'product-compliance.labeling', '{}'::text[], ARRAY['electrical_or_electronic_products','cosmetics','household_products_or_furniture','clothing_textiles_or_footwear']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-ip-it', 'legal-advisory.intellectual-property', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-log-it', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-log-it', 'logistics-customs.warehousing', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-es', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-es', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-es', 'tax-vat.fiscal-representation', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-es', 'product-packaging.packaging', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-es', 'product-packaging.reporting', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-es', 'environment.weee', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-es', 'environment.batteries', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-prd-es', 'product-compliance.responsible-person', '{}'::text[], ARRAY['electrical_or_electronic_products','cosmetics','household_products_or_furniture','clothing_textiles_or_footwear']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-prd-es', 'product-compliance.labeling', '{}'::text[], ARRAY['electrical_or_electronic_products','cosmetics','household_products_or_furniture','clothing_textiles_or_footwear']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-ip-es', 'legal-advisory.intellectual-property', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-log-es', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-log-es', 'logistics-customs.warehousing', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-nl', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-nl', 'tax-vat.returns', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-nl', 'product-packaging.packaging', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-nl', 'product-packaging.reporting', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-nl', 'environment.weee', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-epr-nl', 'environment.batteries', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-prd-nl', 'product-compliance.responsible-person', '{}'::text[], ARRAY['electrical_or_electronic_products','cosmetics','household_products_or_furniture','clothing_textiles_or_footwear']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-prd-nl', 'product-compliance.labeling', '{}'::text[], ARRAY['electrical_or_electronic_products','cosmetics','household_products_or_furniture','clothing_textiles_or_footwear']::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-ip-nl', 'legal-advisory.intellectual-property', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-log-nl', 'logistics-customs.declarations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-log-nl', 'logistics-customs.warehousing', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[]),
  ('test-fiktiv-v5-vat-fr-reg', 'tax-vat.registrations', '{}'::text[], '{}'::text[], '{}'::text[], '{}'::text[])
) AS v(provider_key, code, actions, product_groups, document_types, subtopics)
JOIN public.service_categories sc ON sc.code = v.code;

INSERT INTO public.provider_service_coverage (service_id, country_code, status, approved_at)
SELECT s.id, v.country, 'approved', now()
FROM public.provider_services s JOIN (VALUES
  ('test-fiktiv-v5-vat-fr', 'tax-vat.registrations', 'FR'),
  ('test-fiktiv-v5-vat-fr', 'tax-vat.returns', 'FR'),
  ('test-fiktiv-v5-vat-fr', 'tax-vat.fiscal-representation', 'FR'),
  ('test-fiktiv-v5-epr-fr', 'product-packaging.packaging', 'FR'),
  ('test-fiktiv-v5-epr-fr', 'product-packaging.reporting', 'FR'),
  ('test-fiktiv-v5-epr-fr', 'environment.weee', 'FR'),
  ('test-fiktiv-v5-epr-fr', 'environment.batteries', 'FR'),
  ('test-fiktiv-v5-prd-fr', 'product-compliance.responsible-person', 'FR'),
  ('test-fiktiv-v5-prd-fr', 'product-compliance.labeling', 'FR'),
  ('test-fiktiv-v5-ip-fr', 'legal-advisory.intellectual-property', 'FR'),
  ('test-fiktiv-v5-log-fr', 'logistics-customs.declarations', 'FR'),
  ('test-fiktiv-v5-log-fr', 'logistics-customs.warehousing', 'FR'),
  ('test-fiktiv-v5-vat-it', 'tax-vat.registrations', 'IT'),
  ('test-fiktiv-v5-vat-it', 'tax-vat.returns', 'IT'),
  ('test-fiktiv-v5-vat-it', 'tax-vat.fiscal-representation', 'IT'),
  ('test-fiktiv-v5-epr-it', 'product-packaging.packaging', 'IT'),
  ('test-fiktiv-v5-epr-it', 'product-packaging.reporting', 'IT'),
  ('test-fiktiv-v5-epr-it', 'environment.weee', 'IT'),
  ('test-fiktiv-v5-epr-it', 'environment.batteries', 'IT'),
  ('test-fiktiv-v5-prd-it', 'product-compliance.responsible-person', 'IT'),
  ('test-fiktiv-v5-prd-it', 'product-compliance.labeling', 'IT'),
  ('test-fiktiv-v5-ip-it', 'legal-advisory.intellectual-property', 'IT'),
  ('test-fiktiv-v5-log-it', 'logistics-customs.declarations', 'IT'),
  ('test-fiktiv-v5-log-it', 'logistics-customs.warehousing', 'IT'),
  ('test-fiktiv-v5-vat-es', 'tax-vat.registrations', 'ES'),
  ('test-fiktiv-v5-vat-es', 'tax-vat.returns', 'ES'),
  ('test-fiktiv-v5-vat-es', 'tax-vat.fiscal-representation', 'ES'),
  ('test-fiktiv-v5-epr-es', 'product-packaging.packaging', 'ES'),
  ('test-fiktiv-v5-epr-es', 'product-packaging.reporting', 'ES'),
  ('test-fiktiv-v5-epr-es', 'environment.weee', 'ES'),
  ('test-fiktiv-v5-epr-es', 'environment.batteries', 'ES'),
  ('test-fiktiv-v5-prd-es', 'product-compliance.responsible-person', 'ES'),
  ('test-fiktiv-v5-prd-es', 'product-compliance.labeling', 'ES'),
  ('test-fiktiv-v5-ip-es', 'legal-advisory.intellectual-property', 'ES'),
  ('test-fiktiv-v5-log-es', 'logistics-customs.declarations', 'ES'),
  ('test-fiktiv-v5-log-es', 'logistics-customs.warehousing', 'ES'),
  ('test-fiktiv-v5-vat-nl', 'tax-vat.registrations', 'NL'),
  ('test-fiktiv-v5-vat-nl', 'tax-vat.returns', 'NL'),
  ('test-fiktiv-v5-epr-nl', 'product-packaging.packaging', 'NL'),
  ('test-fiktiv-v5-epr-nl', 'product-packaging.reporting', 'NL'),
  ('test-fiktiv-v5-epr-nl', 'environment.weee', 'NL'),
  ('test-fiktiv-v5-epr-nl', 'environment.batteries', 'NL'),
  ('test-fiktiv-v5-prd-nl', 'product-compliance.responsible-person', 'NL'),
  ('test-fiktiv-v5-prd-nl', 'product-compliance.labeling', 'NL'),
  ('test-fiktiv-v5-ip-nl', 'legal-advisory.intellectual-property', 'NL'),
  ('test-fiktiv-v5-log-nl', 'logistics-customs.declarations', 'NL'),
  ('test-fiktiv-v5-log-nl', 'logistics-customs.warehousing', 'NL'),
  ('test-fiktiv-v5-vat-fr-reg', 'tax-vat.registrations', 'FR')
) AS v(provider_key, code, country) ON s.provider_key = v.provider_key AND s.service_code = v.code;

COMMIT;
