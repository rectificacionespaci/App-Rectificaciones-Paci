create table if not exists public.clientes_taller (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid unique references public.usuarios(id) on delete set null,
  tipo_cliente text check (tipo_cliente in ('particular', 'empresa')),
  nombre text,
  apellido text,
  dni text,
  email text,
  telefono text,
  direccion text,
  razon_social text,
  cuit text,
  representante text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clientes_taller_datos_requeridos check (
    tipo_cliente is null
    or (
      tipo_cliente = 'particular'
      and nullif(trim(nombre), '') is not null
      and nullif(trim(apellido), '') is not null
      and nullif(trim(dni), '') is not null
      and nullif(trim(email), '') is not null
      and nullif(trim(telefono), '') is not null
      and nullif(trim(direccion), '') is not null
    )
    or (
      tipo_cliente = 'empresa'
      and nullif(trim(razon_social), '') is not null
      and nullif(trim(cuit), '') is not null
      and nullif(trim(direccion), '') is not null
      and nullif(trim(representante), '') is not null
    )
  )
);

with cuentas_cliente as (
  select
    usuario.id,
    usuario.nombre,
    usuario.email,
    usuario.telefono,
    row_number() over (
      partition by nullif(lower(trim(coalesce(usuario.email, ''))), '')
      order by usuario.id
    ) as prioridad_email
  from public.usuarios usuario
  where usuario.rol = 'cliente'
)
insert into public.clientes_taller (usuario_id, nombre, email, telefono)
select cuenta.id, cuenta.nombre, cuenta.email, cuenta.telefono
from cuentas_cliente cuenta
where (
    nullif(trim(coalesce(cuenta.email, '')), '') is null
    or cuenta.prioridad_email = 1
  )
  and not exists (
    select 1
    from public.clientes_taller ficha
    where ficha.usuario_id = cuenta.id
  )
  and (
    nullif(trim(coalesce(cuenta.email, '')), '') is null
    or not exists (
      select 1
      from public.clientes_taller ficha
      where lower(trim(coalesce(ficha.email, ''))) =
        lower(trim(cuenta.email))
    )
  )
on conflict (usuario_id) do nothing;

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
      from public.clientes_taller ficha
      where lower(trim(ficha.email)) = lower(trim(coalesce(new.email, '')))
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

drop trigger if exists usuarios_crear_ficha_cliente on public.usuarios;
create trigger usuarios_crear_ficha_cliente
  after insert on public.usuarios
  for each row execute function public.crear_ficha_cliente_portal();

alter table public.ordenes_trabajo
  add column if not exists cliente_ficha_id uuid
  references public.clientes_taller(id) on delete set null;

update public.ordenes_trabajo orden
set cliente_ficha_id = cliente.id
from public.clientes_taller cliente
where orden.cliente_ficha_id is null
  and orden.cliente_id = cliente.usuario_id;

create or replace function public.vincular_ficha_cliente_orden()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.cliente_ficha_id is null and new.cliente_id is not null then
    select id into new.cliente_ficha_id
    from public.clientes_taller
    where usuario_id = new.cliente_id;
  end if;
  return new;
end;
$$;

drop trigger if exists ordenes_vincular_ficha_cliente on public.ordenes_trabajo;
create trigger ordenes_vincular_ficha_cliente
  before insert or update of cliente_id on public.ordenes_trabajo
  for each row execute function public.vincular_ficha_cliente_orden();

create or replace function public.sincronizar_cuenta_cliente_ordenes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.usuario_id is distinct from old.usuario_id then
    update public.ordenes_trabajo
    set cliente_id = new.usuario_id
    where cliente_ficha_id = new.id
      and cliente_id is distinct from new.usuario_id;
  end if;
  return new;
end;
$$;

drop trigger if exists clientes_sincronizar_cuenta_ordenes on public.clientes_taller;
create trigger clientes_sincronizar_cuenta_ordenes
  after update of usuario_id on public.clientes_taller
  for each row execute function public.sincronizar_cuenta_cliente_ordenes();

alter table public.ordenes_trabajo
  alter column cliente_id drop not null;

create index if not exists ordenes_trabajo_cliente_ficha_id_idx
  on public.ordenes_trabajo (cliente_ficha_id);

create or replace function public.es_personal_taller()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.usuarios
    where id = (select auth.uid())
      and rol in ('admin', 'operario')
  );
$$;

revoke all on function public.es_personal_taller() from public;
grant execute on function public.es_personal_taller() to authenticated;

alter table public.clientes_taller enable row level security;
drop policy if exists "clientes_taller_personal_lectura" on public.clientes_taller;
create policy "clientes_taller_personal_lectura"
  on public.clientes_taller for select
  to authenticated
  using ((select public.es_personal_taller()));

drop policy if exists "clientes_taller_personal_creacion" on public.clientes_taller;
create policy "clientes_taller_personal_creacion"
  on public.clientes_taller for insert
  to authenticated
  with check ((select public.es_personal_taller()));

drop policy if exists "clientes_taller_personal_edicion" on public.clientes_taller;
create policy "clientes_taller_personal_edicion"
  on public.clientes_taller for update
  to authenticated
  using ((select public.es_personal_taller()))
  with check ((select public.es_personal_taller()));

grant select, insert, update on public.clientes_taller to authenticated;

drop policy if exists "ordenes_personal_lectura" on public.ordenes_trabajo;
create policy "ordenes_personal_lectura"
  on public.ordenes_trabajo for select
  to authenticated
  using ((select public.es_personal_taller()));

drop policy if exists "ordenes_personal_creacion" on public.ordenes_trabajo;
create policy "ordenes_personal_creacion"
  on public.ordenes_trabajo for insert
  to authenticated
  with check ((select public.es_personal_taller()));

drop policy if exists "ordenes_personal_edicion" on public.ordenes_trabajo;
create policy "ordenes_personal_edicion"
  on public.ordenes_trabajo for update
  to authenticated
  using ((select public.es_personal_taller()))
  with check ((select public.es_personal_taller()));

grant select, insert, update on public.ordenes_trabajo to authenticated;
