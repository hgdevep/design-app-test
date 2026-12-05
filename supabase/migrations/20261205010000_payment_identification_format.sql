alter table public."MetodosPagoNegocios"
  drop constraint if exists "MetodosPagoNegocios_identificacion_check";

alter table public."MetodosPagoNegocios"
  add constraint "MetodosPagoNegocios_identificacion_format_check"
  check (
    ("tipoIdentificacion" = 'CEDULA' and "identificacion" ~ '^[0-9]{5,9}$')
    or
    ("tipoIdentificacion" = 'RIF' and "identificacion" ~ '^[VJ][0-9]{5,9}$')
  );
