create table public."VersionesDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "disenoId" uuid not null references public."Disenos"("id") on delete cascade,
  "numero" integer not null check ("numero" > 0),
  "contenidoHtml" text,
  "contenidoCss" text,
  "manifiesto" jsonb not null default '{}'::jsonb,
  "estado" text not null default 'DRAFT'
    check ("estado" in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  "fechaCreacion" timestamptz not null default now(),
  unique ("disenoId", "numero")
);

create index "VersionesDisenos_diseno_numero_idx"
  on public."VersionesDisenos" ("disenoId", "numero" desc);

insert into public."VersionesDisenos"
  ("disenoId", "numero", "contenidoHtml", "contenidoCss", "estado")
select "id", 1, "contenidoHtml", "contenidoCss", 'PUBLISHED'
from public."Disenos" diseno
where not exists (
  select 1 from public."VersionesDisenos" version
  where version."disenoId" = diseno."id"
);

create or replace function public.crearVersionInicialDiseno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public."VersionesDisenos"
    ("disenoId", "numero", "contenidoHtml", "contenidoCss", "estado")
  values (new."id", 1, new."contenidoHtml", new."contenidoCss", 'DRAFT')
  on conflict ("disenoId", "numero") do nothing;
  return new;
end;
$$;

create trigger "Disenos_crear_version_inicial"
  after insert on public."Disenos"
  for each row execute function public.crearVersionInicialDiseno();

create table public."PerfilesExportacion" (
  "id" uuid primary key default public.generarUuid7(),
  "clave" text not null unique,
  "nombre" text not null,
  "destino" text not null
    check ("destino" in ('PRINT_PDF', 'IMAGE', 'SOCIAL')),
  "composicion" text not null
    check ("composicion" in ('SINGLE_PAGE', 'REPEATED_GRID', 'COLLECTION_GRID', 'PAGINATED')),
  "esquemaConfiguracion" jsonb not null default '{}'::jsonb,
  "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'INACTIVE')),
  "fechaCreacion" timestamptz not null default now()
);

insert into public."PerfilesExportacion"
  ("clave", "nombre", "destino", "composicion", "esquemaConfiguracion")
values
  ('MENU_PRINT_SINGLE', 'Menú PDF para imprenta', 'PRINT_PDF', 'SINGLE_PAGE', '{"bleedMm":3,"safeZoneMm":3}'::jsonb),
  ('MENU_PRINT_PAGINATED', 'Menú PDF paginado', 'PRINT_PDF', 'PAGINATED', '{"bleedMm":3,"safeZoneMm":3}'::jsonb),
  ('MENU_IMAGE', 'Menú como imagen', 'IMAGE', 'SINGLE_PAGE', '{"colorSpace":"sRGB"}'::jsonb),
  ('MENU_SOCIAL', 'Menú para redes sociales', 'SOCIAL', 'SINGLE_PAGE', '{"aspectRatio":"9:16"}'::jsonb),
  ('LABEL_REPEATED', 'Stickers idénticos', 'PRINT_PDF', 'REPEATED_GRID', '{"bleedMm":2,"safeZoneMm":2}'::jsonb),
  ('LABEL_COLLECTION', 'Colección de etiquetas', 'PRINT_PDF', 'COLLECTION_GRID', '{"bleedMm":2,"safeZoneMm":2}'::jsonb),
  ('LABEL_IMAGE', 'Etiqueta como imagen', 'IMAGE', 'SINGLE_PAGE', '{"colorSpace":"sRGB"}'::jsonb),
  ('DESIGN_PRINT_SINGLE', 'Diseño PDF de una página', 'PRINT_PDF', 'SINGLE_PAGE', '{"bleedMm":3,"safeZoneMm":3}'::jsonb),
  ('DESIGN_IMAGE', 'Diseño como imagen', 'IMAGE', 'SINGLE_PAGE', '{"colorSpace":"sRGB"}'::jsonb),
  ('DESIGN_SOCIAL', 'Diseño para redes sociales', 'SOCIAL', 'SINGLE_PAGE', '{"aspectRatio":"9:16"}'::jsonb)
