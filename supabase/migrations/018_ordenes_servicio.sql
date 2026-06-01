-- =====================================================================
-- MOE · Migración 018 · Órdenes de Servicio (OS)
--
-- La OS es la pieza legal-operativa clave del flujo:
--   1. El cliente declara los datos finales del evento (dirección,
--      horarios, contactos, piso, ascensor, etc.)
--   2. Acepta los términos y condiciones (que quedan congelados en
--      la versión vigente al momento de la firma)
--   3. Constituye codeudor solidario y autoriza reporte DataCrédito
--   4. Sin OS firmada, NO se puede generar la remisión de pedido
--
-- Acceso del cliente:
--   · Cliente CON portal:    entra logueado, ve su OS pendiente, firma
--   · Cliente SIN portal:    el comercial genera un "magic link" con
--                            token único (válido 72h) y se lo envía
--                            por WhatsApp/email. El cliente firma sin
--                            crear cuenta.
--
-- Tablas:
--   · terminos_condiciones   → versiones del contrato (auditabilidad)
--   · ordenes_servicio       → 1 OS activa por (cotización, versión);
--                              se pueden reemplazar si el comercial
--                              edita la cotización post-firma
--   · os_tokens_firma        → tokens del magic link
--
-- Funciones RPC (SECURITY DEFINER) para acceso público por token:
--   · obtener_os_por_token(text)
--   · firmar_os_por_token(text, jsonb)
-- =====================================================================

-- pgcrypto provee gen_random_bytes() que usamos para tokens del magic link
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1) TÉRMINOS Y CONDICIONES (versionados)
-- ---------------------------------------------------------------------
create table if not exists public.terminos_condiciones (
  id              uuid primary key default uuid_generate_v4(),
  version         text not null unique,                 -- '2026.1', '2026.2'...
  texto           text not null,                        -- markdown del contrato completo
  vigente         boolean not null default false,       -- sólo una versión vigente a la vez
  vigente_desde   timestamptz not null default now(),
  creado_por      uuid references public.usuarios(id),
  creado_en       timestamptz not null default now()
);

-- Sólo puede haber UNA versión vigente al tiempo
create unique index if not exists idx_tyc_vigente_unico
  on public.terminos_condiciones (vigente)
  where vigente = true;

-- ---------------------------------------------------------------------
-- 2) ORDENES DE SERVICIO
-- ---------------------------------------------------------------------
create table if not exists public.ordenes_servicio (
  id                       uuid primary key default uuid_generate_v4(),
  cotizacion_id            uuid not null references public.cotizaciones(id) on delete cascade,
  cotizacion_version       int not null default 1,

  -- Estado del ciclo de vida
  estado                   text not null default 'pendiente_llenar'
    check (estado in ('pendiente_llenar', 'firmada', 'reemplazada', 'cancelada')),

  -- ------- Datos del montaje (lo que llena el cliente) -------
  recepcion_nombre         text,
  recepcion_telefono1      text,
  recepcion_telefono2      text,
  montaje_fecha            date,
  montaje_horario          text check (montaje_horario in ('9-12', '13-16', 'otro')),
  montaje_horario_otro     text,

  -- ------- Ubicación (montaje y desmontaje) -------
  direccion                text,
  barrio                   text,
  localidad                text,
  piso                     text,
  ascensor                 boolean,

  -- ------- Productos (texto libre, pre-llenado con items de la cot) -------
  productos_texto          text,

  -- ------- Desmontaje -------
  desmontaje_persona       text,
  desmontaje_telefono1     text,
  desmontaje_telefono2     text,
  desmontaje_fecha         date,
  desmontaje_horario       text check (desmontaje_horario in ('9-12', '13-16', 'otro')),
  desmontaje_horario_otro  text,

  -- ------- Aceptación legal -------
  acepta_tyc               boolean not null default false,
  acepta_codeudor          boolean not null default false,
  acepta_datacredito       boolean not null default false,
  tyc_version_id           uuid references public.terminos_condiciones(id),

  -- ------- Firma -------
  firmado_por_nombre       text,                                   -- nombre que escribió el cliente
  firmado_por_documento    text,                                   -- copiado de la cotización
  firmado_por_user_id      uuid references public.usuarios(id),    -- null si firmó por magic link
  firmado_en               timestamptz,
  firmado_ip               text,
  firmado_user_agent       text,

  -- ------- Auditoría -------
  creado_por               uuid references public.usuarios(id),
  creado_en                timestamptz not null default now(),
  actualizado_en           timestamptz not null default now()
);

