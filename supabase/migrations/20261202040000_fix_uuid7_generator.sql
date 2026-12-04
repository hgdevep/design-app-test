create or replace function public.generarUuid7()
returns uuid
language plpgsql
volatile
as $$
declare
  milisegundos bigint;
  timestampHex text;
begin
  milisegundos := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  timestampHex := lpad(to_hex(milisegundos), 12, '0');
  return (
    substr(timestampHex, 1, 8) || '-' ||
    substr(timestampHex, 9, 4) || '-' ||
    '7' || substr(md5(random()::text), 1, 3) || '-' ||
    'b' || substr(md5(random()::text), 1, 3) || '-' ||
    substr(md5(random()::text), 1, 12)
  )::uuid;
end;
$$;
