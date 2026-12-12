-- Direct PostgREST GET/POST on Clientes, Pedidos and PedidosDetalle.
-- No new tables or views. This replaces the UNAPPLIED view-based draft.
-- Customers/business links/header/detail still commit in one POST transaction.
alter table public."Pedidos" add column "solicitudItems" jsonb;
comment on column public."Pedidos"."solicitudItems" is
  'Transient POST input. Validated/repriced by BEFORE INSERT and cleared by AFTER INSERT; never financial authority.';
create index "Pedidos_diseno_cliente_fecha_idx" on public."Pedidos"
  ("disenoId", "clienteCedula", "fechaRegistro" desc, id desc);

create function public."prepararPedidoRest"() returns trigger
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

create function public."completarPedidoRest"() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public."PedidosDetalle" ("pedidoId", "productoServicioId", nombre, tipo, cantidad, "precioUnitario", moneda, orden)
    select new.id, (l->>'id')::uuid, l->>'nombre', l->>'tipo', (l->>'cantidad')::integer,
      (l->>'precio')::numeric, l->>'moneda', (n - 1)::integer
    from jsonb_array_elements(new."solicitudItems") with ordinality as items(l, n);
  -- Do not retain duplicate request payloads or expose them in history.
  update public."Pedidos" set "solicitudItems" = null where id = new.id;
  return new;
end;
$$;
revoke all on function public."prepararPedidoRest"(), public."completarPedidoRest"() from public, anon, authenticated;
create trigger "Pedidos_preparar_rest" before insert on public."Pedidos"
  for each row execute function public."prepararPedidoRest"();
create trigger "Pedidos_completar_rest" after insert on public."Pedidos"
  for each row execute function public."completarPedidoRest"();

-- Only the columns used by the public workflow, with exact per-request RLS.
-- Existing authenticated business SELECT policies/grants stay unchanged.
grant select ("nombresApellidos", cedula) on public."Clientes" to anon;
grant select (id, numero, "solicitudId", "disenoId", "clienteNombre", "clienteCedula",
  "fechaRegistro", estado, totales) on public."Pedidos" to anon;
grant select ("pedidoId", nombre, cantidad, orden) on public."PedidosDetalle" to anon;
grant insert ("solicitudId", "clienteCedula", "clienteNombre", "solicitudItems") on public."Pedidos" to anon;

create policy "Cliente exacto del pedido publico" on public."Clientes" for select to anon
using (
  cedula = ((nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
    ->>'x-order-context', '')::jsonb)->>'identification')
  and cedula ~ '^[0-9]{5,12}$'
  and estado = 'ACTIVE'
  and exists (select 1 from public."Disenos" d
    where d."codigoPublico" = ((nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
      ->>'x-order-context', '')::jsonb)->>'code')
      and d.estado = 'ACTIVE' and d.modalidad in ('DIGITAL', 'BOTH')
      and d."solicitarPedidos" and d."tieneInventario")
);
create policy "Pedidos de cliente publico" on public."Pedidos" for select to anon
using (
  "clienteCedula" = ((nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
    ->>'x-order-context', '')::jsonb)->>'identification')
  and "clienteCedula" ~ '^[0-9]{5,12}$'
  and exists (select 1 from public."Disenos" d
    where d.id = "Pedidos"."disenoId" and d."negocioId" = "Pedidos"."negocioId"
      and d."codigoPublico" = ((nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
        ->>'x-order-context', '')::jsonb)->>'code')
      and d.estado = 'ACTIVE' and d.modalidad in ('DIGITAL', 'BOTH') and d."solicitarPedidos")
);
create policy "Detalle de cliente publico" on public."PedidosDetalle" for select to anon
using (exists (select 1 from public."Pedidos" p where p.id = "pedidoId"));
create policy "Solicitud publica de pedido" on public."Pedidos" for insert to anon
with check (
  "clienteCedula" = ((nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
    ->>'x-order-context', '')::jsonb)->>'identification')
  and "solicitudId"::text = ((nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
    ->>'x-order-context', '')::jsonb)->>'requestId')
  and estado = 'NEW'
  and exists (select 1 from public."Disenos" d
    where d.id = "Pedidos"."disenoId" and d."negocioId" = "Pedidos"."negocioId"
      and d."codigoPublico" = ((nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
        ->>'x-order-context', '')::jsonb)->>'code')
      and d.estado = 'ACTIVE' and d.modalidad in ('DIGITAL', 'BOTH')
      and d."solicitarPedidos" and d."tieneInventario")
);

-- Remove old RPC endpoints; all write logic is in the table triggers.
drop function public."existeClientePedido"(text, text);
drop function public."obtenerClientePedido"(text, text);
drop function public."obtenerPedidosCliente"(text, text);
drop function public."solicitarPedido"(text, text, text, jsonb, uuid);
notify pgrst, 'reload schema';
