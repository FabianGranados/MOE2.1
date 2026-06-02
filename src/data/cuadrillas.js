// =====================================================================
// MOE · Adapter de Cuadrillas (equipos de montaje: jefe + auxiliares)
//
//   · fetchCuadrillas()            → array con sus miembros
//   · crearCuadrilla(datos)        → inserta cuadrilla + miembros
//   · actualizarCuadrilla(id, p)   → actualiza cuadrilla y reemplaza miembros
//   · eliminarCuadrilla(id)        → baja lógica (activa = false)
// =====================================================================

import { supabase } from './supabase.js';

const ORDEN_ROL = { jefe: 0, conductor: 1, auxiliar: 2 };

function rowToCuadrilla(r, miembros = []) {
  if (!r) return null;
  return {
    id: r.id,
    nombre: r.nombre || '',
    vehiculoId: r.vehiculo_id || null,
    activa: r.activa !== false,
    notas: r.notas || '',
    miembros: (miembros || [])
      .slice()
      .sort((a, b) => (ORDEN_ROL[a.rol] - ORDEN_ROL[b.rol]) || (a.orden || 0) - (b.orden || 0))
      .map((m) => ({
        id: m.id,
        nombre: m.nombre || '',
        documento: m.documento || '',
        telefono: m.telefono || '',
        rol: m.rol || 'auxiliar'
      })),
    creadoEn: r.creado_en
  };
}

function miembrosRows(cuadrillaId, miembros) {
  return (miembros || [])
    .filter((m) => m.nombre?.trim())
    .map((m, i) => ({
      cuadrilla_id: cuadrillaId,
      nombre: m.nombre.trim(),
      documento: m.documento?.trim() || null,
      telefono: m.telefono?.trim() || null,
      rol: m.rol || 'auxiliar',
      orden: i
    }));
}

export async function fetchCuadrillas() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('cuadrillas')
    .select('*, cuadrilla_miembros (*)')
    .eq('activa', true)
    .order('nombre', { ascending: true });
  if (error) { console.warn('[cuadrillas.fetchCuadrillas]', error.message); return []; }
  return (data || []).map((r) => rowToCuadrilla(r, r.cuadrilla_miembros || []));
}

export async function crearCuadrilla(datos) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.nombre?.trim()) return { ok: false, error: 'NOMBRE_REQUERIDO' };
  const { data: cuad, error } = await supabase
    .from('cuadrillas')
    .insert({
      nombre: datos.nombre.trim(),
      vehiculo_id: datos.vehiculoId || null,
      notas: datos.notas?.trim() || null
    })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };

  const rows = miembrosRows(cuad.id, datos.miembros);
  if (rows.length > 0) {
    const { error: errM } = await supabase.from('cuadrilla_miembros').insert(rows);
    if (errM) {
      await supabase.from('cuadrillas').delete().eq('id', cuad.id);
      return { ok: false, error: errM.message };
    }
  }
  return { ok: true, data: rowToCuadrilla(cuad, rows) };
}

export async function actualizarCuadrilla(id, patch) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const row = { actualizado_en: new Date().toISOString() };
  if (patch.nombre !== undefined) row.nombre = patch.nombre.trim();
  if (patch.vehiculoId !== undefined) row.vehiculo_id = patch.vehiculoId || null;
  if (patch.notas !== undefined) row.notas = patch.notas?.trim() || null;
  const { error } = await supabase.from('cuadrillas').update(row).eq('id', id);
  if (error) return { ok: false, error: error.message };

  // Reemplazar miembros (delete + insert), patrón usado en cotizaciones
  if (patch.miembros !== undefined) {
    await supabase.from('cuadrilla_miembros').delete().eq('cuadrilla_id', id);
    const rows = miembrosRows(id, patch.miembros);
    if (rows.length > 0) {
      const { error: errM } = await supabase.from('cuadrilla_miembros').insert(rows);
      if (errM) return { ok: false, error: errM.message };
    }
  }
  return { ok: true };
}

export async function eliminarCuadrilla(id) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('cuadrillas')
    .update({ activa: false, actualizado_en: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
