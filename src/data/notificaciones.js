// =====================================================================
// MOE · Datos · Notificaciones internas
//
// Bandeja de avisos por rol. La RLS ya limita lo que cada quien ve
// (su rol; Gerencia ve todo), así que aquí solo leemos/marcamos.
// =====================================================================

import { supabase } from './supabase.js';

export async function fetchNotificaciones(limit = 30) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('notificaciones')
    .select('id, tipo, titulo, cuerpo, data, leido, created_at, creado_por_nombre')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.warn('[notificaciones.fetch]', error.message);
    return [];
  }
  return data || [];
}

export async function marcarLeida(id) {
  if (!supabase || !id) return;
  await supabase.from('notificaciones').update({ leido: true }).eq('id', id);
}

export async function marcarTodasLeidas() {
  if (!supabase) return;
  await supabase.from('notificaciones').update({ leido: true }).eq('leido', false);
}
