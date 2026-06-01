// =====================================================================
// MOE · Adapter de Bodega (armado + daños)
// =====================================================================

import { supabase } from './supabase.js';

// ---------------------------------------------------------------------
// MAPEO
// ---------------------------------------------------------------------
function rowToDano(r) {
  if (!r) return null;
  return {
    id: r.id,
    remisionId: r.remision_id,
    productoNombre: r.producto_nombre,
    cantidad: r.cantidad || 1,
    descripcion: r.descripcion || '',
    fotoUrl: r.foto_url || '',
    montoReposicion: r.monto_reposicion != null ? Number(r.monto_reposicion) : null,
    cobradoAlCliente: !!r.cobrado_al_cliente,
    creadoPor: r.creado_por,
    creadoPorNombre: r.creado_por_nombre || '',
    creadoEn: r.creado_en
  };
}

// ---------------------------------------------------------------------
// Estado de bodega de una remisión
// ---------------------------------------------------------------------
export async function marcarArmada(remisionId, notas, currentUser) {
  if (!supabase || !remisionId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('remisiones')
    .update({
      estado_bodega: 'armada',
      armado_por: currentUser?.id || null,
      armado_por_nombre: currentUser?.nombre || null,
      armado_en: new Date().toISOString(),
      notas_armado: notas?.trim() || null
    })
    .eq('id', remisionId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function marcarEnUso(remisionId) {
  if (!supabase || !remisionId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('remisiones')
    .update({ estado_bodega: 'en_uso' })
    .eq('id', remisionId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function marcarPorRevisar(remisionId, notas, currentUser) {
  if (!supabase || !remisionId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('remisiones')
    .update({
      estado_bodega: 'por_revisar',
      devolucion_por: currentUser?.id || null,
      devolucion_por_nombre: currentUser?.nombre || null,
      devolucion_en: new Date().toISOString(),
      notas_devolucion: notas?.trim() || null
    })
    .eq('id', remisionId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function marcarFinalizada(remisionId) {
  if (!supabase || !remisionId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('remisiones')
    .update({ estado_bodega: 'finalizada' })
    .eq('id', remisionId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------
// Daños
// ---------------------------------------------------------------------
export async function fetchDanos() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('danos')
    .select('*')
    .order('creado_en', { ascending: false })
    .limit(200);
  if (error) {
    console.warn('[bodega.fetchDanos]', error.message);
    return [];
  }
  return (data || []).map(rowToDano);
}

export async function fetchDanosByRemision(remisionId) {
  if (!supabase || !remisionId) return [];
  const { data, error } = await supabase
    .from('danos')
    .select('*')
    .eq('remision_id', remisionId)
    .order('creado_en', { ascending: false });
  if (error) {
    console.warn('[bodega.fetchDanosByRemision]', error.message);
    return [];
  }
  return (data || []).map(rowToDano);
}

export async function reportarDano(params, archivo, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  const { remisionId, productoNombre, cantidad, descripcion, montoReposicion } = params;
  if (!remisionId || !productoNombre?.trim() || !Number(cantidad)) {
    return { ok: false, error: 'PARAMS_INVALIDOS' };
  }

  let fotoUrl = null;
  if (archivo) {
    const ext = (archivo.name?.split('.').pop() || 'jpg').toLowerCase();
    const path = `danos/${remisionId}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('comprobantes-pagos')  // reusamos el bucket privado existente
      .upload(path, archivo, { contentType: archivo.type || 'image/jpeg', upsert: false });
    if (upErr) return { ok: false, error: 'ERROR_SUBIENDO_FOTO', detalle: upErr.message };
    const { data: signed } = await supabase.storage
      .from('comprobantes-pagos')
      .createSignedUrl(path, 60 * 60 * 24 * 365);
    fotoUrl = signed?.signedUrl || null;
  }

  const { data, error } = await supabase
    .from('danos')
    .insert({
      remision_id: remisionId,
      producto_nombre: productoNombre.trim(),
      cantidad: Number(cantidad),
      descripcion: descripcion?.trim() || null,
      foto_url: fotoUrl,
      monto_reposicion: montoReposicion ? Number(montoReposicion) : null,
      creado_por: currentUser?.id || null,
      creado_por_nombre: currentUser?.nombre || null
    })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToDano(data) };
}

export async function marcarDanoCobrado(danoId) {
  if (!supabase || !danoId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('danos')
    .update({ cobrado_al_cliente: true })
    .eq('id', danoId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
