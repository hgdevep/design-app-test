create table public."Bancos" (
  "id" uuid primary key default public.generarUuid7(),
  "codigoSudeban" text not null unique check ("codigoSudeban" ~ '^[0-9]{4}$'),
  "nombre" text not null,
  "activo" boolean not null default true
);

insert into public."Bancos" ("codigoSudeban", "nombre")
values
  ('0001', 'Banco Central de Venezuela'),
  ('0102', 'Banco de Venezuela, S.A. Banco Universal'),
  ('0104', 'Banco Venezolano de Crédito, S.A. Banco Universal'),
  ('0105', 'Mercantil Banco, C.A. Banco Universal'),
  ('0108', 'BBVA Provincial, S.A. Banco Universal'),
  ('0114', 'Bancaribe, C.A. Banco Universal'),
  ('0115', 'Banco Exterior, C.A. Banco Universal'),
  ('0128', 'Banco Caroní, C.A. Banco Universal'),
  ('0134', 'Banesco, Banco Universal, S.A.'),
  ('0137', 'Banco Sofitasa, Banco Universal'),
  ('0138', 'Banco Plaza, Banco Universal'),
  ('0146', 'Bangente, C.A.'),
  ('0151', 'BFC Banco Fondo Común, C.A. Banco Universal'),
  ('0156', '100% Banco, Banco Universal, C.A.'),
  ('0157', 'DelSur Banco Universal, C.A.'),
  ('0163', 'Banco del Tesoro, C.A. Banco Universal'),
  ('0166', 'Banco Agrícola de Venezuela, C.A. Banco Universal'),
  ('0168', 'Bancrecer, S.A. Banco Microfinanciero'),
  ('0169', 'R4, Banco Microfinanciero, C.A.'),
  ('0171', 'Banco Activo, Banco Universal'),
  ('0172', 'Bancamiga, Banco Universal, C.A.'),
  ('0173', 'Banco Internacional de Desarrollo, C.A. Banco Universal'),
  ('0174', 'Banplus Banco Universal, C.A.'),
  ('0175', 'Banco Digital de los Trabajadores, Banco Universal'),
  ('0177', 'Banco de la Fuerza Armada Nacional Bolivariana, Banco Universal'),
  ('0178', 'N58 Banco Digital, Banco Microfinanciero'),
  ('0191', 'Banco Nacional de Crédito, C.A. Banco Universal'),
  ('0601', 'Instituto Municipal de Crédito Popular')
on conflict ("codigoSudeban") do update
set "nombre" = excluded."nombre",
    "activo" = true;

create table public."MetodosPagoNegocios" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid not null references public."Negocios"("id") on delete cascade,
  "tipo" text not null check ("tipo" in ('PAGO_MOVIL', 'TRANSFERENCIA')),
  "bancoId" uuid not null references public."Bancos"("id"),
  "tipoIdentificacion" text not null check ("tipoIdentificacion" in ('CEDULA', 'RIF')),
  "identificacion" text not null check ("identificacion" ~ '^[VJ][0-9]{7,9}$'),
  "telefono" text,
  "beneficiario" text,
  "numeroCuenta" text,
  "fechaRegistro" timestamptz not null default now(),
  check (
    ("tipo" = 'PAGO_MOVIL'
      and "telefono" is not null
      and "telefono" ~ '^04[0-9]{9}$'
      and "beneficiario" is null
      and "numeroCuenta" is null)
    or
    ("tipo" = 'TRANSFERENCIA'
      and "telefono" is null
      and "beneficiario" is not null
      and length(trim("beneficiario")) > 0
      and "numeroCuenta" is not null
      and "numeroCuenta" ~ '^[0-9]{20}$')
  )
);

alter table public."Bancos" enable row level security;
alter table public."MetodosPagoNegocios" enable row level security;

create policy "Bancos activos son visibles"
  on public."Bancos" for select to authenticated
  using ("activo" = true);

create policy "Metodos de pago del negocio son accesibles"
  on public."MetodosPagoNegocios" for all to authenticated
  using (public.puedeAccederNegocio("negocioId"))
  with check (public.puedeAccederNegocio("negocioId"));
