// =====================================================================
// MOE · Adapter Supabase para Comisiones
//
// Maneja 3 tablas:
//   · rangos_comision           → tramos vigentes
//   · clientes_no_comisionables → NITs bloqueados
//   · comisiones_mes_liquidado  → snapshots inmutables de meses cerrados
// =====================================================================

import { supabase } from './supabase.js';

// ---------------------------------------------------------------------
// Rangos de comisión (tramos)
// ---------------------------------------------------------------------

/** Trae el rango vigente (vigente_hasta IS NULL o > hoy). Devuelve uno solo. */
export async function fetchRangosVigentes() {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('rangos_comision')
    .select('*')
    .or('vigente_hasta.is.null,vigente_hasta.gte.' + new Date().toISOString().slice(0, 10))
    .order('vigente_desde', { ascending: false })
    .limit(1);
  if (error) {
    console.warn('[comisiones.fetchRangosVigentes]', error.message);
    return null;
  }
  const r = data?.[0];
  if (!r) return null;
  return {
    id: r.id,
    umbral_minimo: Number(r.umbral_minimo),
    tramo1_hasta: Number(r.tramo1_hasta),
    tramo1_porcentaje: Number(r.tramo1_porcentaje),
    tramo2_porcentaje: Number(r.tramo2_porcentaje),
    vigente_desde: r.vigente_desde,
    vigente_hasta: r.vigente_hasta,
    motivo: r.motivo
  };
}

/** Trae el histórico completo de configuraciones (para auditoría). */
export async function fetchRangosHistorial() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('rangos_comision')
    .select('*')
    .order('vigente_desde', { ascending: false });
  if (error) {
    console.warn('[comisiones.fetchRangosHistorial]', error.message);
    return [];
  }
  return data || [];
}

/**
 * Crea nueva configuración de tramos. La vigente se marca vigente_hasta=ayer
 * para que sólo haya una "activa" a la vez. La nueva entra desde hoy.
 */
export async function crearNuevosRangos(tramos, currentUser, motivo = '') {
  if (!supabase) return { ok: false, error: 'Supabase off' };

  const hoy = new Date().toISOString().slice(0, 10);
  const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  // Cerrar la vigente
  await supabase
    .from('rangos_comision')
    .update({ vigente_hasta: ayer })
    .is('vigente_hasta', null);

  // Crear la nueva
  const { data, error } = await supabase
    .from('rangos_comision')
    .insert({
      umbral_minimo: tramos.umbral_minimo,
      tramo1_hasta: tramos.tramo1_hasta,
      tramo1_porcentaje: tramos.tramo1_porcentaje,
      tramo2_porcentaje: tramos.tramo2_porcentaje,
      vigente_desde: hoy,
      vigente_hasta: null,
      creado_por: currentUser?.id || null,
      motivo: motivo || null
    })
    .select()
    .single();

  if (error) {
    console.error('[comisiones.crearNuevosRangos]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true, data };
}

// ---------------------------------------------------------------------
// Clientes (NITs) no comisionables
// ---------------------------------------------------------------------

export async function fetchNitsBloqueados() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('clientes_no_comisionables')
    .select('*')
    .order('creado_en', { ascending: false });
  if (error) {
    console.warn('[comisiones.fetchNitsBloqueados]', error.message);
    return [];
  }
  return data || [];
}

export async function agregarNitBloqueado(nit, razonSocial, motivo, currentUser) {
  if (!supabase) return { ok: false, error: 'Supabase off' };
  const { data, error } = await supabase
    .from('clientes_no_comisionables')
    .insert({
      numero_doc: String(nit || '').trim(),
      razon_social: razonSocial || null,
      motivo: motivo || null,
      creado_por: currentUser?.id || null
    })
    .select()
    .single();
  if (error) {
    console.error('[comisiones.agregarNitBloqueado]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true, data };
}

export async function quitarNitBloqueado(id) {
  if (!supabase) return { ok: false, error: 'Supabase off' };
  const { error } = await supabase
    .from('clientes_no_comisionables')
    .delete()
    .eq('id', id);
  if (error) {
    console.error('[comisiones.quitarNitBloqueado]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------
// Liquidaciones mensuales (snapshots inmutables)
// ---------------------------------------------------------------------

export async function fetchLiquidaciones() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('comisiones_mes_liquidado')
    .select('*')
    .order('anio', { ascending: false })
    .order('mes', { ascending: false });
  if (error) {
    console.warn('[comisiones.fetchLiquidaciones]', error.message);
    return [];
  }
  return data || [];
}

export async function fetchLiquidacionMes(anio, mes) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('comisiones_mes_liquidado')
    .select('*')
    .eq('anio', anio)
    .eq('mes', mes);
  if (error) {
    console.warn('[comisiones.fetchLiquidacionMes]', error.message);
    return [];
  }
  return data || [];
}

/**
 * Cierra un mes: para cada comercial inserta un row con el snapshot.
 * No se permite si ya hay liquidaciones para ese (anio, mes) — se debe
 * borrar manualmente desde SQL para "reabrir" un mes (acción de gerencia).
 */
export async function liquidarMes(anio, mes, resumenes, tramosAplicados, currentUser) {
  if (!supabase) return { ok: false, error: 'Supabase off' };

  const rows = resumenes.map((r) => ({
    anio, mes,
    comercial_id: r.comercial.id,
    v_total: r.V,
    comision_calculada: r.comision,
    tramos_aplicados: tramosAplicados,
    eventos_incluidos: r.eventosIds || [],
    liquidado_por: currentUser?.id || null
  }));

  const { error } = await supabase
    .from('comisiones_mes_liquidado')
    .insert(rows);

  if (error) {
    console.error('[comisiones.liquidarMes]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------
// Descuentos en cotizaciones (extiende cotizaciones.upsertEvent)
// ---------------------------------------------------------------------

export async function aplicarDescuento(cotizacionId, monto, motivo, currentUser) {
  if (!supabase) return { ok: false, error: 'Supabase off' };
  const { error } = await supabase
    .from('cotizaciones')
    .update({
      descuento_aplicado: Number(monto) || 0,
      descuento_motivo: motivo || null,
      descuento_aplicado_por: currentUser?.id || null,
      descuento_aplicado_en: new Date().toISOString()
    })
    .eq('id', cotizacionId);
  if (error) {
    console.error('[comisiones.aplicarDescuento]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
