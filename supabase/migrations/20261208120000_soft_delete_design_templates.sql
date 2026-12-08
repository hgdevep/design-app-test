alter table public."DisenosPlantillas"
  add column "estado" text not null default 'ACTIVE'
  check ("estado" in ('ACTIVE', 'DELETED'));

create index "DisenosPlantillas_estado_fecha_idx"
  on public."DisenosPlantillas" ("estado", "fechaActualizacion" desc);
