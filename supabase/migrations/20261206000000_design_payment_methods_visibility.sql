alter table public."Disenos"
  add column "mostrarMetodosPagos" boolean;

update public."Disenos"
set "mostrarMetodosPagos" = true
where "mostrarMetodosPagos" is null;
