-- Artwork font only; application typography remains unchanged.
insert into public."FuentesTipograficas" (
  "negocioId", "proveedor", "claveProveedor", "nombre", "familiaCss"
)
select negocio."id", 'GOOGLE', 'Cinzel Decorative', 'Cinzel Decorative', 'Cinzel Decorative'
from public."Negocios" negocio
on conflict ("negocioId", "proveedor", "claveProveedor") do nothing;

insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
select fuente."id", variante."peso", 'normal'
from public."FuentesTipograficas" fuente
cross join (values (400::smallint), (700::smallint), (900::smallint)) as variante("peso")
where fuente."proveedor" = 'GOOGLE' and fuente."claveProveedor" = 'Cinzel Decorative'
on conflict ("fuenteId", "peso", "estilo") do nothing;

create or replace function public.crearFuenteCinzelDecorativeNegocio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public."FuentesTipograficas" (
    "negocioId", "proveedor", "claveProveedor", "nombre", "familiaCss"
  )
  values (new."id", 'GOOGLE', 'Cinzel Decorative', 'Cinzel Decorative', 'Cinzel Decorative')
  on conflict ("negocioId", "proveedor", "claveProveedor") do nothing;

  insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
  select fuente."id", variante."peso", 'normal'
  from public."FuentesTipograficas" fuente
  cross join (values (400::smallint), (700::smallint), (900::smallint)) as variante("peso")
  where fuente."negocioId" = new."id"
    and fuente."proveedor" = 'GOOGLE' and fuente."claveProveedor" = 'Cinzel Decorative'
  on conflict ("fuenteId", "peso", "estilo") do nothing;
  return new;
end;
$$;

create trigger "Negocios_crear_fuente_cinzel_decorative"
  after insert on public."Negocios"
  for each row execute function public.crearFuenteCinzelDecorativeNegocio();
