-- Auditoría de seguridad, punto A: códigos más largos, búsqueda sin datos de más y límite de intentos fallidos.

create table if not exists public.intentos_codigo (
  id bigserial primary key,
  ip text not null,
  creado_en timestamptz not null default now()
);
alter table public.intentos_codigo enable row level security; -- sin políticas: solo las funciones internas la tocan
create index if not exists intentos_codigo_idx on public.intentos_codigo (ip, creado_en);

create or replace function public.ip_cliente() returns text
language sql stable set search_path to 'public' as $$
  select coalesce(
    nullif(current_setting('request.headers', true), '')::json->>'cf-connecting-ip',
    nullif(current_setting('request.headers', true), '')::json->>'x-real-ip',
    trim(regexp_replace(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for',''), '^.*,', '')),
    'desconocida');
$$;

-- Corta si esta IP falló 10 veces en 15 minutos, o si hubo 300 fallos en 1 hora entre todos.
create or replace function public.chequear_intentos() returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_ip text := public.ip_cliente();
begin
  delete from public.intentos_codigo where creado_en < now() - interval '1 day';
  if (select count(*) from public.intentos_codigo where ip = v_ip and creado_en > now() - interval '15 minutes') >= 10
     or (select count(*) from public.intentos_codigo where creado_en > now() - interval '1 hour') >= 300 then
    raise exception 'Demasiados intentos. Probá de nuevo en unos minutos o llamanos.';
  end if;
end $$;

create or replace function public.anotar_fallo() returns void
language sql security definer set search_path to 'public' as $$
  insert into public.intentos_codigo (ip) values (public.ip_cliente());
$$;

revoke all on function public.ip_cliente(), public.chequear_intentos(), public.anotar_fallo() from public, anon, authenticated;

-- Búsqueda de la clienta: devuelve solo lo necesario (sin mail, notas ni datos de pago) y cuenta los intentos sin resultado.
create or replace function public.buscar_turnos_cliente(q text) returns setof public.turnos
language plpgsql security definer set search_path to 'public' as $$
declare v_n int := 0; r public.turnos; v_tel text := regexp_replace(coalesce(q,''), '\D', '', 'g');
begin
  perform public.chequear_intentos();
  for r in
    select t.* from public.turnos t
    where t.fecha >= to_char(now() at time zone 'America/Argentina/Buenos_Aires','YYYY-MM-DD')
      and (upper(btrim(q)) = t.codigo
           or (length(v_tel) >= 8 and right(regexp_replace(t.cliente->>'telefono','\D','','g'),10) = right(v_tel,10)))
    order by t.fecha, t.inicio
  loop
    v_n := v_n + 1;
    r.cliente := jsonb_build_object('nombre', split_part(coalesce(r.cliente->>'nombre',''), ' ', 1), 'telefono', r.cliente->>'telefono');
    r.pago := null;
    return next r;
  end loop;
  if v_n = 0 then perform public.anotar_fallo(); end if;
  return;
end $$;

create or replace function public.cancelar_turno_cliente(p_codigo text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare t public.turnos;
begin
  perform public.chequear_intentos();
  select * into t from public.turnos where codigo = upper(btrim(p_codigo)) and estado in ('confirmado','pendiente_pago');
  if not found then perform public.anotar_fallo(); raise exception 'No encontramos ese turno.'; end if;
  if ((t.fecha || ' ' || t.inicio)::timestamp at time zone 'America/Argentina/Buenos_Aires') - now() < interval '24 hours' then
    raise exception 'Faltan menos de 24 h: para cancelar, llamanos.';
  end if;
  update public.turnos set estado = 'cancelado' where id = t.id;
end $$;

grant execute on function public.buscar_turnos_cliente(text), public.cancelar_turno_cliente(text) to anon, authenticated;

-- Códigos nuevos de 6 caracteres (antes 4). Los códigos viejos siguen valiendo.
do $mig$
declare d text := pg_get_functiondef('public.reservar_turno(jsonb)'::regprocedure);
begin
  if position('generate_series(1,4)' in d) > 0 then
    execute replace(d, 'generate_series(1,4)', 'generate_series(1,6)');
  end if;
end $mig$;

-- A2: cancelar_turno_cliente devuelve el mensaje de error como texto ('' = cancelado) para que el fallo quede anotado
-- (si lanzara una excepción, la anotación del intento se desharía junto con la transacción).
drop function if exists public.cancelar_turno_cliente(text);
create function public.cancelar_turno_cliente(p_codigo text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare t public.turnos;
begin
  perform public.chequear_intentos();
  select * into t from public.turnos where codigo = upper(btrim(p_codigo)) and estado in ('confirmado','pendiente_pago');
  if not found then
    perform public.anotar_fallo();
    return 'No encontramos ese turno.';
  end if;
  if ((t.fecha || ' ' || t.inicio)::timestamp at time zone 'America/Argentina/Buenos_Aires') - now() < interval '24 hours' then
    return 'Faltan menos de 24 h: para cancelar, llamanos.';
  end if;
  update public.turnos set estado = 'cancelado' where id = t.id;
  return '';
end $$;
grant execute on function public.cancelar_turno_cliente(text) to anon, authenticated;
