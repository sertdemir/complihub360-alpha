-- Eigener Leistungscode fuer das Angebot zur deutschen Systembeteiligung
-- (Fachpruefung, 22.12.2026: "Eine LUCID-Registrierung ist keine bestaetigte
-- Systembeteiligungsleistung").
--
-- Wie die uebrigen vorbereiteten Codes inaktiv: keine Auswahl im Dossier,
-- Zuordnung nur im isolierten Testmodus (serviceMatch.ts). Aktiviert wird
-- er erst mit der Freigabe fuer normale Konten.

INSERT INTO public.service_categories (code, parent_code, label_en, active, sort_order) VALUES
  ('product-packaging.system-participation-de', 'product-packaging', 'Packaging system participation (Germany)', false, 24)
ON CONFLICT (code) DO NOTHING;
