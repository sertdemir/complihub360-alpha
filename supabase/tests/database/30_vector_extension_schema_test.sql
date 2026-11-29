-- ─── `vector` liegt in `extensions`, nicht in `public` ──────────────────────
--
-- Migration 20261130000000. `public` ist das Schema, das PostgREST nach aussen
-- anbietet; eine Erweiterung dort macht ihre Funktionen als RPC erreichbar.
--
-- pgTAP zaehlt nicht: Es liegt nur in dieser Wegwerf-Datenbank in `public`
-- und kommt auf Staging und Beta nicht vor.
begin;
select plan(6);

select is(
  (select n.nspname::text
     from pg_extension e join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'vector'),
  'extensions',
  'die Erweiterung vector liegt im Schema extensions');

select is(
  (select coalesce(string_agg(e.extname, ', ' order by e.extname), '')
     from pg_extension e join pg_namespace n on n.oid = e.extnamespace
    where n.nspname = 'public' and e.extname <> 'pgtap'),
  '',
  'in public liegt keine Erweiterung (pgTAP ausgenommen)');

select is(
  (select c.udt_schema::text
     from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'knowledge_chunks'
      and c.column_name = 'embedding'),
  'extensions',
  'knowledge_chunks.embedding ist mit dem Typ umgezogen');

select ok(
  has_schema_privilege('service_role', 'extensions', 'USAGE'),
  'service_role darf das Schema extensions benutzen, sonst findet die Suche den Operator nicht');

-- Die Suche selbst, als die Rolle, mit der die API sie aufruft.
insert into public.knowledge_chunks (content, metadata, embedding) values
  ('umzug', '{"country":"DE"}', array_fill(0.1::real, array[768])::extensions.vector);

set local role service_role;
create temp table als_service_role as
  select count(*)::int as treffer
    from public.match_knowledge_chunks(array_fill(0.1::real, array[768])::extensions.vector, 0.0, 10);
reset role;

select cmp_ok((select treffer from als_service_role), '>=', 1,
  'match_knowledge_chunks findet als service_role den Abschnitt nach dem Umzug');

select ok(
  exists (select 1 from pg_indexes
           where schemaname = 'public' and indexname = 'idx_knowledge_chunks_embedding'
             and indexdef ilike '%hnsw%vector_cosine_ops%'),
  'der hnsw-Index auf embedding steht noch');

select * from finish();
rollback;
