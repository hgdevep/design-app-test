\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
select id from public."crearDisenoDesdePlantilla"(
  current_setting('test.business1')::uuid, '01a25699-75a0-7592-b78e-970f28857b7f'
);
insert into public."RecursosVisualesNegocios" ("negocioId",tipo,estado,url) values
  (current_setting('test.business1')::uuid,'LOGO','ACTIVE','https://example.test/logo.png'),
  (current_setting('test.business1')::uuid,'LOGO','DELETED','https://example.test/deleted.png'),
  (current_setting('test.business1')::uuid,'FOTOGRAFIA','ACTIVE','https://example.test/photo.png'),
  (current_setting('test.business2')::uuid,'LOGO','ACTIVE','https://example.test/private.png');
set local role anon;
do $$
begin
  assert (select count(*)=1 from public."Disenos"), 'Published design is not available anonymously';
  assert (select count(*)=1 from public."RecursosVisualesNegocios"), 'Non-public logos/photos leaked';
  assert (select url='https://example.test/logo.png' from public."RecursosVisualesNegocios");
  assert (select count(*)=1 from public."Negocios"), 'Public business access is incorrect';
  assert (select count(*)=1 from public."IdentidadesVisualesNegocios"), 'Public typography access is incorrect';
  assert (select count(*)=1 from public."DisenosInventario"), 'Public real inventory access is incorrect';
  assert (select count(*)=28 from public."Bancos"), 'Public payment catalog is inaccessible';
  begin
    insert into public."RecursosVisualesNegocios" ("negocioId",tipo,url)
    values (current_setting('test.business1')::uuid,'LOGO','https://example.test/bad.png');
    raise exception 'Anonymous resource write succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
-- A signed-in visitor from another business has different private RLS rights.
-- /v/:code must use the isolated anonymous client, not this visitor's session.
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
set local role authenticated;
do $$
begin
  assert (select count(*)=0 from public."Disenos"), 'Private cross-business access leaked';
end;
$$;
reset role;
rollback;
