-- Disposable database only. All fixtures/schema/roles are rolled back.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
grant usage on schema public to anon, authenticated;
create function public.generarUuid7() returns uuid language sql as 'select gen_random_uuid()';
create table public."CategoriasDisenos" (id uuid primary key);
create table public."DisenosPlantillas" (
  id uuid primary key default gen_random_uuid(), nombre text, descripcion text,
  "categoriaId" uuid references public."CategoriasDisenos", modalidad text,
  "tieneInventario" boolean, "unicoProductoServicio" boolean, "tipoInventario" text, "tipoElementoUnico" text,
  documento jsonb, "datosPrueba" jsonb, estado text default 'ACTIVE', publicada boolean default false,
  "documentoVistaPrevia" jsonb
);
create table public."Disenos" (
  id uuid primary key default gen_random_uuid(), "negocioId" uuid, "categoriaId" uuid,
  nombre text, descripcion text, modalidad text, estado text, "tieneInventario" boolean,
  "unicoProductoServicio" boolean, "tipoInventario" text, "tipoElementoUnico" text,
  documento jsonb, "documentoVistaPrevia" jsonb,
  "disenoPlantillaId" uuid references public."DisenosPlantillas",
  "fechaPublicacion" timestamptz, "fechaActualizacion" timestamptz
);
create table public."ProductosServicios" (id uuid, "negocioId" uuid, estado text, tipo text, "fechaCreacion" timestamptz);
create table public."DisenosInventario" ("disenoId" uuid, "productoServicioId" uuid, orden integer, estado text);
insert into public."CategoriasDisenos" values ('20000000-0000-0000-0000-000000000001');
insert into public."DisenosPlantillas" (id, nombre, "categoriaId", modalidad, "tieneInventario", "unicoProductoServicio", documento, "datosPrueba", publicada, "documentoVistaPrevia")
values (
  '40000000-0000-0000-0000-000000000001', 'BORRADOR', '20000000-0000-0000-0000-000000000001', 'DIGITAL', false, false,
  '{"draft":true}', '{}', true,
  '{"version":1,"templateDocument":{"version":1,"width":300,"height":400,"layers":[]},"document":{"published":true},"sampleData":{},"configuration":{"name":"PUBLICADA","description":"","categoryId":"20000000-0000-0000-0000-000000000001","modality":"BOTH","hasInventory":false,"uniqueProductService":false,"inventoryType":null,"uniqueItemType":null,"exportConfiguration":{"version":1,"print":null,"image":null,"social":{"story":true,"post":false}}}}'
);
grant select, insert, update on public."DisenosPlantillas" to anon, authenticated;
grant select, insert, update on public."Disenos" to authenticated;
grant select on public."ProductosServicios" to authenticated;
grant select, insert on public."DisenosInventario" to authenticated;
alter table public."Disenos" enable row level security;
create policy business_access on public."Disenos" to authenticated
using ("negocioId" = current_setting('test.business_id')::uuid)
with check ("negocioId" = current_setting('test.business_id')::uuid);

\ir ../supabase/migrations/20261208220000_template_export_configuration.sql
\ir ../supabase/migrations/20261209090000_paginated_template_exports.sql
\ir ../supabase/migrations/20261209120000_paginated_header_inset.sql

