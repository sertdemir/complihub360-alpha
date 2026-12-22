-- ════════════════════════════════════════════════════════════════════════════
-- Sprache der Benachrichtigungen je Konto (Fachpruefung 22.12.2026)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Befund: Alle Mails kamen auf Englisch, unabhaengig von der gewaehlten
-- Sprache. Die Mail-Stellen lasen `users.language`, die Spalte gab es nicht.
-- Massgeblich ist die gewaehlte Sprache des Kontos (en/de/es/tr), nicht das
-- Land. Die App schreibt sie nach der Anmeldung und bei jedem Sprachwechsel
-- (PUT /api/v1/me/language). Ohne Wahl bleibt die Spalte leer, die Mails
-- fallen dann auf Englisch zurueck.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS language text;

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_language_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_language_check CHECK (language IS NULL OR language IN ('en', 'de', 'es', 'tr'));

COMMENT ON COLUMN public.users.language IS
  'Gewaehlte Sprache des Kontos fuer Benachrichtigungen (en/de/es/tr). Gesetzt von der App, nie aus dem Land abgeleitet. NULL = Standard (en).';
