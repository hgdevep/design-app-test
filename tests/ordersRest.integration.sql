\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
\ir ../supabase/migrations/20261212120000_customer_orders.sql
\ir ../supabase/migrations/20261212150000_customer_order_history.sql
\ir ../supabase/migrations/20261212153000_customer_lookup.sql

-- Upgrade an existing installation without changing historical rows.
select id as design_id, "codigoPublico" as code from public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f') \gset
update public."Disenos" set "solicitarPedidos" = true, "tieneInventario" = true,
  "tipoInventario" = 'BOTH', "unicoProductoServicio" = false where id = :'design_id';
insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden)
values (:'design_id', '50000000-0000-0000-0000-000000000001', 0),
  (:'design_id', '50000000-0000-0000-0000-000000000002', 1)
on conflict ("disenoId", "productoServicioId") do update set estado = 'ACTIVE';
select public."solicitarPedido"(:'code', '27513518', 'Ana Pérez',
  '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":2}]',
  '60000000-0000-0000-0000-000000000001');
select set_config('test.rest_code', :'code', true);
\ir ../supabase/migrations/20261212160000_orders_rest.sql

do $$ begin
  assert (select count(*) = 1 from public."Pedidos"), 'Migration changed existing orders';
  assert to_regprocedure('public."solicitarPedido"(text,text,text,jsonb,uuid)') is null, 'Old order RPC still exposed';
  assert to_regprocedure('public."existeClientePedido"(text,text)') is null, 'Old existence RPC still exposed';
  assert to_regprocedure('public."obtenerClientePedido"(text,text)') is null, 'Old lookup RPC still exposed';
  assert to_regprocedure('public."obtenerPedidosCliente"(text,text)') is null, 'Old history RPC still exposed';
  assert not has_function_privilege('anon', 'public."prepararPedidoRest"()', 'EXECUTE'), 'Preparation exposed as RPC';
  assert not has_function_privilege('anon', 'public."completarPedidoRest"()', 'EXECUTE'), 'Completion exposed as RPC';
end $$;

set local role anon;
do $$ begin
  assert not exists (select "nombresApellidos" from public."Clientes"), 'Missing context leaked customers';
  assert not exists (select id from public."Pedidos"), 'Missing context leaked orders';
  assert not exists (select nombre from public."PedidosDetalle"), 'Missing context leaked detail';
  begin
    perform * from public."ClientesNegocios";
    raise exception 'Global customer relationships exposed';
  exception when insufficient_privilege then null; end;
  begin
    perform id from public."Clientes";
    raise exception 'Global customer UUIDs exposed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public."Clientes" ("nombresApellidos", cedula) values ('Forbidden', '99999999');
    raise exception 'Public direct customer write granted';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.headers', jsonb_build_object('x-order-context', jsonb_build_object(
  'code', :'code', 'identification', '27513518', 'requestId', '60000000-0000-0000-0000-000000000002')::text)::text, true);
do $$
declare receipt record; retry record; affected integer;
begin
  assert (select "nombresApellidos" = 'Ana Pérez' from public."Clientes"), 'Exact lookup lost the customer name';
  assert (select count(*) = 1 from public."Pedidos"), 'Existing history unavailable after upgrade';
  insert into public."Pedidos" ("solicitudId", "clienteCedula", "clienteNombre", "solicitudItems")
    values ('60000000-0000-0000-0000-000000000002', '27513518', 'Do not overwrite',
      '[{"productoServicioId":"50000000-0000-0000-0000-000000000002","cantidad":2,"precio":0}]')
    returning id, numero into receipt;
  insert into public."Pedidos" ("solicitudId", "clienteCedula", "solicitudItems")
    values ('60000000-0000-0000-0000-000000000002', '27513518',
      '[{"productoServicioId":"50000000-0000-0000-0000-000000000002","cantidad":2}]');
  get diagnostics affected = row_count;
  assert affected = 0, 'Duplicate POST was not skipped';
  select id, numero into retry from public."Pedidos"
    where "solicitudId" = '60000000-0000-0000-0000-000000000002';
  assert receipt.id = retry.id and receipt.numero = retry.numero and receipt.numero = 2,
    'Retry receipt/number differs from original';
  assert (select count(*) = 2 from public."Pedidos"), 'Retry duplicated an order';
  assert (select count(*) = 2 from public."PedidosDetalle"), 'POST did not create detail';
  begin
    insert into public."Pedidos" ("solicitudId", "clienteCedula", "solicitudItems", numero, totales)
      values ('60000000-0000-0000-0000-000000000002', '27513518', '[]', 999, '{"USD":0}');
    raise exception 'Client-controlled financial fields accepted';
  exception when insufficient_privilege then null; end;
  assert not has_table_privilege('anon', 'public."Pedidos"', 'UPDATE'), 'Public order mutation granted';
  assert not has_table_privilege('anon', 'public."Pedidos"', 'DELETE'), 'Public order deletion granted';
  assert not has_table_privilege('anon', 'public."PedidosDetalle"', 'INSERT'), 'Public detail insertion granted';