do $$
declare c jsonb := '{"version":1,"print":{"layouts":["SINGLE_PAGE","REPEATED_GRID"],"sizes":{"presets":[{"id":"s30","name":"3 cm","width":30,"height":30}],"allowCustom":true,"min":10,"max":1000},"orientations":["ORIGINAL"],"shapes":["CIRCLE"],"cropMarks":"OPTIONAL","bleedMm":2,"safeZoneMm":2,"rasterDpi":300,"sheet":{"sizes":[{"id":"A4","name":"A4","width":210,"height":297}],"marginMm":5,"gapMm":3}},"image":{"formats":["PNG"],"sizes":{"presets":[{"id":"x","name":"Cuadrada","width":1080,"height":1080}],"allowCustom":false,"min":16,"max":8192}},"social":{"story":true,"post":false}}';
begin
  assert public."validarConfiguracionExportacionPlantilla"(c), 'Valid configuration rejected';
  assert not public."validarConfiguracionExportacionPlantilla"(null), 'Null accepted';
  assert not public."validarConfiguracionExportacionPlantilla"('{}'), 'Empty JSON accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{print,layouts}','[]')), 'Empty layouts accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{print,shapes}','["X"]')), 'Invalid shape accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{print,sizes,presets,0,width}','40')), 'Non-square circle accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{image,sizes,presets,0,width}','1.5')), 'Fractional pixels accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(c #- '{print,orientations}'), 'Missing orientations accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(c #- '{image,formats}'), 'Missing formats accepted';
  assert not has_function_privilege('anon','public."actualizarExportacionDisenoDesdePlantilla"(uuid,uuid)','EXECUTE'), 'Anon can refresh business designs';
  assert not has_function_privilege('anon','public."crearDisenoDesdePlantilla"(uuid,uuid)','EXECUTE'), 'Anon can create business designs';
end;
$$;

do $$
declare c jsonb := '{"version":1,"print":{"layouts":["PAGINATED"],"sizes":{"presets":[{"id":"A4","name":"A4","width":210,"height":297}],"allowCustom":false,"min":10,"max":1000},"orientations":["ORIGINAL"],"shapes":["RECTANGLE"],"cropMarks":"OFF","bleedMm":0,"safeZoneMm":3,"rasterDpi":300,"sheet":{"sizes":[{"id":"A4","name":"A4","width":210,"height":297}],"marginMm":5,"gapMm":3}},"image":null,"social":{"story":true,"post":true},"pagination":{"contentLayerId":"categories","headerLayerIds":["title"],"footerLayerIds":["footer"],"repeatHeader":true,"repeatFooter":true,"marginMm":10,"marginPx":48,"image":true,"social":true}}';
begin
  assert public."validarConfiguracionExportacionPlantilla"(c), 'Paginated configuration rejected';
  assert not public."validarConfiguracionExportacionPlantilla"(c - 'pagination'), 'Pagination without content accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{pagination,marginPx}','-1')), 'Negative margin accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{pagination,headerLayerIds}','["categories"]')), 'Duplicate layer roles accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{pagination,repeatHeader}','null')), 'Missing boolean accepted';
  assert not public."validarConfiguracionExportacionPlantilla"(jsonb_set(c,'{pagination}','null')), 'Null pagination accepted';
  assert public."validarMargenEncabezadoPaginado"(c), 'Legacy header configuration rejected';
  assert public."validarMargenEncabezadoPaginado"(jsonb_set(c,'{pagination,headerInset}','true')), 'Inset header rejected';
  assert not public."validarMargenEncabezadoPaginado"(jsonb_set(c,'{pagination,headerInset}','"true"')), 'Invalid inset header accepted';
  begin
    update public."DisenosPlantillasExportacionConfiguracion" set configuracion = jsonb_set(c,'{pagination,headerInset}','"true"');
    raise exception 'Invalid inset header persisted';
  exception when check_violation then null;
  end;
  update public."DisenosPlantillasExportacionConfiguracion" set configuracion = c;
  assert (select configuracion#>>'{pagination,contentLayerId}' = 'categories' from public."DisenosPlantillasExportacionConfiguracion"), 'New validator not wired to existing constraint';
end;
$$;

set local role anon;
do $$
declare old_name text; input jsonb; n integer;
begin
  assert (select count(*) = 1 from public."DisenosPlantillasExportacionConfiguracion"), 'Anon cannot read active template configuration';
  select to_jsonb(p) into input from public."DisenosPlantillas" p limit 1;
  -- Atomic failure: a bad capability must not leave a renamed draft or a new template.
  begin
    perform public."guardarBorradorPlantillaDiseno"(
      '40000000-0000-0000-0000-000000000001', input || '{"nombre":"BAD","configuracionExportacion":{"version":99}}'
    );
    raise exception 'Invalid configuration accepted';
  exception when check_violation then null;
  end;
  assert (select nombre = 'BORRADOR' from public."DisenosPlantillas" limit 1), 'Partial draft update committed';
  begin
    perform public."guardarBorradorPlantillaDiseno"(null, input || '{"configuracionExportacion":{"version":99}}');
    raise exception 'Invalid new template accepted';
  exception when check_violation then null;
  end;
  assert (select count(*) = 1 from public."DisenosPlantillas"), 'Orphan template remained';
  perform public."guardarBorradorPlantillaDiseno"(
    '40000000-0000-0000-0000-000000000001',
    input || '{"configuracionExportacion":{"version":1,"print":null,"image":null,"social":{"story":false,"post":true}}}'
  );
  assert (select configuracion#>>'{social,post}' = 'true' from public."DisenosPlantillasExportacionConfiguracion"), 'Draft config not saved';
  assert (select "documentoVistaPrevia"#>>'{configuration,exportConfiguration,social,story}' = 'true' from public."DisenosPlantillas"), 'Autosave changed publication';
  begin
    delete from public."DisenosPlantillasExportacionConfiguracion";
    raise exception 'Anon may delete configuration';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local test.business_id = '10000000-0000-0000-0000-000000000001';
set local role authenticated;
select id from public."crearDisenoDesdePlantilla"('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001');
do $$
declare d public."Disenos"%rowtype;
begin
  select * into d from public."Disenos" limit 1;
  assert d.nombre = 'PUBLICADA' and d.modalidad = 'BOTH', 'Unpublished metadata was copied';
  assert d.documento->>'version' = '1' and not d.documento ? 'draft', 'Unpublished artwork was copied';
  assert d."documentoVistaPrevia"#>>'{configuration,exportConfiguration,social,story}' = 'true', 'Draft config leaked into new design';
  -- Another business cannot acquire or update this row through the RPC.
  begin
    perform public."actualizarExportacionDisenoDesdePlantilla"('10000000-0000-0000-0000-000000000002',d.id);
    raise exception 'Cross-business refresh succeeded';
  exception when raise_exception then
    if sqlerrm = 'Cross-business refresh succeeded' then raise; end if;
  end;
  update public."DisenosPlantillas" set "documentoVistaPrevia" = jsonb_set(
    "documentoVistaPrevia",'{configuration,exportConfiguration}',
    '{"version":1,"print":null,"image":null,"social":{"story":false,"post":true}}'
  );
  assert (select "documentoVistaPrevia"#>>'{configuration,exportConfiguration,social,story}' = 'true' from public."Disenos" where id = d.id), 'Republishing changed existing design';
  perform public."actualizarExportacionDisenoDesdePlantilla"('10000000-0000-0000-0000-000000000001',d.id);
  assert (select "documentoVistaPrevia"#>>'{configuration,exportConfiguration,social,post}' = 'true' from public."Disenos" where id = d.id), 'Explicit refresh failed';
  assert (select documento = d.documento and nombre = d.nombre from public."Disenos" where id = d.id), 'Refresh replaced design content';
end;
$$;
reset role;
update public."DisenosPlantillas" set estado = 'DELETED';
set local role anon;
do $$
begin
  assert (select count(*) = 0 from public."DisenosPlantillasExportacionConfiguracion"), 'Deleted template configuration leaked';
  begin
    insert into public."DisenosPlantillasExportacionConfiguracion" ("disenoPlantillaId", configuracion) values (
      '40000000-0000-0000-0000-000000000001','{"version":1,"print":null,"image":null,"social":{"story":false,"post":true}}'
    );
    raise exception 'Configuration written for deleted template';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
do $$
declare configuration_id uuid;
begin
  select "id" into configuration_id
  from public."DisenosPlantillasExportacionConfiguracion"
  limit 1;
  assert configuration_id is not null, 'Export configuration id is missing';
  assert (select p."id" <> c."id"
    from public."DisenosPlantillas" p
    join public."DisenosPlantillasExportacionConfiguracion" c
      on c."disenoPlantillaId" = p."id"
    limit 1), 'Configuration id must be independent from template id';
end;
$$;
rollback;
