alter table public."IdentidadesVisualesNegocios"
  add column if not exists "fuenteTitulosId" uuid
    references public."FuentesTipograficas"("id") on delete set null,
  add column if not exists "fuenteSubtitulosId" uuid
    references public."FuentesTipograficas"("id") on delete set null,
  add column if not exists "fuenteTextosId" uuid
    references public."FuentesTipograficas"("id") on delete set null;

create index if not exists "IdentidadesVisualesNegocios_fuentes_idx"
  on public."IdentidadesVisualesNegocios" (
    "fuenteTitulosId",
    "fuenteSubtitulosId",
    "fuenteTextosId"
  );

insert into public."FuentesTipograficas" (
  "negocioId",
  "proveedor",
  "claveProveedor",
  "nombre",
  "familiaCss"
)
select
  negocio."id",
  catalogo."proveedor",
  catalogo."claveProveedor",
  catalogo."nombre",
  catalogo."familiaCss"
from public."Negocios" negocio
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

insert into public."IdentidadesVisualesNegocios" (
  "negocioId",
  "fuenteTitulosId",
  "fuenteSubtitulosId",
  "fuenteTextosId"
)
select
  negocio."id",
  titulos."id",
  subtitulos."id",
  textos."id"
from public."Negocios" negocio
join public."FuentesTipograficas" titulos
  on titulos."negocioId" = negocio."id"
 and titulos."proveedor" = 'GOOGLE'
 and titulos."claveProveedor" = 'Space Grotesk'
join public."FuentesTipograficas" subtitulos
  on subtitulos."negocioId" = negocio."id"
 and subtitulos."proveedor" = 'GOOGLE'
 and subtitulos."claveProveedor" = 'Space Grotesk'
join public."FuentesTipograficas" textos
  on textos."negocioId" = negocio."id"
 and textos."proveedor" = 'GOOGLE'
 and textos."claveProveedor" = 'Inter'
where not exists (
  select 1
  from public."IdentidadesVisualesNegocios" identidad
  where identidad."negocioId" = negocio."id"
);

update public."IdentidadesVisualesNegocios" identidad
set
  "fuenteTitulosId" = coalesce(identidad."fuenteTitulosId", titulos."id"),
  "fuenteSubtitulosId" = coalesce(identidad."fuenteSubtitulosId", subtitulos."id"),
  "fuenteTextosId" = coalesce(identidad."fuenteTextosId", textos."id")
from public."FuentesTipograficas" titulos
join public."FuentesTipograficas" subtitulos
  on subtitulos."negocioId" = titulos."negocioId"
 and subtitulos."proveedor" = 'GOOGLE'
 and subtitulos."claveProveedor" = 'Space Grotesk'
join public."FuentesTipograficas" textos
  on textos."negocioId" = titulos."negocioId"
 and textos."proveedor" = 'GOOGLE'
 and textos."claveProveedor" = 'Inter'
where identidad."negocioId" = titulos."negocioId"
  and titulos."proveedor" = 'GOOGLE'
  and titulos."claveProveedor" = 'Space Grotesk';

alter table public."IdentidadesVisualesNegocios"
  alter column "fuenteTitulosId" set not null,
  alter column "fuenteSubtitulosId" set not null,
  alter column "fuenteTextosId" set not null;

create or replace function public.validarTipografiasIdentidadNegocio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public."FuentesTipograficas" fuente
    where fuente."id" = new."fuenteTitulosId"
      and fuente."negocioId" = new."negocioId"
  ) or not exists (
    select 1
    from public."FuentesTipograficas" fuente
    where fuente."id" = new."fuenteSubtitulosId"
      and fuente."negocioId" = new."negocioId"
  ) or not exists (
    select 1
    from public."FuentesTipograficas" fuente
    where fuente."id" = new."fuenteTextosId"
      and fuente."negocioId" = new."negocioId"
  ) then
    raise exception 'Las tipografías deben pertenecer al mismo negocio';
  end if;

  return new;
end;
$$;

drop trigger if exists "IdentidadesVisualesNegocios_validar_fuentes"
  on public."IdentidadesVisualesNegocios";

create trigger "IdentidadesVisualesNegocios_validar_fuentes"
  before insert or update on public."IdentidadesVisualesNegocios"
  for each row execute function public.validarTipografiasIdentidadNegocio();

create or replace function public.crearTipografiasPredeterminadasNegocio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  fuenteTitulos uuid;
  fuenteTextos uuid;
begin
  insert into public."FuentesTipograficas" (
    "negocioId", "proveedor", "claveProveedor", "nombre", "familiaCss"
  )
  values
    (new."id", 'GOOGLE', 'Space Grotesk', 'Space Grotesk', 'Space Grotesk'),
    (new."id", 'GOOGLE', 'Inter', 'Inter', 'Inter')
  on conflict ("negocioId", "proveedor", "claveProveedor") do nothing;

  select fuente."id"
    into fuenteTitulos
  from public."FuentesTipograficas" fuente
  where fuente."negocioId" = new."id"
    and fuente."claveProveedor" = 'Space Grotesk';

  select fuente."id"
    into fuenteTextos
  from public."FuentesTipograficas" fuente
  where fuente."negocioId" = new."id"
    and fuente."claveProveedor" = 'Inter';

  insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
  select fuente."id", variante."peso", 'normal'
  from public."FuentesTipograficas" fuente
  cross join (
    values (400::smallint), (500::smallint), (600::smallint), (700::smallint)
  ) as variante("peso")
  where fuente."id" in (fuenteTitulos, fuenteTextos)
  on conflict ("fuenteId", "peso", "estilo") do nothing;

  insert into public."IdentidadesVisualesNegocios" (
    "negocioId", "fuenteTitulosId", "fuenteSubtitulosId", "fuenteTextosId"
  )
  values (new."id", fuenteTitulos, fuenteTitulos, fuenteTextos)
  on conflict ("negocioId") do nothing;

  return new;
end;
$$;

drop trigger if exists "Negocios_crear_tipografias_predeterminadas"
  on public."Negocios";

create trigger "Negocios_crear_tipografias_predeterminadas"
  after insert on public."Negocios"
  for each row execute function public.crearTipografiasPredeterminadasNegocio();
