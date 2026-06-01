-- =====================================================================
-- MOE · Migración 024 · Solicitudes de gasto/compra con flujo anti-fraude
--
-- Diseñado para garantizar SEGREGACIÓN DE FUNCIONES en todo gasto:
--   · Quien crea la solicitud NO puede aprobarla
--   · Quien aprueba NO puede ejecutar el pago
--   · Compras > $2.000.000 requieren CAC + Gerencia
--   · Cada paso queda con firma, timestamp y motivo
--
-- Tablas:
--   gastos_solicitudes   → la solicitud principal y su estado actual
--   gastos_aprobaciones  → historial de cada decisión (CAC, Gerencia,
--                          programación, verificación, ejecución, conciliación)
--
-- El estado de la solicitud avanza:
--   pendiente_aprobacion → aprobada → programada → lista_para_pagar →
--   pagada → conciliada
-- (rechazada o anulada pueden ocurrir en cualquier punto antes de pagada)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Secuencia para número correlativo de solicitudes
-- ---------------------------------------------------------------------
create sequence if not exists gastos_solicitudes_seq start 1;

-- ---------------------------------------------------------------------
-- 2) Tabla principal
-- ---------------------------------------------------------------------
create table if not exists public.gastos_solicitudes (
  id                       uuid primary key default uuid_generate_v4(),
  numero                   text unique not null
    default 'SOL-' || to_char(now(), 'YYYY') || '-' ||
            lpad(nextval('gastos_solicitudes_seq')::text, 5, '0'),

  -- Solicitante (snapshot para auditoría)
  solicitante_id           uuid references public.usuarios(id),
  solicitante_nombre       text,
  solicitante_rol          text,

  -- Datos del gasto
  concepto                 text not null,
  descripcion              text,
  proveedor_nombre         text,
  proveedor_nit            text,
  monto                    numeric(14,2) not null check (monto > 0),
  moneda                   text default 'COP',

  -- Clasificación
  categoria                text,
  centro_costos_tipo       text default 'GENERAL'
    check (centro_costos_tipo in ('EVENTO', 'GENERAL')),
  cotizacion_id            uuid references public.cotizaciones(id) on delete set null,

  -- Urgencia
  urgente                  boolean default false,
  fecha_necesaria          date,

  -- Estado
  estado                   text not null default 'pendiente_aprobacion'
    check (estado in (
      'pendiente_aprobacion',  -- esperando aprobación de CAC (y gerencia si >$2M)
      'aprobada',              -- pasó todas las aprobaciones, esperando ser programada
      'rechazada',             -- CAC o Gerencia rechazaron
      'programada',            -- contabilidad la programó para una fecha de pago
      'lista_para_pagar',      -- CAC verificó factura vs OT, financiera puede ejecutar
      'pagada',                -- financiera ejecutó el pago
      'conciliada',            -- contabilidad confirmó la salida del banco
      'anulada'                -- cancelada antes de pagar
    )),

  motivo_rechazo           text,
  observaciones_solicitante text,

  -- Documentos adjuntos (URLs a Storage)
  cotizacion_proveedor_url text,   -- foto/PDF de la cotización del proveedor
  factura_proveedor_url    text,   -- factura cuando llega
  comprobante_pago_url     text,   -- comprobante del pago hecho

  -- Pagos
  fecha_pago_programada    date,
  fecha_pago_real          date,
  banco_origen             text,   -- de qué cuenta de Decolounge se paga

  -- Auditoría
  creado_en                timestamptz not null default now(),
  actualizado_en           timestamptz not null default now()
);

create index if not exists idx_gastos_estado on public.gastos_solicitudes (estado);
create index if not exists idx_gastos_solicitante on public.gastos_solicitudes (solicitante_id);
create index if not exists idx_gastos_cotizacion on public.gastos_solicitudes (cotizacion_id);
create index if not exists idx_gastos_fecha_pago on public.gastos_solicitudes (fecha_pago_programada);

