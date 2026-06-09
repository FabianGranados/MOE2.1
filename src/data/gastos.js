// =====================================================================
// MOE · Adapter de Gastos / Compras con flujo anti-fraude
// =====================================================================

import { supabase } from './supabase.js';

function rowToSolicitud(r) {
  if (!r) return null;
  return {
    id: r.id,
    numero: r.numero,
    solicitanteId: r.solicitante_id,
    solicitanteNombre: r.solicitante_nombre || '',
    solicitanteRol: r.solicitante_rol || '',
    concepto: r.concepto || '',
    descripcion: r.descripcion || '',
    proveedorNombre: r.proveedor_nombre || '',
    proveedorNit: r.proveedor_nit || '',
    solicitadoPor: r.solicitado_por || '',
    monto: Number(r.monto) || 0,
    moneda: r.moneda || 'COP',
    categoria: r.categoria || '',
    centroCostosTipo: r.centro_costos_tipo || 'GENERAL',
    cotizacionId: r.cotizacion_id || null,
    urgente: !!r.urgente,
    fechaNecesaria: r.fecha_necesaria || null,
    estado: r.estado || 'pendiente_aprobacion',
    motivoRechazo: r.motivo_rechazo || '',
    observacionesSolicitante: r.observaciones_solicitante || '',
    cotizacionProveedorUrl: r.cotizacion_proveedor_url || '',
    facturaProveedorUrl: r.factura_proveedor_url || '',
    comprobantePagoUrl: r.comprobante_pago_url || '',
    fechaPagoProgramada: r.fecha_pago_programada || null,
    fechaPagoReal: r.fecha_pago_real || null,
    bancoOrigen: r.banco_origen || '',
    creadoEn: r.creado_en,
    actualizadoEn: r.actualizado_en
  };
}

function rowToAprobacion(r) {
  if (!r) return null;
  return {
    id: r.id,
    solicitudId: r.solicitud_id,
    tipo: r.tipo,
    aprobadorId: r.aprobador_id,
    aprobadorNombre: r.aprobador_nombre || '',
    aprobadorRol: r.aprobador_rol || '',
    resultado: r.resultado,
    observaciones: r.observaciones || '',
    fecha: r.fecha || null,
    banco: r.banco || '',
    referencia: r.referencia || '',
    creadoEn: r.creado_en
  };
}

// ---------------------------------------------------------------------
// FETCH
// ---------------------------------------------------------------------
export async function fetchAllSolicitudes() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('gastos_solicitudes')
    .select('*')
    .order('creado_en', { ascending: false });
  if (error) {
    console.warn('[gastos.fetchAll]', error.message);
    return [];
  }
  return (data || []).map(rowToSolicitud);
}

export async function fetchAprobacionesBySolicitud(solicitudId) {
  if (!supabase || !solicitudId) return [];
  const { data, error } = await supabase
    .from('gastos_aprobaciones')
    .select('*')
    .eq('solicitud_id', solicitudId)
    .order('creado_en', { ascending: true });
  if (error) {
    console.warn('[gastos.fetchAprobaciones]', error.message);
    return [];
  }
  return (data || []).map(rowToAprobacion);
}

