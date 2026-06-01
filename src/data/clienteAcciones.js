// =====================================================================
// MOE · Acciones que el cliente puede ejecutar desde su portal
// =====================================================================

import { supabase } from './supabase.js';

/**
 * Aceptar una cotización (EN ESPERA → VENDIDO) como cliente.
 * Llama a la RPC SECURITY DEFINER que valida que el usuario es
 * cliente del NIT correspondiente.
 */
export async function aceptarCotizacion(cotizacionId) {
  if (!supabase || !cotizacionId) return { ok: false, error: 'COTIZACION_REQUERIDA' };
  const { data, error } = await supabase.rpc('aceptar_cotizacion_como_cliente', {
    p_cotizacion_id: cotizacionId
  });
  if (error) return { ok: false, error: error.message };
  return data || { ok: false, error: 'SIN_RESPUESTA' };
}