on conflict ("clave") do nothing;

create table public."FormatosPapel" (
  "id" uuid primary key default public.generarUuid7(),
  "clave" text not null unique,
  "nombre" text not null,
  "anchoMm" numeric(8, 2) not null check ("anchoMm" > 0),
  "altoMm" numeric(8, 2) not null check ("altoMm" > 0),
  "region" text,
  "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'INACTIVE')),
  "fechaCreacion" timestamptz not null default now()
);

insert into public."FormatosPapel"
  ("clave", "nombre", "anchoMm", "altoMm", "region")
values
  ('A3', 'A3', 297, 420, 'ISO'),
  ('A4', 'A4', 210, 297, 'ISO'),
  ('A5', 'A5', 148, 210, 'ISO'),
  ('LETTER', 'Carta', 215.9, 279.4, 'US'),
  ('DL', 'DL', 99, 210, 'ISO')
on conflict ("clave") do nothing;

create table public."PlantillasHojasEtiquetas" (
  "id" uuid primary key default public.generarUuid7(),
  "formatoPapelId" uuid not null references public."FormatosPapel"("id"),
  "proveedor" text,
  "codigo" text,
  "nombre" text not null,
  "anchoEtiquetaMm" numeric(8, 2),
  "altoEtiquetaMm" numeric(8, 2),
  "columnas" smallint,
  "filas" smallint,
  "margenXmm" numeric(8, 2),
  "margenYmm" numeric(8, 2),
  "pitchXmm" numeric(8, 2),
  "pitchYmm" numeric(8, 2),
  "separacionXmm" numeric(8, 2),
  "separacionYmm" numeric(8, 2),
  "forma" text not null default 'RECTANGLE'
    check ("forma" in ('RECTANGLE', 'SQUARE', 'CIRCLE', 'ROUNDED')),
  "esAutomatica" boolean not null default false,
  "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'INACTIVE')),
  "fechaCreacion" timestamptz not null default now(),
  unique ("proveedor", "codigo")
);

insert into public."PlantillasHojasEtiquetas"
  ("formatoPapelId", "proveedor", "codigo", "nombre", "anchoEtiquetaMm", "altoEtiquetaMm", "columnas", "filas", "margenXmm", "margenYmm", "pitchXmm", "pitchYmm", "separacionXmm", "separacionYmm", "esAutomatica")
select "id", null, 'AUTO_A4', 'A4 genérica', null, null, null, null, 5, 5, null, null, 3, 3, true
from public."FormatosPapel" where "clave" = 'A4'
on conflict ("proveedor", "codigo") do nothing;

insert into public."PlantillasHojasEtiquetas"
  ("formatoPapelId", "proveedor", "codigo", "nombre", "anchoEtiquetaMm", "altoEtiquetaMm", "columnas", "filas", "margenXmm", "margenYmm", "pitchXmm", "pitchYmm", "separacionXmm", "separacionYmm", "esAutomatica")
select "id", null, 'AUTO_LETTER', 'Carta genérica', null, null, null, null, 5, 5, null, null, 3, 3, true
from public."FormatosPapel" where "clave" = 'LETTER'
on conflict ("proveedor", "codigo") do nothing;

insert into public."PlantillasHojasEtiquetas"
  ("formatoPapelId", "proveedor", "codigo", "nombre", "anchoEtiquetaMm", "altoEtiquetaMm", "columnas", "filas", "margenXmm", "margenYmm", "pitchXmm", "pitchYmm", "separacionXmm", "separacionYmm")
select "id", 'Avery', 'L7160', 'Avery L7160', 63.5, 38.1, 3, 7, 7.2, 15.2, 66.04, 38.1, 2.54, 0
from public."FormatosPapel" where "clave" = 'A4'
on conflict ("proveedor", "codigo") do nothing;

