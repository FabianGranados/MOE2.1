// =====================================================================
// MOE · Adapter de Promociones (banners del portal del cliente)
// =====================================================================

import { supabase } from './supabase.js';
import { audit } from './audit.js';

function fromRow(r) {
  return {
    id: r.id,
    titulo: r.titulo || '',
    descripcion: r.descripcion || '',
    etiqueta: r.etiqueta || '',
    ctaTexto: r.cta_texto || '',
    color: r.color || 'magenta',
    imagenUrl: r.imagen_url || '',
    tamano: r.tamano || 'normal',
    coleccionIds: Array.isArray(r.coleccion_ids) ? r.coleccion_ids : [],
    orden: r.orden ?? 0,
    activa: r.activa !== false,
    vigenciaDesde: r.vigencia_desde || '',
    vigenciaHasta: r.vigencia_hasta || ''
  };
}

function toRow(p) {
  return {
    titulo: p.titulo?.trim() || 'Promoción',
    descripcion: p.descripcion?.trim() || null,
    etiqueta: p.etiqueta?.trim() || null,
    cta_texto: p.ctaTexto?.trim() || null,
    color: p.color || 'magenta',
    imagen_url: p.imagenUrl || null,
    tamano: p.tamano || 'normal',
    coleccion_ids: Array.isArray(p.coleccionIds) ? p.coleccionIds : [],
    orden: Number(p.orden) || 0,
    activa: p.activa !== false,
    vigencia_desde: p.vigenciaDesde || null,
    vigencia_hasta: p.vigenciaHasta || null
  };
}

// ¿La promo está vigente hoy? (sin fechas = siempre vigente)
export function promoVigente(p, hoy = new Date()) {
  if (!p.activa) return false;
  const d = hoy.toISOString().slice(0, 10);
  if (p.vigenciaDesde && p.vigenciaDesde > d) return false;
  if (p.vigenciaHasta && p.vigenciaHasta < d) return false;
  return true;
}

export async function fetchPromociones() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('promociones')
    .select('*')
    .order('orden', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) { console.warn('[promociones] fetch:', error.message); return []; }
  return (data || []).map(fromRow);
}

export async function upsertPromocion(p, currentUser) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const row = toRow(p);
  if (p.id) {
    row.updated_at = new Date().toISOString();
    const { error } = await supabase.from('promociones').update(row).eq('id', p.id);
    if (error) return { ok: false, error: error.message };
    await audit({ modulo: 'promociones', accion: 'editar', entidadTipo: 'promocion', entidadId: p.id, despues: row }, currentUser);
    return { ok: true, id: p.id };
  }
  row.created_by = currentUser?.id || null;
  const { data, error } = await supabase.from('promociones').insert(row).select().single();
  if (error) return { ok: false, error: error.message };
  await audit({ modulo: 'promociones', accion: 'crear', entidadTipo: 'promocion', entidadId: data.id, despues: row }, currentUser);
  return { ok: true, id: data.id };
}

export async function deletePromocion(id, currentUser) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const { error } = await supabase.from('promociones').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  await audit({ modulo: 'promociones', accion: 'eliminar', entidadTipo: 'promocion', entidadId: id }, currentUser);
  return { ok: true };
}