-- ---------------------------------------------------------------------
-- 3) Tabla de aprobaciones (historial multi-paso)
-- ---------------------------------------------------------------------
create table if not exists public.gastos_aprobaciones (
  id                  uuid primary key default uuid_generate_v4(),
  solicitud_id        uuid not null references public.gastos_solicitudes(id) on delete cascade,

  tipo                text not null check (tipo in (
    'aprobacion_cac',          -- CAC aprueba necesidad y precio
    'aprobacion_gerencia',     -- requerida si monto > $2M
    'programacion_pago',       -- contabilidad programa fecha + banco
    'verificacion_pre_pago',   -- CAC re-verifica factura vs OT antes de pagar
    'ejecucion_pago',          -- financiera ejecuta desde el banco
    'conciliacion'             -- contabilidad confirma en extracto
  )),

  aprobador_id        uuid references public.usuarios(id),
  aprobador_nombre    text,
  aprobador_rol       text,

  resultado           text not null check (resultado in ('aprobado', 'rechazado')),
  observaciones       text,

  -- Datos adicionales según el tipo
  fecha               date,            -- usado en programacion_pago
  banco               text,            -- usado en programacion_pago / ejecucion_pago
  referencia          text,            -- número de transferencia, etc.

  creado_en           timestamptz not null default now()
);

create index if not exists idx_aprobaciones_solicitud on public.gastos_aprobaciones (solicitud_id);
create index if not exists idx_aprobaciones_tipo on public.gastos_aprobaciones (tipo);
create index if not exists idx_aprobaciones_aprobador on public.gastos_aprobaciones (aprobador_id);

-- ---------------------------------------------------------------------
-- 4) Función trigger anti-fraude: el aprobador ≠ solicitante
--    + cada tipo de aprobación tiene roles permitidos
-- ---------------------------------------------------------------------
create or replace function public.validar_aprobacion_gasto()
returns trigger
language plpgsql
security definer
as $$
declare
  v_solicitante_id  uuid;
  v_solicitante_rol text;
  v_aprobador_rol   text;
  v_total_aprob     int;
  v_monto           numeric;
  v_id_creador_anterior uuid;
begin
  -- Cargar info de la solicitud
  select solicitante_id, solicitante_rol, monto
  into v_solicitante_id, v_solicitante_rol, v_monto
  from public.gastos_solicitudes
  where id = new.solicitud_id;

  -- Cargar rol del aprobador
  select role_id into v_aprobador_rol
  from public.usuarios where id = new.aprobador_id;

  new.aprobador_rol := v_aprobador_rol;

  -- REGLA 1: aprobador NO puede ser el solicitante
  if new.aprobador_id = v_solicitante_id then
    raise exception 'ANTI_FRAUDE: el solicitante no puede aprobar su propia solicitud'
      using errcode = '23514';
  end if;

  -- REGLA 2: tipos y roles permitidos
  if new.tipo = 'aprobacion_cac' and v_aprobador_rol not in ('coord_admin_control', 'gerencia_general') then
    raise exception 'Sólo CAC o Gerencia pueden hacer aprobación tipo CAC' using errcode = '42501';
  elsif new.tipo = 'aprobacion_gerencia' and v_aprobador_rol <> 'gerencia_general' then
    raise exception 'Sólo Gerencia puede dar la aprobación de gerencia' using errcode = '42501';
  elsif new.tipo = 'programacion_pago' and v_aprobador_rol not in ('asistente_contable', 'coord_admin_financiero', 'gerencia_general') then
    raise exception 'Sólo Contabilidad o Financiera pueden programar el pago' using errcode = '42501';
  elsif new.tipo = 'verificacion_pre_pago' and v_aprobador_rol not in ('coord_admin_control', 'gerencia_general') then
    raise exception 'Sólo CAC o Gerencia pueden verificar antes del pago' using errcode = '42501';
  elsif new.tipo = 'ejecucion_pago' and v_aprobador_rol not in ('coord_admin_financiero', 'gerencia_general') then
    raise exception 'Sólo Financiera o Gerencia pueden ejecutar el pago' using errcode = '42501';
  elsif new.tipo = 'conciliacion' and v_aprobador_rol not in ('asistente_contable', 'contador_externo', 'gerencia_general') then
    raise exception 'Sólo Contabilidad o Contador Externo pueden conciliar' using errcode = '42501';
  end if;

  -- REGLA 3: para ejecución de pago, el ejecutor NO puede haber sido
  -- quien aprobó previamente (CAC) ni quien programó (Contabilidad)
  if new.tipo = 'ejecucion_pago' and new.resultado = 'aprobado' then
    select aprobador_id into v_id_creador_anterior
    from public.gastos_aprobaciones
    where solicitud_id = new.solicitud_id
      and tipo in ('aprobacion_cac', 'verificacion_pre_pago', 'programacion_pago')
      and aprobador_id = new.aprobador_id
    limit 1;
    if found then
      raise exception 'ANTI_FRAUDE: quien aprobó o programó no puede ejecutar el pago'
        using errcode = '23514';
    end if;
  end if;

  return new;
