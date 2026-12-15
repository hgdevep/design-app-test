\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql

select id from public."crearDisenoDesdePlantilla"(current_setting('test.business1')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f');
select id from public."crearDisenoDesdePlantilla"(current_setting('test.business2')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f');
-- Existing business customizations must not be replaced by the template.
update public."Disenos" set documento = documento || '{"showExchangeRate":false,"brandOverrides":{"colors":["#123456"]}}'::jsonb;
update public."Disenos" set documento = jsonb_set(documento,
  '{layers,4,children,1,children,0,children,1,positionOffsetX}', '37');
create temp table previous_designs as select * from public."Disenos";
create temp table previous_template as select * from public."DisenosPlantillas";
create temp table previous_versions as select * from public."VersionesDisenos";
\ir ../supabase/migrations/20261213000000_menu_local_price.sql

do $$
declare d jsonb;
begin
  select documento into d from public."Disenos" limit 1;
  assert d #>> '{layers,4,children,1,children,0,children,1,id}' = 'product-prices', 'Price column missing';
  assert d #>> '{layers,4,children,1,children,0,children,1,children,0,id}' = 'product-price', 'Original price ID lost';
  assert d #>> '{layers,4,children,1,children,0,children,1,children,1,text}' = '{{product.priceLocal}}', 'Local price binding missing';
  assert d #>> '{layers,4,children,1,children,0,children,1,children,1,hideIfEmpty}' = 'true', 'Empty prices reserve space';
  assert d #>> '{layers,4,children,1,children,0,children,1,positionOffsetX}' = '37', 'Existing price position lost';
  assert not (d #> '{layers,4,children,1,children,0,children,1,children,0}' ? 'positionOffsetX'), 'Price offset applied twice';
  assert d->>'showExchangeRate' = 'false', 'Switch was reset';
  assert d #>> '{brandOverrides,colors,0}' = '#123456', 'Branding was reset';
  assert (select count(*)=2 from public."Disenos" where documento::text like '%{{product.priceLocal}}%'), 'Not all business copies upgraded';
  assert (select bool_and(d."documentoVistaPrevia"->'document' = p."documentoVistaPrevia"->'document')
    from public."Disenos" d join previous_designs p using(id)), 'Frozen artwork changed';
  assert (select bool_and(d."documentoVistaPrevia"->'sampleData' = p."documentoVistaPrevia"->'sampleData')
    from public."Disenos" d join previous_designs p using(id)), 'Sample prices changed';
  assert not exists (select * from previous_versions except select * from public."VersionesDisenos"), 'Historical versions changed';
  assert (select t.revision = p.revision + 1 from public."DisenosPlantillas" t join previous_template p using(id)), 'Template revision not incremented';
  assert (select documento::text like '%{{product.priceLocal}}%'
    and ("documentoVistaPrevia"->'templateDocument')::text like '%{{product.priceLocal}}%'
    from public."DisenosPlantillas"), 'Draft or published blueprint not upgraded';
end;
$$;

create temp table first_pass as select * from public."Disenos";
create temp table first_template as select * from public."DisenosPlantillas";
\ir ../supabase/migrations/20261213000000_menu_local_price.sql
do $$
begin
  assert not exists (select * from first_pass except select * from public."Disenos"), 'Migration is not idempotent';
  assert not exists (select * from first_template except select * from public."DisenosPlantillas"), 'Template changed on second pass';
end;
$$;
select id from public."crearDisenoDesdePlantilla"(current_setting('test.business1')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f');
do $$
begin
  assert (select count(*)=3 from public."Disenos" where documento::text like '%{{product.priceLocal}}%'), 'New designs do not inherit local price';
end;
$$;
rollback;
