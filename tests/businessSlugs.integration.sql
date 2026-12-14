\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
update public."Negocios" set nombre = 'Crís-papas!!';
\ir ../supabase/migrations/20261214200000_business_live_slugs.sql

do $$
declare original text; business uuid;
begin
  assert (select array_agg(slug order by slug) = array['crispapas','crispapas02'] from public."Negocios"),
    'Existing businesses must be backfilled with normalized unique slugs';
  select id, slug into business, original from public."Negocios" order by slug limit 1;
  update public."Negocios" set nombre = 'Otro nombre', slug = 'evil-symbol!' where id = business;
  assert (select slug = original from public."Negocios" where id = business), 'Rename/manual update changed a stable URL';
  insert into public."Negocios" (nombre, "actividadComercial", slug) values ('Cris papas', 'Comida', 'injected-slug')
    returning id into business;
  assert (select slug = 'crispapas03' from public."Negocios" where id = business), 'Third duplicate needs 03, ignoring client slug';
  insert into public."Negocios" (nombre, "actividadComercial") values ('Cris papas02', 'Comida') returning id into business;
  assert (select slug = 'crispapas0202' from public."Negocios" where id = business), 'Suffix/name collisions must remain unique';
  insert into public."Negocios" (nombre, "actividadComercial") values ('!!!', 'Comida') returning id into business;
  assert (select slug = 'negocio' from public."Negocios" where id = business), 'Empty normalization requires a safe fallback';
  insert into public."Negocios" (nombre, "actividadComercial") values ('ÁÉÍÓÚ ñ & ç', 'Comida') returning id into business;
  assert (select slug = 'aeiounc' from public."Negocios" where id = business), 'Accents must normalize to ASCII';
  assert not exists (select 1 from public."Negocios" where slug !~ '^[a-z0-9]+$' or slug is null);
  assert not has_function_privilege('anon', 'public."asignarSlugNegocio"()', 'execute'), 'Trigger helper must not be an RPC';
end;
$$;
rollback;
