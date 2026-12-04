create or replace function public.generarUuid7()
returns uuid
language plpgsql
volatile
as $$
declare
  milisegundos bigint;
  timestampHex text;
begin
  milisegundos := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  timestampHex := lpad(to_hex(milisegundos), 12, '0');
  return (
    substr(timestampHex, 1, 8) || '-' ||
    substr(timestampHex, 9, 4) || '-' ||
    '7' || substr(md5(random()::text), 1, 3) || '-' ||
    'b' || substr(md5(random()::text), 1, 3) || '-' ||
    substr(md5(random()::text), 1, 12)
  )::uuid;
end;
$$;

create table public."Usuarios" (
  "id" uuid primary key default public.generarUuid7(),
  "authUserId" uuid not null unique references auth.users(id) on delete cascade,
  "correo" text unique,
  "telefono" text unique,
  "estado" text not null default 'ACTIVE' check ("estado" = 'ACTIVE'),
  "fechaRegistro" timestamptz not null default now(),
  "nombre" text not null
);

create table public."MiembrosNegocios" (
  "id" uuid primary key default public.generarUuid7(),
  "correo" text unique,
  "telefono" text unique,
  "estado" text not null default 'ACTIVE' check ("estado" = 'ACTIVE'),
  "fechaRegistro" timestamptz not null default now(),
  "nombre" text not null,
  "usuarioId" uuid not null references public."Usuarios"("id") on delete cascade
);

create table public."Negocios" (
  "id" uuid primary key default public.generarUuid7(),
  "nombre" text not null,
  "actividadComercial" text not null,
  "eslogan" text,
  "descripcion" text,
  "modoComercial" text not null default 'PHYSICAL'
    check ("modoComercial" in ('PHYSICAL', 'VIRTUAL', 'PHYSICAL_AND_VIRTUAL')),
  "whatsapp" text,
  "instagram" text,
  "facebook" text,
  "tiktok" text,
  "telefono" text,
  "correo" text,
  "sitioWeb" text,
  "direccionComercial" text,
  "fechaRegistro" timestamptz not null default now()
);

create table public."RelacionNegociosMiembros" (
  "id" uuid primary key default public.generarUuid7(),
  "miembroNegocioId" uuid not null references public."MiembrosNegocios"("id") on delete cascade,
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  unique ("miembroNegocioId", "negocioId")
);

create table public."HorariosNegocios" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  "diaSemana" smallint not null check ("diaSemana" between 1 and 7),
  "abierto" boolean not null default false,
  "horaApertura" time,
  "horaCierre" time,
  unique ("negocioId", "diaSemana"),
  check (
    ("abierto" = false and "horaApertura" is null and "horaCierre" is null)
    or
    ("abierto" = true and "horaApertura" is not null and "horaCierre" is not null)
  )
);

create table public."IdentidadesVisualesNegocios" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null unique references public."Negocios"("id") on delete cascade,
  "colorPrincipal" text,
  "colorSecundario" text,
  "colorAdicional" text
);

create table public."RecursosVisualesNegocios" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  "tipo" text not null check ("tipo" in ('LOGO', 'FOTOGRAFIA')),
  "nombre" text,
  "url" text not null,
  "esPrincipal" boolean not null default false,
  "orden" smallint not null default 0
);

create table public."ProductosServicios" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  "tipo" text not null check ("tipo" in ('PRODUCTO', 'SERVICIO')),
  "categoria" text not null,
  "nombre" text not null,
  "precio" numeric(12, 2) not null check ("precio" >= 0),
  "moneda" text not null default 'USD',
  "fechaRegistro" timestamptz not null default now()
);

create table public."CaracteristicasProductosServicios" (
  "id" uuid primary key default public.generarUuid7(),
  "productoServicioId" uuid not null references public."ProductosServicios"("id") on delete cascade,
  "texto" text not null,
  "orden" smallint not null default 0
);

create table public."ImagenesProductosServicios" (
  "id" uuid primary key default public.generarUuid7(),
  "productoServicioId" uuid not null references public."ProductosServicios"("id") on delete cascade,
  "url" text not null,
  "orden" smallint not null default 0
);

create or replace function public.usuarioActualId()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select "id" from public."Usuarios"
  where "authUserId" = (select auth.uid())
  limit 1;
