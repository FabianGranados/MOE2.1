// =====================================================================
// MOE · Chat interno del staff (DMs persona a persona)
// =====================================================================

import { supabase } from './supabase.js';

let _seq = 0;
const chanId = () => `${Date.now().toString(36)}-${(_seq++).toString(36)}`;

function rowToMsg(r) {
  return {
    id: r.id, deId: r.de_id, paraId: r.para_id,
    texto: r.texto, leido: !!r.leido, creadoEn: r.creado_en
  };
}

// Directorio del staff (para elegir destinatario).
export async function fetchDirectorioStaff() {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('usuarios_staff');
  if (error) { console.warn('[internos.directorio]', error.message); return []; }
  return (data || []).map((u) => ({ id: u.id, nombre: u.nombre, rol: u.rol, alias: u.alias }));
}

// Hilo DM entre el usuario actual y otro.
export async function fetchHiloInterno(otroId, currentUserId) {
  if (!supabase || !otroId || !currentUserId) return [];
  const { data, error } = await supabase
    .from('mensajes_internos')
    .select('*')
    .or(`and(de_id.eq.${currentUserId},para_id.eq.${otroId}),and(de_id.eq.${otroId},para_id.eq.${currentUserId})`)
    .order('creado_en', { ascending: true });
  if (error) { console.warn('[internos.fetchHilo]', error.message); return []; }
  return (data || []).map(rowToMsg);
}

export async function enviarInterno(paraId, texto, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!paraId || !texto?.trim()) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { data, error } = await supabase
    .from('mensajes_internos')
    .insert({ de_id: currentUser?.id || null, para_id: paraId, texto: texto.trim() })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToMsg(data) };
}

export async function marcarLeidosInterno(otroId, currentUserId) {
  if (!supabase || !otroId || !currentUserId) return;
  await supabase.from('mensajes_internos').update({ leido: true })
    .eq('de_id', otroId).eq('para_id', currentUserId).eq('leido', false);
}

// Conversaciones internas: una por "otra persona", con último mensaje y no leídos.
export async function fetchConversacionesInternas(currentUserId) {
  if (!supabase || !currentUserId) return [];
  const { data, error } = await supabase
    .from('mensajes_internos')
    .select('de_id, para_id, texto, leido, creado_en')
    .or(`de_id.eq.${currentUserId},para_id.eq.${currentUserId}`)
    .order('creado_en', { ascending: false });
  if (error) { console.warn('[internos.conversaciones]', error.message); return []; }
  const porOtro = new Map();
  for (const r of data || []) {
    const otroId = r.de_id === currentUserId ? r.para_id : r.de_id;
    if (!porOtro.has(otroId)) porOtro.set(otroId, { otroId, ultimoTexto: r.texto, ultimoEn: r.creado_en, noLeidos: 0 });
    const conv = porOtro.get(otroId);
    if (r.para_id === currentUserId && !r.leido) conv.noLeidos += 1;
  }
  return Array.from(porOtro.values());
}

// Suscripción a DMs entrantes (para refrescar bandeja/hilo en vivo).
export function suscribirInternos(currentUserId, onNuevo) {
  if (!supabase || !currentUserId) return () => {};
  const ch = supabase
    .channel(`int-${currentUserId}-${chanId()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes_internos', filter: `para_id=eq.${currentUserId}` },
      (payload) => onNuevo(rowToMsg(payload.new)))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}
