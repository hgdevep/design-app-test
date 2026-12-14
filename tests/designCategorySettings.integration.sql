\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
create role service_role bypassrls;
\ir ../supabase/migrations/20261214180000_design_category_settings.sql

do $$ begin
  assert (select count(*) = 3 from public."DisenosCategoriasConfiguraciones"), 'Only menus receive the three default controls';
  assert not exists (
    select 1 from public."DisenosCategoriasConfiguraciones" s join public."CategoriasDisenos" c on c.id = s."categoriaId"
    where c.slug <> 'menus'
  ), 'Table tents and other categories must start empty';
  assert (select relrowsecurity from pg_class where oid = 'public."DisenosCategoriasConfiguraciones"'::regclass), 'RLS required';
  assert not has_table_privilege('anon','public."DisenosCategoriasConfiguraciones"','SELECT'), 'No anonymous configuration access';
  assert not has_table_privilege('authenticated','public."DisenosCategoriasConfiguraciones"','INSERT,UPDATE,DELETE,TRUNCATE'), 'Business clients cannot configure categories';
end; $$;

set local role authenticated;
do $$ begin
  assert (select count(*) = 3 from public."DisenosCategoriasConfiguraciones"), 'Authenticated GET can read the menu controls';
end; $$;
reset role;
update public."CategoriasDisenos" set estado = 'INACTIVE' where slug = 'menus';
set local role authenticated;
do $$ begin
  assert (select count(*) = 0 from public."DisenosCategoriasConfiguraciones"), 'Inactive categories are hidden';
end; $$;
reset role;
do $$ begin
  begin
    insert into public."DisenosCategoriasConfiguraciones" ("categoriaId",configuracion)
      select id, 'INVALID' from public."CategoriasDisenos" limit 1;
    raise exception 'Unknown settings accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public."DisenosCategoriasConfiguraciones" ("categoriaId",configuracion)
      select "categoriaId",configuracion from public."DisenosCategoriasConfiguraciones" limit 1;
    raise exception 'Duplicate settings accepted';
  exception when unique_violation then null;
  end;
end; $$;
rollback;
