-- No price is NULL, never zero. Historical order snapshots are not catalog prices.
alter table public."ProductosServicios"
  alter column precio drop not null,
  alter column precio drop default;
alter table public."DisenosPlantillasInventario"
  alter column precio drop not null,
  alter column precio drop default;

update public."ProductosServicios" set precio = null where precio = 0;
update public."DisenosPlantillasInventario" set precio = null where precio = 0;

alter table public."ProductosServicios"
  drop constraint "ProductosServicios_precio_check",
  add constraint "ProductosServicios_precio_check"
    check (precio is null or (precio > 0 and precio < 'Infinity'::numeric));
alter table public."DisenosPlantillasInventario"
  drop constraint "DisenosPlantillasInventario_precio_check",
  add constraint "DisenosPlantillasInventario_precio_check"
    check (precio is null or (precio > 0 and precio < 'Infinity'::numeric));

-- Preserve the existing atomic POST, context validation, RLS and idempotency.
-- Items without a price stay on the artwork but cannot become free order lines.
create or replace function public."prepararPedidoRest"() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public."Disenos";
  cliente public."Clientes";
  relacion_id uuid;
  pedido public."Pedidos";
  entrada jsonb;
  producto public."ProductosServicios";
  lineas jsonb := '[]';
  v_totales jsonb := '{}';
  cantidad integer;
  item_id uuid;
  ids uuid[] := '{}';
  contexto jsonb;
begin
  contexto := nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
    ->>'x-order-context', '')::jsonb;
  if contexto->>'identification' is distinct from new."clienteCedula"
    or contexto->>'requestId' is distinct from new."solicitudId"::text then
    raise exception 'Los datos del pedido no son válidos.';
  end if;
  select * into d from public."Disenos" where "codigoPublico" = contexto->>'code'
    and estado = 'ACTIVE' and modalidad in ('DIGITAL', 'BOTH') and "solicitarPedidos" and "tieneInventario"
    for share;
  if not found then raise exception 'Este diseño no admite pedidos.'; end if;
  if new."clienteCedula" is null or new."clienteCedula" !~ '^[0-9]{5,12}$' or new."solicitudId" is null then
    raise exception 'Los datos del pedido no son válidos.';
  end if;
  -- Serialize numbering and simultaneous retries per business.
  perform 1 from public."Negocios" where id = d."negocioId" for update;
  select * into pedido from public."Pedidos"
    where "negocioId" = d."negocioId" and "solicitudId" = new."solicitudId";
  if found then
    if pedido."clienteCedula" <> new."clienteCedula" or pedido."disenoId" <> d.id then
      raise exception 'La solicitud ya fue utilizada.';
    end if;
    -- No UPDATE permission/upsert is needed: the client GETs the existing receipt.
    return null;
  end if;
  if jsonb_typeof(new."solicitudItems") is distinct from 'array' then raise exception 'Selecciona productos o servicios.'; end if;
  if jsonb_array_length(new."solicitudItems") not between 1 and 100 then raise exception 'Selecciona entre 1 y 100 productos o servicios.'; end if;
  for entrada in select value from jsonb_array_elements(new."solicitudItems") loop
    if jsonb_typeof(entrada) is distinct from 'object'
      or jsonb_typeof(entrada->'cantidad') is distinct from 'number'
      or (entrada->>'cantidad') !~ '^[0-9]{1,3}$'
      or coalesce(entrada->>'productoServicioId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'La selección no es válida.';
    end if;
    cantidad := (entrada->>'cantidad')::integer;
    item_id := (entrada->>'productoServicioId')::uuid;
    if cantidad not between 1 and 999 or item_id = any(ids) then raise exception 'La cantidad no es válida.'; end if;
    select ps.* into producto from public."ProductosServicios" ps
      join public."DisenosInventario" di on di."productoServicioId" = ps.id
      where di."disenoId" = d.id and di.estado = 'ACTIVE'
        and ps.id = item_id and ps."negocioId" = d."negocioId" and ps.estado = 'ACTIVE'
        and (d."tipoInventario" = 'BOTH' or (d."tipoInventario" = 'PRODUCTS' and ps.tipo = 'PRODUCT')
          or (d."tipoInventario" = 'SERVICES' and ps.tipo = 'SERVICE'))
        and (not d."unicoProductoServicio" or ps.id = (
          select ps2.id from public."DisenosInventario" di2
          join public."ProductosServicios" ps2 on ps2.id = di2."productoServicioId"
          where di2."disenoId" = d.id and di2.estado = 'ACTIVE' and ps2.estado = 'ACTIVE'
            and ps2."negocioId" = d."negocioId" and ps2.tipo = d."tipoElementoUnico"
          order by di2.orden, ps2.id limit 1))
      for share of ps, di;
    if not found then raise exception 'Un producto o servicio ya no está disponible. Actualiza el menú.'; end if;
    if producto.precio is null then
      raise exception 'Un producto o servicio no tiene precio y no admite pedidos. Actualiza el menú.';
    end if;
    ids := array_append(ids, item_id);
    lineas := lineas || jsonb_build_object('id', producto.id, 'nombre', producto.nombre,
      'tipo', producto.tipo, 'cantidad', cantidad, 'precio', producto.precio, 'moneda', producto.moneda);
    v_totales := jsonb_set(v_totales, array[producto.moneda],
      to_jsonb(coalesce((v_totales->>producto.moneda)::numeric, 0) + producto.precio * cantidad));
  end loop;
  select * into cliente from public."Clientes" where cedula = new."clienteCedula" and estado = 'ACTIVE';
  if not found then
    if new."clienteNombre" is null or length(btrim(new."clienteNombre")) not between 3 and 160 then
      raise exception using message = 'Ingresa tu nombre y apellido para completar el pedido.', errcode = 'P0002';
    end if;
    insert into public."Clientes" ("nombresApellidos", cedula)
      values (btrim(new."clienteNombre"), new."clienteCedula")
      on conflict (cedula) do update set cedula = excluded.cedula
      returning * into cliente;
  end if;
  insert into public."ClientesNegocios" ("negocioId", "clienteNegocioId")
    values (d."negocioId", cliente.id)
    on conflict ("negocioId", "clienteNegocioId") do update set estado = 'ACTIVE'
    returning id into relacion_id;
  -- Financial and identity snapshots always come from the server.
  new."negocioId" := d."negocioId";
  new."disenoId" := d.id;
  new."clienteNegocioId" := relacion_id;
  select coalesce(max(numero), 0) + 1 into new.numero
    from public."Pedidos" where "negocioId" = d."negocioId";
  new."clienteNombre" := cliente."nombresApellidos";
  new."clienteCedula" := cliente.cedula;
  new.totales := v_totales;
  new.estado := 'NEW';
  new."fechaRegistro" := now();
  new."solicitudItems" := lineas;
  return new;
end;
$$;

notify pgrst, 'reload schema';
