-- =====================================================================
-- MOE · Migración 027 · Importación de datos históricos
--
-- Permite cargar cotizaciones, pagos y gastos de 2024-2025 (anteriores
-- a que MOE existiera) para que los KPIs de gerencia/reportes muestren
-- el histórico completo.
--
-- Reglas:
--   · Cada registro importado lleva fuente='import_historico'
--   · Los registros históricos APARECEN en KPIs y reportes
--   · Los registros históricos NO aparecen en alertas operativas
--     (cartera vencida, OS pendientes, eventos próximos) — eso se filtra
--     en la UI
--   · El estado de las cotizaciones históricas siempre queda como
--     VENDIDO+finalizado o PERDIDO+finalizado
--   · Los pagos históricos quedan como validado=true automáticamente
--     (no requieren revalidación)
--   · Los gastos históricos quedan como estado=conciliada
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Columna "fuente" en las 3 tablas
-- ---------------------------------------------------------------------
alter table public.cotizaciones add column if not exists fuente text default 'app';
alter table public.pagos add column if not exists fuente text default 'app';
alter table public.gastos_solicitudes add column if not exists fuente text default 'app';

create index if not exists idx_cotizaciones_fuente on public.cotizaciones (fuente)
  where fuente <> 'app';
create index if not exists idx_pagos_fuente on public.pagos (fuente)
  where fuente <> 'app';
create index if not exists idx_gastos_fuente on public.gastos_solicitudes (fuente)
  where fuente <> 'app';

-- ---------------------------------------------------------------------
-- 2) Helper: roles autorizados a importar
-- ---------------------------------------------------------------------
create or replace function public._puede_importar_historico()
returns boolean
language sql security definer set search_path = public
as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid()
      and role_id in ('gerencia_general', 'asistente_contable',
                      'contador_externo', 'coord_admin_financiero')
      and activo = true
  );
$$;

-- ---------------------------------------------------------------------
-- 3) RPC: importar 1 cotización histórica (con su item dummy)
-- ---------------------------------------------------------------------
create or replace function public.importar_cotizacion_historica(p_data jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_id      uuid;
  v_numero  text;
  v_total   numeric;
begin
  if not public._puede_importar_historico() then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  v_numero := coalesce(
    nullif(p_data->>'numero', ''),
    'HIST-' || coalesce(extract(year from nullif(p_data->>'fecha_evento','')::date)::text, '0000') ||
      '-' || lpad(floor(random() * 100000)::text, 5, '0')
  );

  v_total := nullif(p_data->>'total_vendido', '')::numeric;

  insert into public.cotizaciones (
    numero, version, tipo_documento, estado, finalizado,
    razon_social, tipo_persona, tipo_doc_id, numero_doc_id, tipo_cliente,
    contacto_nombre, contacto_telefono, contacto_email,
    fecha_evento, tipo_evento, direccion, ciudad,
    comercial_alias,
    numero_factura, fecha_factura, monto_facturado,
    fuente
  ) values (
    v_numero,
    coalesce((p_data->>'version')::int, 1),
    'COTIZACION',
    coalesce(nullif(p_data->>'estado', ''), 'VENDIDO'),
    true,
    p_data->>'razon_social',
    coalesce(nullif(p_data->>'tipo_persona', ''), 'JURIDICA'),
    coalesce(nullif(p_data->>'tipo_doc_id', ''), 'NIT'),
    p_data->>'numero_doc_id',
    coalesce(nullif(p_data->>'tipo_cliente', ''), 'Cliente Final'),
    p_data->>'contacto_nombre',
    p_data->>'contacto_telefono',
    p_data->>'contacto_email',
    nullif(p_data->>'fecha_evento', '')::date,
    p_data->>'tipo_evento',
    p_data->>'direccion',
    p_data->>'ciudad',
    p_data->>'comercial_alias',
    nullif(p_data->>'numero_factura', ''),
    nullif(p_data->>'fecha_factura', '')::date,
    nullif(p_data->>'monto_facturado', '')::numeric,
    'import_historico'
  ) returning id into v_id;

  -- Item dummy que cuadra con total_vendido para que calcTotal funcione
  if v_total is not null and v_total > 0 then
    insert into public.cotizacion_items (
      cotizacion_id, nombre, categoria, cantidad, dias, precio_base, precio_manual
    ) values (
      v_id,
      coalesce(nullif(p_data->>'concepto', ''), 'Servicios alquilados (histórico)'),
      'Histórico',
      1, 1, v_total, v_total
    );
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'numero', v_numero);
end;
$$;

