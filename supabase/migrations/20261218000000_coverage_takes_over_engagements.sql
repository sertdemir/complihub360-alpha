-- Anbieterwechsel (Fachpruefung, 18.12.2026; Entscheidung: nur anzeigen,
-- nicht sortieren).
--
-- Freiwillige Angabe des Anbieters je Leistung und Land: Uebernimmt er ein
-- laufendes Mandat von einem anderen Anbieter? NULL heisst "keine Angabe" und
-- ist kein Ausschluss. Die Suche zeigt die Angabe nur, wenn jemand den Anbieter
-- wechseln moechte; Relevanz und Reihenfolge lesen sie nicht.
--
-- Die Matching-Views bleiben unveraendert: die Suche liest die Spalte ueber
-- coverage_id nach.

ALTER TABLE public.provider_service_coverage
  ADD COLUMN IF NOT EXISTS takes_over_engagements boolean;

COMMENT ON COLUMN public.provider_service_coverage.takes_over_engagements IS
  'Selbstauskunft: uebernimmt laufende Mandate von einem anderen Anbieter (je Leistung und Land). NULL = keine Angabe. Nur Anzeige, nie Sortierung.';

INSERT INTO public.provider_field_visibility (field_path, visibility_class, note) VALUES
  ('provider_service_coverage.takes_over_engagements', 'anonymous', 'Selbstauskunft Anbieterwechsel, nur Anzeige, 2026-12-18')
ON CONFLICT (field_path) DO NOTHING;
