\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir ../supabase/migrations/20261213120000_design_template_kits.sql
\ir ../supabase/migrations/20261213130000_table_tents_and_linked_qr.sql
\ir ../supabase/migrations/20261214220000_flat_artwork_print.sql
\ir sql/businessFixture.sql

do $$
declare config jsonb := '{
  "version":1,"print":{
    "flatArtwork":{"cornerRadiusMm":5,"finishes":["KISS_CUT","DIE_CUT"],"allowRotation90":true},
    "layouts":["SINGLE_PAGE","REPEATED_GRID"],"orientations":["ORIGINAL"],"shapes":["CIRCLE"],
    "sizes":{"presets":[{"id":"CUT50","name":"5 cm","width":50,"height":50}],"allowCustom":false,"min":10,"max":200},
    "cropMarks":"OFF","bleedMm":3,"safeZoneMm":3,"rasterDpi":300,
    "sheet":{"sizes":[{"id":"LETTER","name":"Carta","width":215.9,"height":279.4}],"marginMm":10,"gapMm":2}
  },"image":null,"social":{"story":false,"post":false}}';
begin
  perform set_config('test.flatConfig',config::text,true);
  assert public."validarConfiguracionExportacionPlantilla"(config), 'Flat configuration rejected';
  assert public."validarConfiguracionExportacionPlantilla"(config #- '{print,flatArtwork}'), 'Legacy config rejected';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(config,'{print,flatArtwork}','null')), 'Null profile accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(config,'{print,flatArtwork,finishes}','["CutContour"]')), 'Unsupported cut accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(config,'{print,flatArtwork,allowRotation90}','"true"')), 'Invalid rotation accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(config,'{print,orientations}','["LANDSCAPE"]')), 'Trim orientation changed';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(config,'{print,layouts}','["TABLE_TENT"]')), 'Mixed foldable/flat accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(jsonb_set(config,'{print,shapes}','["ROUNDED"]'),'{print,flatArtwork,cornerRadiusMm}','26')), 'Oversized radius accepted';
end; $$;

-- Existing draft/publication/copy flow carries the generic profile unchanged.
update public."DisenosPlantillas" set
  modalidad='PHYSICAL',
  documento='{"version":1,"width":1000,"height":1000,"background":"#ffffff","layers":[]}',
  "documentoVistaPrevia"=jsonb_set(jsonb_set("documentoVistaPrevia",'{configuration,exportConfiguration}',current_setting('test.flatConfig')::jsonb),
    '{templateDocument}','{"version":1,"width":1000,"height":1000,"background":"#ffffff","layers":[]}')
where id='01a25699-75a0-7592-b78e-970f28857b7f';
set local role anon;
do $$
declare input jsonb;
begin
  select to_jsonb(p) into input from public."DisenosPlantillas" p where id='01a25699-75a0-7592-b78e-970f28857b7f';
  perform public."guardarBorradorPlantillaDiseno"((input->>'id')::uuid,
    input || jsonb_build_object('configuracionExportacion',current_setting('test.flatConfig')::jsonb));
  assert (select configuracion#>>'{print,flatArtwork,allowRotation90}'='true' from public."DisenosPlantillasExportacionConfiguracion"), 'Draft lost flat profile';
  assert not has_table_privilege('anon','public."Disenos"','INSERT'), 'Business permissions broadened';
end; $$;
reset role;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
set local role authenticated;
select id from public."crearDisenoDesdePlantilla"(current_setting('test.business1')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f');
do $$
declare d public."Disenos"%rowtype;
begin
  select * into d from public."Disenos" limit 1;
  assert d."documentoVistaPrevia"#>>'{configuration,exportConfiguration,print,flatArtwork,finishes,0}'='KISS_CUT', 'Copy lost manufacturing settings';
  assert d.documento->>'width'='1000', 'Copy lost artwork';
  update public."DisenosPlantillas" set "documentoVistaPrevia"=jsonb_set("documentoVistaPrevia",'{configuration,exportConfiguration,print,bleedMm}','4');
  assert (select "documentoVistaPrevia"#>>'{configuration,exportConfiguration,print,bleedMm}'='3' from public."Disenos" where id=d.id), 'Republishing changed an existing design';
end; $$;
reset role;
rollback;
