-- Eigener Leistungscode fuer Pruefung und Beratung bei Produkten (PRD04).
-- Freigabe der Fachpruefung und von Aktamir am 23.12.2026, nur Testmodus.
--
-- Wie die uebrigen vorbereiteten Codes inaktiv: keine Auswahl im Dossier fuer
-- normale Anbieter, Zuordnung nur im isolierten Testmodus (serviceMatch.ts).
-- Aktiviert wird er erst mit der Freigabe fuer normale Konten.

INSERT INTO public.service_categories (code, parent_code, label_en, active, sort_order) VALUES
  ('product-compliance.review-advice', 'product-compliance', 'Product compliance review and advice', false, 9)
ON CONFLICT (code) DO NOTHING;
