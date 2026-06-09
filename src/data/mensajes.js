// =====================================================================
// MOE · Adapter de Mensajería · Canales por ÁREA
//
// El cliente habla con un ÁREA: 'comercial' (su asesor) o 'contabilidad'
// (bandeja del equipo). Cada hilo:
//   · comercial    → (comercial_id, cliente_email, area='comercial')
//   · contabilidad → (cliente_email, area='contabilidad')  [equipo]
// La seguridad real vive en las RLS; aquí solo orquestamos.
// =====================================================================

import { supabase } from './supabase.js';

const norm = (email) => String(email || '').trim().toLowerCase();

let _chanSeq = 0;
const chanId = () => `${Date.now().toString(36)}-${(_chanSeq++).toString(36)}`;

function rowToMensaje(r) {
  return {
    id: r.id,
    comercialId: r.comercial_id,
    clienteEmail: r.cliente_email || '',
    area: r.area || 'comercial',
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

// Hilo completo de un cliente con un área (orden cronológico).
export async function fetchHilo(comercialId, clienteEmail, area = 'comercial', canal = 'cliente') {
  if (!supabase || !clienteEmail) return [];
  if (area !== 'contabilidad' && !comercialId) return [];
  let q = supabase.from('mensajes').select('*')
    .eq('cliente_email', norm(clienteEmail))
    .eq('canal', canal)
    .eq('area', area)
    .order('creado_en', { ascending: true });
  if (area !== 'contabilidad') q = q.eq('comercial_id', comercialId);
  const { data, error } = await q;
  if (error) { console.warn('[mensajes.fetchHilo]', error.message); return []; }
  return (data || []).map(rowToMensaje);
}

// Envía un mensaje a un área. comercial_id se guarda siempre (para contexto y
// para que pase la RLS del cliente, que exige cotización con ese comercial).
export async function enviarMensaje({ comercialId, clienteEmail, area = 'comercial', canal = 'cliente', texto }, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!clienteEmail || !texto?.trim()) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  if (area !== 'contabilidad' && !comercialId) return { ok: false, error: 'DATOS_INCOMPLETOS' };
  const { data, error } = await supabase
    .from('mensajes')
    .insert({
      comercial_id: comercialId || null,
      cliente_email: norm(clienteEmail),
      area,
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

// Marca como leídos los del hilo que NO escribí yo.
export async function marcarLeidos({ comercialId, clienteEmail, area = 'comercial', canal = 'cliente' }, currentUser) {
  if (!supabase || !clienteEmail || !currentUser?.id) return;
  let q = supabase.from('mensajes').update({ leido: true })
    .eq('cliente_email', norm(clienteEmail))
    .eq('canal', canal)
    .eq('area', area)
    .eq('leido', false)
    .neq('autor_id', currentUser.id);
  if (area !== 'contabilidad') q = q.eq('comercial_id', comercialId);
  await q;
}

// Suscripción en vivo a un hilo (cliente↔área).
export function suscribirHilo(comercialId, clienteEmail, area = 'comercial', canal = 'cliente', onNuevo) {
  if (!supabase || !clienteEmail) return () => {};
  if (area !== 'contabilidad' && !comercialId) return () => {};
  const email = norm(clienteEmail);
  const filtro = area === 'contabilidad' ? `cliente_email=eq.${email}` : `comercial_id=eq.${comercialId}`;
  const canalRT = supabase
    .channel(`hilo-${area}-${email}-${chanId()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes', filter: filtro }, (payload) => {
      const n = payload.new;
      if (n?.canal === canal && (n?.area || 'comercial') === area && (n?.cliente_email || '') === email &&
          (area === 'contabilidad' || n?.comercial_id === comercialId)) {
        onNuevo(rowToMensaje(n));
      }
    })
    .subscribe();
  return () => { supabase.removeChannel(canalRT); };
}

// No leídos del cliente, por área (para los badges de las pestañas).
export async function fetchNoLeidosPorArea(clienteEmail, currentUserId) {
  const out = { comercial: 0, contabilidad: 0 };
  if (!supabase || !clienteEmail) return out;
  const { data, error } = await supabase
    .from('mensajes')
    .select('area, autor_id, leido')
    .eq('cliente_email', norm(clienteEmail))
    .eq('canal', 'cliente')
    .eq('leido', false);
  if (error) { console.warn('[mensajes.fetchNoLeidosPorArea]', error.message); return out; }
  for (const r of data || []) {
    if (r.autor_id === currentUserId) continue;
    const a = r.area || 'comercial';
    if (out[a] !== undefined) out[a] += 1;
  }
  return out;
}

// Bandeja del COMERCIAL: una conversación por cliente (solo área comercial).
export async function fetchConversaciones(comercialId, currentUserId, canal = 'cliente') {
  if (!supabase || !comercialId) return [];
  const { data, error } = await supabase
    .from('mensajes')
    .select('cliente_email, texto, creado_en, leido, autor_id')
    .eq('comercial_id', comercialId)
    .eq('canal', canal)
    .eq('area', 'comercial')
    .order('creado_en', { ascending: false });
  if (error) { console.warn('[mensajes.fetchConversaciones]', error.message); return []; }
  const porCliente = new Map();
  for (const r of data || []) {
    const email = r.cliente_email || '';
    if (!email) continue;
    if (!porCliente.has(email)) porCliente.set(email, { clienteEmail: email, ultimoTexto: r.texto, ultimoEn: r.creado_en, noLeidos: 0 });
    const conv = porCliente.get(email);
    if (!r.leido && r.autor_id !== currentUserId) conv.noLeidos += 1;
  }
  return Array.from(porCliente.values());
}

export function suscribirBandejaComercial(comercialId, onCambio) {
  if (!supabase || !comercialId) return () => {};
  const canalRT = supabase
    .channel(`bandeja-com-${comercialId}-${chanId()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `comercial_id=eq.${comercialId}` },
      (payload) => onCambio(rowToMensaje(payload.new)))
    .subscribe();
  return () => { supabase.removeChannel(canalRT); };
}

// Bandeja de CONTABILIDAD (equipo): conversaciones de todos los clientes que
// escribieron al área de contabilidad, con su comercial (contexto) y no leídos.
export async function fetchConversacionesContabilidad(currentUserId) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('mensajes')
    .select('cliente_email, texto, creado_en, leido, autor_id, autor_rol, autor_nombre, comercial_id')
    .eq('canal', 'cliente')
    .eq('area', 'contabilidad')
    .order('creado_en', { ascending: false });
  if (error) { console.warn('[mensajes.fetchConvContab]', error.message); return []; }
  const porCliente = new Map();
  for (const r of data || []) {
    const email = r.cliente_email || '';
    if (!email) continue;
    if (!porCliente.has(email)) {
      porCliente.set(email, { clienteEmail: email, clienteNombre: '', comercialId: r.comercial_id, ultimoTexto: r.texto, ultimoEn: r.creado_en, noLeidos: 0 });
    }
    const conv = porCliente.get(email);
    if (!conv.clienteNombre && r.autor_rol === 'cliente' && r.autor_nombre) conv.clienteNombre = r.autor_nombre;
    if (!conv.comercialId && r.comercial_id) conv.comercialId = r.comercial_id;
    if (!r.leido && r.autor_id !== currentUserId) conv.noLeidos += 1;
  }
  return Array.from(porCliente.values());
}

export function suscribirBandejaContabilidad(onCambio) {
  if (!supabase) return () => {};
  const canalRT = supabase
    .channel(`bandeja-contab-${chanId()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `area=eq.contabilidad` },
      (payload) => onCambio(rowToMensaje(payload.new)))
    .subscribe();
  return () => { supabase.removeChannel(canalRT); };
}
