\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
select set_config('test.design', (public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f')).id::text, true);
-- Historical totals/events must not be invented or reassigned to any source.
update public."EstadisticasDisenos" set "visualizacionesTotal" = 23, "visitantesUnicos" = 23,
  "clicsTotal" = 4, "compartidosTotal" = 5 where "disenoId" = current_setting('test.design')::uuid;
insert into public."EventosDisenos" ("disenoId", tipo) values (current_setting('test.design')::uuid, 'VIEW');
\ir ../supabase/migrations/20261214210000_public_design_visit_sources.sql
do $$ begin
  assert (select "visualizacionesTotal" = 23 and "visualizacionesApp" = 0 and "visualizacionesQR" = 0
    and "visualizacionesDirectas" = 0 from public."EstadisticasDisenos");
  assert (select origen = 'UNKNOWN' from public."EventosDisenos");
end; $$;

set local role anon;
insert into public."EventosDisenos" ("disenoId", tipo, origen) values
  (current_setting('test.design')::uuid, 'VIEW', 'APP'),
  (current_setting('test.design')::uuid, 'SHARE', 'APP'),
  (current_setting('test.design')::uuid, 'VIEW', 'QR'),
  (current_setting('test.design')::uuid, 'CTA_CLICK', 'QR');
insert into public."EventosDisenos" ("disenoId", tipo) values (current_setting('test.design')::uuid, 'VIEW');
do $$
begin
  assert (select "visualizacionesTotal" = 26 and "visitantesUnicos" = 26
    and "visualizacionesApp" = 1 and "visualizacionesQR" = 1 and "visualizacionesDirectas" = 1
    and "compartidosTotal" = 6 and "clicsTotal" = 5 and "ultimaVisualizacion" is not null
    from public."EstadisticasDisenos"), 'View sources or aggregate deltas are incorrect';
  begin
    update public."EstadisticasDisenos" set "visualizacionesQR" = 9999;
    raise exception 'TEST: Anonymous aggregate UPDATE allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public."EventosDisenos" ("disenoId", tipo, origen)
      values (current_setting('test.design')::uuid, 'VIEW', 'EVIL');
    raise exception 'TEST: Invalid source accepted';
  exception when check_violation then null; end;
  assert not has_function_privilege('anon', 'public."acumularEventoDiseno"()', 'execute');
end;
$$;
-- Same event ID is not counted twice, even on client retry.
insert into public."EventosDisenos" (id, "disenoId", tipo, origen)
  values ('99999999-9999-4999-b999-999999999999', current_setting('test.design')::uuid, 'VIEW', 'QR');
do $$
begin
  begin
    insert into public."EventosDisenos" (id, "disenoId", tipo, origen)
      values ('99999999-9999-4999-b999-999999999999', current_setting('test.design')::uuid, 'VIEW', 'QR');
  exception when unique_violation then null; end;
  assert (select "visualizacionesQR" = 2 and "visualizacionesTotal" = 27 from public."EstadisticasDisenos"),
    'Duplicate event was counted twice';
end;
$$;
reset role;
-- RLS continues rejecting inactive and exclusively physical designs.
update public."Disenos" set estado = 'INACTIVE' where id = current_setting('test.design')::uuid;
set local role anon;
do $$ begin
  begin
    insert into public."EventosDisenos" ("disenoId", tipo, origen)
      values (current_setting('test.design')::uuid, 'VIEW', 'QR');
    raise exception 'TEST: Inactive design counted';
  exception when insufficient_privilege then null; end;
end; $$;
reset role;
update public."Disenos" set estado = 'ACTIVE', modalidad = 'PHYSICAL' where id = current_setting('test.design')::uuid;
set local role anon;
do $$ begin
  begin
    insert into public."EventosDisenos" ("disenoId", tipo, origen)
      values (current_setting('test.design')::uuid, 'VIEW', 'APP');
    raise exception 'TEST: Physical design counted';
  exception when insufficient_privilege then null; end;
end; $$;
reset role;
do $$ begin
  assert (select "visualizacionesTotal" = 27 and "visualizacionesQR" = 2
    from public."EstadisticasDisenos"), 'Rejected events changed the aggregate';
end; $$;
rollback;
