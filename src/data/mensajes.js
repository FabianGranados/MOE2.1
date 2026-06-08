// =====================================================================
// MOE · Adapter de Mensajería · Canal general cliente ↔ comercial
//
// Desde la migración 051 la conversación es UNA SOLA por par
// (comercial, cliente), sin importar la cotización ("hilo limpio"). El hilo
// se identifica por (comercial_id, cliente_email). La seguridad real vive en
// las RLS; aquí solo orquestamos las llamadas.
// =====================================================================

import { supabase } from './supabase.js';

const norm = (email) => String(email || '').trim().toLowerCase();

// Token único por suscripción. Supabase Realtime falla con
// "cannot add postgres_changes callbacks ... after subscribe()" si dos
// canales comparten el mismo nombre (topic). Como la burbuja y el hilo
// abierto escuchan el MISMO par (comercial, cliente), necesitamos que cada
// canal tenga un nombre distinto.
let _chanSeq = 0;
const chanId = () => `${Date.now().toString(36)}-${(_chanSeq++).toString(36)}`;

function rowToMensaje(r) {
  return {
    id: r.id,
    comercialId: r.comercial_id,
    clienteEmail: r.cliente_email || '',
    cotizacionId: r.cotizacion_id, // legado: los mensajes viejos lo conservan
    canal: r.canal,
    autorId: r.autor_id,
    autorNombre: r.autor_nombre || '',
    autorRol: r.autor_rol || '',
    texto: r.texto,
    leido: !!r.leido,
    creadoEn: r.creado_en
  };
}

// Trae el hilo completo de un par comercial↔cliente (orden cronológico).
export async function fetchHilo(comercialId, clienteEmail, canal = 'cliente') {
  if (!supabase || !comercialId || !clienteEmail) return [];
  const { data, error } = await supabase
    .from('mensajes')
    .select('*')
    .eq('comercial_id', comercialId)
    .eq('cliente_email', norm(clienteEmail))
    .eq('canal', canal)
    .order('creado_en', { ascending: true });
  if (error) { console.warn('[mensajes.fetchHilo]', error.message); return []; }
  return (data || []).map(rowToMensaje);
}

// Envía un mensaje al hilo. autor_* se denormaliza para que el cliente pueda
// mostrar el nombre sin leer la tabla usuarios. cotizacion_id queda null:
// el hilo general no se ancla a ninguna cotización.
export async function enviarMensaje({ comercialId, clienteEmail, canal = 'cliente', texto }, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!comercialId || !clienteEmail || !texto?.trim()) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { data, error } = await supabase
    .from('mensajes')
    .insert({
      comercial_id: comercialId,
      cliente_email: norm(clienteEmail),
      cotizacion_id: null,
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
export async function marcarLeidos({ comercialId, clienteEmail, canal = 'cliente' }, currentUser) {
  if (!supabase || !comercialId || !clienteEmail || !currentUser?.id) return;
  await supabase
    .from('mensajes')
    .update({ leido: true })
    .eq('comercial_id', comercialId)
    .eq('cliente_email', norm(clienteEmail))
    .eq('canal', canal)
    .eq('leido', false)
    .neq('autor_id', currentUser.id);
}

// Suscripción en vivo a los mensajes nuevos de un hilo. Filtramos por
// comercial_id en el servidor y afinamos cliente_email/canal en el cliente.
// Devuelve una función para cancelar.
export function suscribirHilo(comercialId, clienteEmail, canal, onNuevo) {
  if (!supabase || !comercialId || !clienteEmail) return () => {};
  const email = norm(clienteEmail);
  const canalRT = supabase
    .channel(`mensajes-${comercialId}-${email}-${canal}-${chanId()}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `comercial_id=eq.${comercialId}` },
      (payload) => {
        const n = payload.new;
        if (n?.canal === canal && (n?.cliente_email || '') === email) onNuevo(rowToMensaje(n));
      }
    )
    .subscribe();
  return () => { supabase.removeChannel(canalRT); };
}

// Para la bandeja del comercial: lista de conversaciones (una por cliente)
// con su último mensaje y cuántos tiene sin leer. Se calcula en cliente a
// partir de los mensajes del comercial (volumen bajo).
export async function fetchConversaciones(comercialId, currentUserId, canal = 'cliente') {
  if (!supabase || !comercialId) return [];
  const { data, error } = await supabase
    .from('mensajes')
    .select('cliente_email, texto, creado_en, leido, autor_id')
    .eq('comercial_id', comercialId)
    .eq('canal', canal)
    .order('creado_en', { ascending: false });
  if (error) { console.warn('[mensajes.fetchConversaciones]', error.message); return []; }
  const porCliente = new Map();
  for (const r of data || []) {
    const email = r.cliente_email || '';
    if (!email) continue;
    if (!porCliente.has(email)) {
      porCliente.set(email, { clienteEmail: email, ultimoTexto: r.texto, ultimoEn: r.creado_en, noLeidos: 0 });
    }
    const conv = porCliente.get(email);
    if (!r.leido && r.autor_id !== currentUserId) conv.noLeidos += 1;
  }
  return Array.from(porCliente.values());
}

// Suscripción amplia a todos los mensajes de un comercial (para refrescar la
// bandeja/burbuja en vivo). onCambio recibe el row crudo.
export function suscribirBandejaComercial(comercialId, onCambio) {
  if (!supabase || !comercialId) return () => {};
  const canalRT = supabase
    .channel(`bandeja-${comercialId}-${chanId()}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `comercial_id=eq.${comercialId}` },
      (payload) => onCambio(rowToMensaje(payload.new))
    )
    .subscribe();
  return () => { supabase.removeChannel(canalRT); };
}