end $$;
reset role;
do $$ begin
  assert (select totales = '{"USD":40}'::jsonb from public."Pedidos" where numero = 2), 'Server trusted client price';
  assert (select "nombresApellidos" = 'Ana Pérez' from public."Clientes" where cedula = '27513518'), 'POST overwrote identity';
  assert not exists (select 1 from public."Pedidos" where "solicitudItems" is not null), 'Transient items were retained';
end $$;

-- Invalid selections must not leave any data in the four business tables.
set local role anon;
select set_config('request.headers', jsonb_build_object('x-order-context', jsonb_build_object(
  'code', :'code', 'identification', '99999999', 'requestId', '60000000-0000-0000-0000-000000000003')::text)::text, true);
do $$
declare payload jsonb;
begin
  assert not exists (select "nombresApellidos" from public."Clientes"), 'Unknown cédula matched another customer';
  assert not exists (select id from public."Pedidos"), 'Unknown cédula leaked history';
  assert not exists (select nombre from public."PedidosDetalle"), 'Unknown cédula leaked detail';
  foreach payload in array array[
    '[]'::jsonb,
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000003","cantidad":1}]'::jsonb,
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":0}]'::jsonb,
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":1.5}]'::jsonb,
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":1000}]'::jsonb,
    '[{"productoServicioId":"bad","cantidad":1}]'::jsonb,
    '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":1},
      {"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":2}]'::jsonb
  ] loop
    begin
      insert into public."Pedidos" ("solicitudId", "clienteCedula", "clienteNombre", "solicitudItems")
        values ('60000000-0000-0000-0000-000000000003', '99999999', 'Should rollback', payload);
      raise exception 'Invalid payload accepted' using errcode = 'P0003';
    exception when raise_exception then null; end;
  end loop;
  begin
    insert into public."Pedidos" ("solicitudId", "clienteCedula", "solicitudItems")
      values ('60000000-0000-0000-0000-000000000003', '99999999',
        '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":1}]');
    raise exception 'New customer without name accepted' using errcode = 'P0003';
  exception when no_data_found then null; end;
  begin
    insert into public."Pedidos" ("solicitudId", "clienteCedula", "clienteNombre", "solicitudItems")
      values ('60000000-0000-0000-0000-000000000003', '12345678', 'Wrong context', '[]');
    raise exception 'Context/body mismatch accepted' using errcode = 'P0003';
  exception when raise_exception then null; end;
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public."Clientes" where cedula = '99999999'), 'Failed POST left a customer';
  assert (select count(*) = 1 from public."ClientesNegocios"), 'Failed POST left a business link';
  assert (select count(*) = 2 from public."Pedidos"), 'Failed POST left an order';
  assert (select count(*) = 2 from public."PedidosDetalle"), 'Failed POST left detail';
end $$;

-- Fail AFTER parent/customer/link creation; the single POST must roll back all.
create function public."falloDetalleRestPrueba"() returns trigger language plpgsql as $$
begin raise exception 'Fallo de detalle simulado'; end;
$$;
create trigger "falloDetalleRestPrueba" before insert on public."PedidosDetalle"
  for each row execute function public."falloDetalleRestPrueba"();
set local role anon;
do $$ begin
  begin
    insert into public."Pedidos" ("solicitudId", "clienteCedula", "clienteNombre", "solicitudItems")
      values ('60000000-0000-0000-0000-000000000003', '99999999', 'Should rollback',
        '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":1}]');
    raise exception 'Forced detail failure did not propagate' using errcode = 'P0003';
  exception when raise_exception then
    if sqlerrm <> 'Fallo de detalle simulado' then raise; end if;
  end;
end $$;
reset role;
drop trigger "falloDetalleRestPrueba" on public."PedidosDetalle";
drop function public."falloDetalleRestPrueba"();
do $$ begin
  assert not exists (select 1 from public."Clientes" where cedula = '99999999'), 'Detail failure left a customer';
  assert (select count(*) = 1 from public."ClientesNegocios"), 'Detail failure left a link';
  assert (select count(*) = 2 from public."Pedidos"), 'Detail failure left a header';
  assert (select count(*) = 2 from public."PedidosDetalle"), 'Detail failure left lines';
