-- Disenos already has modalidad; keep the existing PHYSICAL/DIGITAL/BOTH enum.
alter table public."DisenosPlantillas"
  add column if not exists "modalidad" text not null default 'DIGITAL'
    check ("modalidad" in ('PHYSICAL', 'DIGITAL', 'BOTH')),
  add column if not exists "tipoInventario" text
    check ("tipoInventario" in ('PRODUCTS', 'SERVICES', 'BOTH')),
  add column if not exists "tipoElementoUnico" text
    check ("tipoElementoUnico" in ('PRODUCT', 'SERVICE')),
  add column if not exists "publicada" boolean not null default false,
  add column if not exists "documentoVistaPrevia" jsonb
    check ("documentoVistaPrevia" is null or jsonb_typeof("documentoVistaPrevia") = 'object');

alter table public."Disenos"
  add column if not exists "tieneInventario" boolean not null default false,
  add column if not exists "unicoProductoServicio" boolean not null default false,
  add column if not exists "tipoInventario" text
    check ("tipoInventario" in ('PRODUCTS', 'SERVICES', 'BOTH')),
  add column if not exists "tipoElementoUnico" text
    check ("tipoElementoUnico" in ('PRODUCT', 'SERVICE'));

-- Support legacy clients that still write the original boolean flags.
create or replace function public.normalizarConfiguracionInventarioDiseno()
returns trigger language plpgsql set search_path = public as $$
begin
  if not new."tieneInventario" then
    new."tipoInventario" := null;
    new."tipoElementoUnico" := null;
    new."unicoProductoServicio" := false;
  else
    new."tipoInventario" := coalesce(new."tipoInventario", 'BOTH');
    if new."unicoProductoServicio" then
      new."tipoElementoUnico" := coalesce(new."tipoElementoUnico",
        case when new."tipoInventario" = 'SERVICES' then 'SERVICE' else 'PRODUCT' end);
    else
      new."tipoElementoUnico" := null;
    end if;
    if (new."tipoInventario" = 'PRODUCTS' and new."tipoElementoUnico" = 'SERVICE')
      or (new."tipoInventario" = 'SERVICES' and new."tipoElementoUnico" = 'PRODUCT') then
      raise exception 'El elemento único no coincide con el tipo de inventario.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists "DisenosPlantillas_normalizar_inventario" on public."DisenosPlantillas";
create trigger "DisenosPlantillas_normalizar_inventario"
  before insert or update on public."DisenosPlantillas"
  for each row execute function public.normalizarConfiguracionInventarioDiseno();
drop trigger if exists "Disenos_normalizar_inventario" on public."Disenos";
create trigger "Disenos_normalizar_inventario"
  before insert or update on public."Disenos"
  for each row execute function public.normalizarConfiguracionInventarioDiseno();

update public."DisenosPlantillas"
set "tipoInventario" = case when "tieneInventario" then coalesce("tipoInventario", 'BOTH') else null end;
update public."Disenos"
set "tipoInventario" = case when "tieneInventario" then coalesce("tipoInventario", 'BOTH') else null end;

create index if not exists "DisenosPlantillas_publicadas_idx"
  on public."DisenosPlantillas" ("categoriaId", "fechaActualizacion" desc)
  where "publicada" = true and "estado" = 'ACTIVE';

comment on column public."DisenosPlantillas"."documentoVistaPrevia" is
  'Snapshot publicado: documento resuelto, datos de prueba con URLs de Storage y configuración. No se modifica con el autoguardado.';

-- Draft and inventory are a single transaction. A failed inventory insert
-- must not leave a new row whose ID the editor never received.
create or replace function public."guardarBorradorPlantillaDiseno"(
  p_id uuid, p_input jsonb, p_inventario jsonb
) returns setof public."DisenosPlantillas"
language plpgsql security invoker set search_path = public as $$
declare
  v_input public."DisenosPlantillas"%rowtype;
  v_saved public."DisenosPlantillas"%rowtype;
  v_inventory jsonb;
begin
  if jsonb_typeof(p_inventario) is distinct from 'array' then
    raise exception 'Inventario de plantilla no válido.';
  end if;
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
      "tieneInventario" = v_input."tieneInventario",
      "unicoProductoServicio" = v_input."unicoProductoServicio",
      "tipoInventario" = v_input."tipoInventario",
      "tipoElementoUnico" = v_input."tipoElementoUnico",
      documento = v_input.documento, "datosPrueba" = v_input."datosPrueba"
    where id = p_id and estado = 'ACTIVE'
    returning * into v_saved;
    if not found then raise exception 'La plantilla no existe o fue eliminada.'; end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'tipo', tipo, 'categoria', categoria, 'nombre', nombre,
    'precio', precio, 'moneda', moneda, 'caracteristicas', caracteristicas,
    'imagenes', imagenes, 'orden', orden
  ) order by orden, id), '[]'::jsonb)
  into v_inventory
  from public."DisenosPlantillasInventario"
  where "plantillaId" = v_saved.id and estado = 'ACTIVE';

  -- Color/font-only edits must not archive and reinsert the same inventory.
  if v_inventory is distinct from p_inventario then
    update public."DisenosPlantillasInventario" set estado = 'DELETED'
    where "plantillaId" = v_saved.id and estado = 'ACTIVE';
    insert into public."DisenosPlantillasInventario" (
      "plantillaId", tipo, categoria, nombre, precio, moneda, caracteristicas, imagenes, orden
    )
    select v_saved.id, item.tipo, item.categoria, item.nombre, item.precio,
      item.moneda, item.caracteristicas, item.imagenes, item.orden
    from jsonb_to_recordset(p_inventario) as item(
      tipo text, categoria text, nombre text, precio numeric,
      moneda text, caracteristicas jsonb, imagenes jsonb, orden smallint
    );
  end if;
  return next v_saved;
end;
$$;
revoke all on function public."guardarBorradorPlantillaDiseno"(uuid, jsonb, jsonb) from public;
grant execute on function public."guardarBorradorPlantillaDiseno"(uuid, jsonb, jsonb) to anon, authenticated;
