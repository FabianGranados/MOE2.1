// =====================================================================
// MOE · Adapter de Mensajería por evento (chat cliente ↔ comercial)
//
// Cada mensaje está anclado a una cotización y a un canal ('cliente' o
// 'interno'). La seguridad real vive en las RLS (migración 045); aquí solo
// orquestamos las llamadas.
// =====================================================================

import { supabase } from './supabase.js';

function rowToMensaje(r) {
  return {
    id: r.id,
    cotizacionId: r.cotizacion_id,
    canal: r.canal,
    autorId: r.autor_id,
    autorNombre: r.autor_nombre || '',
    autorRol: r.autor_rol || '',
    texto: r.texto,
    leido: !!r.leido,
    creadoEn: r.creado_en
  };
}

// Trae el hilo de un evento (orden cronológico).
export async function fetchMensajes(cotizacionId, canal = 'cliente') {
  if (!supabase || !cotizacionId) return [];
  const { data, error } = await supabase
    .from('mensajes')
    .select('*')
    .eq('cotizacion_id', cotizacionId)
    .eq('canal', canal)
    .order('creado_en', { ascending: true });
  if (error) { console.warn('[mensajes.fetch]', error.message); return []; }
  return (data || []).map(rowToMensaje);
}

// Envía un mensaje. autor_* se denormaliza para que el cliente pueda mostrar
// el nombre sin leer la tabla usuarios.
export async function enviarMensaje({ cotizacionId, canal = 'cliente', texto }, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!cotizacionId || !texto?.trim()) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { data, error } = await supabase
    .from('mensajes')
    .insert({
      cotizacion_id: cotizacionId,
      canal,
      autor_id: currentUser?.id || null,
      autor_nombre: currentUser?.nombre || currentUser?.email || 'Usuario',
      autor_rol: currentUser?.rol || null,
      texto: texto.trim()
    })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToMensaje(data) };
}

// Marca como leídos los mensajes del hilo que NO escribí yo.
export async function marcarLeidos(cotizacionId, canal, currentUser) {
  if (!supabase || !cotizacionId || !currentUser?.id) return;
  await supabase
    .from('mensajes')
    .update({ leido: true })
    .eq('cotizacion_id', cotizacionId)
    .eq('canal', canal)
    .eq('leido', false)
    .neq('autor_id', currentUser.id);
}

// Suscripción en vivo a los mensajes nuevos de un hilo. Devuelve una función
// para cancelar la suscripción.
export function suscribirMensajes(cotizacionId, canal, onNuevo) {
  if (!supabase || !cotizacionId) return () => {};
  const canalRT = supabase
    .channel(`mensajes-${cotizacionId}-${canal}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `cotizacion_id=eq.${cotizacionId}` },
      (payload) => {
        if (payload.new?.canal === canal) onNuevo(rowToMensaje(payload.new));
      }
    )
    .subscribe();
  return () => { supabase.removeChannel(canalRT); };
}
