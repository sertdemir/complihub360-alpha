-- ─── Steuer-ID als Angabe des Anbieters ──────────────────────────────────────
--
-- Beta-Befund P01 (05.12.2026): Die Steuer-ID liess sich im Admin nicht
-- nachfordern, und der Anbieter konnte nur eine Nummer in ein Feld tippen, das
-- auf das EU-Register (VIES) zugeschnitten war. Ein Anbieter ausserhalb der EU
-- hat keine solche Nummer, wohl aber eine Steuer-ID.
--
-- Die Angabe traegt jetzt, was der Pruefer braucht, um sie einzuordnen:
--   * issuing_country  — das Land, das die Kennung ausgestellt hat (ISO-2)
--   * identifier_type  — welche Art Kennung es ist
-- Die Nummer selbst steht wie bisher in `identifier`.
--
-- Die Pruefung bleibt beim Menschen: eine Registerauskunft (VIES) ist ein
-- Hinweis in `reviewer_notes`, kein Ergebnis. Deshalb hier keine neuen
-- Zustaende — die Angabe ist `received`, bis ein Pruefer entscheidet.

ALTER TABLE public.provider_evidence
  ADD COLUMN IF NOT EXISTS issuing_country text
    CHECK (issuing_country IS NULL OR issuing_country ~ '^[A-Z]{2}$'),
  ADD COLUMN IF NOT EXISTS identifier_type text
    CHECK (identifier_type IS NULL OR identifier_type IN ('vat', 'tax_number', 'other'));

COMMENT ON COLUMN public.provider_evidence.issuing_country IS
  'Land, das die Kennung ausgestellt hat (ISO-2). Nur bei Angaben des Anbieters zur Steuer-ID gesetzt.';
COMMENT ON COLUMN public.provider_evidence.identifier_type IS
  'Art der Kennung: vat (USt-IdNr.), tax_number (nationale Steuernummer), other.';
