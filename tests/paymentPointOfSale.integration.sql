\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql

-- Existing banking methods must survive the incremental migration unchanged.
insert into public."MetodosPagoNegocios" ("negocioId",tipo,"bancoId","tipoIdentificacion",identificacion,telefono)
select current_setting('test.business1')::uuid,'PAGO_MOVIL',id,'CEDULA','12345678','04141234567'
from public."Bancos" order by id limit 1;
insert into public."MetodosPagoNegocios" ("negocioId",tipo,"bancoId","tipoIdentificacion",identificacion,beneficiario,"numeroCuenta")
select current_setting('test.business1')::uuid,'TRANSFERENCIA',id,'RIF','J12345678','Negocio','01020000000000000001'
from public."Bancos" order by id limit 1;
create temp table previous_payments as select * from public."MetodosPagoNegocios";
\ir ../supabase/migrations/20261212000000_payment_point_of_sale.sql

do $$
declare b uuid := current_setting('test.business1')::uuid;
begin
  assert not exists (select * from previous_payments except select * from public."MetodosPagoNegocios"), 'Banking methods changed';
  begin
    insert into public."MetodosPagoNegocios" ("negocioId",tipo) values (b,'PAGO_MOVIL');
    raise exception 'Mobile payment without data was accepted';
  exception when check_violation then null; end;
  begin
    insert into public."MetodosPagoNegocios" ("negocioId",tipo) values (b,'TRANSFERENCIA');
    raise exception 'Transfer without data was accepted';
  exception when check_violation then null; end;
  begin
    insert into public."MetodosPagoNegocios" ("negocioId",tipo,telefono) values (b,'PUNTO_VENTA','04141234567');
    raise exception 'POS with bank details was accepted';
  exception when check_violation then null; end;
  begin
    insert into public."MetodosPagoNegocios" ("negocioId",tipo,"bancoId","tipoIdentificacion",identificacion,telefono)
    select b,'PAGO_MOVIL',id,null,null,'04141234567' from public."Bancos" limit 1;
    raise exception 'Banking null identification bypassed checks';
  exception when check_violation then null; end;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
set local role authenticated;
insert into public."MetodosPagoNegocios" ("negocioId",tipo) values (current_setting('test.business1')::uuid,'PUNTO_VENTA');
do $$
begin
  assert (select count(*)=3 from public."MetodosPagoNegocios"), 'Owner cannot read POS alongside banking methods';
  assert (select "bancoId" is null and identificacion is null and "tipoIdentificacion" is null
    and telefono is null and beneficiario is null and "numeroCuenta" is null
    from public."MetodosPagoNegocios" where tipo='PUNTO_VENTA'), 'POS has invented banking information';
  begin
    insert into public."MetodosPagoNegocios" ("negocioId",tipo) values (current_setting('test.business1')::uuid,'PUNTO_VENTA');
    raise exception 'Duplicate POS accepted';
  exception when unique_violation then null; end;
  begin
    insert into public."MetodosPagoNegocios" ("negocioId",tipo) values (current_setting('test.business2')::uuid,'PUNTO_VENTA');
    raise exception 'Cross-business write accepted';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;
insert into public."MetodosPagoNegocios" ("negocioId",tipo) values (current_setting('test.business2')::uuid,'PUNTO_VENTA');
select id from public."crearDisenoDesdePlantilla"(current_setting('test.business1')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f');
set local role anon;
do $$
begin
  assert (select count(*)=3 from public."MetodosPagoNegocios"), 'Public payments leak a private business or omit POS';
  assert (select count(*)=1 from public."MetodosPagoNegocios" where tipo='PUNTO_VENTA'), 'Public POS is missing';
  begin
    insert into public."MetodosPagoNegocios" ("negocioId",tipo) values (current_setting('test.business1')::uuid,'PUNTO_VENTA');
    raise exception 'Anonymous write accepted';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
set local role authenticated;
delete from public."MetodosPagoNegocios" where tipo='PUNTO_VENTA';
insert into public."MetodosPagoNegocios" ("negocioId",tipo) values (current_setting('test.business1')::uuid,'PUNTO_VENTA');
reset role;
rollback;
