-- Isolierter Testmodus fuer das Matching (Vorgabe der Fachpruefung, 12.12.2026)
--
-- Die neuen Leistungscodes und Zuordnungen duerfen nicht fuer normale Anfragen
-- gelten. Die Abnahme laeuft deshalb mit FIKTIVEN Anbietern und
-- gekennzeichneten Testkonten:
--
--   1. `providers.is_test` kennzeichnet ein fiktives Profil.
--   2. `matchable_provider_services` schliesst solche Profile aus. Jeder
--      bestehende Leser der View (Suche, Risk Map, Benachrichtigungen, Abos,
--      Marktanfragen) sieht sie damit nie — ohne dass eine Stelle im Code
--      daran denken muss.
--   3. `matchable_test_provider_services` zeigt NUR fiktive Profile. Die Suche
--      liest sie allein fuer ein Testkonto in einem Test-Build
--      (MATCH_TEST_MODE=1, app_metadata.test_account).
--
-- Ein Testkonto ist kein Schema: das Kennzeichen steht in
-- auth.users.raw_app_meta_data und ist nur mit dem Service-Schluessel setzbar.
--
-- Echte Profile aendert diese Migration nicht: `is_test` ist ueberall false.

ALTER TABLE public.providers
  ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.providers.is_test IS
  'Fiktives Profil fuer die Abnahme des Matchings. Erscheint nie in matchable_provider_services, nur in matchable_test_provider_services. Nie fuer ein echtes Profil setzen.';

INSERT INTO public.provider_field_visibility (field_path, visibility_class, note) VALUES
  ('providers.is_test', 'internal', 'Kennzeichen fiktives Testprofil, 2026-12-13')
ON CONFLICT (field_path) DO NOTHING;

-- Spalten in Name, Typ und Reihenfolge unveraendert; neu ist nur die letzte
-- Bedingung.
CREATE OR REPLACE VIEW public.matchable_provider_services AS
SELECT
  s.id                AS service_id,
  s.provider_key,
  s.service_code,
  s.service_name,
  c.id                AS coverage_id,
  c.country_code,
  c.jurisdiction_code,
  c.limitations       AS coverage_limitations,

  -- Matching-Eingaben je Leistung, nicht je Anbieter (§10, §15)
  s.approved_synonyms,
  s.exclusions,
  s.price_min,
  s.price_max,
  s.currency,
  s.pricing_basis,
  s.response_time_hours,
  s.completion_days_estimate,
  s.capacity_status,

  -- Nebenachsen: gemeldet, nicht gefiltert.
  p.availability      AS provider_availability,
  p.billing_ready     AS bookable_chargeable,
  p.lifecycle_status  AS provider_lifecycle_status,

  -- Neu: der Bereich, in dem diese Leistung zaehlt. Bei einem Bereich er
  -- selbst, bei einer Unterkategorie der Elternbereich.
  COALESCE(sc.parent_code, sc.code) AS area_code
FROM public.provider_services s
JOIN public.provider_service_coverage c ON c.service_id = s.id
JOIN public.providers p                 ON p.provider_key = s.provider_key
JOIN public.service_categories sc       ON sc.code = s.service_code
WHERE
  (
    p.lifecycle_status IN ('active', 'limited')
    OR (p.lifecycle_status = 'reverification_due'
        AND p.reverification_grace_until IS NOT NULL
        AND p.reverification_grace_until > now())
  )
  AND s.status IN ('approved', 'limited')
  AND c.status IN ('approved', 'limited')
  AND (c.expires_at IS NULL OR c.expires_at > now())
  AND NOT p.is_test;

ALTER VIEW public.matchable_provider_services SET (security_invoker = true);
REVOKE ALL ON public.matchable_provider_services FROM anon, authenticated;

CREATE OR REPLACE VIEW public.matchable_test_provider_services AS
SELECT
  s.id                AS service_id,
  s.provider_key,
  s.service_code,
  s.service_name,
  c.id                AS coverage_id,
  c.country_code,
  c.jurisdiction_code,
  c.limitations       AS coverage_limitations,

  -- Matching-Eingaben je Leistung, nicht je Anbieter (§10, §15)
  s.approved_synonyms,
  s.exclusions,
  s.price_min,
  s.price_max,
  s.currency,
  s.pricing_basis,
  s.response_time_hours,
  s.completion_days_estimate,
  s.capacity_status,

  -- Nebenachsen: gemeldet, nicht gefiltert.
  p.availability      AS provider_availability,
  p.billing_ready     AS bookable_chargeable,
  p.lifecycle_status  AS provider_lifecycle_status,

  -- Neu: der Bereich, in dem diese Leistung zaehlt. Bei einem Bereich er
  -- selbst, bei einer Unterkategorie der Elternbereich.
  COALESCE(sc.parent_code, sc.code) AS area_code
FROM public.provider_services s
JOIN public.provider_service_coverage c ON c.service_id = s.id
JOIN public.providers p                 ON p.provider_key = s.provider_key
JOIN public.service_categories sc       ON sc.code = s.service_code
WHERE
  (
    p.lifecycle_status IN ('active', 'limited')
    OR (p.lifecycle_status = 'reverification_due'
        AND p.reverification_grace_until IS NOT NULL
        AND p.reverification_grace_until > now())
  )
  AND s.status IN ('approved', 'limited')
  AND c.status IN ('approved', 'limited')
  AND (c.expires_at IS NULL OR c.expires_at > now())
  AND p.is_test;

ALTER VIEW public.matchable_test_provider_services SET (security_invoker = true);
REVOKE ALL ON public.matchable_test_provider_services FROM anon, authenticated;

COMMENT ON VIEW public.matchable_test_provider_services IS
  'Wie matchable_provider_services, aber NUR fiktive Testprofile (providers.is_test). Gelesen allein von der Suche eines Testkontos in einem Test-Build.';
