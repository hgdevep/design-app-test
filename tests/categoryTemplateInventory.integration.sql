-- Isolated disposable PostgreSQL only. All fixtures are rolled back.
begin;
create role anon;
create role authenticated;
create function public.generarUuid7() returns uuid language sql as 'select gen_random_uuid()';
create table public."CategoriasDisenos" (id uuid primary key, estado text, slug text);
create table public."Disenos" (id uuid primary key default gen_random_uuid(), modalidad text not null default 'DIGITAL');
\ir ../supabase/migrations/20261208100000_admin_design_templates.sql
\ir ../supabase/migrations/20261208120000_soft_delete_design_templates.sql
\ir ../supabase/migrations/20261208130000_design_template_inventory.sql
\ir ../supabase/migrations/20261208170000_template_configuration_and_publication.sql

insert into public."CategoriasDisenos" values
  ('10000000-0000-0000-0000-000000000001', 'ACTIVE', 'menus'),
  ('10000000-0000-0000-0000-000000000002', 'ACTIVE', 'catalogos'),
  ('10000000-0000-0000-0000-000000000003', 'INACTIVE', 'inactive'),
  ('10000000-0000-0000-0000-000000000004', 'ACTIVE', 'new-category');
insert into public."DisenosPlantillas" (id, nombre, "categoriaId", documento)
select id::uuid, nombre, categoria::uuid, '{"version":1,"width":100,"height":100,"layers":[]}'::jsonb from (values
  ('20000000-0000-0000-0000-000000000001', 'Menú uno', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'Menú dos', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000003', 'Catálogo', '10000000-0000-0000-0000-000000000002')
) fixture(id, nombre, categoria);
insert into public."DisenosPlantillasInventario" (
  "plantillaId", tipo, nombre, categoria, precio, caracteristicas, "fechaCreacion", estado
) values
  ('20000000-0000-0000-0000-000000000001', 'PRODUCTO', 'Producto personalizado', 'Extras', 9, '["Original"]', '2025-01-01', 'ACTIVE'),
  ('20000000-0000-0000-0000-000000000002', 'PRODUCTO', 'Producto personalizado', 'Extras', 11, '["Actualizado"]', '2026-01-01', 'ACTIVE'),
  ('20000000-0000-0000-0000-000000000002', 'PRODUCTO', 'Histórico', 'Extras', 7, '["Histórico"]', '2025-01-01', 'DELETED'),
  ('20000000-0000-0000-0000-000000000003', 'PRODUCTO', 'Producto de catálogo', 'Extras', 22, '["Especial"]', '2026-01-01', 'ACTIVE');

\ir ../supabase/migrations/20261208180000_shared_category_template_inventory.sql
create temporary table catalog_snapshot as select * from public."DisenosPlantillasInventario";
\ir ../supabase/migrations/20261208180000_shared_category_template_inventory.sql

do $$
declare
  input jsonb;
  saved public."DisenosPlantillas"%rowtype;
begin
  assert not exists (select 1 from information_schema.columns
    where table_name = 'DisenosPlantillasInventario' and column_name = 'plantillaId'),
    'plantillaId was not removed';
  assert not exists (select 1 from public."DisenosPlantillasInventario" where "disenoCategoriaId" is null),
    'Catalog rows lost their design category';
  assert (select count(*) = 1 from public."DisenosPlantillasInventario"
    where nombre = 'Producto personalizado' and estado = 'ACTIVE'),
    'Templates in the same category created duplicate active items';
  assert (select precio = 11 and caracteristicas = '["Actualizado"]'::jsonb from public."DisenosPlantillasInventario"
    where nombre = 'Producto personalizado' and estado = 'ACTIVE'),
    'The most recent customized item was not preserved';
  assert (select count(*) = 2 from public."DisenosPlantillasInventario" where nombre = 'Producto personalizado'),
    'Historical duplicate rows were physically deleted';
  assert not exists (
    select category.id from public."CategoriasDisenos" category
    where category.estado = 'ACTIVE' and (
      not exists (select 1 from public."DisenosPlantillasInventario" item where item."disenoCategoriaId" = category.id and item.tipo = 'PRODUCTO' and item.estado = 'ACTIVE')
      or not exists (select 1 from public."DisenosPlantillasInventario" item where item."disenoCategoriaId" = category.id and item.tipo = 'SERVICIO' and item.estado = 'ACTIVE')
    )
  ), 'Active categories without templates did not get products and services';
  assert not exists (select 1 from public."DisenosPlantillasInventario"
    where "disenoCategoriaId" = '10000000-0000-0000-0000-000000000003'),
    'Inactive category was seeded';
  assert (select jsonb_agg(to_jsonb(item) order by id) from public."DisenosPlantillasInventario" item)
    = (select jsonb_agg(to_jsonb(item) order by id) from catalog_snapshot item),
    'Reapplying the migration changed or duplicated catalog data';

  input := jsonb_build_object(
    'nombre', 'Borrador', 'descripcion', '', 'categoriaId', '10000000-0000-0000-0000-000000000001',
    'modalidad', 'BOTH', 'tieneInventario', true, 'unicoProductoServicio', false,
    'tipoInventario', 'BOTH', 'tipoElementoUnico', null,
    'documento', '{"version":1,"width":100,"height":100,"layers":[]}'::jsonb,
    'datosPrueba', '{"brand":{"color0":"#ff0000"}}'::jsonb
  );
  select * into saved from public."guardarBorradorPlantillaDiseno"(null, input);
  perform public."guardarBorradorPlantillaDiseno"(saved.id, input, '[]'::jsonb);
  delete from public."DisenosPlantillas" where id = saved.id;
  delete from public."DisenosPlantillas" where id = '20000000-0000-0000-0000-000000000001';
  assert (select jsonb_agg(to_jsonb(item) order by id) from public."DisenosPlantillasInventario" item)
    = (select jsonb_agg(to_jsonb(item) order by id) from catalog_snapshot item),
    'Autosave, a legacy client or deleting a template modified the category catalog';
  assert has_table_privilege('anon', 'public."DisenosPlantillasInventario"', 'SELECT'),
    'The editor cannot read the shared catalog';
  assert not has_table_privilege('anon', 'public."DisenosPlantillasInventario"', 'INSERT')
    and not has_table_privilege('anon', 'public."DisenosPlantillasInventario"', 'UPDATE'),
    'Preview edits can still modify the shared catalog';
end;
$$;
rollback;
