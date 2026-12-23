create or replace function public.validar_email_cliente_unico()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  email_normalizado text;
begin
  email_normalizado := lower(trim(coalesce(new.email, '')));
  if email_normalizado = '' then
    return new;
  end if;

  if tg_op = 'UPDATE'
    and email_normalizado = lower(trim(coalesce(old.email, ''))) then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext(email_normalizado));

  if exists (
    select 1
    from public.clientes_taller cliente
    where lower(trim(cliente.email)) = email_normalizado
      and cliente.id <> new.id
  ) then
    raise exception using
      errcode = '23505',
      message = 'Ya existe una ficha de cliente con ese correo electrónico.';
  end if;

  return new;
end;
$$;

drop trigger if exists clientes_taller_email_unico on public.clientes_taller;
create trigger clientes_taller_email_unico
  before insert or update of email on public.clientes_taller
  for each row execute function public.validar_email_cliente_unico();

create or replace function public.crear_ficha_cliente_portal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.rol = 'cliente'
    and not exists (
      select 1
      from public.clientes_taller cliente
      where lower(trim(cliente.email)) = lower(trim(coalesce(new.email, '')))
        and trim(coalesce(new.email, '')) <> ''
    ) then
    begin
      insert into public.clientes_taller (usuario_id, nombre, email, telefono)
      values (new.id, new.nombre, new.email, new.telefono)
      on conflict (usuario_id) do nothing;
    exception when unique_violation then
      null;
    end;
  end if;
  return new;
end;
$$;

create or replace function public.sincronizar_cuenta_cliente_ordenes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.usuario_id is distinct from old.usuario_id then
    update public.ordenes_trabajo
    set cliente_id = new.usuario_id,
        cliente_ficha_id = new.id
    where (
      cliente_ficha_id = new.id
      or (
        cliente_ficha_id is null
        and cliente_id = new.usuario_id
      )
    )
      and (
        cliente_id is distinct from new.usuario_id
        or cliente_ficha_id is distinct from new.id
      );
  end if;
  return new;
end;
$$;
