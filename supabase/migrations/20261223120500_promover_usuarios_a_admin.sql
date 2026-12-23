create or replace function public.promover_usuario_a_admin(p_usuario_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.es_admin_taller() then
    raise exception using
      errcode = '42501',
      message = 'Solo un administrador puede asignar el rol de administrador.';
  end if;

  if p_usuario_id is null then
    raise exception using
      errcode = '22023',
      message = 'Se requiere el identificador de un usuario.';
  end if;

  if p_usuario_id = auth.uid() then
    raise exception using
      errcode = '22023',
      message = 'No puedes modificar tu propio rol desde esta acción.';
  end if;

  update public.usuarios
  set rol = 'admin'
  where id = p_usuario_id;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'No se encontró el usuario seleccionado.';
  end if;
end;
$$;

revoke all on function public.promover_usuario_a_admin(uuid) from public;
grant execute on function public.promover_usuario_a_admin(uuid) to authenticated;