// ---------------------------------------------------------------------
// CREAR SOLICITUD
// ---------------------------------------------------------------------
export async function crearSolicitud(datos, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!currentUser?.id) return { ok: false, error: 'NO_AUTORIZADO' };

  const concepto = String(datos.concepto || '').trim();
  if (!concepto) return { ok: false, error: 'CONCEPTO_REQUERIDO' };
  if (!Number(datos.monto) || Number(datos.monto) <= 0) {
    return { ok: false, error: 'MONTO_INVALIDO' };
  }

  const row = {
    solicitante_id: currentUser.id,
    solicitante_nombre: currentUser.nombre || '',
    solicitante_rol: currentUser.rol || '',
    concepto,
    descripcion: datos.descripcion?.trim() || null,
    proveedor_nombre: datos.proveedorNombre?.trim() || null,
    proveedor_nit: datos.proveedorNit?.trim() || null,
    solicitado_por: datos.solicitadoPor?.trim() || null,
    monto: Number(datos.monto),
    categoria: datos.categoria || null,
    centro_costos_tipo: datos.centroCostosTipo || 'GENERAL',
    cotizacion_id: datos.cotizacionId || null,
    urgente: !!datos.urgente,
    fecha_necesaria: datos.fechaNecesaria || null,
    cotizacion_proveedor_url: datos.cotizacionProveedorUrl || null,
    observaciones_solicitante: datos.observacionesSolicitante?.trim() || null,
    estado: 'pendiente_aprobacion'
  };

  const { data, error } = await supabase
    .from('gastos_solicitudes')
    .insert(row)
    .select()
    .single();

  if (error) {
    console.error('[gastos.crear]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true, data: rowToSolicitud(data) };
}

// ---------------------------------------------------------------------
// SUBIR ARCHIVO DE LA COTIZACIÓN DEL PROVEEDOR
// ---------------------------------------------------------------------
export async function subirCotizacionProveedor(solicitudId, archivo) {
  if (!supabase || !solicitudId || !archivo) {
    return { ok: false, error: 'PARAMS_INVALIDOS' };
  }
  const ext = (archivo.name?.split('.').pop() || 'jpg').toLowerCase();
  const path = `${solicitudId}/cotizacion-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('documentos-clientes')  // reusamos el bucket privado existente
    .upload(path, archivo, { contentType: archivo.type || 'application/octet-stream', upsert: false });
  if (upErr) return { ok: false, error: upErr.message };

  const { data: signed } = await supabase.storage
    .from('documentos-clientes')
    .createSignedUrl(path, 60 * 60 * 24 * 365);  // 1 año
  const url = signed?.signedUrl;

  const { error: updErr } = await supabase
    .from('gastos_solicitudes')
    .update({ cotizacion_proveedor_url: url, actualizado_en: new Date().toISOString() })
    .eq('id', solicitudId);
  if (updErr) return { ok: false, error: updErr.message };

  return { ok: true, url };
}

// ---------------------------------------------------------------------
// SUBIR COMPROBANTE DEL PAGO (cuando Financiera ejecuta)
// Se sube al bucket comprobantes-pagos en una carpeta dedicada a gastos.
// ---------------------------------------------------------------------
export async function subirComprobantePago(solicitudId, archivo) {
  if (!supabase || !solicitudId || !archivo) {
    return { ok: false, error: 'PARAMS_INVALIDOS' };
  }
  const ext = (archivo.name?.split('.').pop() || 'jpg').toLowerCase();
  const path = `gastos/${solicitudId}/comprobante-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('comprobantes-pagos')
    .upload(path, archivo, { contentType: archivo.type || 'application/octet-stream', upsert: false });
  if (upErr) return { ok: false, error: upErr.message };

  const { data: signed } = await supabase.storage
    .from('comprobantes-pagos')
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  const url = signed?.signedUrl;

  const { error: updErr } = await supabase
    .from('gastos_solicitudes')
    .update({ comprobante_pago_url: url, actualizado_en: new Date().toISOString() })
    .eq('id', solicitudId);
  if (updErr) return { ok: false, error: updErr.message };

  return { ok: true, url };
}

// ---------------------------------------------------------------------
// SUBIR FACTURA DEL PROVEEDOR (cuando llega la factura)
// ---------------------------------------------------------------------
export async function subirFacturaProveedor(solicitudId, archivo) {
  if (!supabase || !solicitudId || !archivo) {
    return { ok: false, error: 'PARAMS_INVALIDOS' };
  }
  const ext = (archivo.name?.split('.').pop() || 'jpg').toLowerCase();
  const path = `${solicitudId}/factura-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('documentos-clientes')
    .upload(path, archivo, { contentType: archivo.type || 'application/octet-stream', upsert: false });
  if (upErr) return { ok: false, error: upErr.message };

  const { data: signed } = await supabase.storage
    .from('documentos-clientes')
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  const url = signed?.signedUrl;

  const { error: updErr } = await supabase
    .from('gastos_solicitudes')
    .update({ factura_proveedor_url: url, actualizado_en: new Date().toISOString() })
    .eq('id', solicitudId);
  if (updErr) return { ok: false, error: updErr.message };

  return { ok: true, url };
}

// ---------------------------------------------------------------------
// APROBAR / RECHAZAR (CAC, Gerencia, etc.)
// El trigger valida quién puede aprobar qué.
// ---------------------------------------------------------------------
export async function registrarAprobacion(params, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!currentUser?.id) return { ok: false, error: 'NO_AUTORIZADO' };
  const { solicitudId, tipo, resultado, observaciones } = params;
  if (!solicitudId || !tipo || !resultado) return { ok: false, error: 'PARAMS_INVALIDOS' };

  // Insertar la aprobación (el trigger valida anti-fraude + roles)
  const { data: aprob, error } = await supabase
    .from('gastos_aprobaciones')
    .insert({
      solicitud_id: solicitudId,
      tipo,
      aprobador_id: currentUser.id,
      aprobador_nombre: currentUser.nombre || '',
      resultado,
      observaciones: observaciones?.trim() || null,
      fecha: params.fecha || null,
      banco: params.banco || null,
      referencia: params.referencia || null
    })
    .select()
    .single();

  if (error) {
    const msg = error.message || '';
    if (msg.includes('ANTI_FRAUDE')) {
      if (msg.includes('solicitante')) return { ok: false, error: 'ANTI_FRAUDE_SOLICITANTE' };
      return { ok: false, error: 'ANTI_FRAUDE_DOBLE_ROL' };
    }
    return { ok: false, error: msg };
  }

  // Avanzar el estado de la solicitud según el tipo y resultado
  await avanzarEstadoSegunAprobacion(solicitudId, tipo, resultado, params);

  return { ok: true, data: rowToAprobacion(aprob) };
}

async function avanzarEstadoSegunAprobacion(solicitudId, tipo, resultado, params) {
  // Si rechazo en cualquier paso aprobatorio temprano → rechazada
  if (resultado === 'rechazado' && (tipo === 'revision_contabilidad' || tipo === 'aprobacion_cac' || tipo === 'aprobacion_gerencia' || tipo === 'verificacion_pre_pago')) {
    await supabase.from('gastos_solicitudes')
      .update({ estado: 'rechazada', motivo_rechazo: params.observaciones || 'Sin motivo', actualizado_en: new Date().toISOString() })
      .eq('id', solicitudId);
    return;
  }

  // Cargar la solicitud para conocer el monto
  const { data: sol } = await supabase
    .from('gastos_solicitudes')
    .select('monto, estado')
    .eq('id', solicitudId).maybeSingle();
  if (!sol) return;

  if (tipo === 'aprobacion_cac' && resultado === 'aprobado') {
    // Si > $2M y aún no tiene aprobación de gerencia, sigue pendiente_aprobacion
    if (Number(sol.monto) > 2_000_000) {
      // queda pendiente_aprobacion esperando gerencia
      return;
    }
    await supabase.from('gastos_solicitudes')
      .update({ estado: 'aprobada', actualizado_en: new Date().toISOString() })
      .eq('id', solicitudId);
    return;
  }

  if (tipo === 'aprobacion_gerencia' && resultado === 'aprobado') {
    // Verificar que también tenga aprobacion_cac aprobada
    const { data: aprobs } = await supabase
      .from('gastos_aprobaciones')
      .select('tipo, resultado')
      .eq('solicitud_id', solicitudId);
    const tieneCAC = (aprobs || []).some((a) => a.tipo === 'aprobacion_cac' && a.resultado === 'aprobado');
    if (tieneCAC) {
      await supabase.from('gastos_solicitudes')
        .update({ estado: 'aprobada', actualizado_en: new Date().toISOString() })
        .eq('id', solicitudId);
    }
    return;
  }

  if (tipo === 'programacion_pago' && resultado === 'aprobado') {
    await supabase.from('gastos_solicitudes').update({
      estado: 'programada',
      fecha_pago_programada: params.fecha || null,
      banco_origen: params.banco || null,
      actualizado_en: new Date().toISOString()
    }).eq('id', solicitudId);
    return;
  }

  if (tipo === 'verificacion_pre_pago' && resultado === 'aprobado') {
    await supabase.from('gastos_solicitudes')
      .update({ estado: 'lista_para_pagar', actualizado_en: new Date().toISOString() })
      .eq('id', solicitudId);
    return;
  }

  if (tipo === 'ejecucion_pago' && resultado === 'aprobado') {
    await supabase.from('gastos_solicitudes').update({
      estado: 'pagada',
      fecha_pago_real: new Date().toISOString().slice(0, 10),
      actualizado_en: new Date().toISOString()
    }).eq('id', solicitudId);
    return;
  }

  if (tipo === 'conciliacion' && resultado === 'aprobado') {
    await supabase.from('gastos_solicitudes')
      .update({ estado: 'conciliada', actualizado_en: new Date().toISOString() })
      .eq('id', solicitudId);
    return;
  }
}

// ---------------------------------------------------------------------
// ANULAR SOLICITUD (sólo si aún no se ha pagado)
// ---------------------------------------------------------------------
export async function anularSolicitud(solicitudId, motivo, currentUser) {
  if (!supabase || !solicitudId || !motivo?.trim()) {
    return { ok: false, error: 'PARAMS_INVALIDOS' };
  }
  const { data, error } = await supabase
    .from('gastos_solicitudes')
    .update({
      estado: 'anulada',
      motivo_rechazo: motivo.trim(),
      actualizado_en: new Date().toISOString()
    })
    .eq('id', solicitudId)
    .in('estado', ['pendiente_aprobacion', 'aprobada', 'programada', 'lista_para_pagar'])
    .select();

  if (error) return { ok: false, error: error.message };
  if (!data || data.length === 0) {
    return { ok: false, error: 'NO_SE_PUEDE_ANULAR', detalle: 'La solicitud ya fue pagada o no existe.' };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------
// HELPERS de cálculo de próximo paso (UI usa esto para mostrar acción)
// ---------------------------------------------------------------------
export function siguienteAccion(solicitud, aprobaciones = []) {
  const revContab = aprobaciones.find((a) => a.tipo === 'revision_contabilidad' && a.resultado === 'aprobado');
  const cac = aprobaciones.find((a) => a.tipo === 'aprobacion_cac' && a.resultado === 'aprobado');
  const ger = aprobaciones.find((a) => a.tipo === 'aprobacion_gerencia' && a.resultado === 'aprobado');
  const programada = aprobaciones.find((a) => a.tipo === 'programacion_pago' && a.resultado === 'aprobado');
  const verificada = aprobaciones.find((a) => a.tipo === 'verificacion_pre_pago' && a.resultado === 'aprobado');
  const ejecutada = aprobaciones.find((a) => a.tipo === 'ejecucion_pago' && a.resultado === 'aprobado');
  const conciliada = aprobaciones.find((a) => a.tipo === 'conciliacion' && a.resultado === 'aprobado');

  if (solicitud.estado === 'rechazada' || solicitud.estado === 'anulada') return null;
  if (solicitud.estado === 'conciliada') return null;

  const requiereGerencia = Number(solicitud.monto) > 2_000_000;

  if (!revContab) return { tipo: 'revision_contabilidad', label: 'Revisión contabilidad', rolesPermitidos: ['asistente_contable', 'coord_admin_financiero', 'contador_externo', 'gerencia_general'] };
  if (!cac) return { tipo: 'aprobacion_cac', label: 'Aprobación CAC', rolesPermitidos: ['coord_admin_control', 'gerencia_general'] };
  if (requiereGerencia && !ger) return { tipo: 'aprobacion_gerencia', label: 'Aprobación Gerencia', rolesPermitidos: ['gerencia_general'] };
  if (!programada) return { tipo: 'programacion_pago', label: 'Programar pago', rolesPermitidos: ['asistente_contable', 'coord_admin_financiero', 'gerencia_general'] };
  if (!verificada) return { tipo: 'verificacion_pre_pago', label: 'Verificación pre-pago (CAC)', rolesPermitidos: ['coord_admin_control', 'gerencia_general'] };
  if (!ejecutada) return { tipo: 'ejecucion_pago', label: 'Ejecutar pago (Financiera)', rolesPermitidos: ['coord_admin_financiero', 'gerencia_general'] };
  if (!conciliada) return { tipo: 'conciliacion', label: 'Conciliar con banco', rolesPermitidos: ['asistente_contable', 'contador_externo', 'gerencia_general'] };
  return null;
}
