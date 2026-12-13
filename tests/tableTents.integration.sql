\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
\ir ../supabase/migrations/20261213120000_design_template_kits.sql
\ir ../supabase/migrations/20261213130000_table_tents_and_linked_qr.sql

-- Disposable authoring fixture only; no production template is added.
insert into public."DisenosPlantillas" (id,nombre,"categoriaId",modalidad,documento,publicada,"documentoVistaPrevia")
select '11111111-1111-7111-b111-111111111111','Hablador de prueba','01a24320-13da-7890-ba1a-d742ae8857ac','PHYSICAL',
  '{"version":1,"width":1000,"height":1400,"background":"#fff","layers":[{"id":"qr","type":"qrCode","src":"{{design.qrCode}}","x":100,"y":700,"width":300,"height":300}]}'::jsonb,
  true, jsonb_set(jsonb_set(jsonb_set("documentoVistaPrevia",'{templateDocument}',
    '{"version":1,"width":1000,"height":1400,"background":"#fff","layers":[{"id":"qr","type":"qrCode","src":"{{design.qrCode}}","x":100,"y":700,"width":300,"height":300}]}'),
    '{configuration,modality}','"PHYSICAL"'),'{configuration,categoryId}','"01a24320-13da-7890-ba1a-d742ae8857ac"')
