-- =====================================================================
-- MOE · Migración 061 · Chat interno del staff (DMs persona a persona)
--
-- Cualquier persona del staff puede escribirle a otra (contabilidad ↔
-- comercial ↔ CAC ↔ gerencia ↔ bodega…). Los CLIENTES no participan. Cada
-- hilo es la pareja (de_id, para_id) en ambos sentidos.
-- =====================================================================

create table if not exists public.mensajes_internos (
  id         uuid primary key default uuid_generate_v4(),
  de_id      uuid not null references public.usuarios(id) on delete cascade,
  para_id    uuid not null references public.usuarios(id) on delete cascade,
  texto      text not null,
  leido      boolean not null default false,
  creado_en  timestamptz not null default now()
);
create index if not exists idx_msgint_pareja on public.mensajes_internos (de_id, para_id, creado_en);
create index if not exists idx_msgint_para   on public.mensajes_internos (para_id, leido);

alter table public.mensajes_internos enable row level security;

drop policy if exists msgint_select on public.mensajes_internos;
create policy msgint_select on public.mensajes_internos for select using (
  public.my_role() <> 'cliente' and (de_id = auth.uid() or para_id = auth.uid())
);
drop policy if exists msgint_insert on public.mensajes_internos;
create policy msgint_insert on public.mensajes_internos for insert with check (
  public.my_role() <> 'cliente' and de_id = auth.uid()
);
drop policy if exists msgint_update on public.mensajes_internos;
create policy msgint_update on public.mensajes_internos for update using (
  public.my_role() <> 'cliente' and para_id = auth.uid()
);

do $$
begin
  alter publication supabase_realtime add table public.mensajes_internos;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- Directorio del staff (para elegir a quién escribir). Excluye clientes.
create or replace function public.usuarios_staff()
returns table (id uuid, nombre text, rol text, alias text)
language sql security definer set search_path = public as $$
  select u.id, u.nombre, u.role_id, u.alias
  from public.usuarios u
  where u.activo = true and u.role_id <> 'cliente'
  order by u.nombre
$$;
grant execute on function public.usuarios_staff() to authenticated;
