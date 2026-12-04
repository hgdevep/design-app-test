alter table public."ImagenesProductosServicios"
  add column if not exists "esPrincipal" boolean not null default false;
