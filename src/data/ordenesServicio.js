// =====================================================================
// MOE · Adapter Órdenes de Servicio (OS)
//
// La OS es el documento legal-operativo que firma el cliente con
// los datos finales del evento + aceptación de T&C, codeudor y
// DataCrédito. Sin OS firmada no se puede generar la remisión.
//
// Dos vías de acceso:
//   · Logueado (portal cliente o staff interno) → CRUD directo
//   · Magic link público (cliente sin cuenta)  → RPC functions
//
// Funciones públicas:
//   · fetchByCotizacion(cotId, version)         → OS de una cotización
//   · ensureExists(cotId, version, usuarioId)   → crea si no hay (idempotente)
//   · updateBorrador(os)                        → guarda parcial (pendiente)
//   · firmarComoUsuario(osId, datos, user)      → firma siendo cliente logueado
//   · crearToken(osId, usuarioId)               → genera token magic link
//   · obtenerPorToken(token)                    → RPC pública (sin login)
//   · firmarPorToken(token, datos)              → RPC pública (sin login)
// =====================================================================

import { supabase } from './supabase.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUUID = (v) => UUID_RE.test(String(v || ''));

// ---------------------------------------------------------------------
// Mapeo · row Supabase → objeto camelCase
// ---------------------------------------------------------------------
function rowToOS(r) {
  if (!r) return null;
  return {
    id: r.id,
    cotizacionId: r.cotizacion_id,
    cotizacionVersion: r.cotizacion_version || 1,
    estado: r.estado || 'pendiente_llenar',

    recepcionNombre: r.recepcion_nombre || '',
    recepcionNombre2: r.recepcion_nombre2 || '',
    recepcionTelefono1: r.recepcion_telefono1 || '',
    recepcionTelefono2: r.recepcion_telefono2 || '',
    montajeFecha: r.montaje_fecha || '',
    montajeHorario: r.montaje_horario || '',
    montajeHorarioOtro: r.montaje_horario_otro || '',

    direccion: r.direccion || '',
    barrio: r.barrio || '',
    localidad: r.localidad || '',
    piso: r.piso || '',
    ascensor: r.ascensor == null ? null : !!r.ascensor,

    productosTexto: r.productos_texto || '',
    notasAcceso: r.notas_acceso || '',

    desmontajePersona: r.desmontaje_persona || '',
    desmontajePersona2: r.desmontaje_persona2 || '',
    desmontajeTelefono1: r.desmontaje_telefono1 || '',
    desmontajeTelefono2: r.desmontaje_telefono2 || '',
    desmontajeFecha: r.desmontaje_fecha || '',
    desmontajeHorario: r.desmontaje_horario || '',
    desmontajeHorarioOtro: r.desmontaje_horario_otro || '',

    aceptaTyc: !!r.acepta_tyc,
    aceptaCodeudor: !!r.acepta_codeudor,
    aceptaDatacredito: !!r.acepta_datacredito,
    tycVersionId: r.tyc_version_id,

    firmadoPorNombre: r.firmado_por_nombre || '',
    firmadoPorDocumento: r.firmado_por_documento || '',
    firmadoEn: r.firmado_en,
    firmadoIp: r.firmado_ip || '',

    creadoPor: r.creado_por,
    creadoEn: r.creado_en,
    actualizadoEn: r.actualizado_en
  };
}

// Convierte el objeto camelCase de la UI al payload jsonb que esperan las RPC
function osToPayload(os) {
  return {
    recepcion_nombre: os.recepcionNombre || null,
    recepcion_nombre2: os.recepcionNombre2 || null,
    recepcion_telefono1: os.recepcionTelefono1 || null,
    recepcion_telefono2: os.recepcionTelefono2 || null,
    montaje_fecha: os.montajeFecha || null,
    montaje_horario: os.montajeHorario || null,
    montaje_horario_otro: os.montajeHorarioOtro || null,
    direccion: os.direccion || null,
    barrio: os.barrio || null,
    localidad: os.localidad || null,
    piso: os.piso || null,
    ascensor: os.ascensor == null ? null : !!os.ascensor,
    productos_texto: os.productosTexto || null,
    notas_acceso: os.notasAcceso || null,
    desmontaje_persona: os.desmontajePersona || null,
    desmontaje_persona2: os.desmontajePersona2 || null,
    desmontaje_telefono1: os.desmontajeTelefono1 || null,
    desmontaje_telefono2: os.desmontajeTelefono2 || null,
    desmontaje_fecha: os.desmontajeFecha || null,
    desmontaje_horario: os.desmontajeHorario || null,
    desmontaje_horario_otro: os.desmontajeHorarioOtro || null,
    acepta_tyc: !!os.aceptaTyc,
    acepta_codeudor: !!os.aceptaCodeudor,
    acepta_datacredito: !!os.aceptaDatacredito,
    firmado_por_nombre: os.firmadoPorNombre || null
  };
}

