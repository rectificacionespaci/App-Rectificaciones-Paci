drop policy if exists "modulos_eliminacion_admin" on public.modulos_gestion;
create policy "modulos_eliminacion_admin"
  on public.modulos_gestion for delete
  to authenticated
  using ((select public.es_admin_taller()));

grant delete on public.modulos_gestion to authenticated;
