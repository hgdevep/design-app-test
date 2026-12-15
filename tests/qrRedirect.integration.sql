\set ON_ERROR_STOP on
begin;
\ir sql/initialFixture.sql
\ir sql/businessFixture.sql
\ir ../supabase/migrations/20261213120000_design_template_kits.sql
\ir ../supabase/migrations/20261213130000_table_tents_and_linked_qr.sql
\ir ../supabase/migrations/20261214200000_business_live_slugs.sql

-- Simulate existing printed table tents before upgrading.
select set_config('test.source',(public."crearDisenoDesdePlantilla"(current_setting('test.business1')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f')).id::text,true);
select set_config('test.target',(public."crearDisenoDesdePlantilla"(current_setting('test.business1')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f')).id::text,true);
select set_config('test.otherTarget',(public."crearDisenoDesdePlantilla"(current_setting('test.business2')::uuid,'01a25699-75a0-7592-b78e-970f28857b7f')).id::text,true);
update public."Disenos" set modalidad = 'PHYSICAL', documento = jsonb_set(documento,'{layers}',
  '[{"id":"qr","type":"qrCode","src":"{{design.qrCode}}","x":0,"y":0,"width":300,"height":300}]')
where id = current_setting('test.source')::uuid;
insert into public."DisenosCodigosQR" ("disenoId","destinoDisenoId","bloqueadoPorKit")
values (current_setting('test.source')::uuid,current_setting('test.target')::uuid,true);

\ir ../supabase/migrations/20261215100000_qr_redirect_history.sql
\ir ../supabase/migrations/20261215110000_qr_relative_redirects.sql

do $$ begin
  assert (select count(distinct "codigoNegocio") = count(*) from public."Negocios"), 'Duplicate serials';
  assert (select array_agg("codigoNegocio" order by "codigoNegocio") = array['01','02'] from public."Negocios"), 'Incorrect serial backfill';
  assert (select "destinoDisenoId" = current_setting('test.target')::uuid and not "bloqueadoPorKit"
    and estado = 'ACTIVE' and "codigoQr" ~ '^[0-9]{16}$'
    and right("codigoQr",2) = (select "codigoNegocio" from public."Negocios" where id = current_setting('test.business1')::uuid)
    and substring(id::text,15,1) = '7' from public."DisenosCodigosQR"), 'Existing binding not preserved/upgraded';
  assert not has_table_privilege('authenticated','public."DisenosCodigosQR"','UPDATE'), 'Direct QR update';
  assert not has_table_privilege('anon','public."DisenosCodigosQR"','INSERT'), 'Anonymous QR insert';
  assert not has_function_privilege('anon','public."guardarQRDisenoConEnlace"(uuid,uuid,uuid,text)','EXECUTE'), 'Anonymous QR write';
end; $$;
select set_config('test.oldCode',(select "codigoQr" from public."DisenosCodigosQR"),true);
select set_config('test.oldUrl',(select "enlaceRedireccion" from public."DisenosCodigosQR"),true);

set local role anon;
do $$ begin
  assert public."resolverCodigoQR"(current_setting('test.oldCode')) = current_setting('test.oldUrl'), 'Physical source must resolve anonymously';
  assert (select count(*) = 0 from public."DisenosCodigosQR"), 'Physical QR metadata exposed';
  assert public."resolverCodigoQR"('does-not-exist') is null, 'Unknown QR resolved';
end; $$;
reset role;

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public."guardarQRDisenoConEnlace"(current_setting('test.business1')::uuid,current_setting('test.source')::uuid,null,'https://example.com/menu');
do $$ declare current_id uuid; bad text; count_before bigint; begin
  assert (select count(*) = 2 from public."DisenosCodigosQR"), 'History missing';
  assert (select count(*) = 1 from public."DisenosCodigosQR" where estado = 'ACTIVE'), 'Multiple active records';
  assert (select estado = 'DELETED' and "enlaceRedireccion" = current_setting('test.oldUrl')
    from public."DisenosCodigosQR" where "codigoQr" = current_setting('test.oldCode')), 'Historical destination overwritten';
  assert public."resolverCodigoQR"(current_setting('test.oldCode')) is null, 'Deleted QR still resolves';
  select id into current_id from public."DisenosCodigosQR" where estado = 'ACTIVE';
  assert public."guardarQRDisenoConEnlace"(current_setting('test.business1')::uuid,current_setting('test.source')::uuid,null,'https://example.com/menu') = current_id, 'Retry rotated QR';
  assert (select count(*) = 2 from public."DisenosCodigosQR"), 'Retry created history';
  foreach bad in array array['javascript:alert(1)','https://','https://user:pass@example.com','https://example.com/with space','https://example.com\evil','https://example.com:99999'] loop
    begin
      perform public."guardarQRDisenoConEnlace"(current_setting('test.business1')::uuid,current_setting('test.source')::uuid,null,bad);
      raise exception 'TEST: Unsafe link accepted';
    exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  end loop;
  begin
    perform public."guardarQRDiseno"(current_setting('test.business1')::uuid,current_setting('test.source')::uuid,current_setting('test.otherTarget')::uuid);
    raise exception 'TEST: Cross-business target accepted';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  begin
    perform public."guardarQRDisenoConEnlace"(current_setting('test.business1')::uuid,current_setting('test.source')::uuid,current_setting('test.target')::uuid,'https://example.com');
    raise exception 'TEST: Two destination types accepted';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
  assert (select id = current_id from public."DisenosCodigosQR" where estado = 'ACTIVE'), 'Validation failure deactivated the QR';
  -- Stress the centisecond format: rapid same-business rotations stay unique.
  for i in 1..120 loop
    perform public."guardarQRDisenoConEnlace"(current_setting('test.business1')::uuid,current_setting('test.source')::uuid,null,'https://example.com/menu/' || i);
  end loop;
  select count(*) into count_before from public."DisenosCodigosQR";
  assert (select count(distinct "codigoQr") = count_before from public."DisenosCodigosQR"), 'Timestamp collision';
end; $$;
select set_config('test.activeCode',(select "codigoQr" from public."DisenosCodigosQR" where estado = 'ACTIVE'),true);
reset role;

set local role anon;
do $$ begin
  assert public."resolverCodigoQR"(current_setting('test.activeCode')) = 'https://example.com/menu/120', 'External redirect missing';
end; $$;
reset role;

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$ begin
  assert (select count(*) = 0 from public."DisenosCodigosQR"), 'Another business can read history';
  begin
    perform public."guardarQRDisenoConEnlace"(current_setting('test.business1')::uuid,current_setting('test.source')::uuid,null,'https://example.com/foreign');
    raise exception 'TEST: Another business changed QR';
  exception when raise_exception then if sqlerrm like 'TEST:%' then raise; end if; end;
end; $$;
reset role;

-- Business serial is generated by the database and never changes on rename.
insert into auth.users(id,email,raw_user_meta_data) values ('10000000-0000-0000-0000-000000000003','three@example.test','{}');
do $$ begin
  assert exists (select 1 from public."Negocios" where "codigoNegocio" = '03'), 'New business serial missing';
  update public."Negocios" set nombre = 'Renamed', "codigoNegocio" = '99' where id = current_setting('test.business1')::uuid;
  assert not exists (select 1 from public."Negocios" where "codigoNegocio" = '99'), 'Business serial changed';
end; $$;

-- Initial kit insertion is editable even when an older caller passes true.
insert into public."DisenosCodigosQR" ("disenoId","destinoDisenoId","bloqueadoPorKit")
values (current_setting('test.target')::uuid,current_setting('test.target')::uuid,true);
do $$ begin
  assert (select not "bloqueadoPorKit" and "codigoQr" is not null from public."DisenosCodigosQR" where "disenoId" = current_setting('test.target')::uuid), 'New kit QR locked or missing code';
end; $$;
-- Inactive digital target and deleted source cannot be resolved.
update public."Disenos" set estado = 'DELETED' where id = current_setting('test.target')::uuid;
do $$ begin
  assert not exists (select 1 from public."DisenosCodigosQR" q where q."disenoId" = current_setting('test.target')::uuid and public."resolverCodigoQR"(q."codigoQr") is not null), 'Deleted source resolved';
end; $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$ declare code text; begin
  code := public."obtenerOCrearQRDiseno"(current_setting('test.business2')::uuid,current_setting('test.otherTarget')::uuid);
  assert code ~ '^[0-9]{16}$', 'Standalone QR has no generated code';
  assert public."obtenerOCrearQRDiseno"(current_setting('test.business2')::uuid,current_setting('test.otherTarget')::uuid) = code, 'Standalone retry rotated QR';
  assert public."resolverCodigoQR"(code) like '/%/%?shared=qr', 'Standalone QR missing redirect';
end; $$;
reset role;
set constraints all immediate;
rollback;
