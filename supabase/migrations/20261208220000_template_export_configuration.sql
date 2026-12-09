-- Public internal MVP retained by explicit request. This is NOT admin authorization.
-- Only this template-owned table gains public writes; business RLS is unchanged.
create function public."validarTamanosExportacion"(p_sizes jsonb, p_min numeric, p_max numeric, p_integer boolean, p_empty boolean)
returns boolean language plpgsql immutable set search_path = public as $$
declare s jsonb; ids text[] := '{}';
begin
  if p_sizes is null or jsonb_typeof(p_sizes) <> 'array' then return false; end if;
  if jsonb_array_length(p_sizes) > 30 or (not p_empty and jsonb_array_length(p_sizes) = 0) then return false; end if;
  for s in select value from jsonb_array_elements(p_sizes) loop
    if jsonb_typeof(s) <> 'object'
      or coalesce(s->>'id', '') !~ '^[A-Za-z0-9_-]{1,60}$'
      or s->>'id' = 'CUSTOM' or s->>'id' = any(ids)
      or jsonb_typeof(s->'name') is distinct from 'string'
      or length(btrim(s->>'name')) not between 1 and 80
      or jsonb_typeof(s->'width') is distinct from 'number'
      or jsonb_typeof(s->'height') is distinct from 'number'
      then return false; end if;
    if (s->>'width')::numeric not between p_min and p_max
      or (s->>'height')::numeric not between p_min and p_max then return false; end if;
    if p_integer and (mod((s->>'width')::numeric, 1) <> 0 or mod((s->>'height')::numeric, 1) <> 0) then return false; end if;
    ids := array_append(ids, s->>'id');
  end loop;
  return true;
exception when others then return false;
end;
$$;

create function public."validarOpcionesTamanosExportacion"(p jsonb, p_max numeric, p_integer boolean)
returns boolean language plpgsql immutable set search_path = public as $$
begin
  if jsonb_typeof(p) is distinct from 'object'
    or jsonb_typeof(p->'allowCustom') is distinct from 'boolean'
    or jsonb_typeof(p->'min') is distinct from 'number'
    or jsonb_typeof(p->'max') is distinct from 'number' then return false; end if;
  if (p->>'min')::numeric < 1 or (p->>'max')::numeric > p_max
    or (p->>'max')::numeric < (p->>'min')::numeric then return false; end if;
  if p_integer and (mod((p->>'min')::numeric, 1) <> 0 or mod((p->>'max')::numeric, 1) <> 0) then return false; end if;
  return public."validarTamanosExportacion"(p->'presets', (p->>'min')::numeric, (p->>'max')::numeric, p_integer, (p->>'allowCustom')::boolean);
exception when others then return false;
end;
$$;

create function public."validarListaExportacion"(p jsonb, p_allowed jsonb)
returns boolean language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p) = 'array' then
    jsonb_array_length(p) > 0 and p_allowed @> p
    and (select count(*) = count(distinct value) from jsonb_array_elements(p))
    else false end;
$$;

