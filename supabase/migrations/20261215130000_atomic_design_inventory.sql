-- Selection and order are local to a design. No catalog/category order is changed.
create or replace function public."guardarInventarioDiseno"(
  p_negocio_id uuid, p_diseno_id uuid, p_producto_ids uuid[]
) returns void language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  d public."Disenos";
  total integer;
begin
  if auth.uid() is null or not public.puedeaccedernegocio(p_negocio_id) then
    raise exception 'No tienes acceso a este negocio.';
  end if;
  select * into d from public."Disenos"
    where id = p_diseno_id and "negocioId" = p_negocio_id and estado <> 'DELETED' for update;
  if not found then raise exception 'El diseño no está disponible.'; end if;
  -- The existing normalization trigger clears inventory flags when selection is empty.
  -- Restore the design's frozen configuration when re-enabling, never dummy items.
  d."tipoInventario" := coalesce(d."tipoInventario", d."documentoVistaPrevia"#>>'{configuration,inventoryType}', 'BOTH');
  if not d."tieneInventario" then
    d."unicoProductoServicio" := coalesce((d."documentoVistaPrevia"#>>'{configuration,uniqueProductService}')::boolean, false);
    d."tipoElementoUnico" := d."documentoVistaPrevia"#>>'{configuration,uniqueItemType}';
  end if;
  if p_producto_ids is null or cardinality(p_producto_ids) > 10000
    or coalesce(array_ndims(p_producto_ids), 1) <> 1
    or exists (select 1 from unnest(p_producto_ids) id where id is null)
    or (select count(distinct id) from unnest(p_producto_ids) id) <> cardinality(p_producto_ids) then
    raise exception 'La selección de inventario no es válida.';
  end if;
  if d."unicoProductoServicio" and cardinality(p_producto_ids) > 1 then
    raise exception 'Este diseño admite un solo producto o servicio.';
  end if;
  -- Lock products until commit, so concurrent removal cannot invalidate selection.
  perform 1 from public."ProductosServicios" p
    where p.id = any(p_producto_ids) and p."negocioId" = p_negocio_id and p.estado = 'ACTIVE'
      and (d."tipoInventario" = 'BOTH'
        or (d."tipoInventario" = 'PRODUCTS' and p.tipo = 'PRODUCT')
        or (d."tipoInventario" = 'SERVICES' and p.tipo = 'SERVICE'))
      and (not d."unicoProductoServicio" or p.tipo = coalesce(d."tipoElementoUnico",
        case when d."tipoInventario" = 'SERVICES' then 'SERVICE' else 'PRODUCT' end))
    order by p.id for share;
  get diagnostics total = row_count;
  if total <> cardinality(p_producto_ids) then
    raise exception 'Un producto o servicio no está disponible para este diseño.';
  end if;

  update public."DisenosInventario" set estado = 'DELETED'
    where "disenoId" = p_diseno_id and estado = 'ACTIVE'
      and not ("productoServicioId" = any(p_producto_ids));
  insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden, estado)
    select p_diseno_id, id, (position - 1)::integer, 'ACTIVE'
    from unnest(p_producto_ids) with ordinality as selected(id, position)
    on conflict ("disenoId", "productoServicioId")
      do update set orden = excluded.orden, estado = 'ACTIVE';
  update public."Disenos" set "tieneInventario" = cardinality(p_producto_ids) > 0,
    "tipoInventario" = d."tipoInventario", "unicoProductoServicio" = d."unicoProductoServicio",
    "tipoElementoUnico" = d."tipoElementoUnico",
    "fechaActualizacion" = now() where id = p_diseno_id and "negocioId" = p_negocio_id;
end;
$$;
revoke all on function public."guardarInventarioDiseno"(uuid, uuid, uuid[]) from public, anon;
grant execute on function public."guardarInventarioDiseno"(uuid, uuid, uuid[]) to authenticated;
notify pgrst, 'reload schema';
