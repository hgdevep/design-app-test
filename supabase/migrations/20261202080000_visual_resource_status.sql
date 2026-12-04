alter table public."RecursosVisualesNegocios"
  add column if not exists "estado" text not null default 'ACTIVE';

alter table public."RecursosVisualesNegocios"
  drop constraint if exists "RecursosVisualesNegocios_estado_check";

alter table public."RecursosVisualesNegocios"
  add constraint "RecursosVisualesNegocios_estado_check"
  check ("estado" in ('ACTIVE', 'INACTIVE', 'ARCHIVED', 'DELETED'));

create index if not exists "RecursosVisualesNegocios_estado_index"
  on public."RecursosVisualesNegocios" ("negocioId", "estado", "orden");
