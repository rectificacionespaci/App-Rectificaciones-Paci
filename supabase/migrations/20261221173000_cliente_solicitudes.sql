create table if not exists public.orden_fotos (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.ordenes_trabajo(id) on delete cascade,
  tipo text not null check (tipo in ('antes', 'despues')),
  storage_path text not null unique,
  nota text,
  subido_por uuid references public.usuarios(id),
  created_at timestamptz not null default now()
);

grant select, insert, delete on public.ordenes_trabajo to authenticated;
grant select, insert, delete on public.orden_fotos to authenticated;

alter table public.ordenes_trabajo enable row level security;
alter table public.orden_fotos enable row level security;

drop policy if exists "ordenes_cliente_lectura_propia" on public.ordenes_trabajo;
create policy "ordenes_cliente_lectura_propia"
  on public.ordenes_trabajo for select
  to authenticated
  using (cliente_id = auth.uid());

drop policy if exists "ordenes_cliente_crear_solicitud" on public.ordenes_trabajo;
create policy "ordenes_cliente_crear_solicitud"
  on public.ordenes_trabajo for insert
  to authenticated
  with check (cliente_id = auth.uid() and estado = 'ingresado');

drop policy if exists "ordenes_cliente_borrar_solicitud_inicial" on public.ordenes_trabajo;
create policy "ordenes_cliente_borrar_solicitud_inicial"
  on public.ordenes_trabajo for delete
  to authenticated
  using (cliente_id = auth.uid() and estado = 'ingresado');

drop policy if exists "orden_fotos_cliente_lectura_propia" on public.orden_fotos;
create policy "orden_fotos_cliente_lectura_propia"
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

drop policy if exists "orden_fotos_cliente_agregar_solicitud" on public.orden_fotos;
create policy "orden_fotos_cliente_agregar_solicitud"
  on public.orden_fotos for insert
  to authenticated
  with check (
    subido_por = auth.uid()
    and tipo = 'antes'
    and exists (
      select 1
      from public.ordenes_trabajo orden
      where orden.id = orden_fotos.orden_id
        and orden.cliente_id = auth.uid()
        and orden.estado = 'ingresado'
        and orden_fotos.storage_path like orden.id::text || '/antes/%'
    )
  );

insert into storage.buckets (id, name, public)
values ('ordenes-fotos', 'ordenes-fotos', false)
on conflict (id) do nothing;

drop policy if exists "ordenes_fotos_cliente_leer_propias" on storage.objects;
create policy "ordenes_fotos_cliente_leer_propias"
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

drop policy if exists "ordenes_fotos_cliente_subir_solicitud" on storage.objects;
create policy "ordenes_fotos_cliente_subir_solicitud"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'ordenes-fotos'
    and exists (
      select 1
      from public.ordenes_trabajo orden
      where orden.id::text = split_part(name, '/', 1)
        and orden.cliente_id = auth.uid()
        and orden.estado = 'ingresado'
    )
  );

drop policy if exists "ordenes_fotos_cliente_borrar_solicitud" on storage.objects;
create policy "ordenes_fotos_cliente_borrar_solicitud"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'ordenes-fotos'
    and exists (
      select 1
      from public.ordenes_trabajo orden
      where orden.id::text = split_part(name, '/', 1)
        and orden.cliente_id = auth.uid()
        and orden.estado = 'ingresado'
    )
  );
