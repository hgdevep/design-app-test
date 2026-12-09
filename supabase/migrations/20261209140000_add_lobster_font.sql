-- Artwork font only; application typography remains unchanged.
insert into public."FuentesTipograficas" (
  "negocioId", "proveedor", "claveProveedor", "nombre", "familiaCss"
)
select negocio."id", 'GOOGLE', 'Lobster', 'Lobster', 'Lobster'
from public."Negocios" negocio
on conflict ("negocioId", "proveedor", "claveProveedor") do nothing;

insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
select fuente."id", 400, 'normal'
from public."FuentesTipograficas" fuente
where fuente."proveedor" = 'GOOGLE' and fuente."claveProveedor" = 'Lobster'
on conflict ("fuenteId", "peso", "estilo") do nothing;

create or replace function public.crearFuenteLobsterNegocio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public."FuentesTipograficas" (
    "negocioId", "proveedor", "claveProveedor", "nombre", "familiaCss"
  )
  values (new."id", 'GOOGLE', 'Lobster', 'Lobster', 'Lobster')
  on conflict ("negocioId", "proveedor", "claveProveedor") do nothing;

  insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
  select fuente."id", 400, 'normal'
  from public."FuentesTipograficas" fuente
  where fuente."negocioId" = new."id"
    and fuente."proveedor" = 'GOOGLE'
    and fuente."claveProveedor" = 'Lobster'
  on conflict ("fuenteId", "peso", "estilo") do nothing;

  return new;
end;
$$;

create trigger "Negocios_crear_fuente_lobster"
  after insert on public."Negocios"
  for each row execute function public.crearFuenteLobsterNegocio();
