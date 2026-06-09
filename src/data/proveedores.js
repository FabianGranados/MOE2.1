// =====================================================================
// MOE · Adapter del Maestro de Proveedores
// ---------------------------------------------------------------------
// Alta y verificación (RUT / Cámara / cuenta) de proveedores UNA sola vez.
// Los pagos a proveedores en estado 'aprobado' fluyen sin re-validar.
// =====================================================================

import { supabase } from './supabase.js';

export const ESTADOS_PROVEEDOR = {
  pendiente_verificacion: { label: 'Pendiente de verificar', dot: 'bg-amber-500', color: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30' },
  aprobado:               { label: 'Aprobado',               dot: 'bg-emerald-500', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' },
  rechazado:              { label: 'Rechazado',              dot: 'bg-red-500', color: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border-red-200 dark:border-red-500/30' },
  inactivo:               { label: 'Inactivo',               dot: 'bg-stone-400', color: 'bg-stone-100 text-stone-600 dark:bg-stone-500/10 dark:text-stone-400 border-stone-300 dark:border-stone-500/30' }
};

// Estado de los 3 documentos exigidos. Si faltan, contabilidad los solicita.
export function docsProveedor(prov) {
  const items = [
    { tipo: 'rut',         label: 'RUT',                   url: prov?.rutUrl || '',         ok: !!prov?.rutUrl },
    { tipo: 'camara',      label: 'Cámara de Comercio',    url: prov?.camaraUrl || '',      ok: !!prov?.camaraUrl },
    { tipo: 'certBancaria',label: 'Certificación bancaria',url: prov?.certBancariaUrl || '',ok: !!prov?.certBancariaUrl }
  ];
  return { items, completos: items.every((i) => i.ok), faltan: items.filter((i) => !i.ok) };
}

function rowToProveedor(r) {
  if (!r) return null;
  return {
    id: r.id,
    nombre: r.nombre || '',
    nit: r.nit || '',
    tipo: r.tipo || 'empresa',
    categoria: r.categoria || '',
    contactoNombre: r.contacto || '',
    telefono: r.telefono || '',
    email: r.email || '',
    banco: r.banco || '',
    tipoCuenta: r.tipo_cuenta || '',
    numeroCuenta: r.cuenta || '',
    rutUrl: r.rut_url || '',
    camaraUrl: r.camara_url || '',
    certBancariaUrl: r.cert_bancaria_url || '',
    estado: r.estado || 'pendiente_verificacion',
    notas: r.notas || '',
    motivoRechazo: r.motivo_rechazo || '',
    creadoPor: r.creado_por || null,
    creadoPorNombre: r.creado_por_nombre || '',
    verificadoPor: r.verificado_por || null,
    verificadoPorNombre: r.verificado_por_nombre || '',
    verificadoEn: r.verificado_en || null,
    creadoEn: r.created_at || r.creado_en || null,
    actualizadoEn: r.actualizado_en || null
  };
}

function datosToRow(d) {
  return {
    nombre: d.nombre?.trim() || null,
    nit: d.nit?.trim() || null,
    tipo: d.tipo || 'empresa',
    categoria: d.categoria || null,
    contacto: d.contactoNombre?.trim() || null,
    telefono: d.telefono?.trim() || null,
    email: d.email?.trim() || null,
    banco: d.banco || null,
    tipo_cuenta: d.tipoCuenta || null,
    cuenta: d.numeroCuenta?.trim() || null,
    notas: d.notas?.trim() || null
  };
}

// ---------------------------------------------------------------------
// FETCH
// ---------------------------------------------------------------------
export async function fetchProveedores() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('proveedores')
    .select('*')
    .order('nombre', { ascending: true });
  if (error) { console.warn('[proveedores.fetch]', error.message); return []; }
  return (data || []).map(rowToProveedor);
}

export async function fetchProveedoresAprobados() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('proveedores')
    .select('*')
    .eq('estado', 'aprobado')
    .order('nombre', { ascending: true });
  if (error) { console.warn('[proveedores.aprobados]', error.message); return []; }
  return (data || []).map(rowToProveedor);
}

// ---------------------------------------------------------------------
// CREAR / ACTUALIZAR
// ---------------------------------------------------------------------
export async function crearProveedor(datos, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.nombre?.trim()) return { ok: false, error: 'El nombre es obligatorio' };

  const row = {
    ...datosToRow(datos),
    estado: 'pendiente_verificacion',
    activo: true,
    creado_por: currentUser?.id || null,
    creado_por_nombre: currentUser?.nombre || '',
    actualizado_en: new Date().toISOString()
  };
  const { data, error } = await supabase.from('proveedores').insert(row).select().single();
  if (error) { console.error('[proveedores.crear]', error); return { ok: false, error: error.message }; }
  return { ok: true, data: rowToProveedor(data) };
}

