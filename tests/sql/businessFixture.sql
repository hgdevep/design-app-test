-- Requires initialFixture.sql. Exercises real Auth and typography triggers.
insert into auth.users (id, email, raw_user_meta_data) values
  ('10000000-0000-0000-0000-000000000001', 'one@example.test', '{"display_name":"One"}'),
  ('10000000-0000-0000-0000-000000000002', 'two@example.test', '{"display_name":"Two"}');
select set_config('test.business1', (
  select r."negocioId"::text from public."RelacionNegociosMiembros" r
  join public."MiembrosNegocios" m on m.id = r."miembroNegocioId"
  join public."Usuarios" u on u.id = m."usuarioId"
  where u."authUserId" = '10000000-0000-0000-0000-000000000001'
), true);
select set_config('test.business2', (
  select r."negocioId"::text from public."RelacionNegociosMiembros" r
  join public."MiembrosNegocios" m on m.id = r."miembroNegocioId"
  join public."Usuarios" u on u.id = m."usuarioId"
  where u."authUserId" = '10000000-0000-0000-0000-000000000002'
), true);
insert into public."CategoriasProductosServicios" (id, "negocioId", tipo, nombre) values
  ('20000000-0000-0000-0000-000000000001', current_setting('test.business1')::uuid, 'PRODUCT', 'Products'),
  ('20000000-0000-0000-0000-000000000002', current_setting('test.business1')::uuid, 'SERVICE', 'Services'),
  ('20000000-0000-0000-0000-000000000003', current_setting('test.business2')::uuid, 'PRODUCT', 'Products');
insert into public."ProductosServicios" (id, "negocioId", "categoriaId", tipo, nombre, precio) values
  ('50000000-0000-0000-0000-000000000001', current_setting('test.business1')::uuid, '20000000-0000-0000-0000-000000000001', 'PRODUCT', 'Product one', 10),
  ('50000000-0000-0000-0000-000000000002', current_setting('test.business1')::uuid, '20000000-0000-0000-0000-000000000002', 'SERVICE', 'Service one', 20),
  ('50000000-0000-0000-0000-000000000003', current_setting('test.business2')::uuid, '20000000-0000-0000-0000-000000000003', 'PRODUCT', 'Product two', 30);
