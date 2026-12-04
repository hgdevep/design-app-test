create table public."TiposNegocios" (
  "id" uuid primary key default public.generarUuid7(),
  "nombre" text not null unique,
  "activo" boolean not null default true,
  "orden" smallint not null default 0
);

insert into public."TiposNegocios" ("nombre", "orden")
values
  ('Comida rápida', 1),
  ('Restaurante', 2),
  ('Cafetería', 3),
  ('Panadería y repostería', 4),
  ('Bar y bebidas', 5),
  ('Tienda de ropa', 6),
  ('Belleza y cuidado personal', 7),
  ('Salud y bienestar', 8),
  ('Servicios profesionales', 9),
  ('Educación', 10),
  ('Hogar y decoración', 11),
  ('Tecnología', 12),
  ('Otro', 13);

alter table public."TiposNegocios" enable row level security;

create policy "Authenticated users can read business types"
  on public."TiposNegocios"
  for select
  to authenticated
  using ("activo" = true);
