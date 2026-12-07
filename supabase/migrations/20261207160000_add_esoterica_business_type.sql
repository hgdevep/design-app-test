insert into public."TiposNegocios" ("nombre", "orden")
values ('Esotérica', 14)
on conflict ("nombre") do update
set "orden" = excluded."orden",
    "activo" = true;
