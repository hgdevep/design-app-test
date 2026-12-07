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
    ('DM Sans'),
    ('Montserrat'),
    ('Poppins'),
    ('Playfair Display'),
    ('Roboto Slab'),
    ('Lora')
) as catalogo("familia")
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
  and fuente."claveProveedor" in (
    'DM Sans',
    'Montserrat',
    'Poppins',
    'Playfair Display',
    'Roboto Slab',
    'Lora'
  )
on conflict ("fuenteId", "peso", "estilo") do nothing;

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
  select
    new."id",
    'GOOGLE',
    catalogo."familia",
    catalogo."familia",
    catalogo."familia"
  from (
    values
      ('Space Grotesk'),
      ('Inter'),
      ('DM Sans'),
      ('Montserrat'),
      ('Poppins'),
      ('Playfair Display'),
      ('Roboto Slab'),
      ('Lora')
  ) as catalogo("familia")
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
  where fuente."negocioId" = new."id"
  on conflict ("fuenteId", "peso", "estilo") do nothing;

  insert into public."IdentidadesVisualesNegocios" (
    "negocioId", "fuenteTitulosId", "fuenteSubtitulosId", "fuenteTextosId"
  )
  values (new."id", fuenteTitulos, fuenteTitulos, fuenteTextos)
  on conflict ("negocioId") do nothing;

  return new;
end;
$$;
