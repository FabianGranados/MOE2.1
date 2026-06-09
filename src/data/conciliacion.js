// =====================================================================
// MOE · Conciliación bancaria
//
// Cruza el extracto del banco (CSV) contra los pagos ya registrados:
//   · pagos de eventos (tabla pagos, validados)
//   · abonos de cartera (tabla cartera_abonos, aplicados)
// El extracto se trabaja en sesión; lo que persiste es qué pago quedó
// conciliado (flag conciliado).
// =====================================================================

import { supabase } from './supabase.js';
import { parsearCSV } from './importHistorico.js';

// Monto desde texto del banco: "1.758.225,00" / "1758225" / "$ 1,758,225.00"
function parseMonto(v) {
  let s = String(v || '').replace(/[^\d.,-]/g, '').trim();
  s = s.replace(/[.,]\d{2}$/, '');   // quita decimales (,00 / .00)
  s = s.replace(/[.,]/g, '');         // quita separadores de miles
  const n = Number(s);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

// Busca la primera columna cuyo header contenga alguno de los alias.
function pick(obj, alias) {
  const keys = Object.keys(obj);
  for (const a of alias) {
    const k = keys.find((h) => h.includes(a));
    if (k && String(obj[k]).trim()) return obj[k];
  }
  return '';
}

// Parsea el extracto a movimientos { fecha, valor, descripcion, referencia }.
export function parseExtracto(texto) {
  const { rows } = parsearCSV(texto);
  return rows
    .map((r) => ({
      fecha: pick(r, ['fecha', 'date']),
      valor: parseMonto(pick(r, ['valor', 'monto', 'importe', 'credito', 'crédito', 'consignacion', 'consignación', 'abono', 'debito_credito'])),
      descripcion: pick(r, ['descripcion', 'descripción', 'detalle', 'concepto', 'transaccion', 'transacción']),
      referencia: pick(r, ['referencia', 'ref', 'documento', 'comprobante', 'numero', 'número'])
    }))
    .filter((m) => m.valor > 0);
}

// Pagos pendientes de conciliar (eventos + cartera), normalizados.
export async function fetchPagosConciliables() {
  if (!supabase) return [];
  const [ev, ab] = await Promise.all([
    supabase.from('pagos')
      .select('id, monto, fecha, banco, referencia, cotizaciones(numero, version, razon_social)')
      .eq('estado', 'validado').eq('conciliado', false),
    supabase.from('cartera_abonos')
      .select('id, monto, fecha, banco, referencia, cartera_manual(cliente_nombre, numero_factura)')
      .eq('estado', 'aplicado').eq('conciliado', false).eq('tipo', 'abono')
  ]);
  const out = [];
  if (!ev.error) (ev.data || []).forEach((p) => out.push({
    tipo: 'evento', id: p.id, monto: Number(p.monto) || 0, fecha: p.fecha,
    banco: p.banco || '', referencia: p.referencia || '',
    etiqueta: p.cotizaciones ? `${p.cotizaciones.numero}-${p.cotizaciones.version} · ${p.cotizaciones.razon_social || ''}` : 'Pago de evento'
  }));
  if (!ab.error) (ab.data || []).forEach((p) => out.push({
    tipo: 'cartera', id: p.id, monto: Number(p.monto) || 0, fecha: p.fecha,
    banco: p.banco || '', referencia: p.referencia || '',
    etiqueta: p.cartera_manual ? `${p.cartera_manual.cliente_nombre || ''}${p.cartera_manual.numero_factura ? ` · ${p.cartera_manual.numero_factura}` : ''}` : 'Abono de cartera'
  }));
  return out;
}

export async function marcarConciliado(tipo, id) {
  if (!supabase || !id) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const tabla = tipo === 'cartera' ? 'cartera_abonos' : 'pagos';
  const { error } = await supabase.from(tabla)
    .update({ conciliado: true, conciliado_en: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function desconciliar(tipo, id) {
  if (!supabase || !id) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const tabla = tipo === 'cartera' ? 'cartera_abonos' : 'pagos';
  const { error } = await supabase.from(tabla)
    .update({ conciliado: false, conciliado_en: null })
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
