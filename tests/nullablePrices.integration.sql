\set ON_ERROR_STOP on
begin;
-- The consolidated baseline grants the platform's admin role.
create role service_role;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql

-- Simulate an existing zero-priced product and a zero in the preview catalog.
update public."ProductosServicios" set precio = 0 where id = '50000000-0000-0000-0000-000000000001';
insert into public."DisenosPlantillasInventario" ("disenoCategoriaId", tipo, nombre, precio)
select id, 'PRODUCTO', 'Zero preview price', 0 from public."CategoriasDisenos" where slug = 'menus';
select id as design_id, "codigoPublico" as code from public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f') \gset
update public."Disenos" set "solicitarPedidos" = true, "tieneInventario" = true,
  "tipoInventario" = 'BOTH', "unicoProductoServicio" = false where id = :'design_id';
insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden)
values (:'design_id', '50000000-0000-0000-0000-000000000001', 0),
  (:'design_id', '50000000-0000-0000-0000-000000000002', 1)
on conflict ("disenoId", "productoServicioId") do update set estado = 'ACTIVE';
select set_config('request.headers', jsonb_build_object('x-order-context', jsonb_build_object(
  'code', :'code', 'identification', '27513518', 'requestId', '60000000-0000-0000-0000-000000000001')::text)::text, true);
insert into public."Pedidos" ("solicitudId", "clienteCedula", "clienteNombre", "solicitudItems")
values ('60000000-0000-0000-0000-000000000001', '27513518', 'Ana Pérez',
  '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":2}]');
create temporary table previous_orders as select to_jsonb(p) as data from public."Pedidos" p;
create temporary table previous_lines as select to_jsonb(p) as data from public."PedidosDetalle" p;

\ir ../supabase/migrations/20261215120000_nullable_inventory_prices.sql
\ir ../supabase/migrations/20261215120000_nullable_inventory_prices.sql

do $$
declare invalid numeric;
begin
  assert (select precio is null from public."ProductosServicios" where id = '50000000-0000-0000-0000-000000000001');
  assert (select precio = 20 from public."ProductosServicios" where id = '50000000-0000-0000-0000-000000000002');
  assert (select precio is null from public."DisenosPlantillasInventario" where nombre = 'Zero preview price');
  assert not exists (select to_jsonb(p) from public."Pedidos" p except select data from previous_orders), 'Historical order changed';
  assert not exists (select to_jsonb(p) from public."PedidosDetalle" p except select data from previous_lines), 'Historical prices changed';
  foreach invalid in array array[0, -1, 0.001, 'NaN'::numeric, 'Infinity'::numeric] loop
    begin
      update public."ProductosServicios" set precio = invalid;
      raise exception 'Invalid catalog price accepted' using errcode = 'P0003';
    exception when check_violation or numeric_value_out_of_range then null; end;
    begin
      update public."DisenosPlantillasInventario" set precio = invalid;
      raise exception 'Invalid preview price accepted' using errcode = 'P0003';
    exception when check_violation or numeric_value_out_of_range then null; end;
  end loop;
  assert not has_function_privilege('anon', 'public."prepararPedidoRest"()', 'EXECUTE'), 'Trigger exposed as RPC';
end $$;

-- Omitted preview prices now default to null; valid prices and null remain writable.
insert into public."DisenosPlantillasInventario" ("disenoCategoriaId", tipo, nombre)
select id, 'PRODUCTO', 'Omitted preview price' from public."CategoriasDisenos" where slug = 'menus';
do $$ begin
  assert (select precio is null from public."DisenosPlantillasInventario" where nombre = 'Omitted preview price');
end $$;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
set local role authenticated;
update public."ProductosServicios" set precio = null where id = '50000000-0000-0000-0000-000000000001';
update public."ProductosServicios" set precio = 0.01 where id = '50000000-0000-0000-0000-000000000003';
reset role;
do $$ begin
  assert (select precio = 30 from public."ProductosServicios" where id = '50000000-0000-0000-0000-000000000003'), 'Cross-business write allowed';
end $$;

select set_config('request.headers', jsonb_build_object('x-order-context', jsonb_build_object(
  'code', :'code', 'identification', '27513518', 'requestId', '60000000-0000-0000-0000-000000000002')::text)::text, true);
set local role anon;
do $$ begin
  begin
    insert into public."Pedidos" ("solicitudId", "clienteCedula", "solicitudItems")
    values ('60000000-0000-0000-0000-000000000002', '27513518',
      '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":2,"precio":5}]');
    raise exception 'Unpriced order accepted' using errcode = 'P0003';
  exception when raise_exception then
    assert sqlerrm like '%no tiene precio%', 'Expected explicit missing price error';
  end;
  insert into public."Pedidos" ("solicitudId", "clienteCedula", "solicitudItems")
  values ('60000000-0000-0000-0000-000000000002', '27513518',
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000002","cantidad":2,"precio":0}]');
  -- Retry must remain idempotent.
  insert into public."Pedidos" ("solicitudId", "clienteCedula", "solicitudItems")
  values ('60000000-0000-0000-0000-000000000002', '27513518',
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000002","cantidad":2}]');
end $$;
reset role;
do $$ begin
  assert (select count(*) = 2 from public."Pedidos"), 'Request rollback or idempotency failed';
  assert (select totales = '{"USD":40}'::jsonb from public."Pedidos" where numero = 2), 'Server price not used';
end $$;
rollback;
