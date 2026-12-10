\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
insert into public."DisenosPlantillasInventario" ("disenoCategoriaId",tipo,nombre,precio)
select id,'PRODUCTO','Shared product',10 from public."CategoriasDisenos" where slug='menus';
do $$
begin
  begin
    insert into public."DisenosPlantillasInventario" ("disenoCategoriaId",tipo,nombre,precio)
    select id,'PRODUCTO','Shared product',20 from public."CategoriasDisenos" where slug='menus';
    raise exception 'Duplicate active category item accepted';
  exception when unique_violation then null;
  end;
  assert not exists (select 1 from information_schema.columns where table_schema='public' and table_name='DisenosPlantillasInventario' and column_name='plantillaId');
end;
$$;
set local role anon;
do $$
declare input jsonb; saved public."DisenosPlantillas"%rowtype;
begin
  assert (select count(*)=1 from public."DisenosPlantillasInventario"), 'Shared catalog is not readable';
  select to_jsonb(p)||'{"nombre":"Copy draft"}'::jsonb into input
    from public."DisenosPlantillas" p where id='01a25699-75a0-7592-b78e-970f28857b7f';
  select * into saved from public."guardarBorradorPlantillaDiseno"(null,input);
  perform public."guardarBorradorPlantillaDiseno"(saved.id,input,'[{"nombre":"Ignored legacy payload"}]');
  assert (select count(*)=1 from public."DisenosPlantillasInventario"), 'Autosave modified the shared catalog';
  begin
    update public."DisenosPlantillasInventario" set precio=100;
    raise exception 'Anonymous catalog write succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
delete from public."DisenosPlantillas" where id<>'01a25699-75a0-7592-b78e-970f28857b7f';
do $$ begin
  assert (select count(*)=1 from public."DisenosPlantillasInventario"), 'Deleting a template deleted category inventory';
end; $$;
rollback;
