// =====================================================================
// MOE · Adapter de pagos (acciones individuales sobre cada pago)
//
// Los pagos se cargan como parte de cada cotización vía
// data/cotizaciones.fetchAll, pero las acciones de validación
// (aprobar/rechazar/dejar en espera) se hacen DIRECTO sobre la fila
// del pago en Supabase, sin pasar por upsertEvent. Eso evita reescribir
// la cotización entera y deja un audit claro.
// =====================================================================

import { supabase } from './supabase.js';

/**
 * Cambia el estado de un pago.
 *   estado: 'validado' | 'rechazado' | 'en_espera' | 'pendiente'
 *   motivo: requerido si estado != 'validado' y != 'pendiente'
 */
export async function resolverPago(pagoId, estado, motivo, currentUser) {
  if (!supabase) return { ok: false, error: 'Supabase off' };

  const update = {
    estado,
    motivo_resolucion: motivo || null,
    // mantenemos validado sincronizado para que el código legacy siga funcionando
    validado: estado === 'validado',
    validado_por: estado === 'validado' ? (currentUser?.id || null) : null,
    validado_en: estado === 'validado' ? new Date().toISOString() : null
  };

  const { error } = await supabase
    .from('pagos')
    .update(update)
    .eq('id', pagoId);

  if (error) {
    console.error('[pagos.resolverPago]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
