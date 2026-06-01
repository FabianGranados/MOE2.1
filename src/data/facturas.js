// =====================================================================
// MOE · Adapter de Facturas
//
// MOE no emite facturas — sólo registra los datos de la factura que
// Sigo ya emitió. Esta capa maneja registrar / anular / consultar.
// =====================================================================

import { supabase } from './supabase.js';

/**
 * Registra el número y fecha de la factura Sigo para una cotización.
 * @param {object} params
 *   cotizacionId, numeroFactura, fechaFactura, montoFacturado
 * @param {object} currentUser
 */
export async function registrarFactura(params, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  const { cotizacionId, numeroFactura, fechaFactura, montoFacturado } = params;

  if (!cotizacionId) return { ok: false, error: 'COTIZACION_REQUERIDA' };
  const numero = String(numeroFactura || '').trim();
  if (!numero) return { ok: false, error: 'NUMERO_FACTURA_REQUERIDO' };
  if (!fechaFactura) return { ok: false, error: 'FECHA_FACTURA_REQUERIDA' };
  if (!Number(montoFacturado) || Number(montoFacturado) <= 0) {
    return { ok: false, error: 'MONTO_FACTURADO_REQUERIDO' };
  }

  const { data: cot } = await supabase
    .from('cotizaciones')
    .select('numero, version, numero_factura, factura_anulada')
    .eq('id', cotizacionId)
    .maybeSingle();
  if (!cot) return { ok: false, error: 'COTIZACION_NO_ENCONTRADA' };
  if (cot.numero_factura && !cot.factura_anulada) {
    return { ok: false, error: 'COTIZACION_YA_FACTURADA', detalle: `Esta cotización ya tiene la factura ${cot.numero_factura}` };
  }

  const { data, error } = await supabase
    .from('cotizaciones')
    .update({
      numero_factura: numero,
      fecha_factura: fechaFactura,
      monto_facturado: Number(montoFacturado),
      factura_anulada: false,
      factura_anulada_motivo: null,
      factura_anulada_en: null,
      factura_registrada_por: currentUser?.id || null,
      factura_registrada_en: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('id', cotizacionId)
    .select('id, numero_factura, fecha_factura')
    .single();

  if (error) {
    if (error.message?.includes('idx_cotizaciones_numero_factura_unique')) {
      return { ok: false, error: 'NUMERO_FACTURA_DUPLICADO' };
    }
    return { ok: false, error: error.message };
  }

  // Audit en historial de la cotización
  await supabase.from('cotizacion_historial').insert({
    cotizacion_id: cotizacionId,
    campo: '_factura',
    label: 'Factura registrada',
    anterior: '',
    nuevo: `${numero} · ${fechaFactura}`,
    usuario_id: currentUser?.id || null,
    usuario_nombre: currentUser?.nombre || '',
    ts: new Date().toISOString()
  }).catch(() => {});

  return { ok: true, data };
}

/**
 * Marca la factura como anulada (porque Sigo la anuló).
 * No borra los datos para mantener trazabilidad — sólo marca el flag.
 */
export async function anularFactura({ cotizacionId, motivo }, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!cotizacionId) return { ok: false, error: 'COTIZACION_REQUERIDA' };
  if (!motivo?.trim()) return { ok: false, error: 'MOTIVO_REQUERIDO' };

  const { data: cot } = await supabase
    .from('cotizaciones')
    .select('numero_factura, factura_anulada')
    .eq('id', cotizacionId)
    .maybeSingle();
  if (!cot || !cot.numero_factura) return { ok: false, error: 'COTIZACION_SIN_FACTURA' };
  if (cot.factura_anulada) return { ok: false, error: 'FACTURA_YA_ANULADA' };

  const { error } = await supabase
    .from('cotizaciones')
    .update({
      factura_anulada: true,
      factura_anulada_motivo: motivo.trim(),
      factura_anulada_en: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('id', cotizacionId);

  if (error) return { ok: false, error: error.message };

  await supabase.from('cotizacion_historial').insert({
    cotizacion_id: cotizacionId,
    campo: '_factura_anulada',
    label: 'Factura anulada',
    anterior: cot.numero_factura,
    nuevo: motivo.trim(),
    usuario_id: currentUser?.id || null,
    usuario_nombre: currentUser?.nombre || '',
    ts: new Date().toISOString()
  }).catch(() => {});

  return { ok: true };
}