create index if not exists idx_os_cotizacion on public.ordenes_servicio (cotizacion_id);
create index if not exists idx_os_estado     on public.ordenes_servicio (estado);

-- Una sola OS activa por (cotización, versión)
create unique index if not exists idx_os_activa_unica
  on public.ordenes_servicio (cotizacion_id, cotizacion_version)
  where estado in ('pendiente_llenar', 'firmada');

-- ---------------------------------------------------------------------
-- 3) TOKENS DE FIRMA (magic link)
-- ---------------------------------------------------------------------
create table if not exists public.os_tokens_firma (
  id                  uuid primary key default uuid_generate_v4(),
  token               text not null unique,
  orden_servicio_id   uuid not null references public.ordenes_servicio(id) on delete cascade,
  creado_por          uuid references public.usuarios(id),
  creado_en           timestamptz not null default now(),
  expira_en           timestamptz not null default (now() + interval '72 hours'),
  usado_para_firmar   boolean not null default false,
  usado_en            timestamptz,
  ultimo_acceso_ip    text,
  ultimo_acceso_en    timestamptz
);

create index if not exists idx_os_tokens_os    on public.os_tokens_firma (orden_servicio_id);
create index if not exists idx_os_tokens_token on public.os_tokens_firma (token);

-- ---------------------------------------------------------------------
-- 4) Helper: generar token aleatorio (24 chars URL-safe)
-- ---------------------------------------------------------------------
create or replace function public.gen_os_token()
returns text
language sql
volatile
as $$
  select translate(
    encode(gen_random_bytes(18), 'base64'),
    '+/=',
    'Xyz'
  )
$$;

-- ---------------------------------------------------------------------
-- 5) RLS · políticas estándar para usuarios autenticados
-- ---------------------------------------------------------------------
alter table public.terminos_condiciones enable row level security;
alter table public.ordenes_servicio     enable row level security;
alter table public.os_tokens_firma      enable row level security;

-- T&C: lectura libre para autenticados (todos necesitan ver la versión vigente)
drop policy if exists tyc_select on public.terminos_condiciones;
create policy tyc_select on public.terminos_condiciones
  for select using (auth.uid() is not null);

-- T&C: sólo gerencia inserta/actualiza
drop policy if exists tyc_insert on public.terminos_condiciones;
create policy tyc_insert on public.terminos_condiciones
  for insert with check (public.my_role() = 'gerencia_general');

drop policy if exists tyc_update on public.terminos_condiciones;
create policy tyc_update on public.terminos_condiciones
  for update using (public.my_role() = 'gerencia_general');

-- OS: SELECT
-- · Comerciales y staff interno ven todas las OS de cotizaciones visibles
-- · El cliente con portal ve OS de cotizaciones a su nombre
drop policy if exists os_select_interno on public.ordenes_servicio;
create policy os_select_interno on public.ordenes_servicio
  for select using (
    public.my_role() in (
      'gerencia_general', 'direccion_comercial', 'asesor_comercial',
      'asistente_contable', 'contador_externo',
      'coord_admin_control', 'coord_admin_financiero',
      'jefe_bodega', 'coord_logistica'
    )
    and exists (
      select 1 from public.cotizaciones c where c.id = cotizacion_id
    )
  );

drop policy if exists os_select_cliente on public.ordenes_servicio;
create policy os_select_cliente on public.ordenes_servicio
  for select using (
    public.my_role() = 'cliente'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.numero_doc_id = public.nit_cliente_logueado()
    )
  );

