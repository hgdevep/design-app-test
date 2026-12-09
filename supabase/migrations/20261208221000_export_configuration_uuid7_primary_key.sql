-- Give each export configuration its own stable identity.
-- disenoPlantillaId remains a unique 1:1 relationship, not the table identity.
alter table public."DisenosPlantillasExportacionConfiguracion"
  add column "id" uuid default public.generarUuid7();

update public."DisenosPlantillasExportacionConfiguracion"
set "id" = public.generarUuid7()
where "id" is null;

alter table public."DisenosPlantillasExportacionConfiguracion"
  alter column "id" set not null;

alter table public."DisenosPlantillasExportacionConfiguracion"
  drop constraint "DisenosPlantillasExportacionConfiguracion_pkey";

alter table public."DisenosPlantillasExportacionConfiguracion"
  add primary key ("id"),
  add constraint "DisenosPlantillasExportacionConfiguracion_plantilla_unique"
    unique ("disenoPlantillaId");
