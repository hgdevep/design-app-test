-- Requested business/template pair. Other environments may not have these
-- records; do not create placeholder businesses or templates.
do $$
declare
  negocio_id constant uuid := '01a25373-db04-7b61-b053-e778a2823020';
  plantilla_id constant uuid := '01a25699-75a0-7592-b78e-970f28857b7f';
begin
  if exists (select 1 from public."Negocios" where id = negocio_id)
    and exists (select 1 from public."DisenosPlantillas"
      where id = plantilla_id and estado = 'ACTIVE' and publicada and "documentoVistaPrevia" is not null)
    and not exists (select 1 from public."Disenos"
      where "negocioId" = negocio_id and "disenoPlantillaId" = plantilla_id and estado <> 'DELETED')
  then
    perform public."crearDisenoDesdePlantilla"(negocio_id, plantilla_id);
  end if;
end;
$$;
