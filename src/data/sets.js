// =====================================================================
// MOE · Adapter de Sets (paquetes del catálogo)
//
// Un set se compone de piezas reales del inventario (con cantidad). El
// stock disponible del set = mínimo de floor(disponible_pieza / cantidad).
// =====================================================================

import { supabase } from './supabase.js';
import { audit } from './audit.js';
import { comprimirImagen } from '../utils/imagen.js';

// Trae los sets con sus piezas, nombres/fotos y disponibilidad calculada.
export async function fetchSets() {
  if (!supabase) return [];

  const [setRes, itemRes, resumenRes] = await Promise.all([
    supabase.from('catalogo_sets').select('*').eq('activo', true).order('orden').order('nombre'),
    supabase.from('catalogo_set_items').select('*'),
    supabase.from('inventario_productos_resumen').select('id, nombre, foto_url, cant_disponible')
  ]);

  if (setRes.error) { console.warn('[sets] fetch:', setRes.error.message); return []; }

  const items = itemRes.error ? [] : (itemRes.data || []);
  const resumen = resumenRes.error ? [] : (resumenRes.data || []);
  const prodInfo = new Map(resumen.map((r) => [r.id, r]));

  const itemsPorSet = new Map();
  items.forEach((it) => {
    const info = prodInfo.get(it.inventario_producto_id);
    const arr = itemsPorSet.get(it.set_id) || [];
    arr.push({
      id: it.id,
      productoId: it.inventario_producto_id,
      nombre: info?.nombre || 'Pieza',
      foto: info?.foto_url || '',
      cantidad: Number(it.cantidad) || 1,
      disponible: Number(info?.cant_disponible) || 0
    });
    itemsPorSet.set(it.set_id, arr);
  });

  return (setRes.data || []).map((s) => {
    const piezas = itemsPorSet.get(s.id) || [];
    // Disponibilidad: cuántos sets completos se pueden armar hoy.
    const disponible = piezas.length === 0
      ? 0
      : Math.min(...piezas.map((p) => Math.floor(p.disponible / p.cantidad)));
    return {
      id: s.id,
      nombre: s.nombre,
      descripcion: s.descripcion || '',
      precio: Number(s.precio) || 0,
      foto: s.foto_url || '',
      fotoUrl: s.foto_url || '',
      coleccionId: s.coleccion_id || null,
      publicado: s.publicado !== false,
      activo: s.activo !== false,
      orden: Number(s.orden) || 0,
      piezas,
      disponible,
      // Texto "incluye" autogenerado a partir de las piezas reales.
      incluye: piezas.map((p) => `${p.cantidad}× ${p.nombre}`).join('\n'),
      esPaquete: true
    };
  });
}

// Mapa productoId → unidades disponibles (para previsualizar el stock del set).
export async function fetchDisponibilidad() {
  if (!supabase) return {};
  const { data, error } = await supabase
    .from('inventario_productos_resumen')
    .select('id, cant_disponible');
  if (error) return {};
  const m = {};
  (data || []).forEach((r) => { m[r.id] = Number(r.cant_disponible) || 0; });
  return m;
}

export async function subirFotoSet(archivo) {
  // Reutiliza el bucket público del catálogo, comprimiendo a WebP.
  if (!supabase || !archivo) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const file = await comprimirImagen(archivo, { maxLado: 1280, calidad: 0.82 });
  const ext = file.type === 'image/webp' ? 'webp' : (file.name?.split('.').pop() || 'jpg').toLowerCase();
  const path = `sets/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error: upErr } = await supabase.storage.from('catalogo').upload(path, file, { contentType: file.type || 'image/jpeg' });
  if (upErr) return { ok: false, error: upErr.message };
  const { data } = supabase.storage.from('catalogo').getPublicUrl(path);
  return { ok: true, url: data?.publicUrl || null };
}

function toRow(s) {
  return {
    nombre: s.nombre?.trim() || 'Set',
    descripcion: s.descripcion?.trim() || null,
    precio: Number(s.precio) || 0,
    foto_url: s.fotoUrl || s.foto || null,
    coleccion_id: s.coleccionId || null,
    publicado: s.publicado !== false,
    orden: Number(s.orden) || 0
  };
}

// Guarda el set y reemplaza sus piezas. piezas = [{ productoId, cantidad }]
export async function upsertSet(set, piezas, currentUser) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const row = toRow(set);
  let setId = set.id;

  if (setId) {
    row.actualizado_en = new Date().toISOString();
    const { error } = await supabase.from('catalogo_sets').update(row).eq('id', setId);
    if (error) return { ok: false, error: error.message };
  } else {
    row.creado_por = currentUser?.id || null;
    const { data, error } = await supabase.from('catalogo_sets').insert(row).select('id').single();
    if (error) return { ok: false, error: error.message };
    setId = data.id;
  }

  // Reemplaza las piezas (borra y reinserta — el set es chico).
  await supabase.from('catalogo_set_items').delete().eq('set_id', setId);
  const filas = (piezas || [])
    .filter((p) => p.productoId && Number(p.cantidad) > 0)
    .map((p) => ({ set_id: setId, inventario_producto_id: p.productoId, cantidad: Number(p.cantidad) }));
  if (filas.length > 0) {
    const { error: itErr } = await supabase.from('catalogo_set_items').insert(filas);
    if (itErr) return { ok: false, error: itErr.message };
  }

  await audit({
    modulo: 'catalogo', accion: set.id ? 'editar_set' : 'crear_set',
    entidadTipo: 'set', entidadId: setId, despues: { ...row, piezas: filas.length }
  }, currentUser);
  return { ok: true, id: setId };
}

export async function deleteSet(id, currentUser) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const { error } = await supabase.from('catalogo_sets').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  await audit({ modulo: 'catalogo', accion: 'eliminar_set', entidadTipo: 'set', entidadId: id }, currentUser);
  return { ok: true };
}
