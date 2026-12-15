\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
do $$
declare t record; n bigint;
begin
  assert (select count(*) = 36 from pg_tables where schemaname = 'public'), 'Missing application tables';
  assert (select array_agg(slug order by slug) = array['etiquetas','habladores','menus'] from public."CategoriasDisenos"), 'Wrong design categories';
  assert (select array_agg(nombre order by nombre) = (select array_agg(item order by item) from unnest(array['Comida rápida','Cafetería','Bar y bebidas','Panadería y repostería','Restaurante']) item) from public."TiposNegocios"), 'Wrong business types';
  assert (select count(*) = 28 from public."Bancos"), 'Banks lost';
  assert (select count(*) = 5 from public."FormatosPapel"), 'Paper formats lost';
  assert (select count(*) = 10 from public."PerfilesExportacion"), 'Export profiles lost';
  assert (select count(*) = 4 from public."PlantillasHojasEtiquetas"), 'Label sheets lost';
  assert (select count(*) = 1961 from public."FuentesTipograficas"), 'Global font catalog lost';
  assert (select count(*) = 7941 from public."VariantesFuentes"), 'Font variants lost';
  assert not exists (select 1 from information_schema.columns where table_schema='public' and table_name='FuentesTipograficas' and column_name='negocioId'), 'Fonts still require a business';
  assert (select count(*) = 1 from public."DisenosPlantillas"), 'Unexpected templates';
  assert exists (select 1 from public."DisenosPlantillas"
    where id='01a25699-75a0-7592-b78e-970f28857b7f' and revision=161 and publicada
      and md5(documento::text)='e7fef6d188f7e7ce661e0ffaee0ceba4'
      and md5("datosPrueba"::text)='6351b074b7d04ddf9604027183d5faa8'
      and md5("documentoVistaPrevia"::text)='0f8f0811636081def3d64936bb94d4e8'
  ), 'Preserved template or published snapshot was changed';
  assert (select count(*) = 1 from public."DisenosPlantillasExportacionConfiguracion"), 'Template capabilities lost';
  assert not exists (select 1 from information_schema.columns where table_schema='public' and table_name='Disenos' and column_name in ('contenidoHtml','contenidoCss')), 'Obsolete design columns';
  for t in select tablename from pg_tables where schemaname='public' and tablename not in (
    'CategoriasDisenos','TiposNegocios','Bancos','FormatosPapel','PerfilesExportacion',
    'PlantillasHojasEtiquetas','FuentesTipograficas','VariantesFuentes','DisenosPlantillas',
    'DisenosPlantillasExportacionConfiguracion'
  ) loop
    execute format('select count(*) from public.%I',t.tablename) into n;
    assert n=0, 'Unexpected preserved data in ' || t.tablename;
  end loop;
  assert not has_table_privilege('anon','public."FuentesTipograficas"','INSERT');
  assert not has_table_privilege('authenticated','public."VariantesFuentes"','UPDATE');
  assert not has_table_privilege('anon','public."DisenosPlantillas"','TRUNCATE'), 'Unsafe default grant survived';
  assert not has_table_privilege('authenticated','public."Negocios"','TRUNCATE'), 'Unsafe default grant survived';
  assert not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r' and not c.relrowsecurity
      and c.relname not in ('DisenosPlantillas','DisenosPlantillasInventario')
  ), 'Missing RLS';
end;
$$;
\ir sql/businessFixture.sql
do $$
begin
  assert (select count(*)=1961 from public."FuentesTipograficas"), 'Signup duplicated the global catalog';
  assert (select count(*)=7941 from public."VariantesFuentes"), 'Signup duplicated variants';
  assert (select count(*)=2 from public."IdentidadesVisualesNegocios"), 'Signup did not create visual identities';
  assert (select count(distinct "fuenteTitulosId")=1 from public."IdentidadesVisualesNegocios"), 'Businesses do not share title fonts';
  assert (select count(distinct "fuenteTextosId")=1 from public."IdentidadesVisualesNegocios"), 'Businesses do not share body fonts';
  delete from auth.users where id='10000000-0000-0000-0000-000000000001';
  assert (select count(*)=1961 from public."FuentesTipograficas"), 'Deleting a business deleted global fonts';
end;
$$;
rollback;
