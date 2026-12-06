-- ─── Admin-Cockpit: Betriebsdaten ────────────────────────────────────────────
--
-- Gehoert zu 20261206000000_admin_cockpit_ops.sql. Geprueft wird:
--   1. anon und authenticated sehen keine Zeile der vier Tabellen.
--   2. Eine Ausgabe ist nie null oder negativ und hat eine bekannte Kategorie.

begin;
select plan(10);

insert into public.operating_costs (booked_on, category, vendor, amount_cents) values ('2026-12-01', 'infrastructure', 'Supabase', 2500);
insert into public.llm_usage (operation, model, prompt_tokens, completion_tokens, ok) values ('chat', 'm', 10, 5, true);
insert into public.dependency_checks (ok, checks) values (true, '[]');
insert into public.watcher_runs (watcher, ok, shadow) values ('sla', true, true);

set local role anon;
select is((select count(*)::int from public.operating_costs), 0, 'anon liest keine Ausgabe');
select is((select count(*)::int from public.llm_usage), 0, 'anon liest keinen Token-Verbrauch');
reset role;
set local role authenticated;
select is((select count(*)::int from public.operating_costs), 0, 'authenticated liest keine Ausgabe');
select is((select count(*)::int from public.llm_usage), 0, 'authenticated liest keinen Token-Verbrauch');
select is((select count(*)::int from public.dependency_checks), 0, 'authenticated liest keine Systempruefung');
select is((select count(*)::int from public.watcher_runs), 0, 'authenticated liest keinen Waechter-Takt');
reset role;

select throws_ok($$ insert into public.operating_costs (booked_on, category, vendor, amount_cents) values ('2026-12-01', 'infrastructure', 'X', 0) $$,
  '23514', null, 'eine Ausgabe ist nie 0');
select throws_ok($$ insert into public.operating_costs (booked_on, category, vendor, amount_cents) values ('2026-12-01', 'infrastructure', 'X', -5) $$,
  '23514', null, 'eine Ausgabe ist nie negativ');
select throws_ok($$ insert into public.operating_costs (booked_on, category, vendor, amount_cents) values ('2026-12-01', 'party', 'X', 5) $$,
  '23514', null, 'nur bekannte Kategorien');
select throws_ok($$ insert into public.llm_usage (operation, model, ok) values ('image', 'm', true) $$,
  '23514', null, 'nur chat und embed');

select * from finish();
rollback;
