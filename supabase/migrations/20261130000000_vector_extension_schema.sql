-- ─── Erweiterung `vector` aus `public` nach `extensions` ────────────────────
--
-- Der Supabase-Pruefer meldet auf Staging und Beta "extension_in_public":
-- `vector` liegt im Schema `public`. Das ist das Schema, das PostgREST nach
-- aussen anbietet. Die Funktionen der Erweiterung stehen damit im Angebot
-- von /rest/v1/rpc/, ohne dass jemand das je entschieden haette; 118 davon
-- darf `anon` ausfuehren. Die anderen Erweiterungen (pgcrypto, uuid-ossp,
-- pg_stat_statements) liegen schon in `extensions`.
--
-- Was am Umzug haengt (nachgesehen auf Staging, 29.11.2026):
--   - knowledge_chunks.embedding      Spalte vom Typ vector(768)
--   - idx_knowledge_chunks_embedding  hnsw mit vector_cosine_ops
--   - match_knowledge_chunks(...)     benutzt den Operator `<=>`
-- Spalte, Index und Funktionssignatur haengen an der OID des Typs, nicht an
-- seinem Schema; sie ziehen mit. Den Operator findet die Funktion ueber ihren
-- eigenen Suchpfad `public, extensions, pg_temp` (20261129000000), der genau
-- fuer diesen Umzug beide Schemas nennt.
--
-- Die API ruft die Suche ueber PostgREST auf und nennt den Typ nie selbst.
-- Wer in einer spaeteren Migration oder in einem Skript den Typ schreibt,
-- schreibt `extensions.vector` oder verlaesst sich auf einen Suchpfad, der
-- `extensions` enthaelt (bei Supabase ist das der Standard der Rolle postgres).
--
-- Der Umzug steht in einer Bedingung, damit die Migration auch dort laeuft,
-- wo `vector` schon in `extensions` liegt.

CREATE SCHEMA IF NOT EXISTS extensions;

-- Bei Supabase bestehen diese Rechte schon. Ein nacktes Postgres (db:test)
-- kennt das Schema nicht; ohne USAGE wuerde es im Suchpfad still uebergangen
-- und der Operator `<=>` waere fuer service_role unauffindbar.
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('GRANT USAGE ON SCHEMA extensions TO %I', r);
    END IF;
  END LOOP;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'vector' AND n.nspname = 'public'
  ) THEN
    ALTER EXTENSION vector SET SCHEMA extensions;
  END IF;
END $$;

-- PostgREST haelt die Funktionen von `public` im Zwischenspeicher. Nach dem
-- Umzug sollen die Funktionen der Erweiterung dort sofort verschwinden.
NOTIFY pgrst, 'reload schema';