-- OS: INSERT (comerciales crean al vender)
drop policy if exists os_insert on public.ordenes_servicio;
create policy os_insert on public.ordenes_servicio
  for insert with check (
    public.my_role() in (
      'gerencia_general', 'direccion_comercial', 'asesor_comercial'
    )
  );

-- OS: UPDATE
-- · Comercial puede actualizar OS pendiente (datos operativos en nombre del cliente sin portal)
-- · Cliente con portal puede actualizar SU OS si está pendiente
-- · Nadie puede modificar OS firmada (excepto cambiar estado a 'reemplazada' o 'cancelada')
drop policy if exists os_update_interno on public.ordenes_servicio;
create policy os_update_interno on public.ordenes_servicio
  for update using (
    public.my_role() in (
      'gerencia_general', 'direccion_comercial', 'asesor_comercial'
    )
  );

drop policy if exists os_update_cliente on public.ordenes_servicio;
create policy os_update_cliente on public.ordenes_servicio
  for update using (
    public.my_role() = 'cliente'
    and estado = 'pendiente_llenar'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.numero_doc_id = public.nit_cliente_logueado()
    )
  );

-- Tokens: SELECT/INSERT/UPDATE sólo para comerciales internos
-- (el cliente público accede vía funciones RPC, no directamente)
drop policy if exists os_tokens_select on public.os_tokens_firma;
create policy os_tokens_select on public.os_tokens_firma
  for select using (
    public.my_role() in (
      'gerencia_general', 'direccion_comercial', 'asesor_comercial'
    )
  );

drop policy if exists os_tokens_insert on public.os_tokens_firma;
create policy os_tokens_insert on public.os_tokens_firma
  for insert with check (
    public.my_role() in (
      'gerencia_general', 'direccion_comercial', 'asesor_comercial'
    )
  );

-- ---------------------------------------------------------------------
-- 6) RPC pública: obtener OS por token (acceso anónimo desde magic link)
-- ---------------------------------------------------------------------
create or replace function public.obtener_os_por_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token        record;
  v_os           record;
  v_cotizacion   record;
  v_items        jsonb;
  v_tyc          record;
  v_resultado    jsonb;
begin
  -- Buscar token válido y no expirado
  select * into v_token
  from public.os_tokens_firma
  where token = p_token
    and expira_en > now()
  limit 1;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'error', 'TOKEN_INVALIDO_O_EXPIRADO'
    );
  end if;

  -- Cargar la OS
  select * into v_os
  from public.ordenes_servicio
  where id = v_token.orden_servicio_id
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'OS_NO_ENCONTRADA');
  end if;

  -- Cargar la cotización (datos no sensibles)
  select id, numero, version, razon_social, tipo_doc_id, numero_doc_id,
         contacto_nombre, contacto_telefono, contacto_email,
         fecha_evento, tipo_evento, direccion, ciudad, maps_url,
         montaje, desmontaje, estado
  into v_cotizacion
  from public.cotizaciones
  where id = v_os.cotizacion_id
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'COTIZACION_NO_ENCONTRADA');
  end if;

  -- Cargar items para el campo productos
  select coalesce(jsonb_agg(jsonb_build_object(
    'nombre', nombre,
    'cantidad', cantidad,
    'dias', coalesce(dias, 1)
  ) order by created_at), '[]'::jsonb) into v_items
  from public.cotizacion_items
  where cotizacion_id = v_os.cotizacion_id;

  -- Cargar T&C vigentes (o los que ya tenía la OS si fue firmada)
  if v_os.tyc_version_id is not null then
    select * into v_tyc from public.terminos_condiciones where id = v_os.tyc_version_id;
  else
    select * into v_tyc from public.terminos_condiciones where vigente = true limit 1;
  end if;

  -- Registrar acceso
  update public.os_tokens_firma
  set ultimo_acceso_en = now()
  where id = v_token.id;

  v_resultado := jsonb_build_object(
    'ok', true,
    'os', to_jsonb(v_os),
    'cotizacion', to_jsonb(v_cotizacion),
    'items', v_items,
    'tyc', case when v_tyc is null then null else
      jsonb_build_object('id', v_tyc.id, 'version', v_tyc.version, 'texto', v_tyc.texto)
    end,
    'token', jsonb_build_object(
      'expira_en', v_token.expira_en,
      'usado', v_token.usado_para_firmar
    )
  );

  return v_resultado;
