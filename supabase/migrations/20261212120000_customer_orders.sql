-- Incremental migration. Never reapply the initial baseline to an existing project.
alter table public."Disenos"
  add column "solicitarPedidos" boolean not null default false;

create table public."Clientes" (
  id uuid primary key default public.generaruuid7(),
  "nombresApellidos" text not null check (length(btrim("nombresApellidos")) between 3 and 160),
  cedula text not null unique check (cedula ~ '^[0-9]{5,12}$'),
  "fechaRegistro" timestamptz not null default now(),
  estado text not null default 'ACTIVE' check (estado = 'ACTIVE')
);

create table public."ClientesNegocios" (
  id uuid primary key default public.generaruuid7(),
  "negocioId" uuid not null references public."Negocios"(id) on delete restrict,
  -- Historical naming requested by the domain: this references the global customer.
  "clienteNegocioId" uuid not null references public."Clientes"(id) on delete restrict,
  fecha timestamptz not null default now(),
  estado text not null default 'ACTIVE' check (estado = 'ACTIVE'),
  unique ("negocioId", "clienteNegocioId"),
  unique (id, "negocioId")
);

create table public."Pedidos" (
  id uuid primary key default public.generaruuid7(),
  "negocioId" uuid not null references public."Negocios"(id) on delete restrict,
  "disenoId" uuid not null references public."Disenos"(id) on delete restrict,
  "clienteNegocioId" uuid not null,
  "solicitudId" uuid not null,
  numero integer not null check (numero > 0),
  "clienteNombre" text not null,
  "clienteCedula" text not null,
  totales jsonb not null check (jsonb_typeof(totales) = 'object'),
  estado text not null default 'NEW' check (estado in ('NEW', 'CANCELLED', 'COMPLETED')),
  "fechaRegistro" timestamptz not null default now(),
  foreign key ("clienteNegocioId", "negocioId") references public."ClientesNegocios"(id, "negocioId") on delete restrict,
  unique ("negocioId", numero),
  unique ("negocioId", "solicitudId")
);
create index "Pedidos_negocio_fecha_idx" on public."Pedidos" ("negocioId", "fechaRegistro" desc, id desc);
create index "Pedidos_cliente_idx" on public."Pedidos" ("clienteNegocioId");
create index "Pedidos_diseno_idx" on public."Pedidos" ("disenoId");
create index "ClientesNegocios_cliente_idx" on public."ClientesNegocios" ("clienteNegocioId");

create table public."PedidosDetalle" (
  id uuid primary key default public.generaruuid7(),
  "pedidoId" uuid not null references public."Pedidos"(id) on delete cascade,
  "productoServicioId" uuid not null references public."ProductosServicios"(id) on delete restrict,
  nombre text not null,
  tipo text not null check (tipo in ('PRODUCT', 'SERVICE')),
  cantidad integer not null check (cantidad between 1 and 999),
  "precioUnitario" numeric(12,2) not null check ("precioUnitario" >= 0),
  moneda text not null,
  subtotal numeric(16,2) generated always as (cantidad * "precioUnitario") stored,
  orden integer not null check (orden >= 0),
  unique ("pedidoId", "productoServicioId")
);

alter table public."Clientes" enable row level security;
alter table public."ClientesNegocios" enable row level security;
alter table public."Pedidos" enable row level security;
alter table public."PedidosDetalle" enable row level security;

-- Only the atomic RPC writes. No public SELECT/INSERT on customers or orders.
revoke all on public."Clientes", public."ClientesNegocios", public."Pedidos", public."PedidosDetalle" from anon, authenticated;
grant select on public."Clientes", public."ClientesNegocios", public."Pedidos", public."PedidosDetalle" to authenticated;
create policy "Clientes de negocios relacionados" on public."Clientes" for select to authenticated
  using (exists (select 1 from public."ClientesNegocios" cn
    where cn."clienteNegocioId" = "Clientes".id and public.puedeaccedernegocio(cn."negocioId")));
create policy "ClientesNegocios relacionados" on public."ClientesNegocios" for select to authenticated
  using (public.puedeaccedernegocio("negocioId"));
create policy "Pedidos del negocio" on public."Pedidos" for select to authenticated
  using (public.puedeaccedernegocio("negocioId"));