from public."DisenosPlantillas" where id = '01a25699-75a0-7592-b78e-970f28857b7f';
select set_config('test.otherTarget',(public."crearDisenoDesdePlantilla"(current_setting('test.business2')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f')).id::text,true);

set local role anon;
select set_config('test.templateKit',public."guardarKitDisenosPlantillasConQR"(null,'Kit QR','',
  array['11111111-1111-7111-b111-111111111111','01a25699-75a0-7592-b78e-970f28857b7f']::uuid[],
  '{"11111111-1111-7111-b111-111111111111":"01a25699-75a0-7592-b78e-970f28857b7f"}')->>'id',true);
do $$ begin
  assert not has_function_privilege('anon','public."crearKitDisenosDesdePlantilla"(uuid,uuid,uuid)','EXECUTE'), 'Anonymous business writes';
  assert not has_function_privilege('anon','public."guardarQRDiseno"(uuid,uuid,uuid)','EXECUTE'), 'Anonymous QR writes';
  assert not has_table_privilege('authenticated','public."DisenosCodigosQR"','UPDATE'), 'QR policies can be bypassed by direct DML';
end; $$;
reset role;
set constraints all immediate;
set constraints all deferred;

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select set_config('test.kit',public."crearKitDisenosDesdePlantilla"(current_setting('test.business1')::uuid,
  current_setting('test.templateKit')::uuid,'44444444-4444-7444-b444-444444444444')::text,true);
select set_config('test.source',(select "disenoId"::text from public."DisenosCodigosQR" where "kitId" = current_setting('test.kit')::uuid),true);
select set_config('test.target',(select "destinoDisenoId"::text from public."DisenosCodigosQR" where "kitId" = current_setting('test.kit')::uuid),true);
do $$
begin
  assert (select count(*) = 1 from public."KitsDisenos"), 'Kit not created';
  assert (select count(*) = 2 from public."Disenos"), 'Design copies missing';
  assert (select count(*) = 2 from public."ElementosKitsDisenos"), 'Kit members missing';
  assert (select "bloqueadoPorKit" from public."DisenosCodigosQR"), 'Destination not locked';
  assert public."crearKitDisenosDesdePlantilla"(current_setting('test.business1')::uuid,current_setting('test.templateKit')::uuid,
    '44444444-4444-7444-b444-444444444444') = current_setting('test.kit')::uuid, 'Retry created duplicates';
  begin
    perform public."guardarQRDiseno"(current_setting('test.business1')::uuid,current_setting('test.source')::uuid,current_setting('test.target')::uuid);
    raise exception 'TEST: Locked QR changed';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  begin
    update public."Disenos" set documento = jsonb_set(documento,'{layers}','[]') where id = current_setting('test.source')::uuid;
    raise exception 'TEST: Mandatory QR removed';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  begin
    update public."Disenos" set estado = 'DELETED' where id = current_setting('test.target')::uuid;
    raise exception 'TEST: Linked target deleted';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  begin
    update public."Disenos" set "codigoPublico" = 'other' where id = current_setting('test.target')::uuid;
    raise exception 'TEST: Printed link changed';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  -- Manual QR uses the same atomic validation.
  perform public."crearDisenoDesdePlantillaConSolicitud"(current_setting('test.business1')::uuid,'11111111-1111-7111-b111-111111111111','66666666-6666-7666-b666-666666666666');
  perform public."crearDisenoDesdePlantillaConSolicitud"(current_setting('test.business1')::uuid,'11111111-1111-7111-b111-111111111111','66666666-6666-7666-b666-666666666666');
  assert (select count(*) = 3 from public."Disenos"), 'Individual template retry created another design';
end; $$;
select set_config('test.manual',(select id::text from public."Disenos" where modalidad = 'PHYSICAL' and id <> current_setting('test.source')::uuid),true);
select public."guardarQRDiseno"(current_setting('test.business1')::uuid,current_setting('test.manual')::uuid,current_setting('test.target')::uuid);
do $$ begin
  begin
    perform public."guardarQRDiseno"(current_setting('test.business1')::uuid,current_setting('test.manual')::uuid,current_setting('test.otherTarget')::uuid);
    raise exception 'TEST: Foreign business target accepted';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  perform public."crearKitDisenosDesdePlantilla"(current_setting('test.business1')::uuid,current_setting('test.templateKit')::uuid,
    '55555555-5555-7555-b555-555555555555');
  assert (select count(distinct "destinoDisenoId") = 2 from public."DisenosCodigosQR" where "bloqueadoPorKit"), 'Kit instances share a target copy';
  assert not exists (
    select 1 from public."DisenosCodigosQR" q where q."bloqueadoPorKit" and not exists (
      select 1 from public."ElementosKitsDisenos" e where e."kitId" = q."kitId" and e."disenoId" = q."destinoDisenoId"
    )
  ), 'QR points outside its own kit instance';
end; $$;
reset role;

-- Force a failure after all copies exist: the entire kit must roll back.
create function pg_temp.reject_qr() returns trigger language plpgsql as $$ begin raise exception 'Simulated final-stage QR failure'; end; $$;
create trigger "RejectQRTest" before insert on public."DisenosCodigosQR" for each row execute function pg_temp.reject_qr();
set local role authenticated;
do $$ declare kit_count bigint; design_count bigint; begin
  select count(*) into kit_count from public."KitsDisenos";
  select count(*) into design_count from public."Disenos";
  begin
    perform public."crearKitDisenosDesdePlantilla"(current_setting('test.business1')::uuid,current_setting('test.templateKit')::uuid,gen_random_uuid());
    raise exception 'TEST: Simulated failure ignored';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  assert (select count(*) = kit_count from public."KitsDisenos"), 'Failure left a partial kit';
  assert (select count(*) = design_count from public."Disenos"), 'Failure left orphan design copies';
end; $$;
reset role;
drop trigger "RejectQRTest" on public."DisenosCodigosQR";

-- Catalog changes do not alter existing business rules or links.
set local role anon;
select public."guardarKitDisenosPlantillasConQR"(current_setting('test.templateKit')::uuid,'Kit sin regla','',
  array['11111111-1111-7111-b111-111111111111','01a25699-75a0-7592-b78e-970f28857b7f']::uuid[],'{}');
reset role;
do $$ begin
  assert (select "bloqueadoPorKit" from public."DisenosCodigosQR" where "disenoId" = current_setting('test.source')::uuid), 'Catalog edit unlocked an existing QR';
  assert (select "origenSnapshot"::text like '%qrDestinoPlantillaId%' from public."KitsDisenos" where id = current_setting('test.kit')::uuid), 'Provenance snapshot missing';
end; $$;

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$ begin
  assert (select count(*) = 0 from public."DisenosCodigosQR"), 'Cross-business QR read';
  begin
    perform public."guardarQRDiseno"(current_setting('test.business1')::uuid,current_setting('test.manual')::uuid,current_setting('test.target')::uuid);
    raise exception 'TEST: Cross-business QR write';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  begin
    perform public."crearKitDisenosDesdePlantilla"(current_setting('test.business1')::uuid,current_setting('test.templateKit')::uuid,gen_random_uuid());
    raise exception 'TEST: Cross-business kit creation';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
end; $$;
reset role;

do $$
declare original jsonb; config jsonb;
begin
  select configuracion into original from public."DisenosPlantillasExportacionConfiguracion" limit 1;
  config := jsonb_set(original,'{print,layouts}','["TABLE_TENT"]');
  assert not public."validarConfiguracionExportacionPlantilla"(config), 'Triangular layout accepted without geometry';
  config := jsonb_set(config,'{print,tableTent}','{"base":{"value":65,"min":20,"max":150,"allowCustom":true},"glueTab":{"value":15,"min":10,"max":30,"allowCustom":false},"foldMarks":"REQUIRED"}');
  config := jsonb_set(jsonb_set(config,'{print,orientations}','["ORIGINAL"]'),'{print,shapes}','["RECTANGLE"]');
  assert public."validarConfiguracionExportacionPlantilla"(config), 'Valid triangular profile rejected';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(config,'{print,tableTent,base,value}','0')), 'Invalid base accepted';
  assert public."validarConfiguracionExportacionPlantilla"(original), 'Existing export capabilities broken';
end; $$;
set constraints all immediate;
rollback;
