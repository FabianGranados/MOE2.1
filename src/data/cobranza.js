// =====================================================================
// MOE · Adapter de cobranza (notas de gestión)
// =====================================================================

import { supabase } from './supabase.js';

function rowToNota(r) {
  if (!r) return null;
  return {
    id: r.id,
    cotizacionId: r.cotizacion_id,
    tipo: r.tipo,
    texto: r.texto || '',
    fechaPrometida: r.fecha_prometida || null,
    creadoPor: r.creado_por,
    creadoPorNombre: r.creado_por_nombre || '',
    creadoEn: r.creado_en
  };
}

/**
 * Trae todas las notas de cobranza, ordenadas más recientes primero.
 * En el cliente se agrupan por cotizacion_id.
 */
export async function fetchAllNotas() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('cobranza_notas')
    .select('*')
    .order('creado_en', { ascending: false });
  if (error) {
    console.warn('[cobranza.fetchAll]', error.message);
    return [];
  }
  return (data || []).map(rowToNota);
}

/**
 * Notas de una cotización específica.
 */
export async function fetchNotasByCotizacion(cotizacionId) {
  if (!supabase || !cotizacionId) return [];
  const { data, error } = await supabase
    .from('cobranza_notas')
    .select('*')
    .eq('cotizacion_id', cotizacionId)
    .order('creado_en', { ascending: false });
  if (error) {
    console.warn('[cobranza.fetchByCotizacion]', error.message);
    return [];
  }
  return (data || []).map(rowToNota);
}

/**
 * Registra una nota nueva. Devuelve { ok, data, error }.
 */
export async function crearNota({ cotizacionId, tipo, texto, fechaPrometida }, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!cotizacionId || !tipo) return { ok: false, error: 'FALTAN_DATOS' };

  const row = {
    cotizacion_id: cotizacionId,
    tipo,
    texto: texto?.trim() || null,
    fecha_prometida: tipo === 'promesa_pago' ? fechaPrometida || null : null,
    creado_por: currentUser?.id || null,
    creado_por_nombre: currentUser?.nombre || null
  };

  const { data, error } = await supabase
    .from('cobranza_notas')
    .insert(row)
    .select()
    .single();

  if (error) {
    console.error('[cobranza.crearNota]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true, data: rowToNota(data) };
}