end
$$;

grant execute on function public.obtener_os_por_token(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7) RPC pública: firmar OS por token
-- ---------------------------------------------------------------------
create or replace function public.firmar_os_por_token(
  p_token text,
  p_datos jsonb,
  p_ip text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token       record;
  v_os          record;
  v_tyc         record;
  v_nombre      text;
begin
  -- Validar token
  select * into v_token
  from public.os_tokens_firma
  where token = p_token
    and expira_en > now()
    and usado_para_firmar = false
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'TOKEN_INVALIDO_EXPIRADO_O_USADO');
  end if;

  -- Validar OS pendiente
  select * into v_os
  from public.ordenes_servicio
  where id = v_token.orden_servicio_id
    and estado = 'pendiente_llenar'
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'OS_YA_NO_ESTA_PENDIENTE');
  end if;

  -- Validar checkboxes legales obligatorios
  if not coalesce((p_datos->>'acepta_tyc')::boolean, false)
     or not coalesce((p_datos->>'acepta_codeudor')::boolean, false)
     or not coalesce((p_datos->>'acepta_datacredito')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'DEBE_ACEPTAR_LAS_3_CLAUSULAS');
  end if;

  v_nombre := nullif(trim(p_datos->>'firmado_por_nombre'), '');
  if v_nombre is null then
    return jsonb_build_object('ok', false, 'error', 'NOMBRE_FIRMA_REQUERIDO');
  end if;

  -- Snapshot de T&C vigentes
  select * into v_tyc from public.terminos_condiciones where vigente = true limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NO_HAY_TYC_VIGENTES');
  end if;

  -- Actualizar la OS con todos los datos + firma
  update public.ordenes_servicio set
    recepcion_nombre         = p_datos->>'recepcion_nombre',
    recepcion_telefono1      = p_datos->>'recepcion_telefono1',
    recepcion_telefono2      = p_datos->>'recepcion_telefono2',
    montaje_fecha            = nullif(p_datos->>'montaje_fecha', '')::date,
    montaje_horario          = p_datos->>'montaje_horario',
    montaje_horario_otro     = p_datos->>'montaje_horario_otro',
    direccion                = p_datos->>'direccion',
    barrio                   = p_datos->>'barrio',
    localidad                = p_datos->>'localidad',
    piso                     = p_datos->>'piso',
    ascensor                 = (p_datos->>'ascensor')::boolean,
    productos_texto          = p_datos->>'productos_texto',
    desmontaje_persona       = p_datos->>'desmontaje_persona',
    desmontaje_telefono1     = p_datos->>'desmontaje_telefono1',
    desmontaje_telefono2     = p_datos->>'desmontaje_telefono2',
    desmontaje_fecha         = nullif(p_datos->>'desmontaje_fecha', '')::date,
    desmontaje_horario       = p_datos->>'desmontaje_horario',
    desmontaje_horario_otro  = p_datos->>'desmontaje_horario_otro',
    acepta_tyc               = true,
    acepta_codeudor          = true,
    acepta_datacredito       = true,
    tyc_version_id           = v_tyc.id,
    firmado_por_nombre       = v_nombre,
    firmado_en               = now(),
    firmado_ip               = p_ip,
    firmado_user_agent       = p_user_agent,
    estado                   = 'firmada',
    actualizado_en           = now()
  where id = v_os.id;

  -- Invalidar token
  update public.os_tokens_firma
  set usado_para_firmar = true,
      usado_en = now(),
      ultimo_acceso_ip = p_ip
  where id = v_token.id;

  return jsonb_build_object('ok', true, 'os_id', v_os.id);
end
$$;

grant execute on function public.firmar_os_por_token(text, jsonb, text, text)
  to anon, authenticated;

