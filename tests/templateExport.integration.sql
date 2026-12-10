\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
do $$
declare c jsonb;
begin
  select configuracion into c from public."DisenosPlantillasExportacionConfiguracion";
  assert public."validarConfiguracionExportacionPlantilla"(c), 'Preserved configuration rejected';
  assert not public."validarConfiguracionExportacionPlantilla"(null);
  assert not public."validarConfiguracionExportacionPlantilla"('{}');
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{print,layouts}','[]'));
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{print,shapes}','["X"]'));
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{image,sizes,presets,0,width}','1.5'));
  assert not public."validarConfiguracionExportacionPlantilla"(c #- '{print,orientations}');
  assert not public."validarConfiguracionExportacionPlantilla"(c - 'pagination');
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{pagination,marginPx}','-1'));
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{pagination,headerLayerIds}','["product-categories"]'));
  assert public."validarMargenEncabezadoPaginado"(jsonb_set(c,'{pagination,headerInset}','true'));
  assert not public."validarMargenEncabezadoPaginado"(jsonb_set(c,'{pagination,headerInset}','"true"'));
  begin
    update public."DisenosPlantillasExportacionConfiguracion" set configuracion=jsonb_set(c,'{pagination,headerInset}','"true"');
    raise exception 'Invalid header option persisted';
  exception when check_violation then null;
  end;
  assert (select id is not null and id<>"disenoPlantillaId" from public."DisenosPlantillasExportacionConfiguracion"), 'Configuration identity missing';
end;
$$;
set local role anon;
do $$
declare input jsonb; snapshot jsonb; original_name text;
begin
  select to_jsonb(p),p."documentoVistaPrevia",p.nombre into input,snapshot,original_name
    from public."DisenosPlantillas" p where id='01a25699-75a0-7592-b78e-970f28857b7f';
  begin
    perform public."guardarBorradorPlantillaDiseno"((input->>'id')::uuid,input||'{"nombre":"BAD","configuracionExportacion":{"version":99}}');
    raise exception 'Invalid capabilities accepted';
  exception when check_violation then null;
  end;
  assert (select nombre=original_name from public."DisenosPlantillas"), 'Partial draft update persisted';
  begin
    perform public."guardarBorradorPlantillaDiseno"(null,input||'{"configuracionExportacion":{"version":99}}');
    raise exception 'Invalid new template accepted';
  exception when check_violation then null;
  end;
  assert (select count(*)=1 from public."DisenosPlantillas"), 'Invalid config left an orphan';
  perform public."guardarBorradorPlantillaDiseno"((input->>'id')::uuid,input||'{"configuracionExportacion":{"version":1,"print":null,"image":null,"social":{"story":false,"post":true}}}');
  assert (select configuracion#>>'{social,post}'='true' from public."DisenosPlantillasExportacionConfiguracion"), 'Draft capabilities not saved';
  assert (select "documentoVistaPrevia"=snapshot from public."DisenosPlantillas"), 'Autosave changed snapshot';
  begin
    delete from public."DisenosPlantillasExportacionConfiguracion";
    raise exception 'Anonymous capability delete succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
set local role authenticated;
select id from public."crearDisenoDesdePlantilla"(current_setting('test.business1')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f');
do $$
declare d public."Disenos"%rowtype;
begin
  select * into d from public."Disenos" limit 1;
  assert d."documentoVistaPrevia"#>>'{configuration,exportConfiguration,print,layouts,0}'='PAGINATED', 'Unpublished draft capabilities leaked';
  begin
    perform public."actualizarExportacionDisenoDesdePlantilla"(current_setting('test.business2')::uuid,d.id);
    raise exception 'Cross-business refresh succeeded';
  exception when raise_exception then
    if sqlerrm='Cross-business refresh succeeded' then raise; end if;
  end;
  update public."DisenosPlantillas" set "documentoVistaPrevia"=jsonb_set(
    "documentoVistaPrevia",'{configuration,exportConfiguration}',
    '{"version":1,"print":null,"image":null,"social":{"story":false,"post":true}}'
  );
  assert (select "documentoVistaPrevia"=d."documentoVistaPrevia" from public."Disenos" where id=d.id), 'Republishing changed existing design';
  perform public."actualizarExportacionDisenoDesdePlantilla"(current_setting('test.business1')::uuid,d.id);
  assert (select "documentoVistaPrevia"#>>'{configuration,exportConfiguration,social,post}'='true' from public."Disenos" where id=d.id), 'Explicit capability refresh failed';
  assert (select documento=d.documento and nombre=d.nombre from public."Disenos" where id=d.id), 'Refresh replaced artwork';
end;
$$;
reset role;
update public."DisenosPlantillas" set estado='DELETED';
set local role anon;
do $$ begin
  assert not exists (select 1 from public."DisenosPlantillasExportacionConfiguracion"), 'Deleted template capabilities leaked';
  assert not has_function_privilege('anon','public."actualizarExportacionDisenoDesdePlantilla"(uuid,uuid)','EXECUTE');
end; $$;
reset role;
rollback;
