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

alter table public.usuarios enable row level security;

drop policy if exists "usuarios_lectura_personal" on public.usuarios;
create policy "usuarios_lectura_personal"
  on public.usuarios for select
  to authenticated
  using ((select public.es_personal_taller()));
