create table if not exists public.modulos_gestion (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists modulos_gestion_nombre_unico
  on public.modulos_gestion (lower(trim(nombre)));

create or replace function public.es_admin_taller()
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
      and rol = 'admin'
  );
$$;

revoke all on function public.es_admin_taller() from public;
grant execute on function public.es_admin_taller() to authenticated;

alter table public.modulos_gestion enable row level security;

drop policy if exists "modulos_lectura_personal" on public.modulos_gestion;
create policy "modulos_lectura_personal"
  on public.modulos_gestion for select
  to authenticated
  using ((select public.es_personal_taller()));

drop policy if exists "modulos_creacion_admin" on public.modulos_gestion;
create policy "modulos_creacion_admin"
  on public.modulos_gestion for insert
  to authenticated
  with check ((select public.es_admin_taller()));

grant select, insert on public.modulos_gestion to authenticated;
