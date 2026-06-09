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
    recordatorioFecha: r.recordatorio_fecha || null,
    recordatorioNota: r.recordatorio_nota || '',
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
    notas: c.notas?.trim() || null,
    recordatorio_fecha: c.recordatorioFecha || null,
    recordatorio_nota: c.recordatorioNota?.trim() || null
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

// Saldo pendiente (deuda con nosotros) de un NIT/cédula como CLIENTE.
// Se usa para alertar en la OT cuando un proveedor también nos debe en cartera.
// saldo = monto − abonos aplicados; ignora cuentas marcadas como pagadas.
export async function saldoPendientePorNit(nit) {
  if (!supabase || !nit?.trim()) return 0;
  const n = nit.trim();
  const { data: cuentas, error } = await supabase
    .from('cartera_manual')
    .select('id, monto, estado')
    .eq('numero_doc', n);
  if (error || !cuentas?.length) return 0;
  const ids = cuentas.map((c) => c.id);
  const { data: abonos } = await supabase
    .from('cartera_abonos')
    .select('cartera_id, monto')
    .in('cartera_id', ids)
    .eq('estado', 'aplicado');
  const abonadoPorCuenta = new Map();
  (abonos || []).forEach((a) => {
    abonadoPorCuenta.set(a.cartera_id, (abonadoPorCuenta.get(a.cartera_id) || 0) + (Number(a.monto) || 0));
  });
  return cuentas.reduce((total, c) => {
    if (c.estado === 'pagada') return total;
    const saldo = Math.max(0, (Number(c.monto) || 0) - (abonadoPorCuenta.get(c.id) || 0));
    return total + saldo;
  }, 0);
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
    estado: r.estado || 'aplicado',
    tipo: r.tipo || 'abono',
    soporte: r.soporte || '',
    motivoRechazo: r.motivo_rechazo || '',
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

// Recalcula si la cuenta quedó saldada. SOLO cuentan los abonos 'aplicado'.
async function recalcularEstado(carteraId) {
  if (!supabase || !carteraId) return;
  const [{ data: cuenta }, { data: abonos }] = await Promise.all([
    supabase.from('cartera_manual').select('monto').eq('id', carteraId).maybeSingle(),
    supabase.from('cartera_abonos').select('monto').eq('cartera_id', carteraId).eq('estado', 'aplicado')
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

// estado: 'aplicado' (contabilidad, baja el saldo de una) | 'pendiente'
// (comercial, espera validación). soporte = comprobante en dataURL.
export async function crearAbono({ carteraId, monto, fecha, metodo, banco, referencia, notas, estado = 'aplicado', soporte, tipo = 'abono' }, currentUser) {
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
      estado,
      tipo,
      soporte: soporte || null,
      subido_por_rol: currentUser?.rol || null,
      creado_por: currentUser?.id || null,
      validado_por: estado === 'aplicado' ? (currentUser?.id || null) : null,
      validado_en: estado === 'aplicado' ? new Date().toISOString() : null
    })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  if (estado === 'aplicado') await recalcularEstado(carteraId);
  return { ok: true, data: rowToAbono(data) };
}

// Contabilidad aprueba un abono pendiente → se aplica y baja el saldo.
export async function aplicarAbono(abonoId, carteraId, currentUser) {
  if (!supabase || !abonoId) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { error } = await supabase
    .from('cartera_abonos')
    .update({ estado: 'aplicado', validado_por: currentUser?.id || null, validado_en: new Date().toISOString(), motivo_rechazo: null })
    .eq('id', abonoId);
  if (error) return { ok: false, error: error.message };
  await recalcularEstado(carteraId);
  return { ok: true };
}

// Contabilidad rechaza un abono pendiente (no baja el saldo).
export async function rechazarAbono(abonoId, carteraId, motivo, currentUser) {
  if (!supabase || !abonoId) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { error } = await supabase
    .from('cartera_abonos')
    .update({ estado: 'rechazado', motivo_rechazo: motivo || null, validado_por: currentUser?.id || null, validado_en: new Date().toISOString() })
    .eq('id', abonoId);
  if (error) return { ok: false, error: error.message };
  await recalcularEstado(carteraId);
  return { ok: true };
}

export async function eliminarAbono(abonoId, carteraId) {
  if (!supabase || !abonoId) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { error } = await supabase.from('cartera_abonos').delete().eq('id', abonoId);
  if (error) return { ok: false, error: error.message };
  await recalcularEstado(carteraId);
  return { ok: true };
}

// Bandeja de contabilidad: abonos PENDIENTES de validar, con datos de su cuenta.
export async function fetchAbonosPendientes() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('cartera_abonos')
    .select('*, cuenta:cartera_manual(id, cliente_nombre, numero_doc, numero_factura, numero_cotizacion, monto)')
    .eq('estado', 'pendiente')
    .order('creado_en', { ascending: true });
  if (error) { console.warn('[carteraManual.fetchAbonosPendientes]', error.message); return []; }
  return (data || []).map((r) => ({
    ...rowToAbono(r),
    cuenta: r.cuenta ? {
      id: r.cuenta.id,
      clienteNombre: r.cuenta.cliente_nombre || '',
      numeroDoc: r.cuenta.numero_doc || '',
      numeroFactura: r.cuenta.numero_factura || '',
      numeroCotizacion: r.cuenta.numero_cotizacion || '',
      monto: Number(r.cuenta.monto) || 0
    } : null
  }));
}

// Estado de cuenta de un cliente: todas sus cuentas (con abonos aplicados y
// saldo) + totales. Para imprimir/enviar. Busca por id, doc o nombre.
export async function fetchEstadoCuenta({ clienteId, numeroDoc, clienteNombre }) {
  const vacio = { cuentas: [], totales: { deuda: 0, abonado: 0, saldo: 0 } };
  if (!supabase) return vacio;
  let q = supabase.from('cartera_manual').select('*').order('fecha_vencimiento', { ascending: true });
  if (clienteId) q = q.eq('cliente_id', clienteId);
  else if (numeroDoc) q = q.eq('numero_doc', String(numeroDoc).trim());
  else if (clienteNombre) q = q.eq('cliente_nombre', clienteNombre);
  else return vacio;
  const { data, error } = await q;
  if (error) { console.warn('[carteraManual.fetchEstadoCuenta]', error.message); return vacio; }
  const abonosMap = await fetchAbonosPorCuenta();
  const cuentas = (data || []).map(rowToCuenta).map((c) => {
    const abonos = (abonosMap[c.id] || []).filter((a) => a.estado === 'aplicado');
    const abonado = abonos.reduce((s, a) => s + a.monto, 0);
    return { ...c, abonos, abonado, saldo: Math.max(0, c.monto - abonado) };
  });
  const totales = cuentas.reduce(
    (t, c) => ({ deuda: t.deuda + c.monto, abonado: t.abonado + c.abonado, saldo: t.saldo + c.saldo }),
    { deuda: 0, abonado: 0, saldo: 0 }
  );
  return { cuentas, totales };
}

// Cuentas por cobrar de un cliente (para que el comercial registre pagos).
export async function fetchCarteraDeCliente(clienteId) {
  if (!supabase || !clienteId) return [];
  const { data, error } = await supabase
    .from('cartera_manual')
    .select('*')
    .eq('cliente_id', clienteId)
    .eq('estado', 'pendiente')
    .order('fecha_vencimiento', { ascending: true });
  if (error) { console.warn('[carteraManual.fetchCarteraDeCliente]', error.message); return []; }
  return (data || []).map(rowToCuenta);
}
