create table if not exists public."DisenosPlantillasInventario" (
  "id" uuid primary key default public.generarUuid7(),
  "plantillaId" uuid not null references public."DisenosPlantillas"("id") on delete cascade,
  "tipo" text not null check ("tipo" in ('PRODUCTO', 'SERVICIO')),
  "categoria" text not null default 'General',
  "nombre" text not null,
  "precio" numeric(12, 2) not null default 0 check ("precio" >= 0),
  "moneda" text not null default 'USD',
  "caracteristicas" jsonb not null default '[]'::jsonb check (jsonb_typeof("caracteristicas") = 'array'),
  "imagenes" jsonb not null default '[]'::jsonb check (jsonb_typeof("imagenes") = 'array'),
  "orden" smallint not null default 0 check ("orden" >= 0),
  "estado" text not null default 'ACTIVE' check ("estado" in ('ACTIVE', 'DELETED')),
  "fechaCreacion" timestamptz not null default now(),
  check (length(trim("nombre")) between 1 and 180)
);

alter table public."DisenosPlantillasInventario" disable row level security;
revoke all on public."DisenosPlantillasInventario" from anon, authenticated;
grant select, insert, update on public."DisenosPlantillasInventario" to anon, authenticated;

create index if not exists "DisenosPlantillasInventario_plantilla_estado_orden_idx"
  on public."DisenosPlantillasInventario" ("plantillaId", "estado", "orden");