// ---------------------------------------------------------------------
// FETCH por cotización (la OS activa: pendiente o firmada)
// ---------------------------------------------------------------------
export async function fetchByCotizacion(cotizacionId, version = 1) {
  if (!supabase || !isUUID(cotizacionId)) return null;
  const { data, error } = await supabase
    .from('ordenes_servicio')
    .select('*')
    .eq('cotizacion_id', cotizacionId)
    .eq('cotizacion_version', version)
    .in('estado', ['pendiente_llenar', 'firmada'])
    .maybeSingle();
  if (error) {
    console.warn('[os.fetchByCotizacion]', error.message);
    return null;
  }
  return rowToOS(data);
}

// ---------------------------------------------------------------------
// ENSURE EXISTS · si no hay OS activa, la crea. Idempotente.
// Devuelve la OS actual (existente o recién creada).
// ---------------------------------------------------------------------
export async function ensureExists(cotizacionId, version = 1, usuarioId = null) {
  const existente = await fetchByCotizacion(cotizacionId, version);
  if (existente) return existente;

  const { data, error } = await supabase
    .from('ordenes_servicio')
    .insert({
      cotizacion_id: cotizacionId,
      cotizacion_version: version,
      estado: 'pendiente_llenar',
      creado_por: usuarioId && isUUID(usuarioId) ? usuarioId : null
    })
    .select('*')
    .single();

  if (error) {
    console.error('[os.ensureExists]', error);
    return null;
  }
  return rowToOS(data);
}

// ---------------------------------------------------------------------
// UPDATE BORRADOR · guarda parcial (mientras el cliente llena)
// Sólo permitido en estado pendiente_llenar.
// ---------------------------------------------------------------------
export async function updateBorrador(os) {
  if (!supabase || !isUUID(os.id)) return { ok: false, error: 'OS sin id' };
  if (os.estado !== 'pendiente_llenar') {
    return { ok: false, error: 'OS no editable (estado ' + os.estado + ')' };
  }
  const row = {
    recepcion_nombre: os.recepcionNombre || null,
    recepcion_telefono1: os.recepcionTelefono1 || null,
    recepcion_telefono2: os.recepcionTelefono2 || null,
    montaje_fecha: os.montajeFecha || null,
    montaje_horario: os.montajeHorario || null,
    montaje_horario_otro: os.montajeHorarioOtro || null,
    direccion: os.direccion || null,
    barrio: os.barrio || null,
    localidad: os.localidad || null,
    piso: os.piso || null,
    ascensor: os.ascensor == null ? null : !!os.ascensor,
    productos_texto: os.productosTexto || null,
    desmontaje_persona: os.desmontajePersona || null,
    desmontaje_telefono1: os.desmontajeTelefono1 || null,
    desmontaje_telefono2: os.desmontajeTelefono2 || null,
    desmontaje_fecha: os.desmontajeFecha || null,
    desmontaje_horario: os.desmontajeHorario || null,
    desmontaje_horario_otro: os.desmontajeHorarioOtro || null,
    actualizado_en: new Date().toISOString()
  };
  const { data, error } = await supabase
    .from('ordenes_servicio')
    .update(row)
    .eq('id', os.id)
    .select('*')
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToOS(data) };
}

