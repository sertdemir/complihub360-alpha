-- ─── Admin-Cockpit: Betriebsdaten ────────────────────────────────────────────
--
-- Das Admin-Cockpit (Überarbeitung 06.12.2026, Figma-Seite "🛠 Admin Cockpit")
-- braucht vier Quellen, die bisher niemand schrieb:
--
--   * operating_costs  — Ausgaben, von Hand erfasst (Festlegung 06.12.: keine
--                        Anbindung an Buchhaltung, EUR als Leitwährung).
--   * llm_usage        — Token-Verbrauch je Modellaufruf. NUR Zahlen: kein
--                        Prompt, keine Antwort, keine Nutzer-ID. Die Kosten
--                        rechnet die API aus den Token und den konfigurierten
--                        Preisen — es ist eine Schätzung, keine Rechnung.
--   * dependency_checks — jeder stündliche Lauf der Abhängigkeitsprüfung
--                        (dependencyCheck.ts), damit "System & Fehler" einen
--                        Verlauf zeigt statt nur den letzten Stand.
--   * watcher_runs     — jeder Takt der Wächter (watchers.ts): lief er, und
--                        lief er im Schattenbetrieb.
--
-- Alle vier: RLS an, keine Policy — nur die API mit dem Service-Schlüssel
-- liest und schreibt. Keine personenbezogenen Daten.

CREATE TABLE IF NOT EXISTS public.operating_costs (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  booked_on    date        NOT NULL,
  category     text        NOT NULL
               CHECK (category IN ('infrastructure', 'ai', 'software', 'payments', 'marketing', 'legal', 'other')),
  vendor       text        NOT NULL CHECK (length(vendor) BETWEEN 1 AND 120),
  note         text        CHECK (note IS NULL OR length(note) <= 500),
  amount_cents integer     NOT NULL CHECK (amount_cents > 0),
  currency     text        NOT NULL DEFAULT 'EUR' CHECK (currency ~ '^[A-Z]{3}$'),
  recurrence   text        NOT NULL DEFAULT 'once' CHECK (recurrence IN ('once', 'monthly', 'yearly')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid
);
CREATE INDEX IF NOT EXISTS operating_costs_booked_on_idx ON public.operating_costs(booked_on DESC);
COMMENT ON TABLE public.operating_costs IS
  'Ausgaben der Plattform, im Admin-Cockpit von Hand erfasst. recurrence monthly/yearly: die Zeile gilt ab booked_on wiederkehrend.';
ALTER TABLE public.operating_costs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.llm_usage (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  operation         text        NOT NULL CHECK (operation IN ('chat', 'embed')),
  model             text        NOT NULL,
  prompt_tokens     integer     CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
  completion_tokens integer     CHECK (completion_tokens IS NULL OR completion_tokens >= 0),
  ms                integer     CHECK (ms IS NULL OR ms >= 0),
  ok                boolean     NOT NULL
);
CREATE INDEX IF NOT EXISTS llm_usage_created_at_idx ON public.llm_usage(created_at DESC);
COMMENT ON TABLE public.llm_usage IS
  'Token je Modellaufruf, ohne Inhalt und ohne Personenbezug. Grundlage der Kostenschätzung im Admin-Cockpit.';
ALTER TABLE public.llm_usage ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.dependency_checks (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  checked_at timestamptz NOT NULL DEFAULT now(),
  ok         boolean     NOT NULL,
  checks     jsonb       NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS dependency_checks_checked_at_idx ON public.dependency_checks(checked_at DESC);
COMMENT ON TABLE public.dependency_checks IS
  'Ein Lauf der Abhängigkeitsprüfung: [{name, state, ms}] je Dienst. Keine Fehlertexte der Dienste.';
ALTER TABLE public.dependency_checks ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.watcher_runs (
  id      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at  timestamptz NOT NULL DEFAULT now(),
  watcher text        NOT NULL,
  ok      boolean     NOT NULL,
  shadow  boolean     NOT NULL,
  summary jsonb       NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS watcher_runs_ran_at_idx ON public.watcher_runs(ran_at DESC);
COMMENT ON TABLE public.watcher_runs IS
  'Ein Takt eines Wächters (watchers.ts). summary: nur Zähler, keine IDs.';
ALTER TABLE public.watcher_runs ENABLE ROW LEVEL SECURITY;
