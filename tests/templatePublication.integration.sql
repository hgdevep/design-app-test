\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
set local role anon;
do $$
declare input jsonb; saved public."DisenosPlantillas"%rowtype; updated public."DisenosPlantillas"%rowtype; snapshot jsonb;
begin
  select to_jsonb(p) into input from public."DisenosPlantillas" p where id='01a25699-75a0-7592-b78e-970f28857b7f';
  snapshot := input->'documentoVistaPrevia';
  select * into saved from public."guardarBorradorPlantillaDiseno"(null,input||'{"nombre":"New draft"}');
  assert not saved.publicada and saved."documentoVistaPrevia" is null, 'Autosave published a draft';
  update public."DisenosPlantillas" set publicada=true,"documentoVistaPrevia"=snapshot where id=saved.id;
  select * into updated from public."guardarBorradorPlantillaDiseno"(saved.id,input||'{"nombre":"Edited draft"}');
  assert updated.publicada and updated."documentoVistaPrevia"=snapshot, 'Autosave changed publication';
  assert updated.revision>saved.revision and updated."fechaCreacion"=saved."fechaCreacion", 'Revision metadata is incorrect';
  select * into updated from public."guardarBorradorPlantillaDiseno"(saved.id,input||'{"tieneInventario":true,"unicoProductoServicio":true,"tipoInventario":"SERVICES","tipoElementoUnico":null}');
  assert updated."tipoElementoUnico"='SERVICE', 'Legacy single-item settings were not normalized';
  select * into updated from public."guardarBorradorPlantillaDiseno"(saved.id,input||'{"tieneInventario":false,"unicoProductoServicio":true,"tipoInventario":"SERVICES","tipoElementoUnico":"SERVICE"}');
  assert updated."tipoInventario" is null and updated."tipoElementoUnico" is null and not updated."unicoProductoServicio", 'Disabling inventory did not clear its settings';
  begin
    perform public."guardarBorradorPlantillaDiseno"(null,input||'{"tipoInventario":"SERVICES","unicoProductoServicio":true,"tipoElementoUnico":"PRODUCT"}');
    raise exception 'Incompatible single-item type accepted';
  exception when raise_exception then
    if sqlerrm='Incompatible single-item type accepted' then raise; end if;
  end;
  assert (select count(*)=2 from public."DisenosPlantillas"), 'Invalid draft left an orphan template';
end;
$$;
reset role;
rollback;
