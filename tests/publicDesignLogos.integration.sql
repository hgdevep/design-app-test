-- Disposable database only.
begin;
create role anon;
create table public."Disenos" ("negocioId" uuid, estado text, modalidad text);
create table public."RecursosVisualesNegocios" (
  id integer, "negocioId" uuid, tipo text, estado text
);
alter table public."Disenos" enable row level security;
create policy published on public."Disenos" for select to anon
using (estado = 'ACTIVE' and modalidad in ('DIGITAL', 'BOTH'));
grant usage on schema public to anon;
grant select on public."Disenos" to anon;
alter table public."RecursosVisualesNegocios" enable row level security;
insert into public."Disenos" values
 ('10000000-0000-0000-0000-000000000001', 'ACTIVE', 'BOTH'),
 ('10000000-0000-0000-0000-000000000002', 'DRAFT', 'DIGITAL'),
 ('10000000-0000-0000-0000-000000000003', 'ACTIVE', 'PHYSICAL');
insert into public."RecursosVisualesNegocios" values
 (1, '10000000-0000-0000-0000-000000000001', 'LOGO', 'ACTIVE'),
 (2, '10000000-0000-0000-0000-000000000001', 'LOGO', 'DELETED'),
 (3, '10000000-0000-0000-0000-000000000001', 'FOTOGRAFIA', 'ACTIVE'),
 (4, '10000000-0000-0000-0000-000000000002', 'LOGO', 'ACTIVE'),
 (5, '10000000-0000-0000-0000-000000000003', 'LOGO', 'ACTIVE');
\ir ../supabase/migrations/20261208200000_public_design_brand_logos.sql
set local role anon;
do $$
begin
  assert (select count(*) = 1 and min(id) = 1 from public."RecursosVisualesNegocios"),
    'Only active logos of published digital designs must be visible';
  assert not has_table_privilege('anon', 'public."RecursosVisualesNegocios"', 'INSERT')
    and not has_table_privilege('anon', 'public."RecursosVisualesNegocios"', 'UPDATE'),
    'Public logo rendering must not grant write access';
end;
$$;
reset role;
rollback;
