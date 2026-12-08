-- Preserve the last HTML/CSS in the existing version history before removing
-- the obsolete columns. Legacy artwork is not silently converted to JSON.
alter table public."Disenos"
  add column "documento" jsonb
    check ("documento" is null or jsonb_typeof("documento") = 'object'),
  add column "documentoVistaPrevia" jsonb
    check ("documentoVistaPrevia" is null or jsonb_typeof("documentoVistaPrevia") = 'object'),
  add column "disenoPlantillaId" uuid
    references public."DisenosPlantillas"(id) on delete restrict;

create index "Disenos_plantilla_idx" on public."Disenos" ("disenoPlantillaId");

insert into public."VersionesDisenos"
  ("disenoId", numero, "contenidoHtml", "contenidoCss", manifiesto, estado)
select diseno.id,
  coalesce((select max(version.numero) from public."VersionesDisenos" version
    where version."disenoId" = diseno.id), 0) + 1,
  diseno."contenidoHtml", diseno."contenidoCss",
  '{"motivo":"Respaldo antes de migrar Disenos a documentos JSON"}'::jsonb, 'ARCHIVED'
from public."Disenos" diseno
where diseno."contenidoHtml" is not null or diseno."contenidoCss" is not null;

create or replace function public.crearVersionInicialDiseno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public."VersionesDisenos" ("disenoId", numero, manifiesto, estado)
  values (new.id, 1, jsonb_build_object(
    'documento', new.documento,
    'documentoVistaPrevia', new."documentoVistaPrevia",
    'disenoPlantillaId', new."disenoPlantillaId"
  ), 'DRAFT')
  on conflict ("disenoId", numero) do nothing;
  return new;
end;
$$;

alter table public."Disenos"
  drop column "contenidoHtml",
  drop column "contenidoCss";

-- SECURITY INVOKER: insertion and the optional inventory copy obey the existing
-- business RLS. Anonymous visitors cannot create designs.
create function public."crearDisenoDesdePlantilla"(p_negocio_id uuid, p_plantilla_id uuid)
returns public."Disenos"
language plpgsql
security invoker
set search_path = public
as $$
declare
  plantilla public."DisenosPlantillas"%rowtype;
  diseno public."Disenos"%rowtype;
begin
  select * into plantilla from public."DisenosPlantillas"
  where id = p_plantilla_id and estado = 'ACTIVE' and publicada
    and "documentoVistaPrevia" is not null
  for share;
  if not found then
    raise exception 'Selecciona una plantilla activa y publicada.';
  end if;

  insert into public."Disenos" (
    "negocioId", "categoriaId", nombre, descripcion, modalidad, estado,
    "tieneInventario", "unicoProductoServicio", "tipoInventario", "tipoElementoUnico",
    documento, "documentoVistaPrevia", "disenoPlantillaId", "fechaPublicacion"
  ) values (
    p_negocio_id, plantilla."categoriaId", plantilla.nombre, plantilla.descripcion,
    plantilla.modalidad, 'ACTIVE', plantilla."tieneInventario",
    plantilla."unicoProductoServicio", plantilla."tipoInventario", plantilla."tipoElementoUnico",
    plantilla.documento, plantilla."documentoVistaPrevia", plantilla.id, now()
  ) returning * into diseno;

  -- Only real items owned by this business, never the template's dummy catalog.
  if diseno."tieneInventario" then
    insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden, estado)
    select diseno.id, item.id, row_number() over (order by item."fechaCreacion", item.id) - 1, 'ACTIVE'
    from public."ProductosServicios" item
    where item."negocioId" = p_negocio_id and item.estado = 'ACTIVE'
      and (diseno."tipoInventario" = 'BOTH'
        or (diseno."tipoInventario" = 'PRODUCTS' and item.tipo = 'PRODUCT')
        or (diseno."tipoInventario" = 'SERVICES' and item.tipo = 'SERVICE'))
      and (diseno."tipoElementoUnico" is null or item.tipo = diseno."tipoElementoUnico")
    order by item."fechaCreacion", item.id
    limit case when diseno."unicoProductoServicio" then 1 else null end;
  end if;
  return diseno;
end;
$$;

revoke all on function public."crearDisenoDesdePlantilla"(uuid, uuid) from public, anon;
grant execute on function public."crearDisenoDesdePlantilla"(uuid, uuid) to authenticated;

comment on column public."Disenos".documento is
  'Documento JSON editable copiado de la plantilla, independiente de sus cambios posteriores.';
comment on column public."Disenos"."documentoVistaPrevia" is
  'Copia del snapshot publicado de la plantilla seleccionada.';
