-- =====================================================================
-- MOE · Migración 050 · La OS firmada es el "plano" de logística
--
-- Cambios pedidos por negocio:
--   1. Logística necesita DOS contactos en recepción (montaje) y DOS en
--      desmontaje, cada uno con su propio celular. Antes la OS guardaba un
--      solo responsable con dos teléfonos. Añadimos el nombre de la 2ª
--      persona y reinterpretamos telefono2 como el celular de esa 2ª
--      persona (telefono1 = celular de la persona 1).
--   2. El cliente declara en la OS las indicaciones de acceso para el
--      montaje (parqueo, ascensor de servicio, restricciones de horario de
--      la copropiedad, etc.) en un campo opcional 'notas_acceso'. Esto baja
--      directo a la remisión para logística — el comercial solo revisa.
--   3. Se elimina el uso de 'localidad' (concepto solo de Bogotá; en Chía u
--      otros municipios no aplica). La columna se conserva por
--      compatibilidad pero deja de pedirse/mostrarse en el formulario.
--
-- La columna recepcion_telefono2 / desmontaje_telefono2 ya existían; sólo
-- agregamos los nombres de la 2ª persona y las notas de acceso.
-- =====================================================================

alter table public.ordenes_servicio
  add column if not exists recepcion_nombre2  text,
  add column if not exists desmontaje_persona2 text,
  add column if not exists notas_acceso        text;

-- ---------------------------------------------------------------------
-- Actualizar la RPC pública de firma para que persista los campos nuevos.
-- (obtener_os_por_token devuelve to_jsonb(v_os), así que toma las columnas
--  nuevas automáticamente; sólo hay que tocar la de firma.)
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
  select * into v_token
  from public.os_tokens_firma
  where token = p_token
    and expira_en > now()
    and usado_para_firmar = false
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'TOKEN_INVALIDO_EXPIRADO_O_USADO');
  end if;

  select * into v_os
  from public.ordenes_servicio
  where id = v_token.orden_servicio_id
    and estado = 'pendiente_llenar'
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'OS_YA_NO_ESTA_PENDIENTE');
  end if;

  if not coalesce((p_datos->>'acepta_tyc')::boolean, false)
     or not coalesce((p_datos->>'acepta_codeudor')::boolean, false)
     or not coalesce((p_datos->>'acepta_datacredito')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'DEBE_ACEPTAR_LAS_3_CLAUSULAS');
  end if;

  v_nombre := nullif(trim(p_datos->>'firmado_por_nombre'), '');
  if v_nombre is null then
    return jsonb_build_object('ok', false, 'error', 'NOMBRE_FIRMA_REQUERIDO');
  end if;

  select * into v_tyc from public.terminos_condiciones where vigente = true limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NO_HAY_TYC_VIGENTES');
  end if;

  update public.ordenes_servicio set
    recepcion_nombre         = p_datos->>'recepcion_nombre',
    recepcion_nombre2        = p_datos->>'recepcion_nombre2',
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
    notas_acceso             = p_datos->>'notas_acceso',
    desmontaje_persona       = p_datos->>'desmontaje_persona',
    desmontaje_persona2      = p_datos->>'desmontaje_persona2',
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
