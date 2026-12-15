\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
set local role authenticated;
select id from public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f'
);
do $$
declare d public."Disenos"%rowtype; p public."DisenosPlantillas"%rowtype;
begin
  select * into d from public."Disenos" limit 1;
  select * into p from public."DisenosPlantillas" where id=d."disenoPlantillaId";
  assert d.documento=p."documentoVistaPrevia"->'templateDocument', 'Published artwork was not copied';
  assert d."documentoVistaPrevia"=p."documentoVistaPrevia", 'Snapshot was not copied';
  assert d.modalidad='BOTH' and d."tipoInventario"='PRODUCTS', 'Published settings were not copied';
  assert (select count(*)=1 from public."DisenosInventario"), 'Incorrect real inventory selection';
  assert (select "productoServicioId"='50000000-0000-0000-0000-000000000001' from public."DisenosInventario"), 'Selected another business or item type';
  assert (select manifiesto->'documento'=d.documento from public."VersionesDisenos" where "disenoId"=d.id), 'Initial version missing';
  assert exists (select 1 from public."EstadisticasDisenos" where "disenoId"=d.id), 'Stats trigger missing';
  assert length(d."codigoPublico")>0, 'Public code trigger missing';
  begin
    perform public."crearDisenoDesdePlantilla"(current_setting('test.business2')::uuid,p.id);
    raise exception 'Cross-business creation succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public."DisenosInventario" ("disenoId","productoServicioId")
    values (d.id,'50000000-0000-0000-0000-000000000003');
    raise exception 'Cross-business inventory succeeded';
  exception when insufficient_privilege then null;
  end;
  update public."IdentidadesVisualesNegocios"
    set "fuenteTitulosId"=(select id from public."FuentesTipograficas" where "claveProveedor"='Jost')
    where "negocioId"=current_setting('test.business1')::uuid;
  update public."DisenosPlantillas" set documento='{"version":1,"width":100,"height":100,"layers":[]}' where id=p.id;
  assert (select documento=d.documento from public."Disenos" where id=d.id), 'Editing a template changed an existing design';
  update public."Disenos" set estado='DELETED' where id=d.id;
end;
$$;
reset role;
set local role anon;
do $$
begin
  assert not has_function_privilege('anon','public."crearDisenoDesdePlantilla"(uuid,uuid)','EXECUTE');
  assert not exists (select 1 from public."Disenos"), 'Deleted design is public';
  assert (select count(*)=1961 from public."FuentesTipograficas"), 'Anonymous editor cannot read global fonts';
end;
$$;
reset role;
rollback;
