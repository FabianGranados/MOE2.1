// =====================================================================
// MOE · Adapter de Personal (personas individuales de logística/bodega)
// =====================================================================

import { supabase } from './supabase.js';

function rowToPersona(r) {
  if (!r) return null;
  return {
    id: r.id,
    nombre: r.nombre || '',
    documento: r.documento || '',
    telefono: r.telefono || '',
    cargo: r.cargo || '',
    seQuedaBodega: !!r.se_queda_bodega,
    activo: r.activo !== false,
    notas: r.notas || '',
    creadoEn: r.creado_en
  };
}

export async function fetchPersonal() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('personal')
    .select('*')
    .eq('activo', true)
    .order('nombre', { ascending: true });
  if (error) { console.warn('[personal.fetchPersonal]', error.message); return []; }
  return (data || []).map(rowToPersona);
}

export async function crearPersona(datos) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.nombre?.trim()) return { ok: false, error: 'NOMBRE_REQUERIDO' };
  const { data, error } = await supabase
    .from('personal')
    .insert({
      nombre: datos.nombre.trim(),
      documento: datos.documento?.trim() || null,
      telefono: datos.telefono?.trim() || null,
      cargo: datos.cargo?.trim() || null,
      se_queda_bodega: !!datos.seQuedaBodega,
      notas: datos.notas?.trim() || null
    })
    .select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToPersona(data) };
}

export async function actualizarPersona(id, patch) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const row = { actualizado_en: new Date().toISOString() };
  if (patch.nombre !== undefined) row.nombre = patch.nombre.trim();
  if (patch.documento !== undefined) row.documento = patch.documento?.trim() || null;
  if (patch.telefono !== undefined) row.telefono = patch.telefono?.trim() || null;
  if (patch.cargo !== undefined) row.cargo = patch.cargo?.trim() || null;
  if (patch.seQuedaBodega !== undefined) row.se_queda_bodega = !!patch.seQuedaBodega;
  if (patch.notas !== undefined) row.notas = patch.notas?.trim() || null;
  const { error } = await supabase.from('personal').update(row).eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function eliminarPersona(id) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('personal')
    .update({ activo: false, actualizado_en: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
