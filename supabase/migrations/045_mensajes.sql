-- =====================================================================
-- MOE · Migración 045 · Mensajería por evento (chat cliente ↔ comercial)
--
-- ADITIVA Y AISLADA: tabla nueva, no toca nada existente.
--
-- Cada mensaje vive anclado a una cotización/evento y a un CANAL:
--   · 'cliente'  → conversación visible para el cliente y su comercial
--   · 'interno'  → solo personal de Decolounge (el cliente NUNCA lo ve)
-- En esta fase se usa solo 'cliente'; 'interno' queda listo para activarse
-- después sin rehacer nada.
--
-- Gerencia/dirección/admin ven todo; el asesor ve los suyos; el cliente ve
-- solo su propio hilo del canal 'cliente'.
-- =====================================================================

create table if not exists public.mensajes (
  id            uuid primary key default uuid_generate_v4(),
  cotizacion_id uuid not null references public.cotizaciones(id) on delete cascade,
  canal         text not null default 'cliente' check (canal in ('cliente', 'interno')),
  autor_id      uuid references public.usuarios(id) on delete set null,
  autor_nombre  text,          -- denormalizado (el cliente no puede leer usuarios)
  autor_rol     text,
  texto         text not null,
  leido         boolean not null default false,
  creado_en     timestamptz not null default now()
);

create index if not exists idx_mensajes_hilo on public.mensajes (cotizacion_id, canal, creado_en);

alter table public.mensajes enable row level security;

-- Roles internos con visión amplia (los mismos que ya ven las cotizaciones).
-- SELECT
create policy mensajes_select_staff on public.mensajes for select using (
  public.my_role() = any (array['gerencia_general','direccion_comercial','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo','jefe_bodega','coord_logistica'])
  or (public.my_role() = 'asesor_comercial' and exists (
    select 1 from public.cotizaciones c where c.id = mensajes.cotizacion_id and c.comercial_id = auth.uid()
  ))
);
create policy mensajes_select_cliente on public.mensajes for select using (
  public.my_role() = 'cliente' and canal = 'cliente' and exists (
    select 1 from public.cotizaciones c
    where c.id = mensajes.cotizacion_id and lower(c.contacto_email) = public.email_cliente_logueado()
  )
);

-- INSERT
create policy mensajes_insert_cliente on public.mensajes for insert with check (
  public.my_role() = 'cliente' and canal = 'cliente' and autor_id = auth.uid() and exists (
    select 1 from public.cotizaciones c
    where c.id = cotizacion_id and lower(c.contacto_email) = public.email_cliente_logueado()
  )
);
create policy mensajes_insert_staff on public.mensajes for insert with check (
  autor_id = auth.uid() and (
    public.my_role() = any (array['gerencia_general','direccion_comercial','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo','jefe_bodega','coord_logistica'])
    or (public.my_role() = 'asesor_comercial' and exists (
      select 1 from public.cotizaciones c where c.id = cotizacion_id and c.comercial_id = auth.uid()
    ))
  )
);

-- UPDATE (solo para marcar 'leido')
create policy mensajes_update_staff on public.mensajes for update using (
  public.my_role() = any (array['gerencia_general','direccion_comercial','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo','jefe_bodega','coord_logistica'])
  or (public.my_role() = 'asesor_comercial' and exists (
    select 1 from public.cotizaciones c where c.id = mensajes.cotizacion_id and c.comercial_id = auth.uid()
  ))
);
create policy mensajes_update_cliente on public.mensajes for update using (
  public.my_role() = 'cliente' and canal = 'cliente' and exists (
    select 1 from public.cotizaciones c
    where c.id = mensajes.cotizacion_id and lower(c.contacto_email) = public.email_cliente_logueado()
  )
);

-- Activar tiempo real (mensajes en vivo). Idempotente.
do $$
begin
  alter publication supabase_realtime add table public.mensajes;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
