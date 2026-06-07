// =====================================================================
// MOE · Datos · Auditoría comercial
//
// Lectura del historial de cambios de una cotización (quién editó qué y
// cuándo). RLS permite leerlo a quien puede ver la cotización; la Dirección
// Comercial ve todas, así que puede auditar a cualquier comercial.
// =====================================================================

import { supabase } from './supabase.js';

export async function fetchHistorialCotizacion(cotizacionId) {
  if (!cotizacionId) return [];
  const { data, error } = await supabase
    .from('cotizacion_historial')
    .select('id, campo, label, anterior, nuevo, usuario_nombre, ts')
    .eq('cotizacion_id', cotizacionId)
    .order('ts', { ascending: false });
  if (error) {
    console.error('fetchHistorialCotizacion', error);
    return [];
  }
  return data || [];
}
