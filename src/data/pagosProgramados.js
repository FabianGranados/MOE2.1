// =====================================================================
// MOE · Pagos programados de Financiero (arriendo, servicios, nómina…)
// No pasan por el flujo del CAC: Financiero los gestiona por su cuenta.
// Recurrentes (se generan 12 meses adelante) o esporádicos (uno solo).
// =====================================================================

import { supabase } from './supabase.js';

function rowToPago(r) {
  if (!r) return null;
  return {
    id: r.id,
    concepto: r.concepto || '',
    descripcion: r.descripcion || '',
    monto: Number(r.monto) || 0,
    categoria: r.categoria || '',
    banco: r.banco || '',
    cuenta: r.cuenta || '',
    fecha: r.fecha || null,
    recurrente: !!r.recurrente,
    grupoRecurrente: r.grupo_recurrente || null,
    estado: r.estado || 'pendiente',
    comprobanteUrl: r.comprobante_url || '',
    pagadoEn: r.pagado_en || null,
    pagadoPorNombre: r.pagado_por_nombre || '',
    creadoPorNombre: r.creado_por_nombre || '',
    creadoEn: r.creado_en
  };
}

// Suma n meses a una fecha YYYY-MM-DD conservando el día (clamp al último día del mes).
function sumarMeses(fechaISO, n) {
  const [y, m, d] = fechaISO.split('-').map(Number);
  const base = new Date(y, (m - 1) + n, 1);
  const ultimoDia = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const dia = Math.min(d, ultimoDia);
  const mm = String(base.getMonth() + 1).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  return `${base.getFullYear()}-${mm}-${dd}`;
}

export async function fetchPagosProgramados(desde, hasta) {
  if (!supabase) return [];
  let q = supabase.from('pagos_programados').select('*').neq('estado', 'anulado').order('fecha', { ascending: true });
  if (desde) q = q.gte('fecha', desde);
  if (hasta) q = q.lte('fecha', hasta);
  const { data, error } = await q;
  if (error) { console.warn('[pagosProgramados.fetch]', error.message); return []; }
  return (data || []).map(rowToPago);
}

// Crea un pago. Si es recurrente, genera `meses` cuotas mensuales (misma serie).
export async function crearPagoProgramado(datos, currentUser, meses = 12) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.concepto?.trim()) return { ok: false, error: 'El concepto es obligatorio' };
  if (!datos.fecha) return { ok: false, error: 'Indica la fecha del pago' };
  if (!(Number(datos.monto) > 0)) return { ok: false, error: 'El monto debe ser mayor a 0' };

  const base = {
    concepto: datos.concepto.trim(),
    descripcion: datos.descripcion?.trim() || null,
    monto: Number(datos.monto),
    categoria: datos.categoria || null,
    banco: datos.banco?.trim() || null,
    cuenta: datos.cuenta?.trim() || null,
    recurrente: !!datos.recurrente,
    creado_por: currentUser?.id || null,
    creado_por_nombre: currentUser?.nombre || ''
  };

  let filas;
  if (datos.recurrente) {
    const grupo = (crypto?.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random()}`;
    filas = Array.from({ length: meses }, (_, i) => ({
      ...base, fecha: sumarMeses(datos.fecha, i), grupo_recurrente: grupo
    }));
  } else {
    filas = [{ ...base, fecha: datos.fecha }];
  }

  const { error } = await supabase.from('pagos_programados').insert(filas);
  if (error) { console.error('[pagosProgramados.crear]', error); return { ok: false, error: error.message }; }
  return { ok: true, cantidad: filas.length };
}

// Marcar un pago como pagado (con comprobante).
export async function marcarPagoRealizado(id, archivo, currentUser) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  let comprobanteUrl = null;
  if (archivo) {
    const ext = (archivo.name?.split('.').pop() || 'jpg').toLowerCase();
    const path = `pagos-programados/${id}/comprobante-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('comprobantes-pagos')
      .upload(path, archivo, { contentType: archivo.type || 'application/octet-stream', upsert: false });
    if (upErr) return { ok: false, error: upErr.message };
    const { data: signed } = await supabase.storage.from('comprobantes-pagos').createSignedUrl(path, 60 * 60 * 24 * 365);
    comprobanteUrl = signed?.signedUrl || null;
  }
  const { data, error } = await supabase.from('pagos_programados').update({
    estado: 'pagado',
    comprobante_url: comprobanteUrl,
    pagado_en: new Date().toISOString(),
    pagado_por: currentUser?.id || null,
    pagado_por_nombre: currentUser?.nombre || '',
    actualizado_en: new Date().toISOString()
  }).eq('id', id).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToPago(data) };
}

// Anular un pago programado. Si `serie`, anula todas las cuotas futuras pendientes.
export async function anularPagoProgramado(pago, { serie = false } = {}) {
  if (!supabase || !pago?.id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  if (serie && pago.grupoRecurrente) {
    const hoy = new Date().toISOString().slice(0, 10);
    const { error } = await supabase.from('pagos_programados')
      .update({ estado: 'anulado', actualizado_en: new Date().toISOString() })
      .eq('grupo_recurrente', pago.grupoRecurrente).eq('estado', 'pendiente').gte('fecha', hoy);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
  const { error } = await supabase.from('pagos_programados')
    .update({ estado: 'anulado', actualizado_en: new Date().toISOString() })
    .eq('id', pago.id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
