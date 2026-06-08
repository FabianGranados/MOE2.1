-- =====================================================================
-- MOE · Migración 051 · Canal general de chat cliente ↔ comercial
--
-- Antes: cada hilo de mensajes vivía atado a UNA cotización
-- (mensajes.cotizacion_id NOT NULL). Problema: el comercial solo veía los
-- mensajes si entraba justo a esa cotización, y el cliente terminaba con un
-- hilo distinto por cada cotización.
--
-- Ahora: la conversación es UNA SOLA por par (comercial, cliente), sin
-- importar la cotización ("hilo limpio", estilo WhatsApp). Se accede desde
-- una burbuja flotante global.
--
-- Estrategia ADITIVA y sin pérdida:
--   · cotizacion_id pasa a ser opcional (los mensajes nuevos no lo usan).
--   · se agregan comercial_id + cliente_email, que definen el hilo.
--   · los mensajes existentes se "doblan" al hilo general copiando el
--     comercial y el correo del cliente desde su cotización original.
-- =====================================================================

-- 1) Columnas nuevas y cotizacion_id opcional --------------------------
alter table public.mensajes
  add column if not exists comercial_id  uuid references public.usuarios(id) on delete set null,
  add column if not exists cliente_email text;

alter table public.mensajes
  alter column cotizacion_id drop not null;

-- 2) Backfill: cada mensaje viejo hereda el par (comercial, cliente) de
--    su cotización, para que aparezca en el hilo general unificado.
update public.mensajes m
set comercial_id  = c.comercial_id,
    cliente_email = lower(c.contacto_email)
from public.cotizaciones c
where m.cotizacion_id = c.id
  and (m.comercial_id is null or m.cliente_email is null);

-- 3) Índice del hilo general ------------------------------------------
create index if not exists idx_mensajes_hilo_general
  on public.mensajes (comercial_id, cliente_email, canal, creado_en);

-- 4) RLS: reescribir políticas para que operen sobre el par -----------
drop policy if exists mensajes_select_staff   on public.mensajes;
drop policy if exists mensajes_select_cliente on public.mensajes;
drop policy if exists mensajes_insert_cliente on public.mensajes;
drop policy if exists mensajes_insert_staff   on public.mensajes;
drop policy if exists mensajes_update_staff   on public.mensajes;
drop policy if exists mensajes_update_cliente on public.mensajes;

-- SELECT --------------------------------------------------------------
-- Personal con visión amplia ve todo; el asesor ve los hilos donde él es
-- el comercial; el cliente ve su propio hilo del canal 'cliente'.
create policy mensajes_select_staff on public.mensajes for select using (
  public.my_role() = any (array['gerencia_general','direccion_comercial','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo','jefe_bodega','coord_logistica'])
  or (public.my_role() = 'asesor_comercial' and comercial_id = auth.uid())
);
create policy mensajes_select_cliente on public.mensajes for select using (
  public.my_role() = 'cliente' and canal = 'cliente'
  and cliente_email = public.email_cliente_logueado()
);

-- INSERT --------------------------------------------------------------
-- El cliente solo puede escribirle a un comercial con el que YA tiene al
-- menos una cotización (evita que invente destinatarios).
create policy mensajes_insert_cliente on public.mensajes for insert with check (
  public.my_role() = 'cliente' and canal = 'cliente'
  and autor_id = auth.uid()
  and cliente_email = public.email_cliente_logueado()
  and exists (
    select 1 from public.cotizaciones c
    where lower(c.contacto_email) = public.email_cliente_logueado()
      and c.comercial_id = mensajes.comercial_id
  )
);
-- El asesor solo escribe en hilos suyos y de clientes con los que tiene
-- cotización. El personal amplio puede insertar en cualquier hilo.
create policy mensajes_insert_staff on public.mensajes for insert with check (
  autor_id = auth.uid() and (
    public.my_role() = any (array['gerencia_general','direccion_comercial','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo','jefe_bodega','coord_logistica'])
    or (
      public.my_role() = 'asesor_comercial'
      and comercial_id = auth.uid()
      and exists (
        select 1 from public.cotizaciones c
        where c.comercial_id = auth.uid()
          and lower(c.contacto_email) = mensajes.cliente_email
      )
    )
  )
);

-- UPDATE (solo para marcar 'leido') -----------------------------------
create policy mensajes_update_staff on public.mensajes for update using (
  public.my_role() = any (array['gerencia_general','direccion_comercial','coord_admin_control','coord_admin_financiero','asistente_contable','contador_externo','jefe_bodega','coord_logistica'])
  or (public.my_role() = 'asesor_comercial' and comercial_id = auth.uid())
);
create policy mensajes_update_cliente on public.mensajes for update using (
  public.my_role() = 'cliente' and canal = 'cliente'
  and cliente_email = public.email_cliente_logueado()
);
