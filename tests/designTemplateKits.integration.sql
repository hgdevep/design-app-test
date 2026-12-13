\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir ../supabase/migrations/20261213120000_design_template_kits.sql

-- Keep the existing baseline template untouched; add two drafts for selection.
insert into public."DisenosPlantillas" (id, nombre, "categoriaId", documento)
select '11111111-1111-7111-b111-111111111111', 'Etiqueta', "categoriaId", documento
from public."DisenosPlantillas" limit 1;
insert into public."DisenosPlantillas" (id, nombre, "categoriaId", documento)
select '33333333-3333-7333-b333-333333333333', 'Hablador', "categoriaId", documento
from public."DisenosPlantillas" limit 1;
create temp table templates_before as select * from public."DisenosPlantillas";

set local role anon;
select set_config('test.kit', (public."guardarKitDisenosPlantillas"(null, '  Kit de comida  ', '  Menú y etiqueta  ',
  array['01a25699-75a0-7592-b78e-970f28857b7f','11111111-1111-7111-b111-111111111111']::uuid[])->>'id'), true);
do $$
declare result jsonb; before_count bigint;
begin
  assert (select count(*) = 1 from public."KitsDisenosPlantillas"), 'Anonymous catalog inaccessible';
  assert (select nombre = 'Kit de comida' and descripcion = 'Menú y etiqueta' from public."KitsDisenosPlantillas"), 'Metadata not normalized';
  assert (select count(*) = 2 from public."ElementosKitsDisenosPlantillas"), 'Missing relations';
  assert (select "disenoPlantillaId" = '01a25699-75a0-7592-b78e-970f28857b7f'
    from public."ElementosKitsDisenosPlantillas" where orden = 0), 'Selection order lost';

  -- Reject direct writes even with the permissive Supabase default ACLs.
  begin
    insert into public."KitsDisenosPlantillas"(nombre) values ('Incomplete kit');
    raise exception 'Direct kit insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    delete from public."ElementosKitsDisenosPlantillas";
    raise exception 'Direct relation delete allowed';
  exception when insufficient_privilege then null; end;
  begin
    update public."KitsDisenosPlantillas" set nombre = 'Bypass';
    raise exception 'Direct update allowed';
  exception when insufficient_privilege then null; end;

  select count(*) into before_count from public."KitsDisenosPlantillas";
  begin
    perform public."guardarKitDisenosPlantillas"(null,'Invalid','',array['01a25699-75a0-7592-b78e-970f28857b7f']::uuid[]);
    raise exception 'TEST: Single-member kit accepted';
  exception when raise_exception then
    if sqlerrm like 'TEST:%' then raise; end if;
  end;
  begin
    perform public."guardarKitDisenosPlantillas"(null,'Invalid','',array['01a25699-75a0-7592-b78e-970f28857b7f','01a25699-75a0-7592-b78e-970f28857b7f']::uuid[]);
    raise exception 'TEST: Duplicate accepted';
  exception when raise_exception then
    if sqlerrm like 'TEST:%' then raise; end if;
  end;
  begin
    perform public."guardarKitDisenosPlantillas"(null,'Invalid','',array['01a25699-75a0-7592-b78e-970f28857b7f',null]::uuid[]);
    raise exception 'TEST: Null member accepted';
  exception when raise_exception then
    if sqlerrm like 'TEST:%' then raise; end if;
  end;
  begin
    perform public."guardarKitDisenosPlantillas"(null,'  ','',array['01a25699-75a0-7592-b78e-970f28857b7f','11111111-1111-7111-b111-111111111111']::uuid[]);
    raise exception 'TEST: Empty name accepted';
  exception when raise_exception then
    if sqlerrm like 'TEST:%' then raise; end if;
  end;
  assert (select count(*) = before_count from public."KitsDisenosPlantillas"), 'Failed create left a partial kit';

  -- Failed replacement cannot modify metadata or remove existing members.
  begin
    perform public."guardarKitDisenosPlantillas"(current_setting('test.kit')::uuid,'Changed','',
      array['01a25699-75a0-7592-b78e-970f28857b7f','99999999-9999-7999-b999-999999999999']::uuid[]);
    raise exception 'TEST: Missing member accepted';
  exception when raise_exception then
    if sqlerrm like 'TEST:%' then raise; end if;
  end;
  assert (select nombre = 'Kit de comida' from public."KitsDisenosPlantillas"), 'Failed update changed metadata';
  assert (select count(*) = 2 from public."ElementosKitsDisenosPlantillas"), 'Failed update removed members';

  result := public."guardarKitDisenosPlantillas"(current_setting('test.kit')::uuid,'Kit actualizado','',
    array['33333333-3333-7333-b333-333333333333','01a25699-75a0-7592-b78e-970f28857b7f']::uuid[]);
  assert result->>'id' = current_setting('test.kit'), 'Update created another kit';
  assert result #>> '{elementos,0,disenoPlantillaId}' = '33333333-3333-7333-b333-333333333333', 'RPC response order lost';
  assert not exists (select 1 from public."ElementosKitsDisenosPlantillas"
    where "disenoPlantillaId" = '11111111-1111-7111-b111-111111111111'), 'Removed member retained';
end;
$$;
reset role;

do $$
begin
  assert not exists (select * from templates_before except select * from public."DisenosPlantillas"), 'Original templates modified';
  assert (select relrowsecurity from pg_class where oid = 'public."KitsDisenosPlantillas"'::regclass), 'Kit RLS disabled';
  assert (select relrowsecurity from pg_class where oid = 'public."ElementosKitsDisenosPlantillas"'::regclass), 'Relation RLS disabled';
  assert not has_table_privilege('anon','public."KitsDisenosPlantillas"','TRUNCATE'), 'Unsafe inherited ACL';
  begin
    delete from public."DisenosPlantillas" where id = '33333333-3333-7333-b333-333333333333';
    raise exception 'Linked template physically deleted';
  exception when foreign_key_violation then null; end;
end;
$$;

-- Soft-deleted members stay linked, but cannot be selected on a later save.
update public."DisenosPlantillas" set estado = 'DELETED' where id = '33333333-3333-7333-b333-333333333333';
set local role authenticated;
do $$
begin
  assert (select count(*) = 1 from public."KitsDisenosPlantillas"), 'Authenticated catalog inaccessible';
  begin
    perform public."guardarKitDisenosPlantillas"(current_setting('test.kit')::uuid,'Invalid','',
      array['33333333-3333-7333-b333-333333333333','01a25699-75a0-7592-b78e-970f28857b7f']::uuid[]);
    raise exception 'TEST: Deleted member accepted';
  exception when raise_exception then
    if sqlerrm like 'TEST:%' then raise; end if;
  end;
  -- Reuse a template in a second kit; no business designs are created.
  perform public."guardarKitDisenosPlantillas"(null,'Segundo kit','',
    array['11111111-1111-7111-b111-111111111111','01a25699-75a0-7592-b78e-970f28857b7f']::uuid[]);
  assert (select count(*) = 2 from public."KitsDisenosPlantillas"), 'Template reuse rejected';
end;
$$;
reset role;
do $$ begin
  assert (select count(*) = 0 from public."Disenos"), 'Template kit created business designs';
  assert (select count(*) = 0 from public."KitsDisenos"), 'Template kits mixed with business kits';
end; $$;
rollback;
