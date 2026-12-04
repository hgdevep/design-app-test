create table public."ColoresIdentidadVisualNegocios" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  "color" text not null,
  "esPrincipal" boolean not null default false,
  "orden" smallint not null default 0,
  unique ("negocioId", "color")
);

insert into public."ColoresIdentidadVisualNegocios" ("negocioId", "color", "esPrincipal", "orden")
select "negocioId", "colorPrincipal", true, 0
from public."IdentidadesVisualesNegocios"
where "colorPrincipal" is not null and trim("colorPrincipal") <> ''
on conflict ("negocioId", "color") do nothing;

insert into public."ColoresIdentidadVisualNegocios" ("negocioId", "color", "esPrincipal", "orden")
select "negocioId", "colorSecundario", false, 1
from public."IdentidadesVisualesNegocios"
where "colorSecundario" is not null
  and trim("colorSecundario") <> ''
  and "colorSecundario" <> "colorPrincipal"
on conflict ("negocioId", "color") do nothing;

insert into public."ColoresIdentidadVisualNegocios" ("negocioId", "color", "esPrincipal", "orden")
select "negocioId", "colorAdicional", false, 2
from public."IdentidadesVisualesNegocios"
where "colorAdicional" is not null
  and trim("colorAdicional") <> ''
  and "colorAdicional" not in ("colorPrincipal", "colorSecundario")
on conflict ("negocioId", "color") do nothing;

alter table public."ColoresIdentidadVisualNegocios" enable row level security;

create policy "Colores de identidad accesibles"
  on public."ColoresIdentidadVisualNegocios"
  for all
  to authenticated
  using (true)
  with check (true);

create unique index "ColoresIdentidadVisualNegocios_principal_unique"
  on public."ColoresIdentidadVisualNegocios" ("negocioId")
  where "esPrincipal" = true;