export async function actualizarProveedor(id, datos) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { data, error } = await supabase
    .from('proveedores')
    .update({ ...datosToRow(datos), actualizado_en: new Date().toISOString() })
    .eq('id', id).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToProveedor(data) };
}

// ---------------------------------------------------------------------
// VERIFICAR / RECHAZAR / (IN)ACTIVAR
// Dar de alta un proveedor (revisión de documentos) es función de Contabilidad
// y la puede hacer la misma persona que lo registró: no maneja precios ni pagos,
// así que no aplica el antifraude de doble persona.
// ---------------------------------------------------------------------
export async function verificarProveedor(prov, currentUser) {
  if (!supabase || !prov?.id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { data, error } = await supabase.from('proveedores').update({
    estado: 'aprobado',
    activo: true,
    aprobado_cac: true,
    motivo_rechazo: null,
    verificado_por: currentUser?.id || null,
    verificado_por_nombre: currentUser?.nombre || '',
    verificado_en: new Date().toISOString(),
    actualizado_en: new Date().toISOString()
  }).eq('id', prov.id).select().single();
  if (error) return { ok: false, error: error.message };
  // Auto-avance: las OT que esperaban este proveedor pasan a revisión de CAC.
  await supabase.from('ordenes_trabajo')
    .update({ estado: 'pendiente_cac', actualizado_en: new Date().toISOString() })
    .eq('proveedor_id', prov.id)
    .eq('estado', 'pendiente_proveedor');
  return { ok: true, data: rowToProveedor(data) };
}

export async function rechazarProveedor(prov, motivo, currentUser) {
  if (!supabase || !prov?.id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  if (!motivo?.trim()) return { ok: false, error: 'Indica el motivo del rechazo' };
  const { data, error } = await supabase.from('proveedores').update({
    estado: 'rechazado',
    activo: false,
    aprobado_cac: false,
    motivo_rechazo: motivo.trim(),
    verificado_por: currentUser?.id || null,
    verificado_por_nombre: currentUser?.nombre || '',
    verificado_en: new Date().toISOString(),
    actualizado_en: new Date().toISOString()
  }).eq('id', prov.id).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToProveedor(data) };
}

export async function cambiarEstadoProveedor(id, estado) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { data, error } = await supabase.from('proveedores').update({
    estado,
    activo: estado !== 'inactivo',
    actualizado_en: new Date().toISOString()
  }).eq('id', id).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToProveedor(data) };
}

// ---------------------------------------------------------------------
// SUBIR DOCUMENTOS (RUT / Cámara / Certificación bancaria) — bucket privado
// ---------------------------------------------------------------------
const CAMPO_DOC = { rut: 'rut_url', camara: 'camara_url', certBancaria: 'cert_bancaria_url' };

export async function subirDocProveedor(id, archivo, tipo) {
  if (!supabase || !id || !archivo || !CAMPO_DOC[tipo]) {
    return { ok: false, error: 'PARAMS_INVALIDOS' };
  }
  const ext = (archivo.name?.split('.').pop() || 'pdf').toLowerCase();
  const path = `proveedores/${id}/${tipo}-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('documentos-clientes')
    .upload(path, archivo, { contentType: archivo.type || 'application/octet-stream', upsert: false });
  if (upErr) return { ok: false, error: upErr.message };

  const { data: signed } = await supabase.storage
    .from('documentos-clientes')
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  const url = signed?.signedUrl;

  const { error: updErr } = await supabase
    .from('proveedores')
    .update({ [CAMPO_DOC[tipo]]: url, actualizado_en: new Date().toISOString() })
    .eq('id', id);
  if (updErr) return { ok: false, error: updErr.message };
  return { ok: true, url };
}