grant execute on function public.importar_cotizacion_historica(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 4) RPC: importar 1 pago histórico (referencia a cotización por número)
-- ---------------------------------------------------------------------
create or replace function public.importar_pago_historico(p_data jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_id       uuid;
  v_cot_id   uuid;
  v_numero   text;
begin
  if not public._puede_importar_historico() then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  v_numero := p_data->>'numero_cotizacion';
  -- Buscar la cotización por número (histórica o no)
  select id into v_cot_id from public.cotizaciones
    where numero = v_numero
      and version = coalesce((p_data->>'version')::int, 1)
    limit 1;

  if v_cot_id is null then
    return jsonb_build_object('ok', false, 'error', 'COTIZACION_NO_ENCONTRADA',
      'detalle', 'No se encontró cotización con número ' || v_numero);
  end if;

  insert into public.pagos (
    cotizacion_id, tipo_pago, monto, fecha, metodo, banco, referencia,
    estado, validado, fuente
  ) values (
    v_cot_id,
    coalesce(nullif(p_data->>'tipo_pago', ''), 'ANTICIPO'),
    (p_data->>'monto')::numeric,
    nullif(p_data->>'fecha', '')::date,
    coalesce(nullif(p_data->>'metodo', ''), 'Transferencia'),
    nullif(p_data->>'banco', ''),
    nullif(p_data->>'referencia', ''),
    'validado',
    true,
    'import_historico'
  ) returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

grant execute on function public.importar_pago_historico(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 5) RPC: importar 1 gasto histórico
-- ---------------------------------------------------------------------
create or replace function public.importar_gasto_historico(p_data jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_id       uuid;
  v_cot_id   uuid;
  v_user_nombre text;
  v_centro   text;
begin
  if not public._puede_importar_historico() then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  select nombre into v_user_nombre from public.usuarios where id = auth.uid();
  v_centro := upper(coalesce(nullif(p_data->>'centro_costos', ''), 'GENERAL'));

  -- Si es centro de costos EVENTO, buscar la cotización
  if v_centro = 'EVENTO' and (p_data->>'numero_cotizacion') is not null then
    select id into v_cot_id from public.cotizaciones
      where numero = p_data->>'numero_cotizacion' limit 1;
  end if;

  insert into public.gastos_solicitudes (
    solicitante_id, solicitante_nombre, solicitante_rol,
    concepto, descripcion,
    proveedor_nombre, proveedor_nit,
    monto, categoria,
    centro_costos_tipo, cotizacion_id,
    estado,
    fecha_pago_real, banco_origen,
    fuente, creado_en
  ) values (
    auth.uid(),
    coalesce(v_user_nombre, 'Import histórico'),
    'asistente_contable',
    coalesce(nullif(p_data->>'concepto', ''), 'Gasto histórico'),
    p_data->>'descripcion',
    p_data->>'proveedor_nombre',
    p_data->>'proveedor_nit',
    (p_data->>'monto')::numeric,
    nullif(p_data->>'categoria', ''),
    v_centro,
    v_cot_id,
    'conciliada',
    nullif(p_data->>'fecha_pago', '')::date,
    nullif(p_data->>'banco_origen', ''),
    'import_historico',
    coalesce(nullif(p_data->>'fecha_pago', '')::timestamptz, now())
  ) returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

grant execute on function public.importar_gasto_historico(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 6) RPC: contadores de lo importado (para mostrar en la UI)
-- ---------------------------------------------------------------------
create or replace function public.contar_historico()
returns jsonb
language sql security definer set search_path = public
as $$
  select jsonb_build_object(
    'cotizaciones', (select count(*) from public.cotizaciones where fuente = 'import_historico'),
    'pagos', (select count(*) from public.pagos where fuente = 'import_historico'),
    'gastos', (select count(*) from public.gastos_solicitudes where fuente = 'import_historico'),
    'cotizaciones_app', (select count(*) from public.cotizaciones where fuente = 'app'),
    'pagos_app', (select count(*) from public.pagos where fuente = 'app'),
    'gastos_app', (select count(*) from public.gastos_solicitudes where fuente = 'app')
  );
$$;

grant execute on function public.contar_historico() to authenticated;

-- =====================================================================
-- Validación:
--   select public.contar_historico();
-- =====================================================================