$$;

create or replace function public.puedeAccederNegocio(idNegocio uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public."RelacionNegociosMiembros" relacion
    join public."MiembrosNegocios" miembro
      on miembro."id" = relacion."miembroNegocioId"
    where relacion."negocioId" = idNegocio
      and miembro."usuarioId" = public.usuarioActualId()
  );
$$;

alter table public."Usuarios" enable row level security;
alter table public."MiembrosNegocios" enable row level security;
alter table public."Negocios" enable row level security;
alter table public."RelacionNegociosMiembros" enable row level security;
alter table public."HorariosNegocios" enable row level security;
alter table public."IdentidadesVisualesNegocios" enable row level security;
alter table public."RecursosVisualesNegocios" enable row level security;
alter table public."ProductosServicios" enable row level security;
alter table public."CaracteristicasProductosServicios" enable row level security;
alter table public."ImagenesProductosServicios" enable row level security;

create policy "Usuarios ven su perfil"
  on public."Usuarios" for select to authenticated
  using ("authUserId" = (select auth.uid()));

create policy "Usuarios actualizan su perfil"
  on public."Usuarios" for update to authenticated
  using ("authUserId" = (select auth.uid()))
  with check ("authUserId" = (select auth.uid()));

create policy "Miembros del usuario son accesibles"
  on public."MiembrosNegocios" for all to authenticated
  using ("usuarioId" = public.usuarioActualId())
  with check ("usuarioId" = public.usuarioActualId());

create policy "Negocios relacionados son accesibles"
  on public."Negocios" for all to authenticated
  using (public.puedeAccederNegocio("id"))
  with check (public.puedeAccederNegocio("id"));

create policy "Usuarios autenticados crean negocios"
  on public."Negocios" for insert to authenticated
  with check (public.usuarioActualId() is not null);

create policy "Relaciones del usuario son accesibles"
  on public."RelacionNegociosMiembros" for all to authenticated
  using (
    exists (
      select 1 from public."MiembrosNegocios" miembro
      where miembro."id" = "miembroNegocioId"
        and miembro."usuarioId" = public.usuarioActualId()
    )
  )
  with check (
    exists (
      select 1 from public."MiembrosNegocios" miembro
      where miembro."id" = "miembroNegocioId"
        and miembro."usuarioId" = public.usuarioActualId()
    )
  );

create policy "Horarios del negocio son accesibles"
  on public."HorariosNegocios" for all to authenticated
  using (public.puedeAccederNegocio("negocioId"))
  with check (public.puedeAccederNegocio("negocioId"));

create policy "Identidad visual accesible"
  on public."IdentidadesVisualesNegocios" for all to authenticated
  using (public.puedeAccederNegocio("negocioId"))
  with check (public.puedeAccederNegocio("negocioId"));

create policy "Recursos visuales accesibles"
  on public."RecursosVisualesNegocios" for all to authenticated
  using (public.puedeAccederNegocio("negocioId"))
  with check (public.puedeAccederNegocio("negocioId"));

create policy "Productos y servicios accesibles"
  on public."ProductosServicios" for all to authenticated
  using (public.puedeAccederNegocio("negocioId"))
  with check (public.puedeAccederNegocio("negocioId"));

create policy "Caracteristicas accesibles"
  on public."CaracteristicasProductosServicios" for all to authenticated
  using (
    exists (
      select 1 from public."ProductosServicios" producto
      where producto."id" = "productoServicioId"
        and public.puedeAccederNegocio(producto."negocioId")
    )
  )
  with check (
    exists (
      select 1 from public."ProductosServicios" producto
      where producto."id" = "productoServicioId"
        and public.puedeAccederNegocio(producto."negocioId")
    )
  );

create policy "Imagenes accesibles"
  on public."ImagenesProductosServicios" for all to authenticated
  using (
    exists (
      select 1 from public."ProductosServicios" producto
      where producto."id" = "productoServicioId"
        and public.puedeAccederNegocio(producto."negocioId")
    )
  )
  with check (
    exists (
      select 1 from public."ProductosServicios" producto
      where producto."id" = "productoServicioId"
        and public.puedeAccederNegocio(producto."negocioId")
    )
  );