// ---------------------------------------------------------------------
// FIRMAR como usuario logueado (cliente del portal)
// Hace lo mismo que firmar_os_por_token pero usando RLS directa.
// ---------------------------------------------------------------------
export async function firmarComoUsuario(osId, datos, currentUser) {
  if (!supabase || !isUUID(osId)) return { ok: false, error: 'OS sin id' };

  if (!datos.aceptaTyc || !datos.aceptaCodeudor || !datos.aceptaDatacredito) {
    return { ok: false, error: 'DEBE_ACEPTAR_LAS_3_CLAUSULAS' };
  }
  const nombre = (datos.firmadoPorNombre || '').trim();
  if (!nombre) return { ok: false, error: 'NOMBRE_FIRMA_REQUERIDO' };

  // Buscar T&C vigente para snapshot
  const { data: tyc } = await supabase
    .from('terminos_condiciones')
    .select('id')
    .eq('vigente', true)
    .maybeSingle();
  if (!tyc?.id) return { ok: false, error: 'NO_HAY_TYC_VIGENTES' };

  const row = {
    recepcion_nombre: datos.recepcionNombre || null,
    recepcion_nombre2: datos.recepcionNombre2 || null,
    recepcion_telefono1: datos.recepcionTelefono1 || null,
    recepcion_telefono2: datos.recepcionTelefono2 || null,
    montaje_fecha: datos.montajeFecha || null,
    montaje_horario: datos.montajeHorario || null,
    montaje_horario_otro: datos.montajeHorarioOtro || null,
    direccion: datos.direccion || null,
    barrio: datos.barrio || null,
    localidad: datos.localidad || null,
    piso: datos.piso || null,
    ascensor: datos.ascensor == null ? null : !!datos.ascensor,
    productos_texto: datos.productosTexto || null,
    notas_acceso: datos.notasAcceso || null,
    desmontaje_persona: datos.desmontajePersona || null,
    desmontaje_persona2: datos.desmontajePersona2 || null,
    desmontaje_telefono1: datos.desmontajeTelefono1 || null,
    desmontaje_telefono2: datos.desmontajeTelefono2 || null,
    desmontaje_fecha: datos.desmontajeFecha || null,
    desmontaje_horario: datos.desmontajeHorario || null,
    desmontaje_horario_otro: datos.desmontajeHorarioOtro || null,
    acepta_tyc: true,
    acepta_codeudor: true,
    acepta_datacredito: true,
    tyc_version_id: tyc.id,
    firmado_por_nombre: nombre,
    firmado_por_user_id: currentUser?.id && isUUID(currentUser.id) ? currentUser.id : null,
    firmado_en: new Date().toISOString(),
    firmado_user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
    estado: 'firmada',
    actualizado_en: new Date().toISOString()
  };
  const { data, error } = await supabase
    .from('ordenes_servicio')
    .update(row)
    .eq('id', osId)
    .eq('estado', 'pendiente_llenar')
    .select('*')
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToOS(data) };
}

// ---------------------------------------------------------------------
// CREAR TOKEN del magic link (sólo staff interno)
// Devuelve { ok, token, expiraEn, url }
// ---------------------------------------------------------------------
export async function crearToken(osId, currentUser) {
  if (!supabase || !isUUID(osId)) return { ok: false, error: 'OS sin id' };

  // Generar token con el helper SQL para tener consistencia
  const { data: tokenRow, error: errT } = await supabase.rpc('gen_os_token');
  if (errT) return { ok: false, error: errT.message };

  const token = String(tokenRow);
  const { data, error } = await supabase
    .from('os_tokens_firma')
    .insert({
      token,
      orden_servicio_id: osId,
      creado_por: currentUser?.id && isUUID(currentUser.id) ? currentUser.id : null
    })
    .select('token, expira_en')
    .single();
  if (error) return { ok: false, error: error.message };

  const url = typeof window !== 'undefined'
    ? `${window.location.origin}/os/firma/${data.token}`
    : `/os/firma/${data.token}`;
  return { ok: true, token: data.token, expiraEn: data.expira_en, url };
}

// ---------------------------------------------------------------------
// OBTENER POR TOKEN (RPC pública, sin login)
// ---------------------------------------------------------------------
export async function obtenerPorToken(token) {
  if (!supabase || !token) return { ok: false, error: 'TOKEN_REQUERIDO' };
  const { data, error } = await supabase.rpc('obtener_os_por_token', { p_token: token });
  if (error) return { ok: false, error: error.message };
  return data || { ok: false, error: 'SIN_RESPUESTA' };
}

// ---------------------------------------------------------------------
// FIRMAR POR TOKEN (RPC pública, sin login)
// ---------------------------------------------------------------------
export async function firmarPorToken(token, datos) {
  if (!supabase || !token) return { ok: false, error: 'TOKEN_REQUERIDO' };
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : null;
  const { data, error } = await supabase.rpc('firmar_os_por_token', {
    p_token: token,
    p_datos: osToPayload(datos),
    p_ip: null, // El IP queda en el lado del servidor (Supabase no expone IP del cliente al SDK)
    p_user_agent: ua
  });
  if (error) return { ok: false, error: error.message };
  return data || { ok: false, error: 'SIN_RESPUESTA' };
}

export { isUUID };