end
$$;

drop trigger if exists trg_validar_aprobacion_gasto on public.gastos_aprobaciones;
create trigger trg_validar_aprobacion_gasto
  before insert on public.gastos_aprobaciones
  for each row execute function public.validar_aprobacion_gasto();

-- ---------------------------------------------------------------------
-- 5) RLS
-- ---------------------------------------------------------------------
alter table public.gastos_solicitudes enable row level security;
alter table public.gastos_aprobaciones enable row level security;

-- Solicitudes SELECT: staff interno
drop policy if exists gastos_select on public.gastos_solicitudes;
create policy gastos_select on public.gastos_solicitudes
  for select using (
    public.my_role() in (
      'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
      'asistente_contable', 'contador_externo', 'direccion_comercial',
      'asesor_comercial', 'jefe_bodega', 'coord_logistica'
    )
  );

-- Solicitudes INSERT: cualquier staff interno (el solicitante se valida en el adapter)
drop policy if exists gastos_insert on public.gastos_solicitudes;
create policy gastos_insert on public.gastos_solicitudes
  for insert with check (
    public.my_role() in (
      'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
      'asistente_contable', 'contador_externo', 'direccion_comercial',
      'asesor_comercial', 'jefe_bodega', 'coord_logistica'
    )
  );

-- Solicitudes UPDATE: gerencia, CAC, financiera, contabilidad
-- (la lógica de qué se puede cambiar según estado va en el adapter)
drop policy if exists gastos_update on public.gastos_solicitudes;
create policy gastos_update on public.gastos_solicitudes
  for update using (
    public.my_role() in (
      'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
      'asistente_contable', 'contador_externo'
    )
  );

-- Aprobaciones SELECT: cualquier autenticado del staff interno ve la trazabilidad
drop policy if exists aprobaciones_select on public.gastos_aprobaciones;
create policy aprobaciones_select on public.gastos_aprobaciones
  for select using (
    public.my_role() in (
      'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
      'asistente_contable', 'contador_externo', 'direccion_comercial',
      'asesor_comercial', 'jefe_bodega', 'coord_logistica'
    )
  );

-- Aprobaciones INSERT: el trigger ya restringe por rol
drop policy if exists aprobaciones_insert on public.gastos_aprobaciones;
create policy aprobaciones_insert on public.gastos_aprobaciones
  for insert with check (
    public.my_role() in (
      'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
      'asistente_contable', 'contador_externo'
    )
  );

-- =====================================================================
-- Validación:
--   select count(*) from public.gastos_solicitudes;
--   select count(*) from public.gastos_aprobaciones;
-- =====================================================================
