// =====================================================================
// MOE · Adapter de Cartera manual (puente temporal)
//
// Cuentas por cobrar cargadas a mano por contabilidad, mientras el sistema
// se alimenta de cotizaciones + pagos reales. Vive aparte de la cartera
// automática. La seguridad real está en las RLS (migración 052).
// =====================================================================

import { supabase } from './supabase.js';

function rowToCuenta(r) {
  return {
    id: r.id,
    clienteId: r.cliente_id || null,
    comercialId: r.comercial_id || null,
    clienteNombre: r.cliente_nombre || '',
    numeroDoc: r.numero_doc || '',
    telefono: r.telefono || '',
    contactoNombre: r.contacto_nombre || '',
    email: r.email || '',
    numeroFactura: r.numero_factura || '',
    numeroCotizacion: r.numero_cotizacion || '',
    concepto: r.concepto || '',
    monto: Number(r.monto) || 0,
    fechaFactura: r.fecha_factura || null,
    fechaVencimiento: r.fecha_vencimiento || null,
    fechaPago: r.fecha_pago || null,
    estado: r.estado || 'pendiente',
    comercial: r.comercial || '',
    notas: r.notas || '',
    creadoEn: r.creado_en
  };
}

function cuentaToRow(c) {
  return {
    cliente_id: c.clienteId || null,
    comercial_id: c.comercialId || null,
    cliente_nombre: c.clienteNombre?.trim() || '',
    numero_doc: c.numeroDoc?.trim() || null,
    telefono: c.telefono?.trim() || null,
    contacto_nombre: c.contactoNombre?.trim() || null,
    email: c.email?.trim() || null,
    numero_factura: c.numeroFactura?.trim() || null,
    numero_cotizacion: c.numeroCotizacion?.trim() || null,
    concepto: c.concepto?.trim() || null,
    monto: Number(c.monto) || 0,
    fecha_factura: c.fechaFactura || null,
    fecha_vencimiento: c.fechaVencimiento || null,
    comercial: c.comercial?.trim() || null,
    notas: c.notas?.trim() || null
  };
}

export async function fetchCarteraManual() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('cartera_manual')
    .select('*')
    .order('fecha_vencimiento', { ascending: true });
  if (error) { console.warn('[carteraManual.fetch]', error.message); return []; }
  return (data || []).map(rowToCuenta);
}

export async function crearCarteraManual(c, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!c.clienteNombre?.trim() || !c.fechaVencimiento || !(Number(c.monto) > 0)) {
    return { ok: false, error: 'Faltan datos: cliente, monto y fecha de pago son obligatorios.' };
  }
  const { data, error } = await supabase
    .from('cartera_manual')
    .insert({ ...cuentaToRow(c), creado_por: currentUser?.id || null })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToCuenta(data) };
}

export async function actualizarCarteraManual(id, c) {
  if (!supabase || !id) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { data, error } = await supabase
    .from('cartera_manual')
    .update({ ...cuentaToRow(c), actualizado_en: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToCuenta(data) };
}

export async function marcarPagadaCarteraManual(id, pagada = true) {
  if (!supabase || !id) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { error } = await supabase
    .from('cartera_manual')
    .update({
      estado: pagada ? 'pagada' : 'pendiente',
      fecha_pago: pagada ? new Date().toISOString().slice(0, 10) : null,
      actualizado_en: new Date().toISOString()
    })
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function eliminarCarteraManual(id) {
  if (!supabase || !id) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { error } = await supabase.from('cartera_manual').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