end $$;

select id as other_design, "codigoPublico" as other_code from public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f') \gset
update public."Disenos" set "solicitarPedidos" = true where id = :'other_design';
set local role anon;
select set_config('request.headers', jsonb_build_object('x-order-context', jsonb_build_object(
  'code', :'other_code', 'identification', '27513518')::text)::text, true);
do $$ begin
  assert not exists (select id from public."Pedidos"), 'Another design leaked history';
  assert not exists (select nombre from public."PedidosDetalle"), 'Another design leaked detail';
end $$;
reset role;

select id as second_design, "codigoPublico" as second_code from public."crearDisenoDesdePlantilla"(
  current_setting('test.business2')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f') \gset
update public."Disenos" set "solicitarPedidos" = true where id = :'second_design';
insert into public."DisenosInventario" ("disenoId", "productoServicioId", orden)
values (:'second_design', '50000000-0000-0000-0000-000000000003', 0)
on conflict ("disenoId", "productoServicioId") do update set estado = 'ACTIVE';
set local role anon;
select set_config('request.headers', jsonb_build_object('x-order-context', jsonb_build_object(
  'code', :'second_code', 'identification', '27513518', 'requestId', '60000000-0000-0000-0000-000000000004')::text)::text, true);
do $$ begin
  assert not exists (select id from public."Pedidos"), 'Another business leaked history';
end $$;
insert into public."Pedidos" ("solicitudId", "clienteCedula", "solicitudItems")
values ('60000000-0000-0000-0000-000000000004', '27513518',
  '[{"productoServicioId":"50000000-0000-0000-0000-000000000003","cantidad":1}]')
returning id, numero;
reset role;
do $$ begin
  assert (select count(*) = 1 from public."Clientes"), 'Customer duplicated across businesses';
  assert (select count(*) = 2 from public."ClientesNegocios"), 'Missing business relationship';
end $$;

set local role anon;
select set_config('request.headers', jsonb_build_object('x-order-context', jsonb_build_object(
  'code', :'second_code', 'identification', '12345678', 'requestId', '60000000-0000-0000-0000-000000000006')::text)::text, true);
insert into public."Pedidos" ("solicitudId", "clienteCedula", "clienteNombre", "solicitudItems")
values ('60000000-0000-0000-0000-000000000006', '12345678', 'Cliente nuevo REST',
  '[{"productoServicioId":"50000000-0000-0000-0000-000000000003","cantidad":1}]')
returning id, numero;
do $$ begin
  assert (select "nombresApellidos" = 'Cliente nuevo REST' from public."Clientes"), 'POST did not register a customer';
  assert (select count(*) = 1 from public."Pedidos"), 'New customer cannot read their own order';
end $$;
reset role;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
set local role authenticated;
do $$ begin
  assert (select count(*) = 2 from public."Pedidos"), 'Business GET leaked another business';
  assert (select count(*) = 2 from public."PedidosDetalle"), 'Business detail leaked another business';
  assert (select count(*) = 1 from public."ClientesNegocios"), 'Business links leaked another business';
  assert (select count(*) = 1 from public."Clientes"), 'Business customer lookup leaked another business';
  begin
    update public."Pedidos" set estado = 'COMPLETED';
    raise exception 'Unexpected mutation permissions';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

update public."Disenos" set "solicitarPedidos" = false where id = :'design_id';
set local role anon;
select set_config('request.headers', jsonb_build_object('x-order-context', jsonb_build_object(
  'code', :'code', 'identification', '27513518', 'requestId', '60000000-0000-0000-0000-000000000005')::text)::text, true);
do $$ begin
  assert not exists (select "nombresApellidos" from public."Clientes"), 'Disabled design lookup exposed a customer';
  assert not exists (select id from public."Pedidos"), 'Disabled design exposed history';
  assert not exists (select nombre from public."PedidosDetalle"), 'Disabled design exposed detail';
  begin
    insert into public."Pedidos" ("solicitudId", "clienteCedula", "solicitudItems")
      values ('60000000-0000-0000-0000-000000000005', '27513518',
        '[{"productoServicioId":"50000000-0000-0000-0000-000000000001","cantidad":1}]');
    raise exception 'Disabled design accepted POST' using errcode = 'P0003';
  exception when raise_exception then
    if sqlerrm <> 'Este diseño no admite pedidos.' then raise; end if;
  end;
end $$;
reset role;
rollback;
