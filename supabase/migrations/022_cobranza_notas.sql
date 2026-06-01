-- =====================================================================
-- MOE · Migración 022 · Notas de cobranza
--
-- Almacena el historial de gestión de cobranza para cada cotización:
-- cada vez que contabilidad/comercial contacta al cliente, registra
-- una nota con tipo, texto, y (opcional) fecha prometida de pago.
--
-- Sirve para:
--   · Saber cuándo fue el último contacto con un cliente moroso
--   · Tener evidencia de gestión (importante legalmente)
--   · Reactivar al cliente con base en el histórico
--   · Ver compromisos de pago vencidos
-- =====================================================================

create table if not exists public.cobranza_notas (
  id              uuid primary key default uuid_generate_v4(),
  cotizacion_id   uuid not null references public.cotizaciones(id) on delete cascade,
  tipo            text not null check (tipo in (
    'contacto',        -- llamada/WhatsApp realizada
    'promesa_pago',    -- el cliente prometió pagar el día X
    'no_responde',     -- intento sin respuesta
    'rechazo',         -- cliente se niega a pagar
    'nota'             -- comentario interno
  )),
  texto           text,
  fecha_prometida date,            -- sólo aplica si tipo='promesa_pago'
  creado_por      uuid references public.usuarios(id),
  creado_por_nombre text,
  creado_en       timestamptz not null default now()
);

create index if not exists idx_cobranza_notas_cotizacion
  on public.cobranza_notas (cotizacion_id);

create index if not exists idx_cobranza_notas_fecha
  on public.cobranza_notas (creado_en desc);

alter table public.cobranza_notas enable row level security;

-- SELECT: staff interno (financiero, contable, comercial) ve todas las notas
drop policy if exists cobranza_notas_select on public.cobranza_notas;
create policy cobranza_notas_select on public.cobranza_notas
  for select using (
    public.my_role() in (
      'gerencia_general', 'asistente_contable', 'contador_externo',
      'coord_admin_financiero', 'coord_admin_control',
      'direccion_comercial', 'asesor_comercial'
    )
  );

-- INSERT: mismos roles registran su gestión
drop policy if exists cobranza_notas_insert on public.cobranza_notas;
create policy cobranza_notas_insert on public.cobranza_notas
  for insert with check (
    public.my_role() in (
      'gerencia_general', 'asistente_contable', 'contador_externo',
      'coord_admin_financiero', 'coord_admin_control',
      'direccion_comercial', 'asesor_comercial'
    )
  );

-- =====================================================================
-- Validación:
--   select count(*) from public.cobranza_notas;  -- 0
-- =====================================================================
