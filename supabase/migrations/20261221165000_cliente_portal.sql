create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.usuarios (id, email, nombre, telefono, rol)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'nombre', split_part(coalesce(new.email, ''), '@', 1)),
    nullif(new.raw_user_meta_data->>'telefono', ''),
    'cliente'
  )
  on conflict (id) do update
  set
    email = excluded.email,
    nombre = case
      when public.usuarios.nombre is null or public.usuarios.nombre = '' then excluded.nombre
      else public.usuarios.nombre
    end,
    telefono = coalesce(public.usuarios.telefono, excluded.telefono);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table if not exists public.orden_fotos (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.ordenes_trabajo(id) on delete cascade,
  tipo text not null check (tipo in ('antes', 'despues')),
  storage_path text not null unique,
  nota text,
  subido_por uuid references public.usuarios(id),
  created_at timestamptz not null default now()
);

alter table public.usuarios enable row level security;

drop policy if exists "usuarios_lectura_propia" on public.usuarios;
create policy "usuarios_lectura_propia"
  on public.usuarios for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "usuarios_registro_propio" on public.usuarios;
create policy "usuarios_registro_propio"
  on public.usuarios for insert
  to authenticated
  with check (id = auth.uid() and rol = 'cliente');

alter table public.ordenes_trabajo enable row level security;

drop policy if exists "ordenes_cliente_lectura_propia" on public.ordenes_trabajo;
create policy "ordenes_cliente_lectura_propia"
  on public.ordenes_trabajo for select
  to authenticated
  using (cliente_id = auth.uid());

alter table public.historial_estados enable row level security;

drop policy if exists "historial_cliente_por_orden" on public.historial_estados;
create policy "historial_cliente_por_orden"
  on public.historial_estados for select
  to authenticated
  using (
    exists (
      select 1
      from public.ordenes_trabajo orden
      where orden.id = historial_estados.orden_id
        and orden.cliente_id = auth.uid()
    )
  );

alter table public.orden_fotos enable row level security;

drop policy if exists "orden_fotos_cliente_por_orden" on public.orden_fotos;
create policy "orden_fotos_cliente_por_orden"
  on public.orden_fotos for select
  to authenticated
  using (
    exists (
      select 1
      from public.ordenes_trabajo orden
      where orden.id = orden_fotos.orden_id
        and orden.cliente_id = auth.uid()
    )
  );

insert into storage.buckets (id, name, public)
values ('ordenes-fotos', 'ordenes-fotos', false)
on conflict (id) do nothing;

drop policy if exists "ordenes_fotos_cliente_lectura" on storage.objects;
create policy "ordenes_fotos_cliente_lectura"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'ordenes-fotos'
    and exists (
      select 1
      from public.ordenes_trabajo orden
      where orden.id::text = split_part(name, '/', 1)
        and orden.cliente_id = auth.uid()
    )
  );