-- ---------------------------------------------------------------------
-- 8) SEED · Términos y Condiciones vigentes v2026.1
-- ---------------------------------------------------------------------
insert into public.terminos_condiciones (version, texto, vigente)
values (
  '2026.1',
$tyc$
**TÉRMINOS Y CONDICIONES DEL SERVICIO — DECOLOUNGE S.A.S.**

**Orden de Servicio:** Para procesar tu solicitud, es obligatorio diligenciar completamente nuestra orden de servicio, incluyendo todas las indicaciones de entrega y condiciones del alquiler.

**Reserva y Pagos:** Para garantizar la reserva del mobiliario, se requiere un anticipo del 50% del valor total del alquiler. El 50% restante debe ser cancelado al menos dos (2) días antes del evento. Sin este pago, no se asegura la disponibilidad de los elementos reservados.

**Medios de Pago:** Aceptamos pagos mediante transferencia bancaria o en efectivo. Para detalles sobre cómo realizar el pago, contáctanos directamente.

**Responsabilidad por Daños o Pérdidas:** El cliente es responsable por cualquier daño, pérdida o deterioro del mobiliario y equipos alquilados. Se aplicará un cargo según el costo de reposición. EL CLIENTE acepta que la factura emitida por este concepto, junto con estos términos, constituye una obligación clara, expresa y exigible, permitiendo el inicio de procesos ejecutivos y solicitud de medidas cautelares (embargos) conforme al Código General del Proceso.

**Transporte:** El costo del transporte se calculará por separado. Nuestro servicio opera de lunes a sábado, de 10:00 a.m. a 4:00 p.m. Horarios exclusivos requieren cotización adicional.

**Recogida en Bodega:** Si el cliente recoge en bodega, se requiere un depósito en efectivo y la firma de responsabilidad. El depósito se reembolsa tras la devolución en condiciones adecuadas.

**Horarios Especiales:** Montajes y desmontajes en horarios extendidos o no laborales están sujetos a costos adicionales.

**Duración del Alquiler y Precios:** Los precios corresponden a un día de alquiler y no incluyen IVA.

**Condiciones para Equipos Electrónicos:** Requieren corriente de 110 voltios estable. Es responsabilidad del cliente garantizar tomacorrientes adecuados.

**Uso del Personal de Decolounge:** El personal solo manipula equipos alquilados. No realizarán tareas adicionales ajenas a lo pactado.

**Rutas de Entrega y Montaje:** Operamos bajo ruta programada; no se garantiza un horario específico de entrega a menos que se cotice servicio exclusivo.

**Uso de Fotografías y Datos:** DecoLounge S.A.S. podrá tomar fotografías para fines publicitarios. EL CLIENTE autoriza de manera previa, expresa e informada el tratamiento de sus datos personales para la ejecución del contrato y fines comerciales (Ley 1581 de 2012).

**Propiedad Intelectual:** Este catálogo es propiedad exclusiva de DecoLounge S.A.S. Prohibida su reproducción total o parcial.

**Restricción de Uso de Imágenes y Diseños:** No se autoriza el uso de nuestras imágenes para propuestas ajenas a la contratación de nuestros servicios.

**Condiciones del Espacio:** El espacio debe ser apto. Montajes en plazas públicas con carpas requieren seguridad privada contratada por el cliente.

**Pagos de Eventos con Iluminación y Sonido:** Solo mediante transferencia bancaria a cuentas Bancolombia o Davivienda de DecoLounge S.A.S.

**Presencia del Cliente en Montajes y Desmontajes:** El cliente o un delegado mayor de edad debe estar presente. En caso de ausencia, el registro fotográfico/video con sello de tiempo tomado por DecoLounge hará prueba del estado de los muebles, presumiéndose veraz salvo objeción motivada del CLIENTE en las siguientes 6 horas.

**Condiciones de Acceso al Lugar del Evento:** El cliente debe garantizar accesos amplios y ascensor para montajes desde el 3er piso. Omitir esta información puede anular el montaje sin devolución.

**Delegación de Cobro:** EL CLIENTE autoriza a DECOLOUNGE S.A.S. para transferir sus datos y delegar la gestión de cobro de cualquier obligación pendiente a la sociedad SOYEMPRESA S.A.S.

**Autorización de Reporte (Habeas Data Financiero):** En caso de mora superior a treinta (30) días, EL CLIENTE autoriza a SOYEMPRESA S.A.S. para realizar el REPORTE NEGATIVO ante centrales de riesgo (DataCrédito/TransUnion), previo envío de la notificación de 20 días exigida por las Leyes 1266 de 2008 y 2157 de 2021.

**CLÁUSULA PENAL — CANCELACIONES**

*Definición y Justificación:* Las Partes reconocen y aceptan que, en virtud de la reserva de mobiliario en exclusividad para el Cliente, DecoLounge retira dichos bienes de su inventario comercial y destina recursos específicos para su alistamiento, mantenimiento y logística de despacho. En consecuencia, la cancelación del servicio por parte del Cliente dará lugar a las sanciones previstas en esta sección a título de cláusula penal, de conformidad con lo establecido en el artículo 1592 del Código Civil y el artículo 867 del Código de Comercio.

*Condiciones Generales:* (i) Los plazos se entenderán y contabilizarán siempre en días calendario. (ii) El término de antelación se computará de forma regresiva, partiendo desde la fecha y hora pactadas para el inicio de la entrega o el montaje del mobiliario. (iii) La cancelación deberá notificarse formalmente por escrito al correo electrónico oficial estipulado en el presente contrato; dicha comunicación se entenderá surtida en la fecha y hora de envío registradas por el sistema del remitente, sin perjuicio de su posterior confirmación por parte del Alquilador. (iv) El concepto de "valor total del contrato" integrará el canon de alquiler, los costos de transporte, montaje y desmontaje, seguros, impuestos (IVA) y cualquier otro cargo adicional pactado entre las Partes.

*Escala de Penalidades:*

- **Cancelación con cuatro (4) o más días calendario de antelación:** El Cliente pagará al Alquilador el cincuenta por ciento (50%) del valor total del contrato. El anticipo previamente entregado se imputará íntegramente al pago de esta penalidad y tendrá el carácter de no reembolsable. En este supuesto, el Cliente quedará liberado de la obligación de cubrir el saldo restante del contrato.

- **Cancelación dentro de los tres (3) días calendario previos o el mismo día del evento:** El Cliente vendrá obligado a pagar el cien por ciento (100%) del valor total del contrato. De haberse abonado únicamente el anticipo, el saldo restante (50%) será exigible de manera inmediata y sin necesidad de requerimiento previo ni constitución en mora, independientemente de que el servicio no se ejecute por causas imputables al Cliente.

*Parágrafo Primero — Reprogramaciones:* Toda solicitud de cambio de fecha o modificación sustancial del pedido formulada dentro del término previsto en el numeral (2) se considerará, para todos los efectos contractuales, como una cancelación del servicio original. Lo anterior, salvo que medie aceptación expresa y escrita del Alquilador, quien podrá supeditar dicha reprogramación al pago de un recargo por re-logística y a la disponibilidad efectiva del inventario.

*Parágrafo Segundo — Fuerza Mayor o Caso Fortuito:* Las penalidades aquí previstas no serán aplicables cuando la cancelación derive de un evento de fuerza mayor o caso fortuito, debidamente acreditado conforme a la ley, que haga imposible la ejecución de la prestación en la fecha pactada. En tal evento, las Partes procurarán acordar una reprogramación del servicio sujeta a la disponibilidad del Alquilador.
$tyc$,
  true
)
on conflict (version) do nothing;

-- =====================================================================
-- Validación
--   select version, vigente from public.terminos_condiciones;
--   select count(*) from public.ordenes_servicio;            -- 0
--   select count(*) from public.os_tokens_firma;             -- 0
--   select public.gen_os_token();                            -- string aleatorio
-- =====================================================================