create function public."validarConfiguracionExportacionPlantilla"(p jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
declare v_print jsonb; v_image jsonb; s jsonb; field text;
begin
  if jsonb_typeof(p) is distinct from 'object' or p->'version' is distinct from '1'::jsonb
    or not (p ?& array['print','image','social'])
    or jsonb_typeof(p->'social') is distinct from 'object'
    or jsonb_typeof(p#>'{social,story}') is distinct from 'boolean'
    or jsonb_typeof(p#>'{social,post}') is distinct from 'boolean' then return false; end if;
  v_print := p->'print'; v_image := p->'image';
  if v_print <> 'null'::jsonb then
    if jsonb_typeof(v_print) <> 'object'
      or not public."validarListaExportacion"(v_print->'layouts', '["SINGLE_PAGE","REPEATED_GRID"]')
      or not public."validarListaExportacion"(v_print->'orientations', '["ORIGINAL","PORTRAIT","LANDSCAPE"]')
      or not public."validarListaExportacion"(v_print->'shapes', '["RECTANGLE","SQUARE","CIRCLE","ROUNDED"]')
      or not public."validarOpcionesTamanosExportacion"(v_print->'sizes', 2000, false)
      or coalesce(v_print->>'cropMarks','') not in ('OFF','OPTIONAL','REQUIRED')
      or jsonb_typeof(v_print->'sheet') is distinct from 'object'
      or not public."validarTamanosExportacion"(v_print#>'{sheet,sizes}', 10, 2000, false, false)
      then return false; end if;
    foreach field in array array['bleedMm','safeZoneMm','rasterDpi'] loop
      if jsonb_typeof(v_print->field) is distinct from 'number' then return false; end if;
    end loop;
    if (v_print->>'bleedMm')::numeric not between 0 and 20
      or (v_print->>'safeZoneMm')::numeric not between 0 and 50
      or (v_print->>'rasterDpi')::numeric not between 72 and 1200
      or mod((v_print->>'rasterDpi')::numeric,1) <> 0 then return false; end if;
    foreach field in array array['marginMm','gapMm'] loop
      if jsonb_typeof(v_print->'sheet'->field) is distinct from 'number'
        or (v_print->'sheet'->>field)::numeric not between 0 and 100 then return false; end if;
    end loop;
    for s in select value from jsonb_array_elements(v_print#>'{sizes,presets}') loop
      if (v_print->>'safeZoneMm')::numeric * 2 >= least((s->>'width')::numeric, (s->>'height')::numeric) then return false; end if;
      if not (v_print->'shapes' ?| array['RECTANGLE','ROUNDED'])
        and (s->>'width')::numeric <> (s->>'height')::numeric then return false; end if;
    end loop;
  end if;
  if v_image <> 'null'::jsonb then
    if jsonb_typeof(v_image) <> 'object'
      or not public."validarListaExportacion"(v_image->'formats', '["PNG","JPG","WEBP"]')
      or not public."validarOpcionesTamanosExportacion"(v_image->'sizes', 8192, true) then return false; end if;
  end if;
  return true;
exception when others then return false;
end;
$$;

create table public."DisenosPlantillasExportacionConfiguracion" (
  "id" uuid primary key default public.generarUuid7(),
  "disenoPlantillaId" uuid not null unique references public."DisenosPlantillas"(id) on delete cascade,
  configuracion jsonb not null check (public."validarConfiguracionExportacionPlantilla"(configuracion)),
  "fechaCreacion" timestamptz not null default now(),
  "fechaActualizacion" timestamptz not null default now()
);
alter table public."DisenosPlantillasExportacionConfiguracion" enable row level security;
revoke all on public."DisenosPlantillasExportacionConfiguracion" from anon, authenticated;
grant select, insert, update on public."DisenosPlantillasExportacionConfiguracion" to anon, authenticated;
create policy "MVP consulta configuracion de plantilla activa"
on public."DisenosPlantillasExportacionConfiguracion" for select to anon, authenticated
using (exists (select 1 from public."DisenosPlantillas" p where p.id = "disenoPlantillaId" and p.estado = 'ACTIVE'));
create policy "MVP crea configuracion de plantilla activa"
on public."DisenosPlantillasExportacionConfiguracion" for insert to anon, authenticated
with check (exists (select 1 from public."DisenosPlantillas" p where p.id = "disenoPlantillaId" and p.estado = 'ACTIVE'));
create policy "MVP actualiza configuracion de plantilla activa"
on public."DisenosPlantillasExportacionConfiguracion" for update to anon, authenticated
using (exists (select 1 from public."DisenosPlantillas" p where p.id = "disenoPlantillaId" and p.estado = 'ACTIVE'))
with check (exists (select 1 from public."DisenosPlantillas" p where p.id = "disenoPlantillaId" and p.estado = 'ACTIVE'));
comment on table public."DisenosPlantillasExportacionConfiguracion" is
'Capacidades de exportación del borrador, 1:1 por plantilla. MVP de escritura pública explícita: NO apto para producción.';

alter table public."DisenosPlantillas" add constraint "DisenosPlantillas_exportacion_publicada_valida"
check (not coalesce("documentoVistaPrevia"->'configuration' ? 'exportConfiguration',false)
  or public."validarConfiguracionExportacionPlantilla"("documentoVistaPrevia"#>'{configuration,exportConfiguration}'));

-- No guesses by category and no rewrites of existing published/business snapshots.
insert into public."DisenosPlantillasExportacionConfiguracion" ("disenoPlantillaId", configuracion)
select id, '{"version":1,"print":null,"image":null,"social":{"story":false,"post":false}}'
from public."DisenosPlantillas" where estado = 'ACTIVE';

-- Both writes succeed or both roll back. No chained frontend inserts.
create or replace function public."guardarBorradorPlantillaDiseno"(p_id uuid, p_input jsonb)
returns setof public."DisenosPlantillas"
language plpgsql security invoker set search_path = public as $$
declare
  v_input public."DisenosPlantillas"%rowtype;
  v_saved public."DisenosPlantillas"%rowtype;
begin
  v_input := jsonb_populate_record(null::public."DisenosPlantillas", p_input);
  if p_id is null then
    insert into public."DisenosPlantillas" (
      nombre, descripcion, "categoriaId", modalidad, "tieneInventario",
      "unicoProductoServicio", "tipoInventario", "tipoElementoUnico", documento, "datosPrueba"
    ) values (
      v_input.nombre, v_input.descripcion, v_input."categoriaId", v_input.modalidad,
      v_input."tieneInventario", v_input."unicoProductoServicio", v_input."tipoInventario",
      v_input."tipoElementoUnico", v_input.documento, v_input."datosPrueba"
    ) returning * into v_saved;
  else
    update public."DisenosPlantillas" set
      nombre = v_input.nombre, descripcion = v_input.descripcion,
      "categoriaId" = v_input."categoriaId", modalidad = v_input.modalidad,
      "tieneInventario" = v_input."tieneInventario", "unicoProductoServicio" = v_input."unicoProductoServicio",
      "tipoInventario" = v_input."tipoInventario", "tipoElementoUnico" = v_input."tipoElementoUnico",
      documento = v_input.documento, "datosPrueba" = v_input."datosPrueba"
    where id = p_id and estado = 'ACTIVE' returning * into v_saved;
    if not found then raise exception 'La plantilla no existe o fue eliminada.'; end if;
  end if;
  -- Old open tabs without this property preserve the current configuration.
  if p_input ? 'configuracionExportacion' and p_input->'configuracionExportacion' <> 'null'::jsonb then
    insert into public."DisenosPlantillasExportacionConfiguracion" ("disenoPlantillaId", configuracion)
    values (v_saved.id, p_input->'configuracionExportacion')
    on conflict ("disenoPlantillaId") do update set configuracion = excluded.configuracion, "fechaActualizacion" = now();
  end if;
  return next v_saved;
end;
$$;
revoke all on function public."guardarBorradorPlantillaDiseno"(uuid,jsonb) from public;
grant execute on function public."guardarBorradorPlantillaDiseno"(uuid,jsonb) to anon, authenticated;

-- Existing designs adopt NEW capabilities only through this explicit action.
-- Content, preview artwork, branding, modality and inventory are not replaced.
create function public."actualizarExportacionDisenoDesdePlantilla"(p_negocio_id uuid, p_diseno_id uuid)
returns public."Disenos" language plpgsql security invoker set search_path = public as $$
declare d public."Disenos"%rowtype; p public."DisenosPlantillas"%rowtype; config jsonb;
begin
  select * into d from public."Disenos"
    where id = p_diseno_id and "negocioId" = p_negocio_id and estado <> 'DELETED' for update;
  if not found then raise exception 'El diseño no está disponible para tu negocio.'; end if;
  select * into p from public."DisenosPlantillas"
    where id = d."disenoPlantillaId" and estado = 'ACTIVE' and publicada for share;
  config := p."documentoVistaPrevia"#>'{configuration,exportConfiguration}';
  if not found or not coalesce(public."validarConfiguracionExportacionPlantilla"(config),false)
    or d."documentoVistaPrevia" is null then
    raise exception 'Publica primero la configuración de exportación de esta plantilla.';
  end if;
  update public."Disenos" set "documentoVistaPrevia" = jsonb_set(
    "documentoVistaPrevia", '{configuration,exportConfiguration}', config, true
  ), "fechaActualizacion" = now()
  where id = d.id returning * into d;
  return d;
end;
$$;
revoke all on function public."actualizarExportacionDisenoDesdePlantilla"(uuid,uuid) from public, anon;
grant execute on function public."actualizarExportacionDisenoDesdePlantilla"(uuid,uuid) to authenticated;

-- New designs copy published metadata/artwork, NEVER an unpublished draft.
create or replace function public."crearDisenoDesdePlantilla"(p_negocio_id uuid, p_plantilla_id uuid)
returns public."Disenos" language plpgsql security invoker set search_path = public as $$
declare
  plantilla public."DisenosPlantillas"%rowtype;
  diseno public."Disenos"%rowtype;
  c jsonb;
begin
  select * into plantilla from public."DisenosPlantillas"
    where id = p_plantilla_id and estado = 'ACTIVE' and publicada and "documentoVistaPrevia" is not null for share;
  if not found then raise exception 'Selecciona una plantilla activa y publicada.'; end if;
  c := plantilla."documentoVistaPrevia"->'configuration';
  insert into public."Disenos" (
    "negocioId", "categoriaId", nombre, descripcion, modalidad, estado,
    "tieneInventario", "unicoProductoServicio", "tipoInventario", "tipoElementoUnico",
    documento, "documentoVistaPrevia", "disenoPlantillaId", "fechaPublicacion"
  ) values (
    p_negocio_id, (c->>'categoryId')::uuid, c->>'name', c->>'description', c->>'modality', 'ACTIVE',
    (c->>'hasInventory')::boolean, (c->>'uniqueProductService')::boolean, c->>'inventoryType', c->>'uniqueItemType',
    plantilla."documentoVistaPrevia"->'templateDocument', plantilla."documentoVistaPrevia", plantilla.id, now()
  ) returning * into diseno;
  if diseno."tieneInventario" then
    insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden, estado)
    select diseno.id, item.id, row_number() over (order by item."fechaCreacion", item.id) - 1, 'ACTIVE'
    from public."ProductosServicios" item
    where item."negocioId" = p_negocio_id and item.estado = 'ACTIVE'
      and (diseno."tipoInventario" = 'BOTH'
        or (diseno."tipoInventario" = 'PRODUCTS' and item.tipo = 'PRODUCT')
        or (diseno."tipoInventario" = 'SERVICES' and item.tipo = 'SERVICE'))
      and (diseno."tipoElementoUnico" is null or item.tipo = diseno."tipoElementoUnico")
    order by item."fechaCreacion", item.id limit case when diseno."unicoProductoServicio" then 1 else null end;
  end if;
  return diseno;
end;
$$;
revoke all on function public."crearDisenoDesdePlantilla"(uuid,uuid) from public, anon;
grant execute on function public."crearDisenoDesdePlantilla"(uuid,uuid) to authenticated;
