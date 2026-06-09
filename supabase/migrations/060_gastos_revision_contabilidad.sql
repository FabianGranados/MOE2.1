-- =====================================================================
-- MOE · Nuevo paso "Revisión contabilidad" en el flujo de gastos
-- =====================================================================
-- El comercial consigue la cotización del proveedor (vía WhatsApp) y se la
-- pasa a contabilidad. Contabilidad registra la solicitud y luego un segundo
-- miembro de contabilidad VALIDA al proveedor (RUT / Cámara de Comercio /
-- estado tributario) antes de que la solicitud llegue a CAC.
--
-- Orden del flujo:
--   revision_contabilidad → aprobacion_cac → [aprobacion_gerencia] →
--   programacion_pago → verificacion_pre_pago → ejecucion_pago → conciliacion
-- =====================================================================

-- 1) Permitir el nuevo tipo de aprobación
alter table public.gastos_aprobaciones
  drop constraint if exists gastos_aprobaciones_tipo_check;

alter table public.gastos_aprobaciones
  add constraint gastos_aprobaciones_tipo_check
  check (tipo in (
    'revision_contabilidad',   -- contabilidad valida documentos del proveedor
    'aprobacion_cac',
    'aprobacion_gerencia',
    'programacion_pago',
    'verificacion_pre_pago',
    'ejecucion_pago',
    'conciliacion'
  ));

-- 2) Capturar quién originó la compra (el comercial que pidió la cotización)
alter table public.gastos_solicitudes
  add column if not exists solicitado_por text;

-- 3) Actualizar el trigger anti-fraude para incluir el nuevo paso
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
  if new.tipo = 'revision_contabilidad' and v_aprobador_rol not in ('asistente_contable', 'coord_admin_financiero', 'contador_externo', 'gerencia_general') then
    raise exception 'Sólo Contabilidad o Gerencia pueden hacer la revisión de contabilidad' using errcode = '42501';
  elsif new.tipo = 'aprobacion_cac' and v_aprobador_rol not in ('coord_admin_control', 'gerencia_general') then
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
