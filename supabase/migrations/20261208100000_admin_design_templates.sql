-- MVP interno: SIN RLS por decisión explícita. No desplegar públicamente
-- sin sustituir estos permisos por autorización administrativa.
create table public."DisenosPlantillas" (
  "id" uuid primary key default public.generarUuid7(),
  "nombre" text not null check (length(trim("nombre")) between 1 and 180),
  "descripcion" text not null default '',
  "categoriaId" uuid not null references public."CategoriasDisenos"("id") on delete restrict,
  "tieneInventario" boolean not null default false,
  "unicoProductoServicio" boolean not null default false,
  "documento" jsonb not null,
  "datosPrueba" jsonb not null default '{}'::jsonb,
  "revision" integer not null default 1 check ("revision" > 0),
  "fechaCreacion" timestamptz not null default now(),
  "fechaActualizacion" timestamptz not null default now(),
  check (not "unicoProductoServicio" or "tieneInventario"),
  check (jsonb_typeof("documento") = 'object'),
  check ("documento" ?& array['version', 'width', 'height', 'layers']),
  check ("documento" ->> 'version' = '1'),
  check (jsonb_typeof("documento" -> 'layers') = 'array'),
  check (("documento" ->> 'width')::numeric between 1 and 8192),
  check (("documento" ->> 'height')::numeric between 1 and 8192),
  check (jsonb_typeof("datosPrueba") = 'object')
);

alter table public."DisenosPlantillas" disable row level security;
-- No se ofrece borrado/truncado anónimo en este MVP.
revoke all on public."DisenosPlantillas" from anon, authenticated;
grant select, insert, update on public."DisenosPlantillas" to anon, authenticated;

create index "DisenosPlantillas_categoria_fecha_idx"
  on public."DisenosPlantillas" ("categoriaId", "fechaActualizacion" desc);

create function public.actualizarRevisionPlantilla()
returns trigger language plpgsql set search_path = public as $$
begin
  new."revision" := old."revision" + 1;
  new."fechaCreacion" := old."fechaCreacion";
  new."fechaActualizacion" := now();
  return new;
end;
$$;

create trigger "DisenosPlantillas_actualizar_revision"
  before update on public."DisenosPlantillas"
  for each row execute function public.actualizarRevisionPlantilla();

-- El catálogo existente mantiene RLS y no admite modificaciones anónimas.
grant select on public."CategoriasDisenos" to anon;
create policy "Editor anonimo consulta categorias activas"
  on public."CategoriasDisenos" for select to anon
  using ("estado" = 'ACTIVE');
