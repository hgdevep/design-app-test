-- Run only against an isolated disposable PostgreSQL database:
-- psql -v ON_ERROR_STOP=1 -f tests/templatePublication.integration.sql
begin;
create role anon;
create role authenticated;
create function public.generarUuid7() returns uuid language sql as 'select gen_random_uuid()';
create table public."CategoriasDisenos" (id uuid primary key, estado text);
create table public."Disenos" (
  id uuid primary key default gen_random_uuid(),
  modalidad text not null default 'DIGITAL'
);
\ir ../supabase/migrations/20261208100000_admin_design_templates.sql
\ir ../supabase/migrations/20261208120000_soft_delete_design_templates.sql
\ir ../supabase/migrations/20261208130000_design_template_inventory.sql
\ir ../supabase/migrations/20261208170000_template_configuration_and_publication.sql
-- The new migration can be reapplied without losing drafts or snapshots.
\ir ../supabase/migrations/20261208170000_template_configuration_and_publication.sql

do $$
declare
  category_id uuid := gen_random_uuid();
  saved public."DisenosPlantillas"%rowtype;
  updated public."DisenosPlantillas"%rowtype;
  user_design public."Disenos"%rowtype;
  input jsonb;
  inventory jsonb := '[{"tipo":"PRODUCTO","categoria":"Hamburguesas","nombre":"Clásica","precio":8.50,"moneda":"USD","caracteristicas":["Carne"],"imagenes":[],"orden":0}]';
  snapshot jsonb := '{"version":1,"document":{"layers":[]},"sampleData":{},"configuration":{"name":"Publicado"}}';
  failed boolean := false;
begin
  insert into public."CategoriasDisenos" values (category_id, 'ACTIVE');
  input := jsonb_build_object(
    'nombre', 'Borrador', 'descripcion', '', 'categoriaId', category_id,
    'modalidad', 'BOTH', 'tieneInventario', true, 'unicoProductoServicio', false,
    'tipoInventario', 'PRODUCTS', 'tipoElementoUnico', null,
    'documento', '{"version":1,"width":100,"height":100,"layers":[]}'::jsonb,
    'datosPrueba', '{}'::jsonb
  );
  select * into saved from public."guardarBorradorPlantillaDiseno"(null, input, inventory);
  assert saved.publicada = false, 'A new autosaved draft must not be published';
  assert saved."tipoInventario" = 'PRODUCTS', 'Inventory configuration was not saved';
  assert (select count(*) = 1 from public."DisenosPlantillasInventario"), 'Inventory was not saved atomically';
  select * into updated from public."guardarBorradorPlantillaDiseno"(saved.id, input, inventory);
  assert updated.revision > saved.revision, 'Revision must advance';
  assert (select count(*) = 1 from public."DisenosPlantillasInventario"), 'Unchanged inventory was unnecessarily reinserted';
  update public."DisenosPlantillas" set publicada = true, "documentoVistaPrevia" = snapshot where id = saved.id;
  select * into updated from public."guardarBorradorPlantillaDiseno"(saved.id, input || '{"nombre":"Nuevo borrador"}', inventory);
  assert updated.publicada, 'Autosave must preserve publication state';
  assert updated."documentoVistaPrevia" = snapshot, 'Autosave changed the public snapshot';
  begin
    perform public."guardarBorradorPlantillaDiseno"(null, input,
      jsonb_set(inventory, '{0,precio}', '-10'));
  exception when check_violation then failed := true;
  end;
  assert failed, 'Invalid inventory was accepted';
  assert (select count(*) = 1 from public."DisenosPlantillas"), 'Failed inventory left an orphan draft';
  insert into public."Disenos" ("tieneInventario", "unicoProductoServicio", "tipoInventario")
    values (true, true, 'SERVICES') returning * into user_design;
  assert user_design."tipoElementoUnico" = 'SERVICE', 'Legacy user design was not normalized';
  update public."Disenos" set "tieneInventario" = false where id = user_design.id returning * into user_design;
  assert user_design."tipoInventario" is null and user_design."tipoElementoUnico" is null and not user_design."unicoProductoServicio",
    'Disabling inventory did not clear its configuration';
end;
$$;

set local role anon;
select id from public."guardarBorradorPlantillaDiseno"(null, jsonb_build_object(
  'nombre', 'Borrador anónimo', 'descripcion', '',
  'categoriaId', (select id from public."CategoriasDisenos" limit 1),
  'modalidad', 'DIGITAL', 'tieneInventario', false, 'unicoProductoServicio', false,
  'tipoInventario', null, 'tipoElementoUnico', null,
  'documento', '{"version":1,"width":100,"height":100,"layers":[]}'::jsonb,
  'datosPrueba', '{}'::jsonb
), '[]'::jsonb);
reset role;
rollback;
