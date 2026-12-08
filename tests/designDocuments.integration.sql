-- Run only in a disposable PostgreSQL database.
begin;
create role anon;
create role authenticated;
create function public.generarUuid7() returns uuid language sql as 'select gen_random_uuid()';
create table public."Negocios" (id uuid primary key);
create table public."CategoriasDisenos" (id uuid primary key);
create table public."DisenosPlantillas" (
  id uuid primary key, "categoriaId" uuid references public."CategoriasDisenos",
  nombre text, descripcion text, modalidad text, estado text, publicada boolean,
  "tieneInventario" boolean, "unicoProductoServicio" boolean, "tipoInventario" text,
  "tipoElementoUnico" text, documento jsonb, "documentoVistaPrevia" jsonb
);
create table public."Disenos" (
  id uuid primary key default gen_random_uuid(), "negocioId" uuid references public."Negocios",
  "categoriaId" uuid references public."CategoriasDisenos", nombre text, descripcion text,
  modalidad text, estado text, "tieneInventario" boolean, "unicoProductoServicio" boolean,
  "tipoInventario" text, "tipoElementoUnico" text, "contenidoHtml" text, "contenidoCss" text,
  "fechaPublicacion" timestamptz
);
create table public."VersionesDisenos" (
  "disenoId" uuid references public."Disenos", numero integer, "contenidoHtml" text,
  "contenidoCss" text, manifiesto jsonb, estado text, unique ("disenoId", numero)
);
create table public."ProductosServicios" (
  id uuid primary key, "negocioId" uuid, tipo text, estado text,
  "fechaCreacion" timestamptz default now()
);
create table public."DisenosInventario" (
  "disenoId" uuid references public."Disenos", "productoServicioId" uuid references public."ProductosServicios",
  orden smallint, estado text
);
insert into public."Negocios" values
 ('10000000-0000-0000-0000-000000000001'), ('10000000-0000-0000-0000-000000000002');
insert into public."CategoriasDisenos" values ('20000000-0000-0000-0000-000000000001');
insert into public."Disenos" (id, "negocioId", "contenidoHtml", "contenidoCss")
values ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '<p>Original</p>', 'p{color:red}');
insert into public."DisenosPlantillas" values (
  '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
  'Plantilla', 'Descripción', 'BOTH', 'ACTIVE', true, true, false, 'PRODUCTS', null,
  '{"version":1,"width":1080,"height":1528,"layers":[]}',
  '{"version":1,"document":{"version":1,"width":1080,"height":1528,"layers":[]},"sampleData":{}}'
);
insert into public."ProductosServicios" (id, "negocioId", tipo, estado) values
 ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'PRODUCT', 'ACTIVE'),
 ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'SERVICE', 'ACTIVE'),
 ('50000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'PRODUCT', 'ACTIVE');

\ir ../supabase/migrations/20261208190000_design_json_documents.sql
create trigger "Disenos_crear_version_inicial" after insert on public."Disenos"
for each row execute function public.crearVersionInicialDiseno();

alter table public."Disenos" enable row level security;
create policy business_access on public."Disenos" to authenticated
using ("negocioId" = current_setting('test.business_id')::uuid)
with check ("negocioId" = current_setting('test.business_id')::uuid);
grant usage on schema public to authenticated;
grant select, insert on public."Disenos", public."DisenosInventario" to authenticated;
grant select on public."ProductosServicios" to authenticated;
grant select, update on public."DisenosPlantillas" to authenticated;

do $$
begin
  assert exists (select 1 from public."VersionesDisenos"
    where "contenidoHtml" = '<p>Original</p>' and "contenidoCss" = 'p{color:red}'),
    'Legacy HTML/CSS was not backed up';
  assert not exists (select 1 from information_schema.columns
    where table_name = 'Disenos' and column_name in ('contenidoHtml', 'contenidoCss')),
    'Obsolete columns still exist';
  assert not has_function_privilege('anon', 'public."crearDisenoDesdePlantilla"(uuid,uuid)', 'EXECUTE'),
    'Anonymous users must not create business designs';
end;
$$;

set local test.business_id = '10000000-0000-0000-0000-000000000001';
set local role authenticated;
select id from public."crearDisenoDesdePlantilla"(
 '10000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001');
do $$
begin
  begin
    perform public."crearDisenoDesdePlantilla"(
      '10000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001');
    raise exception 'Cross-business insertion bypassed RLS';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

do $$
declare
  saved public."Disenos"%rowtype;
  template public."DisenosPlantillas"%rowtype;
begin
  select * into saved from public."Disenos" where "disenoPlantillaId" is not null;
  select * into template from public."DisenosPlantillas" where id = saved."disenoPlantillaId";
  assert saved.documento = template.documento and saved."documentoVistaPrevia" = template."documentoVistaPrevia",
    'The source documents were not copied exactly';
  assert saved.modalidad = 'BOTH' and saved."tipoInventario" = 'PRODUCTS', 'Configuration was not copied';
  assert (select count(*) = 1 from public."DisenosInventario"), 'Only matching real business products should be selected';
  assert (select manifiesto->'documento' = saved.documento from public."VersionesDisenos"
    where "disenoId" = saved.id), 'Initial JSON version is missing';
  update public."DisenosPlantillas" set documento = '{"changed":true}';
  assert (select documento = saved.documento from public."Disenos" where id = saved.id),
    'Changing the template changed the business copy';
  begin
    delete from public."DisenosPlantillas" where id = saved."disenoPlantillaId";
    raise exception 'Template relation was not enforced';
  exception when foreign_key_violation then null;
  end;
end;
$$;
rollback;