insert into public."PlantillasHojasEtiquetas"
  ("formatoPapelId", "proveedor", "codigo", "nombre", "anchoEtiquetaMm", "altoEtiquetaMm", "columnas", "filas", "margenXmm", "margenYmm", "pitchXmm", "pitchYmm", "separacionXmm", "separacionYmm")
select "id", 'Avery', 'L7163', 'Avery L7163', 99.1, 38.1, 2, 7, 4.7, 15.15, 101.6, 38.1, 2.5, 0
from public."FormatosPapel" where "clave" = 'A4'
on conflict ("proveedor", "codigo") do nothing;

create table public."CapacidadesExportacionDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "disenoId" uuid not null references public."Disenos"("id") on delete cascade,
  "perfilExportacionId" uuid not null references public."PerfilesExportacion"("id") on delete restrict,
  "habilitado" boolean not null default true,
  "configuracionPorDefecto" jsonb not null default '{}'::jsonb,
  "restricciones" jsonb not null default '{}'::jsonb,
  "fechaCreacion" timestamptz not null default now(),
  unique ("disenoId", "perfilExportacionId")
);

insert into public."CapacidadesExportacionDisenos"
  ("disenoId", "perfilExportacionId")
select diseno."id", perfil."id"
from public."Disenos" diseno
join public."CategoriasDisenos" categoria
  on categoria."id" = diseno."categoriaId"
join public."PerfilesExportacion" perfil
  on (
    categoria."slug" = 'menus'
    and perfil."clave" in ('MENU_PRINT_SINGLE', 'MENU_PRINT_PAGINATED', 'MENU_IMAGE', 'MENU_SOCIAL')
  )
  or (
    categoria."slug" = 'etiquetas'
    and perfil."clave" in ('LABEL_REPEATED', 'LABEL_COLLECTION', 'LABEL_IMAGE')
  )
  or (
    categoria."slug" not in ('menus', 'etiquetas')
    and perfil."clave" in ('DESIGN_PRINT_SINGLE', 'DESIGN_IMAGE', 'DESIGN_SOCIAL')
  )
on conflict ("disenoId", "perfilExportacionId") do nothing;

create table public."ConfiguracionesExportacionDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "disenoId" uuid not null references public."Disenos"("id") on delete cascade,
  "perfilExportacionId" uuid not null references public."PerfilesExportacion"("id") on delete restrict,
  "nombre" text not null,
  "configuracion" jsonb not null default '{}'::jsonb,
  "esPredeterminada" boolean not null default false,
  "fechaCreacion" timestamptz not null default now(),
  "fechaActualizacion" timestamptz not null default now(),
  unique ("disenoId", "nombre")
);

create index "ConfiguracionesExportacionDisenos_diseno_idx"
  on public."ConfiguracionesExportacionDisenos" ("disenoId", "fechaActualizacion" desc);

create table public."SolicitudesExportacionDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "disenoId" uuid not null references public."Disenos"("id") on delete cascade,
  "versionDisenoId" uuid references public."VersionesDisenos"("id") on delete restrict,
  "perfilExportacionId" uuid not null references public."PerfilesExportacion"("id") on delete restrict,
  "configuracion" jsonb not null default '{}'::jsonb,
  "estado" text not null default 'QUEUED'
    check ("estado" in ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'EXPIRED')),
  "mensajeError" text,
  "fechaCreacion" timestamptz not null default now(),
  "fechaInicio" timestamptz,
  "fechaFinalizacion" timestamptz
);

create index "SolicitudesExportacionDisenos_diseno_fecha_idx"
  on public."SolicitudesExportacionDisenos" ("disenoId", "fechaCreacion" desc);

