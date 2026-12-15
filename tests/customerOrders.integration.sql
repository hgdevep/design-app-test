\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
\ir ../supabase/migrations/20261212120000_customer_orders.sql

select id as design_id, "codigoPublico" as code from public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f') \gset
select set_config('test.order_code', :'code', true);
do $$ begin
  assert not exists (select 1 from public."Disenos" where "solicitarPedidos"), 'Orders were enabled by default';
end $$;
update public."Disenos" set "solicitarPedidos" = true, "tieneInventario" = true,
  "tipoInventario" = 'BOTH', "unicoProductoServicio" = false where id = :'design_id';
insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden)
values (:'design_id', '50000000-0000-0000-0000-000000000002', 1)
on conflict ("disenoId", "productoServicioId") do update set estado = 'ACTIVE';
insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden)
values (:'design_id', '50000000-0000-0000-0000-000000000001', 0)
on conflict ("disenoId", "productoServicioId") do update set estado = 'ACTIVE';

set local role anon;
do $$
declare code text := current_setting('test.order_code'); result jsonb; retry jsonb;
begin
  assert not public."existeClientePedido"(code, '27513518'), 'Nonexistent customer found';
  begin
    perform public."solicitarPedido"(code, '27513518', null,
      '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":2}]',
      '60000000-0000-0000-0000-000000000001');
    raise exception 'Unknown customer without name accepted';
  exception when no_data_found then null; end;
  result := public."solicitarPedido"(code, '27513518', 'Ana Pérez',
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":2,"precio":0},
      {"productoServicioId":"50000000-0000-0000-0000-000000000002","cantidad":1}]',
    '60000000-0000-0000-0000-000000000001');
  retry := public."solicitarPedido"(code, '27513518', null,
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":2}]',
    '60000000-0000-0000-0000-000000000001');
  assert result = retry and (result->>'numero')::int = 1, 'Retry duplicated the order';
  assert public."existeClientePedido"(code, '27513518'), 'Customer not found after first request';
  perform public."solicitarPedido"(code, '27513518', 'Do not overwrite',
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000002","cantidad":1}]',
    '60000000-0000-0000-0000-000000000002');
  begin
    perform public."solicitarPedido"(code, '99999999', 'Should rollback',
      '[{"productoServicioId":"50000000-0000-0000-0000-000000000003","cantidad":1}]',
      '60000000-0000-0000-0000-000000000003');
    raise exception 'Other business product accepted';
  exception when raise_exception then
    if sqlerrm not like 'Un producto o servicio ya no%' then raise; end if;
  end;
  begin
    perform public."solicitarPedido"(code, '99999999', 'Should rollback',
      '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":-1}]',
      '60000000-0000-0000-0000-000000000003');
    raise exception 'Invalid quantity accepted';
  exception when raise_exception then
    if sqlerrm <> 'La selección no es válida.' then raise; end if;
  end;
  begin
    perform public."solicitarPedido"(code, '99999999', 'Should rollback',
      '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":1},
        {"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":2}]',
      '60000000-0000-0000-0000-000000000003');
    raise exception 'Duplicate lines accepted';
  exception when raise_exception then
    if sqlerrm <> 'La cantidad no es válida.' then raise; end if;
  end;
  begin
    perform * from public."Clientes";
    raise exception 'Anonymous customer listing accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public."Pedidos";
    raise exception 'Anonymous order listing accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public."Clientes" ("nombresApellidos", cedula) values ('Bad insert', '12345678');
    raise exception 'Anonymous direct insert accepted';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;

do $$
begin
  assert (select count(*) = 1 from public."Clientes"), 'Customer duplicated or failed request not rolled back';
  assert (select "nombresApellidos" = 'Ana Pérez' from public."Clientes"), 'Customer name overwritten';
  assert (select count(*) = 1 from public."ClientesNegocios"), 'Business link duplicated';
  assert (select count(*) = 2 from public."Pedidos"), 'Incorrect order count';
  assert (select totales = '{"USD":40}'::jsonb from public."Pedidos" where numero = 1), 'Client price was trusted or totals incorrect';
  assert (select count(*) = 3 from public."PedidosDetalle"), 'Missing detail lines';
  assert not exists (select 1 from public."Clientes" where substr(id::text, 15, 1) <> '7'), 'Customer is not UUIDv7';
  assert not exists (select 1 from public."Pedidos" where substr(id::text, 15, 1) <> '7'), 'Order is not UUIDv7';
end;
$$;

-- A second business reuses the global customer but receives a distinct relationship.
select id as second_design_id, "codigoPublico" as second_code from public."crearDisenoDesdePlantilla"(
  current_setting('test.business2')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f') \gset
update public."Disenos" set "solicitarPedidos" = true where id = :'second_design_id';
insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden)
values (:'second_design_id', '50000000-0000-0000-0000-000000000003', 0)
on conflict ("disenoId", "productoServicioId") do update set estado = 'ACTIVE';
set local role anon;
select public."solicitarPedido"(:'second_code', '27513518', null,
  '[{"productoServicioId":"50000000-0000-0000-0000-000000000003","cantidad":1}]',
  '60000000-0000-0000-0000-000000000004');
reset role;
do $$
begin
  assert (select count(*)=1 from public."Clientes"), 'Global customer duplicated across businesses';
  assert (select count(*)=2 from public."ClientesNegocios"), 'Missing second business relationship';
end;
$$;

set local role anon;
select public."solicitarPedido"(:'second_code', '12345678', 'Cliente exclusivo negocio dos',
  '[{"productoServicioId":"50000000-0000-0000-0000-000000000003","cantidad":1}]',
  '60000000-0000-0000-0000-000000000006');
reset role;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
set local role authenticated;
do $$
begin
  assert (select count(*)=2 from public."Pedidos"), 'Owner cannot see own orders or sees other business';
  assert (select count(*)=3 from public."PedidosDetalle"), 'Detail RLS leaked another business';
  assert (select count(*)=1 from public."ClientesNegocios"), 'Customer relationship RLS leaked another business';
  assert (select count(*)=1 from public."Clientes"), 'Owner cannot see related customer';
  begin
    update public."Pedidos" set estado = 'COMPLETED';
    raise exception 'Direct mutation accepted';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;
update public."Disenos" set "solicitarPedidos" = false where id = :'design_id';
set local role anon;
do $$
begin
  begin
    perform public."existeClientePedido"(current_setting('test.order_code'), '27513518');
    raise exception 'Disabled design lookup accepted';
  exception when raise_exception then
    if sqlerrm <> 'Este diseño no admite pedidos.' then raise; end if;
  end;
  begin
    perform public."solicitarPedido"(current_setting('test.order_code'), '27513518', null,
      '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":1}]',
      '60000000-0000-0000-0000-000000000005');
    raise exception 'Disabled design order accepted';
  exception when raise_exception then
    if sqlerrm <> 'Este diseño no admite pedidos.' then raise; end if;
  end;
end;
$$;
reset role;
rollback;
