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
 * Registra un pago sobre una cotización (lo sube el comercial/staff). Sube el
 * comprobante a storage y crea el pago en estado 'pendiente' para que
 * contabilidad lo valide. Todo queda trazado al número de cotización.
 */
export async function registrarPago(datos, archivo, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos?.cotizacionId) return { ok: false, error: 'Falta la cotización' };
  if (!(Number(datos.monto) > 0)) return { ok: false, error: 'El monto es obligatorio' };
  if (!datos.fecha) return { ok: false, error: 'La fecha es obligatoria' };
  if (!archivo) return { ok: false, error: 'Adjunta el soporte del pago' };

  // 1) Subir comprobante (bucket privado) y firmar URL (30 días)
  const ext = (archivo.name?.split('.').pop() || 'jpg').toLowerCase();
  const fileName = `${datos.cotizacionId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('comprobantes-pagos')
    .upload(fileName, archivo, { contentType: archivo.type || 'image/jpeg', upsert: false });
  if (upErr) return { ok: false, error: upErr.message };
  const { data: signed } = await supabase.storage
    .from('comprobantes-pagos')
    .createSignedUrl(fileName, 60 * 60 * 24 * 30);

  // 2) Insertar el pago en estado pendiente
  const { data, error } = await supabase
    .from('pagos')
    .insert({
      cotizacion_id: datos.cotizacionId,
      tipo_pago: datos.tipoPago || 'ABONO',
      monto: Number(datos.monto),
      fecha: datos.fecha,
      metodo: datos.metodo || null,
      banco: datos.banco || null,
      referencia: datos.referencia || null,
      notas: datos.notas || null,
      foto_url: signed?.signedUrl || null,
      estado: 'pendiente',
      validado: false
    })
    .select()
    .single();
  if (error) {
    await supabase.storage.from('comprobantes-pagos').remove([fileName]).catch(() => {});
    return { ok: false, error: error.message };
  }
  return { ok: true, pagoId: data.id };
}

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
