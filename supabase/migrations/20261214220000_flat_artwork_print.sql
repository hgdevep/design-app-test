-- Extend the existing JSON capability contract. No tables/columns per product.
-- Keep the existing validator and its dependent constraints/RLS intact.
do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public."validarConfiguracionExportacionPlantilla"(jsonb)'::regprocedure);
  definition := replace(definition, 'public."validarConfiguracionExportacionPlantilla"(', 'public."validarConfiguracionExportacionBaseV2"(');
  execute definition;
end;
$migration$;
revoke all on function public."validarConfiguracionExportacionBaseV2"(jsonb) from public;
grant execute on function public."validarConfiguracionExportacionBaseV2"(jsonb) to anon, authenticated;

create or replace function public."validarConfiguracionExportacionPlantilla"(p jsonb) returns boolean
language plpgsql immutable set search_path = pg_catalog as $$
declare flat jsonb; size jsonb;
begin
  if not coalesce(public."validarConfiguracionExportacionBaseV2"(p),false) then return false; end if;
  if coalesce(p->'print' ? 'flatArtwork',false) then
    flat := p#>'{print,flatArtwork}';
    if jsonb_typeof(flat) is distinct from 'object'
      or jsonb_typeof(flat->'cornerRadiusMm') is distinct from 'number'
      or (flat->>'cornerRadiusMm')::numeric not between 0 and 100
      or jsonb_typeof(flat->'allowRotation90') is distinct from 'boolean'
      or not coalesce(public."validarListaExportacion"(flat->'finishes','["KISS_CUT","DIE_CUT"]'),false)
      or (p->'print' ? 'tableTent')
      or not coalesce(public."validarListaExportacion"(p#>'{print,layouts}','["SINGLE_PAGE","REPEATED_GRID"]'),false)
      or p#>'{print,orientations}' is distinct from '["ORIGINAL"]'::jsonb then return false; end if;
    for size in select value from jsonb_array_elements(p#>'{print,sizes,presets}') loop
      if p#>'{print,shapes}' ? 'ROUNDED'
        and (flat->>'cornerRadiusMm')::numeric > least((size->>'width')::numeric,(size->>'height')::numeric)/2 then return false; end if;
    end loop;
  end if;
  return true;
exception when others then return false;
end;
$$;
revoke all on function public."validarConfiguracionExportacionPlantilla"(jsonb) from public;
grant execute on function public."validarConfiguracionExportacionPlantilla"(jsonb) to anon, authenticated;
