-- Auditoría de seguridad, puntos B y C (y cierre de registro de cuentas).

-- B1. Límite de reservas por conexión y tope de reservas pendientes a la vez.
create table if not exists public.reservas_ip (id bigserial primary key, ip text not null, creado_en timestamptz not null default now());
alter table public.reservas_ip enable row level security;
create index if not exists reservas_ip_idx on public.reservas_ip (ip, creado_en);

create or replace function public.limitar_reservas() returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_ip text := public.ip_cliente();
begin
  delete from public.reservas_ip where creado_en < now() - interval '1 day';
  if (select count(*) from public.reservas_ip where ip = v_ip and creado_en > now() - interval '1 hour') >= 6 then
    raise exception 'Hiciste muchas reservas seguidas. Probá más tarde o llamanos.';
  end if;
  if (select count(*) from public.turnos where estado = 'pendiente_pago' and expira_en > now()) >= 20 then
    raise exception 'Hay muchas reservas en proceso en este momento. Probá de nuevo en unos minutos.';
  end if;
  insert into public.reservas_ip (ip) values (v_ip);
end $$;
revoke all on function public.limitar_reservas() from public, anon, authenticated;

do $mig$
declare d text := pg_get_functiondef('public.reservar_turno(jsonb)'::regprocedure);
begin
  if position('limitar_reservas' in d) = 0 then
    execute replace(d, 'perform pg_advisory_xact_lock(hashtext(v_prof || v_fecha));',
      E'if v_origen = ''web'' and v_rol <> ''service_role'' then perform public.limitar_reservas(); end if;\n  perform pg_advisory_xact_lock(hashtext(v_prof || v_fecha));');
  end if;
end $mig$;

-- B2. El comprobante ahora se manda por WhatsApp: se cierra la subida anónima de archivos.
drop policy if exists comprobantes_subir on storage.objects;
revoke execute on function public.registrar_comprobante(uuid, text) from public, anon, authenticated;

-- C. Registro de auditoría: quién cambió el estado o el pago de un turno, y cuándo.
create table if not exists public.auditoria (
  id bigserial primary key, cuando timestamptz not null default now(), quien text, accion text not null,
  turno_id uuid, codigo text, antes jsonb, despues jsonb);
alter table public.auditoria enable row level security;
drop policy if exists auditoria_admin on public.auditoria;
create policy auditoria_admin on public.auditoria for select to authenticated using (public.es_admin());

create or replace function public.trg_auditar_turno() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_quien text := coalesce(auth.jwt() ->> 'email', nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'sistema');
begin
  if tg_op = 'DELETE' then
    insert into public.auditoria (quien, accion, turno_id, codigo, antes) values (v_quien, 'turno_borrado', old.id, old.codigo, to_jsonb(old));
    return old;
  end if;
  if old.estado is distinct from new.estado or (old.pago ->> 'aprobado_en') is distinct from (new.pago ->> 'aprobado_en') then
    insert into public.auditoria (quien, accion, turno_id, codigo, antes, despues)
    values (v_quien, 'cambio_estado', new.id, new.codigo,
            jsonb_build_object('estado', old.estado, 'pago', old.pago), jsonb_build_object('estado', new.estado, 'pago', new.pago));
  end if;
  -- Se canceló un turno con seña ya cobrada: avisar que hay que devolverla.
  if new.estado = 'cancelado' and old.estado <> 'cancelado' and (new.pago ->> 'aprobado_en') is not null then
    begin
      perform public.enviar_aviso('DEVOLVER SEÑA: ' || (new.cliente ->> 'nombre') || ' · ' || new.fecha || ' ' || new.inicio || ' h',
        'Se canceló un turno que tenía la seña pagada ($' || coalesce(new.pago ->> 'monto', '?') || E').\nCódigo: ' || new.codigo || E'\nCliente: ' || (new.cliente ->> 'nombre') || ' · ' || (new.cliente ->> 'telefono') || E'\nCorresponde devolver la seña según tu política de cancelación.', '{}'::jsonb);
    exception when others then null;
    end;
  end if;
  return new;
end $$;
drop trigger if exists auditar_turno on public.turnos;
create trigger auditar_turno after update or delete on public.turnos for each row execute function public.trg_auditar_turno();

-- Si un mail de aviso no puede salir, queda anotado.
create or replace function public.enviar_aviso(p_asunto text, p_resumen text, p_turno jsonb) returns void
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare a public.ajustes_privados;
begin
  select * into a from public.ajustes_privados where id = 1;
  if a.webhook_url = '' then return; end if;
  begin
    perform net.http_post(url := a.webhook_url,
      body := jsonb_build_object('token', a.token, 'para', a.email_destino, 'asunto', p_asunto, 'resumen', p_resumen, 'turno', p_turno),
      headers := '{"Content-Type":"application/json"}'::jsonb);
  exception when others then
    insert into public.auditoria (quien, accion, despues) values ('sistema', 'aviso_fallido', jsonb_build_object('asunto', p_asunto, 'error', sqlerrm));
  end;
end $$;

-- Cierre de registro de cuentas: solo pueden existir usuarios cuyo mail esté en la tabla admins.
create or replace function public.bloquear_registro() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from public.admins where lower(email) = lower(coalesce(new.email, ''))) then
    raise exception 'El registro de cuentas está cerrado.';
  end if;
  return new;
end $$;
drop trigger if exists bloquear_registro on auth.users;
create trigger bloquear_registro before insert on auth.users for each row execute function public.bloquear_registro();

-- Las funciones de trigger no deben poder llamarse desde la API pública.
revoke execute on function public.bloquear_registro(), public.trg_auditar_turno() from public, anon, authenticated;
