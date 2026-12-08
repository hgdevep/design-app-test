insert into public."FuentesTipograficas" (
  "negocioId",
  "proveedor",
  "claveProveedor",
  "nombre",
  "familiaCss"
)
select
  negocio."id",
  'GOOGLE',
  catalogo."familia",
  catalogo."familia",
  catalogo."familia"
from public."Negocios" negocio
cross join (
  values
    ('Anton'),
    ('Barlow Condensed'),
    ('Barlow')
) as catalogo("familia")
on conflict ("negocioId", "proveedor", "claveProveedor") do nothing;

insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
select fuente."id", variante."peso", variante."estilo"
from public."FuentesTipograficas" fuente
join (
  values
    ('Anton', 400::smallint, 'normal'),
    ('Barlow Condensed', 100::smallint, 'normal'),
    ('Barlow Condensed', 200::smallint, 'normal'),
    ('Barlow Condensed', 300::smallint, 'normal'),
    ('Barlow Condensed', 400::smallint, 'normal'),
    ('Barlow Condensed', 500::smallint, 'normal'),
    ('Barlow Condensed', 600::smallint, 'normal'),
    ('Barlow Condensed', 700::smallint, 'normal'),
    ('Barlow Condensed', 800::smallint, 'normal'),
    ('Barlow Condensed', 900::smallint, 'normal'),
    ('Barlow Condensed', 100::smallint, 'italic'),
    ('Barlow Condensed', 200::smallint, 'italic'),
    ('Barlow Condensed', 300::smallint, 'italic'),
    ('Barlow Condensed', 400::smallint, 'italic'),
    ('Barlow Condensed', 500::smallint, 'italic'),
    ('Barlow Condensed', 600::smallint, 'italic'),
    ('Barlow Condensed', 700::smallint, 'italic'),
    ('Barlow Condensed', 800::smallint, 'italic'),
    ('Barlow Condensed', 900::smallint, 'italic'),
    ('Barlow', 100::smallint, 'normal'),
    ('Barlow', 200::smallint, 'normal'),
    ('Barlow', 300::smallint, 'normal'),
    ('Barlow', 400::smallint, 'normal'),
    ('Barlow', 500::smallint, 'normal'),
    ('Barlow', 600::smallint, 'normal'),
    ('Barlow', 700::smallint, 'normal'),
    ('Barlow', 800::smallint, 'normal'),
    ('Barlow', 900::smallint, 'normal'),
    ('Barlow', 100::smallint, 'italic'),
    ('Barlow', 200::smallint, 'italic'),
    ('Barlow', 300::smallint, 'italic'),
    ('Barlow', 400::smallint, 'italic'),
    ('Barlow', 500::smallint, 'italic'),
    ('Barlow', 600::smallint, 'italic'),
    ('Barlow', 700::smallint, 'italic'),
    ('Barlow', 800::smallint, 'italic'),
    ('Barlow', 900::smallint, 'italic')
) as variante("familia", "peso", "estilo")
  on variante."familia" = fuente."claveProveedor"
where fuente."proveedor" = 'GOOGLE'
  and fuente."claveProveedor" in ('Anton', 'Barlow Condensed', 'Barlow')
on conflict ("fuenteId", "peso", "estilo") do nothing;

create or replace function public.crearFuentesGoogleAdicionalesNegocio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public."FuentesTipograficas" (
    "negocioId", "proveedor", "claveProveedor", "nombre", "familiaCss"
  )
  select
    new."id",
    'GOOGLE',
    catalogo."familia",
    catalogo."familia",
    catalogo."familia"
  from (
    values
      ('Anton'),
      ('Barlow Condensed'),
      ('Barlow')
  ) as catalogo("familia")
  on conflict ("negocioId", "proveedor", "claveProveedor") do nothing;

  insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
  select fuente."id", variante."peso", variante."estilo"
  from public."FuentesTipograficas" fuente
  cross join (
    values
      (100::smallint, 'normal'),
      (200::smallint, 'normal'),
      (300::smallint, 'normal'),
      (400::smallint, 'normal'),
      (500::smallint, 'normal'),
      (600::smallint, 'normal'),
      (700::smallint, 'normal'),
      (800::smallint, 'normal'),
      (900::smallint, 'normal'),
      (100::smallint, 'italic'),
      (200::smallint, 'italic'),
      (300::smallint, 'italic'),
      (400::smallint, 'italic'),
      (500::smallint, 'italic'),
      (600::smallint, 'italic'),
      (700::smallint, 'italic'),
      (800::smallint, 'italic'),
      (900::smallint, 'italic')
  ) as variante("peso", "estilo")
  where fuente."negocioId" = new."id"
    and fuente."proveedor" = 'GOOGLE'
    and fuente."claveProveedor" in ('Barlow Condensed', 'Barlow')
  on conflict ("fuenteId", "peso", "estilo") do nothing;

  insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
  select fuente."id", 400::smallint, 'normal'
  from public."FuentesTipograficas" fuente
  where fuente."negocioId" = new."id"
    and fuente."proveedor" = 'GOOGLE'
    and fuente."claveProveedor" = 'Anton'
  on conflict ("fuenteId", "peso", "estilo") do nothing;

  return new;
end;
$$;

drop trigger if exists "Negocios_crear_fuentes_google_adicionales" on public."Negocios";

create trigger "Negocios_crear_fuentes_google_adicionales"
  after insert on public."Negocios"
  for each row execute function public.crearFuentesGoogleAdicionalesNegocio();
