\set ON_ERROR_STOP on
begin;
create role service_role;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
\ir ../supabase/migrations/20261215130000_atomic_design_inventory.sql

select id as design_id from public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f') \gset
select id as other_design_id from public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f') \gset
select set_config('test.design', :'design_id', true);
select set_config('test.other_design', :'other_design_id', true);
update public."Disenos" set "tipoInventario" = 'BOTH', "unicoProductoServicio" = false,
  "tipoElementoUnico" = null where id in (:'design_id', :'other_design_id');
create temporary table previous_other_inventory as
  select to_jsonb(i) as data from public."DisenosInventario" i where "disenoId" = :'other_design_id';
create temporary table previous_catalog as select to_jsonb(p) as data from public."ProductosServicios" p;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
set local role authenticated;
select public."guardarInventarioDiseno"(current_setting('test.business1')::uuid, :'design_id',
  array['50000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001']::uuid[]);
do $$
declare bad uuid[];
begin
  assert (select array_agg("productoServicioId" order by orden) =
    array['50000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001']::uuid[]
    from public."DisenosInventario" where "disenoId" = current_setting('test.design')::uuid and estado = 'ACTIVE'), 'Order not saved';
  foreach bad slice 1 in array array[
    array['50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001']::uuid[],
    array['50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003']::uuid[],
    array['50000000-0000-0000-0000-000000000001',null]::uuid[]
  ] loop
    begin
      perform public."guardarInventarioDiseno"(current_setting('test.business1')::uuid, current_setting('test.design')::uuid, bad);
      raise exception 'Invalid selection accepted' using errcode = 'P0003';
    exception when raise_exception then null; end;
  end loop;
  begin
    perform public."guardarInventarioDiseno"(current_setting('test.business2')::uuid, current_setting('test.design')::uuid, '{}'::uuid[]);
    raise exception 'Other business accepted' using errcode = 'P0003';
  exception when raise_exception then null; end;
end $$;
reset role;

create temporary table previous_inventory as
  select to_jsonb(i) as data from public."DisenosInventario" i where "disenoId" = :'design_id';
-- Fail after the function has disabled removed rows; every change must roll back.
create function pg_temp.fail_inventory_write() returns trigger language plpgsql as $$
begin raise exception 'Simulated inventory write failure'; end $$;
create trigger fail_inventory_write before insert on public."DisenosInventario"
  for each row execute function pg_temp.fail_inventory_write();
set local role authenticated;
do $$ begin
  begin
    perform public."guardarInventarioDiseno"(current_setting('test.business1')::uuid,
      current_setting('test.design')::uuid, array['50000000-0000-0000-0000-000000000001']::uuid[]);
    raise exception 'Expected write failure' using errcode = 'P0003';
  exception when raise_exception then
    assert sqlerrm = 'Simulated inventory write failure';
  end;
end $$;
reset role;
drop trigger fail_inventory_write on public."DisenosInventario";
do $$ begin
  assert not exists (select to_jsonb(i) from public."DisenosInventario" i where "disenoId" = current_setting('test.design')::uuid
    except select data from previous_inventory), 'Failed save partially changed inventory';
  assert not exists (select to_jsonb(i) from public."DisenosInventario" i where "disenoId" = current_setting('test.other_design')::uuid
    except select data from previous_other_inventory), 'Another design changed';
  assert not exists (select to_jsonb(p) from public."ProductosServicios" p except select data from previous_catalog), 'Catalog changed';
end $$;

set local role authenticated;
select public."guardarInventarioDiseno"(current_setting('test.business1')::uuid, :'design_id', '{}'::uuid[]);
do $$ begin
  assert not exists (select 1 from public."DisenosInventario" where "disenoId" = current_setting('test.design')::uuid and estado = 'ACTIVE');
  assert (select not "tieneInventario" from public."Disenos" where id = current_setting('test.design')::uuid);
end $$;
select public."guardarInventarioDiseno"(current_setting('test.business1')::uuid, :'design_id',
  array['50000000-0000-0000-0000-000000000001']::uuid[]);
reset role;
update public."Disenos" set "tipoInventario" = 'PRODUCTS' where id = :'design_id';
set local role authenticated;
do $$ begin
  begin
    perform public."guardarInventarioDiseno"(current_setting('test.business1')::uuid, current_setting('test.design')::uuid,
      array['50000000-0000-0000-0000-000000000002']::uuid[]);
    raise exception 'Wrong item type accepted' using errcode = 'P0003';
  exception when raise_exception then null; end;
end $$;
reset role;
update public."Disenos" set "unicoProductoServicio" = true, "tipoElementoUnico" = 'PRODUCT'
  where id = :'design_id';
set local role authenticated;
do $$ begin
  begin
    perform public."guardarInventarioDiseno"(current_setting('test.business1')::uuid, current_setting('test.design')::uuid,
      array['50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002']::uuid[]);
    raise exception 'Unique-item design accepted a list' using errcode = 'P0003';
  exception when raise_exception then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
set local role authenticated;
do $$ begin
  begin
    perform public."guardarInventarioDiseno"(current_setting('test.business1')::uuid, current_setting('test.design')::uuid, '{}'::uuid[]);
    raise exception 'Other account changed inventory' using errcode = 'P0003';
  exception when raise_exception then null; end;
end $$;
reset role;
do $$ begin
  assert not has_function_privilege('anon', 'public."guardarInventarioDiseno"(uuid,uuid,uuid[])', 'EXECUTE'), 'Anonymous mutation allowed';
  assert (select "tieneInventario" from public."Disenos" where id = current_setting('test.design')::uuid), 'Restoring inventory failed';
end $$;
rollback;