create policy "Detalle de pedidos del negocio" on public."PedidosDetalle" for select to authenticated
  using (exists (select 1 from public."Pedidos" p where p.id = "pedidoId" and public.puedeaccedernegocio(p."negocioId")));

create function public."existeClientePedido"(p_codigo text, p_cedula text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_cedula is null or p_cedula !~ '^[0-9]{5,12}$' then
    raise exception 'Ingresa una cédula válida de 5 a 12 dígitos.';
  end if;
  if not exists (select 1 from public."Disenos" where "codigoPublico" = p_codigo
    and estado = 'ACTIVE' and modalidad in ('DIGITAL', 'BOTH') and "solicitarPedidos" and "tieneInventario") then
    raise exception 'Este diseño no admite pedidos.';
  end if;
  return exists (select 1 from public."Clientes" where cedula = p_cedula and estado = 'ACTIVE');
end;
$$;

create function public."solicitarPedido"(p_codigo text, p_cedula text, p_nombre text,
  p_items jsonb, p_solicitud_id uuid) returns jsonb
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
begin
  select * into d from public."Disenos" where "codigoPublico" = p_codigo
    and estado = 'ACTIVE' and modalidad in ('DIGITAL', 'BOTH') and "solicitarPedidos" and "tieneInventario"
    for share;
  if not found then raise exception 'Este diseño no admite pedidos.'; end if;
  if p_cedula is null or p_cedula !~ '^[0-9]{5,12}$' or p_solicitud_id is null then
    raise exception 'Los datos del pedido no son válidos.';
  end if;
  -- Serializes numbering per business, and makes retries idempotent.
  perform 1 from public."Negocios" where id = d."negocioId" for update;
  select * into pedido from public."Pedidos"
    where "negocioId" = d."negocioId" and "solicitudId" = p_solicitud_id;
  if found then
    if pedido."clienteCedula" <> p_cedula or pedido."disenoId" <> d.id then
      raise exception 'La solicitud ya fue utilizada.';
    end if;
    return jsonb_build_object('id', pedido.id, 'numero', pedido.numero);
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Selecciona productos o servicios.'; end if;
  if jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Selecciona entre 1 y 100 productos o servicios.'; end if;
  for entrada in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(entrada->'cantidad') is distinct from 'number'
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
  select * into cliente from public."Clientes" where cedula = p_cedula and estado = 'ACTIVE';
  if not found then
    if p_nombre is null or length(btrim(p_nombre)) not between 3 and 160 then
      raise exception using message = 'Ingresa tu nombre y apellido para completar el pedido.', errcode = 'P0002';
    end if;
    insert into public."Clientes" ("nombresApellidos", cedula)
      values (btrim(p_nombre), p_cedula)
      on conflict (cedula) do update set cedula = excluded.cedula
      returning * into cliente;
  end if;
  insert into public."ClientesNegocios" ("negocioId", "clienteNegocioId")
    values (d."negocioId", cliente.id)
    on conflict ("negocioId", "clienteNegocioId") do update set estado = 'ACTIVE'
    returning id into relacion_id;
  insert into public."Pedidos" ("negocioId", "disenoId", "clienteNegocioId", "solicitudId",
    numero, "clienteNombre", "clienteCedula", totales)
    select d."negocioId", d.id, relacion_id, p_solicitud_id,
      coalesce(max(numero), 0) + 1, cliente."nombresApellidos", cliente.cedula, v_totales
    from public."Pedidos" where "negocioId" = d."negocioId"
    returning * into pedido;
  insert into public."PedidosDetalle" ("pedidoId", "productoServicioId", nombre, tipo, cantidad, "precioUnitario", moneda, orden)
    select pedido.id, (l->>'id')::uuid, l->>'nombre', l->>'tipo', (l->>'cantidad')::integer,
      (l->>'precio')::numeric, l->>'moneda', (n - 1)::integer
    from jsonb_array_elements(lineas) with ordinality as items(l, n);
  return jsonb_build_object('id', pedido.id, 'numero', pedido.numero);
end;
$$;

revoke all on function public."existeClientePedido"(text, text) from public;
revoke all on function public."solicitarPedido"(text, text, text, jsonb, uuid) from public;
grant execute on function public."existeClientePedido"(text, text) to anon;
grant execute on function public."solicitarPedido"(text, text, text, jsonb, uuid) to anon;
