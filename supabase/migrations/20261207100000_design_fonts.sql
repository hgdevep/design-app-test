create table public."FuentesTipograficas" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  "proveedor" text not null
    check ("proveedor" in ('GOOGLE', 'STORAGE')),
  "claveProveedor" text not null,
  "nombre" text not null,
  "familiaCss" text not null,
  "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'ARCHIVED')),
  "fechaCreacion" timestamptz not null default now(),
  "fechaActualizacion" timestamptz not null default now(),
  unique ("negocioId", "proveedor", "claveProveedor"),
  unique ("negocioId", "familiaCss")
);

create index "FuentesTipograficas_negocio_estado_idx"
  on public."FuentesTipograficas" ("negocioId", "estado", "fechaActualizacion" desc);

create table public."VariantesFuentes" (
  "id" uuid primary key default public.generarUuid7(),
  "fuenteId" uuid not null references public."FuentesTipograficas"("id") on delete cascade,
  "peso" smallint not null check ("peso" between 100 and 900),
  "estilo" text not null default 'normal'
    check ("estilo" in ('normal', 'italic', 'oblique')),
  "formato" text
    check ("formato" is null or "formato" in ('WOFF2', 'WOFF')),
  "rutaStorage" text,
  "fechaCreacion" timestamptz not null default now(),
  unique ("fuenteId", "peso", "estilo")
);

create index "VariantesFuentes_fuente_idx"
  on public."VariantesFuentes" ("fuenteId", "peso", "estilo");

create table public."DisenosFuentes" (
  "id" uuid primary key default public.generarUuid7(),
  "disenoId" uuid not null references public."Disenos"("id") on delete cascade,
  "fuenteId" uuid not null references public."FuentesTipograficas"("id") on delete cascade,
  "uso" text not null default 'BODY'
    check ("uso" in ('DISPLAY', 'BODY', 'ACCENT')),
  "orden" smallint not null default 0,
  "fechaCreacion" timestamptz not null default now(),
  unique ("disenoId", "fuenteId", "uso")
);

create index "DisenosFuentes_diseno_orden_idx"
  on public."DisenosFuentes" ("disenoId", "orden");

create index "DisenosFuentes_fuente_idx"
  on public."DisenosFuentes" ("fuenteId");

create or replace function public.validarRelacionDisenoFuente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public."Disenos" diseno
    join public."FuentesTipograficas" fuente
      on fuente."negocioId" = diseno."negocioId"
    where diseno."id" = new."disenoId"
      and fuente."id" = new."fuenteId"
  ) then
    raise exception 'El diseño y la fuente deben pertenecer al mismo negocio';
  end if;

  return new;
end;
$$;

create trigger "DisenosFuentes_validar_negocio"
  before insert or update on public."DisenosFuentes"
  for each row execute function public.validarRelacionDisenoFuente();

alter table public."FuentesTipograficas" enable row level security;
alter table public."VariantesFuentes" enable row level security;
alter table public."DisenosFuentes" enable row level security;

create policy "Fuentes tipográficas del negocio son accesibles"
  on public."FuentesTipograficas"
  for all
  to authenticated
  using (public.puedeAccederNegocio("negocioId"))
  with check (public.puedeAccederNegocio("negocioId"));

create policy "Variantes tipográficas accesibles"
  on public."VariantesFuentes"
  for all
  to authenticated
  using (
    exists (
      select 1
      from public."FuentesTipograficas" fuente
      where fuente."id" = "fuenteId"
        and public.puedeAccederNegocio(fuente."negocioId")
    )
  )
  with check (
    exists (
      select 1
      from public."FuentesTipograficas" fuente
      where fuente."id" = "fuenteId"
        and public.puedeAccederNegocio(fuente."negocioId")
    )
  );

create policy "Fuentes asignadas a diseños son accesibles"
  on public."DisenosFuentes"
  for all
  to authenticated
  using (
    exists (
      select 1
      from public."Disenos" diseno
      join public."FuentesTipograficas" fuente
        on fuente."negocioId" = diseno."negocioId"
      where diseno."id" = "disenoId"
        and fuente."id" = "fuenteId"
        and public.puedeAccederNegocio(diseno."negocioId")
    )
  )
  with check (
    exists (
      select 1
      from public."Disenos" diseno
      join public."FuentesTipograficas" fuente
        on fuente."negocioId" = diseno."negocioId"
      where diseno."id" = "disenoId"
        and fuente."id" = "fuenteId"
        and public.puedeAccederNegocio(diseno."negocioId")
    )
  );

insert into public."FuentesTipograficas" (
  "negocioId",
  "proveedor",
  "claveProveedor",
  "nombre",
  "familiaCss"
)
select distinct
  diseno."negocioId",
  catalogo."proveedor",
  catalogo."claveProveedor",
  catalogo."nombre",
  catalogo."familiaCss"
from public."Disenos" diseno
cross join (
  values
    ('GOOGLE', 'Space Grotesk', 'Space Grotesk', 'Space Grotesk'),
    ('GOOGLE', 'Inter', 'Inter', 'Inter')
) as catalogo("proveedor", "claveProveedor", "nombre", "familiaCss")
on conflict ("negocioId", "proveedor", "claveProveedor") do nothing;

insert into public."VariantesFuentes" (
  "fuenteId",
  "peso",
  "estilo"
)
select
  fuente."id",
  variante."peso",
  'normal'
from public."FuentesTipograficas" fuente
cross join (
  values (400::smallint), (500::smallint), (600::smallint), (700::smallint)
) as variante("peso")
where fuente."proveedor" = 'GOOGLE'
  and fuente."claveProveedor" in ('Space Grotesk', 'Inter')
on conflict ("fuenteId", "peso", "estilo") do nothing;

insert into public."DisenosFuentes" (
  "disenoId",
  "fuenteId",
  "uso",
  "orden"
)
select
  diseno."id",
  fuente."id",
  case fuente."claveProveedor"
    when 'Space Grotesk' then 'DISPLAY'
    else 'BODY'
  end,
  case fuente."claveProveedor"
    when 'Space Grotesk' then 10
    else 20
  end
from public."Disenos" diseno
join public."FuentesTipograficas" fuente
  on fuente."negocioId" = diseno."negocioId"
where fuente."proveedor" = 'GOOGLE'
  and fuente."claveProveedor" in ('Space Grotesk', 'Inter')
on conflict ("disenoId", "fuenteId", "uso") do nothing;
