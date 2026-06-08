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

// ---------------------------------------------------------------------
// ABONOS (pagos parciales) · saldo = monto − suma(abonos)
// ---------------------------------------------------------------------
function rowToAbono(r) {
  return {
    id: r.id,
    carteraId: r.cartera_id,
    monto: Number(r.monto) || 0,
    fecha: r.fecha,
    metodo: r.metodo || '',
    banco: r.banco || '',
    referencia: r.referencia || '',
    notas: r.notas || '',
    creadoEn: r.creado_en
  };
}

// Trae todos los abonos visibles, agrupados por cuenta (carteraId → [abonos]).
export async function fetchAbonosPorCuenta() {
  if (!supabase) return {};
  const { data, error } = await supabase
    .from('cartera_abonos')
    .select('*')
    .order('fecha', { ascending: true });
  if (error) { console.warn('[carteraManual.fetchAbonos]', error.message); return {}; }
  const map = {};
  for (const r of data || []) {
    const a = rowToAbono(r);
    (map[a.carteraId] = map[a.carteraId] || []).push(a);
  }
  return map;
}

// Recalcula si la cuenta quedó saldada (saldo <= 0) tras un cambio de abonos.
async function recalcularEstado(carteraId) {
  if (!supabase || !carteraId) return;
  const [{ data: cuenta }, { data: abonos }] = await Promise.all([
    supabase.from('cartera_manual').select('monto').eq('id', carteraId).maybeSingle(),
    supabase.from('cartera_abonos').select('monto').eq('cartera_id', carteraId)
  ]);
  if (!cuenta) return;
  const abonado = (abonos || []).reduce((a, r) => a + (Number(r.monto) || 0), 0);
  const saldada = abonado >= Number(cuenta.monto);
  await supabase
    .from('cartera_manual')
    .update({
      estado: saldada ? 'pagada' : 'pendiente',
      fecha_pago: saldada ? new Date().toISOString().slice(0, 10) : null,
      actualizado_en: new Date().toISOString()
    })
    .eq('id', carteraId);
}

export async function crearAbono({ carteraId, monto, fecha, metodo, banco, referencia, notas }, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!carteraId || !(Number(monto) > 0)) return { ok: false, error: 'El monto del abono es obligatorio.' };
  const { data, error } = await supabase
    .from('cartera_abonos')
    .insert({
      cartera_id: carteraId,
      monto: Number(monto),
      fecha: fecha || new Date().toISOString().slice(0, 10),
      metodo: metodo?.trim() || null,
      banco: banco?.trim() || null,
      referencia: referencia?.trim() || null,
      notas: notas?.trim() || null,
      creado_por: currentUser?.id || null
    })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  await recalcularEstado(carteraId);
  return { ok: true, data: rowToAbono(data) };
}

export async function eliminarAbono(abonoId, carteraId) {
  if (!supabase || !abonoId) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { error } = await supabase.from('cartera_abonos').delete().eq('id', abonoId);
  if (error) return { ok: false, error: error.message };
  await recalcularEstado(carteraId);
  return { ok: true };
}
