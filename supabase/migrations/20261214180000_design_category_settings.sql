-- Business editor controls belong to the category, never the template editor.
create table public."DisenosCategoriasConfiguraciones" (
  id uuid primary key default public.generaruuid7(),
  "categoriaId" uuid not null references public."CategoriasDisenos"(id) on delete cascade,
  configuracion text not null check (configuracion in ('PAYMENT_METHODS', 'ORDER_REQUESTS', 'EXCHANGE_RATE')),
  orden smallint not null default 0 check (orden >= 0),
  "fechaCreacion" timestamptz not null default now(),
  unique ("categoriaId", configuracion)
);

alter table public."DisenosCategoriasConfiguraciones" enable row level security;
revoke all on public."DisenosCategoriasConfiguraciones" from public, anon, authenticated;
grant select on public."DisenosCategoriasConfiguraciones" to authenticated;
grant all on public."DisenosCategoriasConfiguraciones" to service_role;
create policy "Leer configuraciones de categorias activas"
  on public."DisenosCategoriasConfiguraciones" for select to authenticated using (
    exists (select 1 from public."CategoriasDisenos" c where c.id = "categoriaId" and c.estado = 'ACTIVE')
  );

insert into public."DisenosCategoriasConfiguraciones" ("categoriaId", configuracion, orden)
select c.id, s.configuracion, s.orden
from public."CategoriasDisenos" c
cross join (values ('PAYMENT_METHODS', 0), ('ORDER_REQUESTS', 1), ('EXCHANGE_RATE', 2)) s(configuracion, orden)
where c.slug = 'menus';

comment on table public."DisenosCategoriasConfiguraciones" is
  'Controles del editor de negocio habilitados por categoría. Solo administración escribe; sin UI en AdminEditor.';
notify pgrst, 'reload schema';