create table public."ArchivosExportacionDisenos" (
  "id" uuid primary key default public.generarUuid7(),
  "solicitudId" uuid not null references public."SolicitudesExportacionDisenos"("id") on delete cascade,
  "rutaStorage" text not null,
  "nombreArchivo" text not null,
  "tipoMime" text not null,
  "bytes" bigint check ("bytes" is null or "bytes" >= 0),
  "paginas" integer check ("paginas" is null or "paginas" > 0),
  "metadatos" jsonb not null default '{}'::jsonb,
  "fechaExpiracion" timestamptz,
  "fechaCreacion" timestamptz not null default now()
);

alter table public."VersionesDisenos" enable row level security;
alter table public."PerfilesExportacion" enable row level security;
alter table public."FormatosPapel" enable row level security;
alter table public."PlantillasHojasEtiquetas" enable row level security;
alter table public."CapacidadesExportacionDisenos" enable row level security;
alter table public."ConfiguracionesExportacionDisenos" enable row level security;
alter table public."SolicitudesExportacionDisenos" enable row level security;
alter table public."ArchivosExportacionDisenos" enable row level security;

create policy "Perfiles de exportación activos son visibles"
  on public."PerfilesExportacion" for select to authenticated
  using ("estado" = 'ACTIVE');

create policy "Formatos de papel activos son visibles"
  on public."FormatosPapel" for select to authenticated
  using ("estado" = 'ACTIVE');

create policy "Plantillas de etiquetas activas son visibles"
  on public."PlantillasHojasEtiquetas" for select to authenticated
  using ("estado" = 'ACTIVE');

create policy "Versiones de diseños accesibles"
  on public."VersionesDisenos" for all to authenticated
  using (exists (
    select 1 from public."Disenos" diseno
    where diseno."id" = "disenoId"
      and public.puedeAccederNegocio(diseno."negocioId")
    ))
  with check (exists (
    select 1 from public."Disenos" diseno
    where diseno."id" = "disenoId"
      and public.puedeAccederNegocio(diseno."negocioId")
  ));

create policy "Capacidades de exportación accesibles"
  on public."CapacidadesExportacionDisenos" for all to authenticated
  using (exists (
    select 1 from public."Disenos" diseno
    where diseno."id" = "disenoId"
      and public.puedeAccederNegocio(diseno."negocioId")
  ))
  with check (exists (
    select 1 from public."Disenos" diseno
    where diseno."id" = "disenoId"
      and public.puedeAccederNegocio(diseno."negocioId")
  ));

create policy "Configuraciones de exportación accesibles"
  on public."ConfiguracionesExportacionDisenos" for all to authenticated
  using (exists (
    select 1 from public."Disenos" diseno
    where diseno."id" = "disenoId"
      and public.puedeAccederNegocio(diseno."negocioId")
  ))
  with check (exists (
    select 1 from public."Disenos" diseno
    where diseno."id" = "disenoId"
      and public.puedeAccederNegocio(diseno."negocioId")
  ));

create policy "Solicitudes de exportación visibles"
  on public."SolicitudesExportacionDisenos" for select to authenticated
  using (exists (
    select 1 from public."Disenos" diseno
    where diseno."id" = "disenoId"
      and public.puedeAccederNegocio(diseno."negocioId")
  ));

create policy "Usuarios crean solicitudes de exportación"
  on public."SolicitudesExportacionDisenos" for insert to authenticated
  with check (exists (
    select 1 from public."Disenos" diseno
    where diseno."id" = "disenoId"
      and public.puedeAccederNegocio(diseno."negocioId")
  ));

create policy "Archivos de exportación visibles"
  on public."ArchivosExportacionDisenos" for select to authenticated
  using (exists (
    select 1
    from public."SolicitudesExportacionDisenos" solicitud
    join public."Disenos" diseno on diseno."id" = solicitud."disenoId"
    where solicitud."id" = "solicitudId"
      and public.puedeAccederNegocio(diseno."negocioId")
  ));
