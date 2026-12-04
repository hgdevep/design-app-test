create table public."CategoriasDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "slug" text not null unique,
  "nombre" text not null,
  "descripcion" text,
  "orden" smallint not null default 0,
  "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'INACTIVE')),
  "fechaCreacion" timestamptz not null default now()
);

insert into public."CategoriasDisenos" ("slug", "nombre", "descripcion", "orden")
values
  ('menus', 'Menús', 'Menús para mostrar la oferta del negocio.', 10),
  ('catalogos', 'Catálogos', 'Colecciones de productos o servicios.', 20),
  ('presentaciones', 'Presentaciones', 'Presentaciones comerciales del negocio.', 30),
  ('flyers', 'Flyers y volantes', 'Piezas promocionales para compartir o imprimir.', 40),
  ('tarjetas', 'Tarjetas de presentación', 'Datos de contacto y presentación del negocio.', 50),
  ('listas-de-precios', 'Listas de precios', 'Precios y opciones del negocio.', 60),
  ('banners', 'Banners', 'Piezas para espacios físicos o digitales.', 70),
  ('redes-sociales', 'Redes sociales', 'Publicaciones e historias para redes sociales.', 80),
  ('habladores', 'Habladores de mesa', 'Piezas físicas para comunicar una oferta en el punto de venta.', 90),
  ('etiquetas', 'Etiquetas y stickers', 'Piezas para empaques, productos o promociones.', 100),
  ('folletos', 'Folletos', 'Material informativo plegable o de varias páginas.', 110)
on conflict ("slug") do nothing;

create table public."Disenos" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  "categoriaId" uuid not null references public."CategoriasDisenos"("id"),
  "nombre" text not null,
  "descripcion" text,
  "modalidad" text not null default 'DIGITAL'
    check ("modalidad" in ('PHYSICAL', 'DIGITAL', 'BOTH')),
  "estado" text not null default 'DRAFT'
    check ("estado" in ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED')),
  "contenidoHtml" text,
  "miniaturaUrl" text,
  "fechaPublicacion" timestamptz,
  "fechaCreacion" timestamptz not null default now(),
  "fechaActualizacion" timestamptz not null default now()
);

create index "Disenos_negocio_estado_idx"
  on public."Disenos" ("negocioId", "estado", "fechaActualizacion" desc);

create index "Disenos_categoria_idx"
  on public."Disenos" ("categoriaId");

create table public."EstadisticasDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "disenoId" uuid not null unique references public."Disenos"("id") on delete cascade,
  "visualizacionesTotal" bigint not null default 0 check ("visualizacionesTotal" >= 0),
  "visitantesUnicos" bigint not null default 0 check ("visitantesUnicos" >= 0),
  "clicsTotal" bigint not null default 0 check ("clicsTotal" >= 0),
  "compartidosTotal" bigint not null default 0 check ("compartidosTotal" >= 0),
  "descargasTotal" bigint not null default 0 check ("descargasTotal" >= 0),
  "ultimaVisualizacion" timestamptz,
  "fechaActualizacion" timestamptz not null default now()
);

create or replace function public.crearEstadisticasDiseno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public."EstadisticasDisenos" ("disenoId")
  values (new."id")
  on conflict ("disenoId") do nothing;
  return new;
end;
$$;

create trigger "Disenos_crear_estadisticas"
  after insert on public."Disenos"
  for each row execute function public.crearEstadisticasDiseno();

create table public."EventosDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "disenoId" uuid not null references public."Disenos"("id") on delete cascade,
  "tipo" text not null
    check ("tipo" in ('VIEW', 'CTA_CLICK', 'SHARE', 'DOWNLOAD')),
  "visitanteHash" text,
  "metadata" jsonb not null default '{}'::jsonb,
  "fechaCreacion" timestamptz not null default now()
);

create index "EventosDisenos_diseno_fecha_idx"
  on public."EventosDisenos" ("disenoId", "fechaCreacion" desc);

create table public."KitsDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  "nombre" text not null,
  "descripcion" text,
  "estado" text not null default 'DRAFT'
    check ("estado" in ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED')),
  "fechaCreacion" timestamptz not null default now(),
  "fechaActualizacion" timestamptz not null default now()
);

create index "KitsDisenos_negocio_estado_idx"
  on public."KitsDisenos" ("negocioId", "estado", "fechaActualizacion" desc);

create table public."ElementosKitsDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "kitId" uuid not null references public."KitsDisenos"("id") on delete cascade,
  "disenoId" uuid not null references public."Disenos"("id") on delete restrict,
  "orden" smallint not null default 0,
  "cantidad" smallint not null default 1 check ("cantidad" > 0),
  "obligatorio" boolean not null default true,
  "fechaCreacion" timestamptz not null default now(),
  unique ("kitId", "disenoId")
);

create index "ElementosKitsDisenos_kit_orden_idx"
  on public."ElementosKitsDisenos" ("kitId", "orden");

alter table public."CategoriasDisenos" enable row level security;
alter table public."Disenos" enable row level security;
alter table public."EstadisticasDisenos" enable row level security;
alter table public."EventosDisenos" enable row level security;
alter table public."KitsDisenos" enable row level security;
alter table public."ElementosKitsDisenos" enable row level security;

create policy "Categorias de diseños activas son visibles"
  on public."CategoriasDisenos"
  for select
  to authenticated
  using ("estado" = 'ACTIVE');

create policy "Diseños del negocio son accesibles"
  on public."Disenos"
  for all
  to authenticated
  using (public.puedeAccederNegocio("negocioId"))
  with check (public.puedeAccederNegocio("negocioId"));

create policy "Estadísticas de diseños accesibles"
  on public."EstadisticasDisenos"
  for select
  to authenticated
  using (
    exists (
      select 1
      from public."Disenos" diseno
      where diseno."id" = "disenoId"
        and public.puedeAccederNegocio(diseno."negocioId")
    )
  );

create policy "Eventos de diseños accesibles"
  on public."EventosDisenos"
  for select
  to authenticated
  using (
    exists (
      select 1
      from public."Disenos" diseno
      where diseno."id" = "disenoId"
        and public.puedeAccederNegocio(diseno."negocioId")
    )
  );

create policy "Kits del negocio son accesibles"
  on public."KitsDisenos"
  for all
  to authenticated
  using (public.puedeAccederNegocio("negocioId"))
  with check (public.puedeAccederNegocio("negocioId"));

create policy "Elementos de kits accesibles"
  on public."ElementosKitsDisenos"
  for all
  to authenticated
  using (
    exists (
      select 1
      from public."KitsDisenos" kit
      where kit."id" = "kitId"
        and public.puedeAccederNegocio(kit."negocioId")
    )
  )
  with check (
    exists (
      select 1
      from public."KitsDisenos" kit
      where kit."id" = "kitId"
        and public.puedeAccederNegocio(kit."negocioId")
    )
    and exists (
      select 1
      from public."Disenos" diseno
      where diseno."id" = "disenoId"
        and public.puedeAccederNegocio(diseno."negocioId")
    )
  );
