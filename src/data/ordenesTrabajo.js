// =====================================================================
// MOE · Adapter de Órdenes de Trabajo (OT) a proveedores externos
// ---------------------------------------------------------------------
// El comercial solicita la OT desde la cotización vendida; CAC la aprueba.
// El margen se calcula con el precio de venta de la cotización (no editable)
// vs. el costo del proveedor. Regla: margen mínimo 30% salvo excepción.
// =====================================================================

import { supabase } from './supabase.js';

export const MARGEN_MINIMO = 30;

export const ESTADOS_OT = {
  borrador:     { label: 'Borrador',      dot: 'bg-stone-400', color: 'bg-stone-100 text-stone-600 dark:bg-stone-500/10 dark:text-stone-400 border-stone-300 dark:border-stone-500/30' },
  pendiente_proveedor: { label: 'Esperando proveedor', dot: 'bg-orange-500', color: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300 border-orange-200 dark:border-orange-500/30' },
  pendiente_cac:{ label: 'Pendiente CAC', dot: 'bg-amber-500', color: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30' },
  aprobada:     { label: 'Aprobada',      dot: 'bg-emerald-500', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' },
  rechazada:    { label: 'Rechazada',     dot: 'bg-red-500', color: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border-red-200 dark:border-red-500/30' },
  anulada:      { label: 'Anulada',       dot: 'bg-stone-400', color: 'bg-stone-100 text-stone-600 dark:bg-stone-500/10 dark:text-stone-400 border-stone-300 dark:border-stone-500/30' }
};

// Calcula totales y margen a partir de los renglones tercerizados.
export function calcularMargen(renglones = []) {
  const totalVenta = renglones.reduce((s, r) => s + (Number(r.totalVenta) || 0), 0);
  const totalCompra = renglones.reduce((s, r) => s + (Number(r.costoProveedor) || 0), 0);
  const margenPct = totalVenta > 0 ? ((totalVenta - totalCompra) / totalVenta) * 100 : 0;
  return { totalVenta, totalCompra, margenPct: Math.round(margenPct * 10) / 10 };
}

function rowToOT(r) {
  if (!r) return null;
  return {
    id: r.id,
    numero: r.numero || '',
    proveedorNum: r.proveedor_num || null,
    cotizacionId: r.cotizacion_id || '',
    numeroEvento: r.numero_evento || '',
    versionCotizacion: r.version_cotizacion || null,
    proveedorId: r.proveedor_id || null,
    proveedorNombre: r.proveedor_nombre || '',
    proveedorNit: r.proveedor_nit || '',
    proveedorCotizacionNum: r.proveedor_cotizacion_num || '',
    concepto: r.concepto || '',
    renglones: Array.isArray(r.renglones) ? r.renglones : [],
    totalVenta: Number(r.total_venta) || 0,
    totalCompra: Number(r.total_compra) || 0,
    margenPct: Number(r.margen_pct) || 0,
    condicionesPago: r.condiciones_pago || 'CONTADO',
    cotizacionProveedorUrl: r.cotizacion_proveedor_url || '',
    fechaRecogida: r.fecha_recogida || null,
    horaRecogida: r.hora_recogida || '',
    fechaDevolucion: r.fecha_devolucion || null,
    horaDevolucion: r.hora_devolucion || '',
    direccion: r.direccion || '',
    contactoSitio: r.contacto_sitio || '',
    contactoSitioCargo: r.contacto_sitio_cargo || '',
    contactoSitioCel: r.contacto_sitio_cel || '',
    estado: r.estado || 'pendiente_cac',
    motivoRechazo: r.motivo_rechazo || '',
    excepcionMargen: !!r.excepcion_margen,
    excepcionMotivo: r.excepcion_motivo || '',
    creadoPor: r.creado_por || null,
    creadoPorNombre: r.creado_por_nombre || '',
    aprobadoPor: r.aprobado_por || null,
    aprobadoPorNombre: r.aprobado_por_nombre || '',
    aprobadoEn: r.aprobado_en || null,
    creadoEn: r.creado_en,
    actualizadoEn: r.actualizado_en
  };
}

// ---------------------------------------------------------------------
// FETCH
// ---------------------------------------------------------------------
export async function fetchOTs() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('ordenes_trabajo')
    .select('*')
    .order('creado_en', { ascending: false });
  if (error) { console.warn('[ot.fetch]', error.message); return []; }
  return (data || []).map(rowToOT);
}

export async function fetchOTsByCotizacion(cotizacionId) {
  if (!supabase || !cotizacionId) return [];
  const { data, error } = await supabase
    .from('ordenes_trabajo')
    .select('*')
    .eq('cotizacion_id', cotizacionId)
    .order('proveedor_num', { ascending: true });
  if (error) { console.warn('[ot.byCotizacion]', error.message); return []; }
  return (data || []).map(rowToOT);
}

// ---------------------------------------------------------------------
// CREAR (comercial)
// ---------------------------------------------------------------------
export async function crearOT(datos, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.proveedorId) return { ok: false, error: 'Elige o propón un proveedor' };
  if (!datos.renglones?.length) return { ok: false, error: 'Marca al menos un ítem a tercerizar' };

  // Número de proveedor secuencial dentro del evento
  const { count } = await supabase
    .from('ordenes_trabajo')
    .select('id', { count: 'exact', head: true })
    .eq('cotizacion_id', datos.cotizacionId)
    .neq('estado', 'anulada');
  const proveedorNum = (count || 0) + 1;
  const numero = `P-${proveedorNum}-${datos.numeroEvento}-${datos.versionCotizacion || 1}`;

  // Estado inicial según el proveedor: si ya está aprobado pasa directo a CAC;
  // si es nuevo o aún sin aprobar, espera a que contabilidad lo apruebe.
  const { data: prov } = await supabase
    .from('proveedores').select('estado').eq('id', datos.proveedorId).maybeSingle();
  const estadoInicial = prov?.estado === 'aprobado' ? 'pendiente_cac' : 'pendiente_proveedor';

  const { totalVenta, totalCompra, margenPct } = calcularMargen(datos.renglones);

  const row = {
    numero,
    proveedor_num: proveedorNum,
    cotizacion_id: datos.cotizacionId,
    numero_evento: datos.numeroEvento,
    version_cotizacion: datos.versionCotizacion || 1,
    proveedor_id: datos.proveedorId,
    proveedor_nombre: datos.proveedorNombre || '',
    proveedor_nit: datos.proveedorNit || '',
    proveedor_cotizacion_num: datos.proveedorCotizacionNum?.trim() || null,
    concepto: datos.concepto?.trim() || null,
    renglones: datos.renglones,
    total_venta: totalVenta,
    total_compra: totalCompra,
    margen_pct: margenPct,
    condiciones_pago: datos.condicionesPago || 'CONTADO',
    fecha_recogida: datos.fechaRecogida || null,
    hora_recogida: datos.horaRecogida || null,
    fecha_devolucion: datos.fechaDevolucion || null,
    hora_devolucion: datos.horaDevolucion || null,
    direccion: datos.direccion || null,
    contacto_sitio: datos.contactoSitio || null,
    contacto_sitio_cargo: datos.contactoSitioCargo || null,
    contacto_sitio_cel: datos.contactoSitioCel || null,
    estado: estadoInicial,
    creado_por: currentUser?.id || null,
    creado_por_nombre: currentUser?.nombre || '',
    actualizado_en: new Date().toISOString()
  };

  const { data, error } = await supabase.from('ordenes_trabajo').insert(row).select().single();
  if (error) { console.error('[ot.crear]', error); return { ok: false, error: error.message }; }
  return { ok: true, data: rowToOT(data) };
}

// ---------------------------------------------------------------------
// APROBAR / RECHAZAR (CAC)
// ---------------------------------------------------------------------
export async function aprobarOT(ot, currentUser, { excepcion = false, motivo = '' } = {}) {
  if (!supabase || !ot?.id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  // El visto bueno lo da otra persona del equipo (no quien la solicitó).
  if (ot.creadoPor && currentUser?.id && ot.creadoPor === currentUser.id) {
    return { ok: false, error: 'Esta OT la aprueba otra persona del equipo.' };
  }
  // Regla del margen mínimo
  if (Number(ot.margenPct) < MARGEN_MINIMO) {
    if (!excepcion || !motivo.trim()) {
      return { ok: false, error: `El margen (${ot.margenPct}%) está por debajo del ${MARGEN_MINIMO}% exigido. Para aprobar debes registrar una excepción justificada.` };
    }
  }
  const { data, error } = await supabase.from('ordenes_trabajo').update({
    estado: 'aprobada',
    excepcion_margen: Number(ot.margenPct) < MARGEN_MINIMO,
    excepcion_motivo: Number(ot.margenPct) < MARGEN_MINIMO ? motivo.trim() : null,
    motivo_rechazo: null,
    aprobado_por: currentUser?.id || null,
    aprobado_por_nombre: currentUser?.nombre || '',
    aprobado_en: new Date().toISOString(),
    actualizado_en: new Date().toISOString()
  }).eq('id', ot.id).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToOT(data) };
}

export async function rechazarOT(ot, motivo, currentUser) {
  if (!supabase || !ot?.id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  if (!motivo?.trim()) return { ok: false, error: 'Indica el motivo del rechazo' };
  const { data, error } = await supabase.from('ordenes_trabajo').update({
    estado: 'rechazada',
    motivo_rechazo: motivo.trim(),
    aprobado_por: currentUser?.id || null,
    aprobado_por_nombre: currentUser?.nombre || '',
    aprobado_en: new Date().toISOString(),
    actualizado_en: new Date().toISOString()
  }).eq('id', ot.id).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToOT(data) };
}

// ---------------------------------------------------------------------
// SUBIR la cotización del proveedor (Q####)
// ---------------------------------------------------------------------
export async function subirCotizacionProveedorOT(otId, archivo) {
  if (!supabase || !otId || !archivo) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const ext = (archivo.name?.split('.').pop() || 'pdf').toLowerCase();
  const path = `ot/${otId}/cotizacion-${Date.now()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('documentos-clientes')
    .upload(path, archivo, { contentType: archivo.type || 'application/octet-stream', upsert: false });
  if (upErr) return { ok: false, error: upErr.message };
  const { data: signed } = await supabase.storage
    .from('documentos-clientes')
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  const url = signed?.signedUrl;
  const { error: updErr } = await supabase
    .from('ordenes_trabajo')
    .update({ cotizacion_proveedor_url: url, actualizado_en: new Date().toISOString() })
    .eq('id', otId);
  if (updErr) return { ok: false, error: updErr.message };
  return { ok: true, url };
}
