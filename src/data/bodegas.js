// =====================================================================
// MOE · Adapter de Bodegas (sedes físicas)
// =====================================================================

import { supabase } from './supabase.js';

function rowToBodega(r) {
  if (!r) return null;
  return {
    id: r.id,
    nombre: r.nombre || '',
    direccion: r.direccion || '',
    activa: r.activa !== false,
    notas: r.notas || '',
    creadoEn: r.creado_en
  };
}

export async function fetchBodegas() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('bodegas')
    .select('*')
    .eq('activa', true)
    .order('nombre', { ascending: true });
  if (error) { console.warn('[bodegas.fetchBodegas]', error.message); return []; }
  return (data || []).map(rowToBodega);
}

export async function crearBodega(datos) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.nombre?.trim()) return { ok: false, error: 'NOMBRE_REQUERIDO' };
  const { data, error } = await supabase
    .from('bodegas')
    .insert({
      nombre: datos.nombre.trim(),
      direccion: datos.direccion?.trim() || null,
      notas: datos.notas?.trim() || null
    })
    .select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToBodega(data) };
}

export async function actualizarBodega(id, patch) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const row = { actualizado_en: new Date().toISOString() };
  if (patch.nombre !== undefined) row.nombre = patch.nombre.trim();
  if (patch.direccion !== undefined) row.direccion = patch.direccion?.trim() || null;
  if (patch.notas !== undefined) row.notas = patch.notas?.trim() || null;
  const { error } = await supabase.from('bodegas').update(row).eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function eliminarBodega(id) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('bodegas')
    .update({ activa: false, actualizado_en: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
