-- Paare aus Vertragsart und Handlung je Leistung (Fachpruefung, 15.12.2026)
--
-- Vorgabe: Vertragsart und Handlung werden als einzelne Paare hinterlegt und
-- bestaetigt. Wer AGB prueft und Liefervertraege erstellt, ist damit nicht fuer
-- die Erstellung von AGB oder die Pruefung von Liefervertraegen bestaetigt.
--
-- Die beiden flachen Listen (`document_types`, `actions`) koennen das nicht
-- ausdruecken: aus {Kundenvertrag, Arbeitsvertrag} x {pruefen, erstellen}
-- liesse sich jedes der vier Paare ableiten. Das neue Feld traegt genau die
-- Paare, die der Anbieter uebernimmt, als `<vertragsart>:<handlung>` in den
-- Schluesseln der Wizard-Antworten (J06 und J03).
--
-- Leer = nicht hinterlegt: das Matching wertet ein angefragtes Paar dann als
-- "nicht bestaetigt", nie als "passt nicht". Echte Profile aendert diese
-- Migration nicht.

ALTER TABLE public.provider_services
  ADD COLUMN IF NOT EXISTS document_actions text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.provider_services.document_actions IS
  'Paare aus Vertragsart und Handlung, die der Anbieter zu dieser Leistung uebernimmt, als <vertragsart>:<handlung> (Schluessel der Wizard-Antworten J06 und J03). Leer = nicht hinterlegt; ein angefragtes Paar bleibt dann nicht bestaetigt.';

INSERT INTO public.provider_field_visibility (field_path, visibility_class, note) VALUES
  ('provider_services.document_actions', 'internal', 'Matching-Eingabe: Paare aus Vertragsart und Handlung, 2026-12-15')
ON CONFLICT (field_path) DO NOTHING;
