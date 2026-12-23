drop policy if exists "ordenes_cliente_crear_solicitud" on public.ordenes_trabajo;
drop policy if exists "ordenes_cliente_borrar_solicitud_inicial" on public.ordenes_trabajo;
drop policy if exists "orden_fotos_cliente_agregar_solicitud" on public.orden_fotos;
drop policy if exists "ordenes_fotos_cliente_subir_solicitud" on storage.objects;
drop policy if exists "ordenes_fotos_cliente_borrar_solicitud" on storage.objects;

drop policy if exists "ordenes_solo_personal_insertar" on public.ordenes_trabajo;
create policy "ordenes_solo_personal_insertar"
  on public.ordenes_trabajo as restrictive for insert
  to authenticated
  with check ((select public.es_personal_taller()));

drop policy if exists "ordenes_solo_personal_actualizar" on public.ordenes_trabajo;
create policy "ordenes_solo_personal_actualizar"
  on public.ordenes_trabajo as restrictive for update
  to authenticated
  using ((select public.es_personal_taller()))
  with check ((select public.es_personal_taller()));

drop policy if exists "ordenes_solo_personal_borrar" on public.ordenes_trabajo;
create policy "ordenes_solo_personal_borrar"
  on public.ordenes_trabajo as restrictive for delete
  to authenticated
  using ((select public.es_personal_taller()));

drop policy if exists "orden_fotos_personal_lectura" on public.orden_fotos;
create policy "orden_fotos_personal_lectura"
  on public.orden_fotos for select
  to authenticated
  using ((select public.es_personal_taller()));

drop policy if exists "orden_fotos_personal_agregar" on public.orden_fotos;
create policy "orden_fotos_personal_agregar"
  on public.orden_fotos for insert
  to authenticated
  with check (
    (select public.es_personal_taller())
    and exists (
      select 1
      from public.ordenes_trabajo orden
      where orden.id = orden_fotos.orden_id
    )
  );

drop policy if exists "orden_fotos_solo_personal_insertar" on public.orden_fotos;
create policy "orden_fotos_solo_personal_insertar"
  on public.orden_fotos as restrictive for insert
  to authenticated
  with check ((select public.es_personal_taller()));

drop policy if exists "orden_fotos_solo_personal_actualizar" on public.orden_fotos;
create policy "orden_fotos_solo_personal_actualizar"
  on public.orden_fotos as restrictive for update
  to authenticated
  using ((select public.es_personal_taller()))
  with check ((select public.es_personal_taller()));

drop policy if exists "orden_fotos_solo_personal_borrar" on public.orden_fotos;
create policy "orden_fotos_solo_personal_borrar"
  on public.orden_fotos as restrictive for delete
  to authenticated
  using ((select public.es_personal_taller()));

drop policy if exists "ordenes_fotos_personal_lectura" on storage.objects;
create policy "ordenes_fotos_personal_lectura"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'ordenes-fotos'
    and (select public.es_personal_taller())
  );

drop policy if exists "ordenes_fotos_personal_subir" on storage.objects;
create policy "ordenes_fotos_personal_subir"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'ordenes-fotos'
    and (select public.es_personal_taller())
    and exists (
      select 1
      from public.ordenes_trabajo orden
      where orden.id::text = split_part(name, '/', 1)
    )
  );

drop policy if exists "ordenes_fotos_solo_personal_insertar" on storage.objects;
create policy "ordenes_fotos_solo_personal_insertar"
  on storage.objects as restrictive for insert
  to authenticated
  with check ((select public.es_personal_taller()));

drop policy if exists "ordenes_fotos_solo_personal_actualizar" on storage.objects;
create policy "ordenes_fotos_solo_personal_actualizar"
  on storage.objects as restrictive for update
  to authenticated
  using ((select public.es_personal_taller()))
  with check ((select public.es_personal_taller()));

drop policy if exists "ordenes_fotos_solo_personal_borrar" on storage.objects;
create policy "ordenes_fotos_solo_personal_borrar"
  on storage.objects as restrictive for delete
  to authenticated
  using ((select public.es_personal_taller()));
