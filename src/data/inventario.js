// =====================================================================
// MOE · Adapter de Inventario
// =====================================================================

import { supabase } from './supabase.js';
import { comprimirImagen } from '../utils/imagen.js';
import { audit } from './audit.js';

// ---------------------------------------------------------------------
// MAPEO
// ---------------------------------------------------------------------
function rowToCategoria(r) {
  if (!r) return null;
  return {
    id: r.id, nombre: r.nombre,
    orden: r.orden || 0, icono: r.icono || '',
    activo: r.activo !== false
  };
}

function rowToProducto(r) {
  if (!r) return null;
  return {
    id: r.id,
    categoriaId: r.categoria_id,
    categoriaNombre: r.categoria_nombre || '',
    nombre: r.nombre,
    codigoBase: r.codigo_base || '',
    descripcion: r.descripcion || '',
    fotoUrl: r.foto_url || '',
    color: r.color || '',
    material: r.material || '',
    medidas: r.medidas || '',
    medidaLargo: r.medida_largo != null ? Number(r.medida_largo) : null,
    medidaAlto: r.medida_alto != null ? Number(r.medida_alto) : null,
    medidaAncho: r.medida_ancho != null ? Number(r.medida_ancho) : null,
    medidaProfundidad: r.medida_profundidad != null ? Number(r.medida_profundidad) : null,
    medidaDiametro: r.medida_diametro != null ? Number(r.medida_diametro) : null,
    notas: r.notas || '',
    activo: r.activo !== false,
    cantDisponible: Number(r.cant_disponible) || 0,
    cantEnEvento: Number(r.cant_en_evento) || 0,
    cantReservado: Number(r.cant_reservado) || 0,
    cantReparacion: Number(r.cant_reparacion) || 0,
    cantDanado: Number(r.cant_danado) || 0,
    cantBaja: Number(r.cant_baja) || 0,
    cantActivo: Number(r.cant_activo) || 0,
    cantTotal: Number(r.cant_total) || 0
  };
}

function rowToItem(r) {
  if (!r) return null;
  return {
    id: r.id,
    productoId: r.producto_id,
    codigo: r.codigo,
    estado: r.estado || 'disponible',
    ubicacion: r.ubicacion || '',
    notas: r.notas || '',
    compradoEn: r.comprado_en,
    ultimoEventoId: r.ultimo_evento_id,
    creadoEn: r.creado_en
  };
}

function rowToMovimiento(r) {
  if (!r) return null;
  return {
    id: r.id,
    itemId: r.item_id,
    tipo: r.tipo,
    estadoAnterior: r.estado_anterior,
    estadoNuevo: r.estado_nuevo,
    ubicacionAnterior: r.ubicacion_anterior,
    ubicacionNueva: r.ubicacion_nueva,
    motivo: r.motivo || '',
    eventoId: r.evento_id,
    usuarioId: r.usuario_id,
    usuarioNombre: r.usuario_nombre || '',
    creadoEn: r.creado_en
  };
}

// ---------------------------------------------------------------------
// CATEGORÍAS
// ---------------------------------------------------------------------
export async function fetchCategorias() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('inventario_categorias').select('*')
    .eq('activo', true).order('orden', { ascending: true });
  if (error) { console.warn('[inventario.fetchCategorias]', error.message); return []; }
  return (data || []).map(rowToCategoria);
}

export async function crearCategoria({ nombre, icono, orden }) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  const { data, error } = await supabase
    .from('inventario_categorias')
    .insert({ nombre: nombre.trim(), icono, orden: orden || 0 })
    .select().single();
  if (error) {
    if (error.message?.includes('unique')) return { ok: false, error: 'NOMBRE_DUPLICADO' };
    return { ok: false, error: error.message };
  }
  return { ok: true, data: rowToCategoria(data) };
}

export async function actualizarCategoria(id, patch) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const row = {};
  if (patch.nombre !== undefined) row.nombre = patch.nombre.trim();
  if (patch.icono !== undefined) row.icono = patch.icono;
  if (patch.orden !== undefined) row.orden = patch.orden;
  if (patch.activo !== undefined) row.activo = !!patch.activo;
  const { error } = await supabase.from('inventario_categorias').update(row).eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------
// PRODUCTOS (con resumen de stock)
// ---------------------------------------------------------------------
export async function fetchProductosResumen() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('inventario_productos_resumen').select('*')
    .order('categoria_nombre', { ascending: true })
    .order('nombre', { ascending: true });
  if (error) { console.warn('[inventario.fetchProductosResumen]', error.message); return []; }
  return (data || []).map(rowToProducto);
}

export async function fetchProducto(productoId) {
  if (!supabase || !productoId) return null;
  const { data, error } = await supabase
    .from('inventario_productos_resumen').select('*')
    .eq('id', productoId).maybeSingle();
  if (error) { console.warn('[inventario.fetchProducto]', error.message); return null; }
  return rowToProducto(data);
}

// Medida válida: número > 0; si no, null.
const mnum = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

export async function crearProducto(datos, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.nombre?.trim()) return { ok: false, error: 'NOMBRE_REQUERIDO' };
  if (!datos.categoriaId) return { ok: false, error: 'CATEGORIA_REQUERIDA' };
  const row = {
    categoria_id: datos.categoriaId,
    nombre: datos.nombre.trim(),
    codigo_base: datos.codigoBase?.trim().toUpperCase() || null,
    descripcion: datos.descripcion?.trim() || null,
    foto_url: datos.fotoUrl || null,
    color: datos.color?.trim() || null,
    material: datos.material?.trim() || null,
    medidas: datos.medidas?.trim() || null,
    medida_largo: mnum(datos.medidaLargo),
    medida_alto: mnum(datos.medidaAlto),
    medida_ancho: mnum(datos.medidaAncho),
    medida_profundidad: mnum(datos.medidaProfundidad),
    medida_diametro: mnum(datos.medidaDiametro),
    notas: datos.notas?.trim() || null,
    creado_por: currentUser?.id || null
  };
  const { data, error } = await supabase
    .from('inventario_productos').insert(row).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data };
}

export async function actualizarProducto(id, patch) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const row = { actualizado_en: new Date().toISOString() };
  if (patch.nombre !== undefined) row.nombre = patch.nombre.trim();
  if (patch.codigoBase !== undefined) row.codigo_base = patch.codigoBase?.trim().toUpperCase() || null;
  if (patch.descripcion !== undefined) row.descripcion = patch.descripcion?.trim() || null;
  if (patch.fotoUrl !== undefined) row.foto_url = patch.fotoUrl || null;
  if (patch.color !== undefined) row.color = patch.color?.trim() || null;
  if (patch.material !== undefined) row.material = patch.material?.trim() || null;
  if (patch.medidas !== undefined) row.medidas = patch.medidas?.trim() || null;
  if (patch.medidaLargo !== undefined) row.medida_largo = mnum(patch.medidaLargo);
  if (patch.medidaAlto !== undefined) row.medida_alto = mnum(patch.medidaAlto);
  if (patch.medidaAncho !== undefined) row.medida_ancho = mnum(patch.medidaAncho);
  if (patch.medidaProfundidad !== undefined) row.medida_profundidad = mnum(patch.medidaProfundidad);
  if (patch.medidaDiametro !== undefined) row.medida_diametro = mnum(patch.medidaDiametro);
  if (patch.notas !== undefined) row.notas = patch.notas?.trim() || null;
  if (patch.categoriaId !== undefined) row.categoria_id = patch.categoriaId;
  if (patch.activo !== undefined) row.activo = !!patch.activo;
  const { error } = await supabase
    .from('inventario_productos').update(row).eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// Dar de baja un producto (activo=false). Solo gerencia/CAC (lo refuerza un
// trigger + esta UI). Reversible con reactivarProducto. Conserva historial.
export async function darDeBajaProducto(id, motivo, currentUser) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('inventario_productos')
    .update({ activo: false, actualizado_en: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  await audit({
    modulo: 'inventario', accion: 'dar_de_baja', entidadTipo: 'producto',
    entidadId: id, observaciones: motivo || null
  }, currentUser);
  return { ok: true };
}

export async function reactivarProducto(id, currentUser) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase
    .from('inventario_productos')
    .update({ activo: true, actualizado_en: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  await audit({ modulo: 'inventario', accion: 'reactivar', entidadTipo: 'producto', entidadId: id }, currentUser);
  return { ok: true };
}

// ---------------------------------------------------------------------
// ITEMS individuales
// ---------------------------------------------------------------------
export async function fetchItems(productoId) {
  if (!supabase || !productoId) return [];
  const { data, error } = await supabase
    .from('inventario_items').select('*')
    .eq('producto_id', productoId).order('codigo', { ascending: true });
  if (error) return [];
  return (data || []).map(rowToItem);
}

/**
 * Buscar items por código de serial (global, todos los productos)
 * Devuelve también el producto al que pertenecen.
 */
export async function buscarItemsGlobal(query) {
  if (!supabase || !query?.trim()) return [];
  const q = `%${query.trim().toUpperCase()}%`;
  const { data, error } = await supabase
    .from('inventario_items')
    .select('*, inventario_productos(id, nombre, categoria_id, foto_url, codigo_base)')
    .ilike('codigo', q).limit(50);
  if (error) return [];
  return (data || []).map((r) => ({
    ...rowToItem(r),
    producto: r.inventario_productos ? {
      id: r.inventario_productos.id,
      nombre: r.inventario_productos.nombre,
      categoriaId: r.inventario_productos.categoria_id,
      fotoUrl: r.inventario_productos.foto_url,
      codigoBase: r.inventario_productos.codigo_base
    } : null
  }));
}

export async function crearItemsLote({ productoId, codigoBase, cantidad, estadoInicial, ubicacion, compradoEn }, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!productoId || !cantidad || cantidad < 1) return { ok: false, error: 'PARAMS_INVALIDOS' };

  // Tomar el último número de serial existente para este código base
  const { data: existentes } = await supabase
    .from('inventario_items').select('codigo')
    .ilike('codigo', `${codigoBase}-%`).order('codigo', { ascending: false }).limit(1);
  let proximo = 1;
  if (existentes && existentes.length > 0) {
    const m = existentes[0].codigo.match(/-(\d+)$/);
    if (m) proximo = Number(m[1]) + 1;
  }

  const rows = [];
  for (let i = 0; i < cantidad; i++) {
    const numero = String(proximo + i).padStart(3, '0');
    rows.push({
      producto_id: productoId,
      codigo: `${codigoBase}-${numero}`,
      estado: estadoInicial || 'disponible',
      ubicacion: ubicacion || null,
      comprado_en: compradoEn || null,
      creado_por: currentUser?.id || null
    });
  }
  const { data, error } = await supabase
    .from('inventario_items').insert(rows).select('id, codigo');
  if (error) return { ok: false, error: error.message };

  // Movimientos de creación
  const movs = data.map((it) => ({
    item_id: it.id, tipo: 'creado',
    estado_nuevo: estadoInicial || 'disponible',
    ubicacion_nueva: ubicacion || null,
    usuario_id: currentUser?.id || null,
    usuario_nombre: currentUser?.nombre || ''
  }));
  await supabase.from('inventario_movimientos').insert(movs);
  return { ok: true, cantidad: data.length, codigos: data.map((d) => d.codigo) };
}

export async function actualizarItem(itemId, patch, currentUser, motivo) {
  if (!supabase || !itemId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  // Cargar estado previo para audit
  const { data: previo } = await supabase
    .from('inventario_items').select('estado, ubicacion').eq('id', itemId).maybeSingle();
  if (!previo) return { ok: false, error: 'ITEM_NO_ENCONTRADO' };

  const row = { actualizado_en: new Date().toISOString() };
  if (patch.estado !== undefined) row.estado = patch.estado;
  if (patch.ubicacion !== undefined) row.ubicacion = patch.ubicacion?.trim() || null;
  if (patch.notas !== undefined) row.notas = patch.notas?.trim() || null;

  const { error } = await supabase
    .from('inventario_items').update(row).eq('id', itemId);
  if (error) return { ok: false, error: error.message };

  // Registrar movimiento si cambió estado o ubicación
  const cambioEstado = patch.estado !== undefined && patch.estado !== previo.estado;
  const cambioUbi = patch.ubicacion !== undefined && patch.ubicacion !== previo.ubicacion;
  if (cambioEstado || cambioUbi) {
    await supabase.from('inventario_movimientos').insert({
      item_id: itemId,
      tipo: cambioEstado ? 'cambio_estado' : 'cambio_ubicacion',
      estado_anterior: cambioEstado ? previo.estado : null,
      estado_nuevo: cambioEstado ? patch.estado : null,
      ubicacion_anterior: cambioUbi ? previo.ubicacion : null,
      ubicacion_nueva: cambioUbi ? (patch.ubicacion || null) : null,
      motivo: motivo || null,
      usuario_id: currentUser?.id || null,
      usuario_nombre: currentUser?.nombre || ''
    });
  }
  return { ok: true };
}

/**
 * Cambio de estado masivo (operación bulk para bodega).
 * Devuelve cuántos se actualizaron y errores.
 */
export async function cambioEstadoMasivo(itemIds, nuevoEstado, motivo, currentUser) {
  if (!supabase || !itemIds?.length) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const resultados = { ok: 0, errores: [] };
  // Cargar estados previos para audit
  const { data: previos } = await supabase
    .from('inventario_items').select('id, estado, ubicacion').in('id', itemIds);
  const mapPrevio = {};
  (previos || []).forEach((p) => { mapPrevio[p.id] = p; });

  // Actualizar todos a la vez
  const { error } = await supabase
    .from('inventario_items')
    .update({ estado: nuevoEstado, actualizado_en: new Date().toISOString() })
    .in('id', itemIds);
  if (error) return { ok: false, error: error.message };

  // Registrar movimientos
  const movs = itemIds.map((id) => ({
    item_id: id,
    tipo: 'cambio_estado',
    estado_anterior: mapPrevio[id]?.estado || null,
    estado_nuevo: nuevoEstado,
    motivo: motivo || `Cambio masivo a ${nuevoEstado}`,
    usuario_id: currentUser?.id || null,
    usuario_nombre: currentUser?.nombre || ''
  }));
  await supabase.from('inventario_movimientos').insert(movs);

  resultados.ok = itemIds.length;
  return { ok: true, actualizados: itemIds.length };
}

export async function eliminarItem(itemId, motivo, currentUser) {
  if (!supabase || !itemId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  // En vez de eliminar físicamente, marcar como baja (para preservar historial)
  return await actualizarItem(itemId, { estado: 'baja' }, currentUser, motivo || 'Item dado de baja');
}

export async function fetchMovimientosItem(itemId) {
  if (!supabase || !itemId) return [];
  const { data, error } = await supabase
    .from('inventario_movimientos').select('*')
    .eq('item_id', itemId).order('creado_en', { ascending: false });
  if (error) return [];
  return (data || []).map(rowToMovimiento);
}

// ---------------------------------------------------------------------
// EXPORT CSV del inventario completo
// ---------------------------------------------------------------------
export function exportarInventarioCSV(productos) {
  const cols = [
    'categoria', 'producto', 'codigo_base', 'color', 'material', 'medidas',
    'cant_disponible', 'cant_en_evento', 'cant_reservado',
    'cant_reparacion', 'cant_danado', 'cant_baja', 'cant_total'
  ];
  const filas = productos.map((p) => [
    p.categoriaNombre, p.nombre, p.codigoBase, p.color, p.material, p.medidas,
    p.cantDisponible, p.cantEnEvento, p.cantReservado,
    p.cantReparacion, p.cantDanado, p.cantBaja, p.cantTotal
  ]);
  const csv = [cols, ...filas]
    .map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `inventario_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportarItemsCSV(items, producto) {
  const cols = ['codigo', 'estado', 'ubicacion', 'comprado_en', 'notas'];
  const filas = items.map((i) => [i.codigo, i.estado, i.ubicacion, i.compradoEn, i.notas]);
  const csv = [cols, ...filas]
    .map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `items_${(producto?.nombre || 'producto').replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------
// SUBIDA DE FOTO de producto
// ---------------------------------------------------------------------
export async function subirFotoProducto(archivo) {
  if (!supabase || !archivo) return { ok: false, error: 'PARAMS_INVALIDOS' };
  // Comprime y reencoda a WebP antes de subir (fotos más livianas).
  const file = await comprimirImagen(archivo, { maxLado: 1280, calidad: 0.82 });
  const ext = file.type === 'image/webp'
    ? 'webp'
    : (file.name?.split('.').pop() || 'jpg').toLowerCase();
  const path = `productos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('comprobantes-pagos')  // reusamos el bucket privado existente
    .upload(path, file, { contentType: file.type || 'image/jpeg' });
  if (upErr) return { ok: false, error: upErr.message };
  const { data: signed } = await supabase.storage
    .from('comprobantes-pagos')
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);  // 5 años
  return { ok: true, url: signed?.signedUrl || null };
}

// ---------------------------------------------------------------------
// OPTIMIZAR fotos ya subidas: descarga el original con el SDK (Blob del
// mismo origen → el canvas no se contamina, sin problema de CORS),
// recomprime a WebP y reemplaza la URL. Idempotente: salta las .webp.
// ---------------------------------------------------------------------
const BUCKET_FOTOS = 'comprobantes-pagos';

function rutaDesdeUrl(url) {
  if (!url) return null;
  const tras = url.split(`/${BUCKET_FOTOS}/`)[1];
  if (!tras) return null;
  return decodeURIComponent(tras.split('?')[0]);
}

export async function optimizarFotosExistentes(onProgress) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const { data: prods, error } = await supabase
    .from('inventario_productos')
    .select('id, nombre, foto_url')
    .not('foto_url', 'is', null);
  if (error) return { ok: false, error: error.message };

  const pendientes = (prods || []).filter(
    (p) => p.foto_url && !p.foto_url.toLowerCase().includes('.webp')
  );
  let optimizados = 0, fallidos = 0;

  for (let i = 0; i < pendientes.length; i++) {
    const p = pendientes[i];
    try {
      const ruta = rutaDesdeUrl(p.foto_url);

      // Descarga por la URL firmada existente (fetch → blob): no contamina
      // el canvas y no depende de políticas RLS de lectura del bucket.
      const resp = await fetch(p.foto_url);
      if (!resp.ok) { fallidos++; continue; }
      const blob = await resp.blob();
      if (!blob || !blob.type?.startsWith('image/')) { fallidos++; continue; }

      const original = new File([blob], (ruta?.split('/').pop()) || 'foto', { type: blob.type });
      const comprimido = await comprimirImagen(original, { maxLado: 1280, calidad: 0.82 });
      if (comprimido.type !== 'image/webp') { fallidos++; continue; }  // no se pudo convertir

      const nuevaRuta = `productos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
      const { error: uErr } = await supabase.storage
        .from(BUCKET_FOTOS)
        .upload(nuevaRuta, comprimido, { contentType: 'image/webp' });
      if (uErr) { fallidos++; continue; }

      const { data: signed } = await supabase.storage
        .from(BUCKET_FOTOS)
        .createSignedUrl(nuevaRuta, 60 * 60 * 24 * 365 * 5);

      const { error: upErr } = await supabase
        .from('inventario_productos')
        .update({ foto_url: signed?.signedUrl || null })
        .eq('id', p.id);
      if (upErr) { fallidos++; continue; }

      // Borra la foto vieja (best-effort, no bloquea).
      if (ruta) { try { await supabase.storage.from(BUCKET_FOTOS).remove([ruta]); } catch { /* ignore */ } }
      optimizados++;
    } catch {
      fallidos++;
    }
    onProgress?.({ hechos: i + 1, total: pendientes.length, optimizados, fallidos });
  }

  return { ok: true, total: pendientes.length, optimizados, fallidos };
}

// ---------------------------------------------------------------------
// IMPORTAR items con serial específico (preserva códigos originales)
// Formato esperado: rows con { categoria, producto, codigo_serial, estado, ubicacion }
// Una row = 1 item. Agrupa por (categoria, producto) y crea automáticamente
// el producto si no existe, luego inserta los items con sus seriales exactos.
// ---------------------------------------------------------------------
export async function importarInventarioConSeriales(rows, categoriasMap, currentUser, onProgress) {
  const resultados = { productos_creados: 0, productos_existentes: 0, items_creados: 0, errores: [] };

  // Agrupar por (categoria, producto)
  const grupos = new Map();
  rows.forEach((r) => {
    if (!r.codigo_serial?.trim() || !r.producto?.trim() || !r.categoria?.trim()) return;
    const key = `${r.categoria.trim().toLowerCase()}|||${r.producto.trim()}`;
    if (!grupos.has(key)) grupos.set(key, { categoria: r.categoria.trim(), producto: r.producto.trim(), items: [] });
    grupos.get(key).items.push(r);
  });

  let idx = 0;
  const total = grupos.size;
  for (const grupo of grupos.values()) {
    idx++;
    if (onProgress) onProgress(idx, total, grupo.producto);

    const categoriaId = categoriasMap[grupo.categoria.toLowerCase()];
    if (!categoriaId) {
      resultados.errores.push({ producto: grupo.producto, mensaje: `Categoría "${grupo.categoria}" no existe en MOE` });
      continue;
    }

    // Buscar si el producto ya existe (mismo nombre + categoría)
    const { data: existente } = await supabase
      .from('inventario_productos')
      .select('id')
      .eq('nombre', grupo.producto)
      .eq('categoria_id', categoriaId)
      .maybeSingle();

    let productoId;
    if (existente) {
      productoId = existente.id;
      resultados.productos_existentes++;
    } else {
      // Inferir código base del primer serial (PC-001 → PC)
      const primerSerial = grupo.items[0].codigo_serial;
      const codigoBase = primerSerial.includes('-')
        ? primerSerial.split('-').slice(0, -1).join('-').toUpperCase()
        : primerSerial.replace(/\d+$/, '').toUpperCase();

      const { data: nuevoProd, error: errProd } = await supabase
        .from('inventario_productos')
        .insert({
          categoria_id: categoriaId,
          nombre: grupo.producto,
          codigo_base: codigoBase,
          creado_por: currentUser?.id || null
        })
        .select('id').single();
      if (errProd) {
        resultados.errores.push({ producto: grupo.producto, mensaje: errProd.message });
        continue;
      }
      productoId = nuevoProd.id;
      resultados.productos_creados++;
    }

    // Insertar items con sus seriales originales
    const itemsRows = grupo.items.map((it) => ({
      producto_id: productoId,
      codigo: it.codigo_serial.trim(),
      estado: ['disponible', 'en_evento', 'reservado', 'reparacion', 'danado', 'baja'].includes(it.estado)
        ? it.estado : 'disponible',
      ubicacion: it.ubicacion?.trim() || null,
      creado_por: currentUser?.id || null
    }));

    // Insertar en chunks de 100 para evitar timeouts
    for (let i = 0; i < itemsRows.length; i += 100) {
      const chunk = itemsRows.slice(i, i + 100);
      const { data: insertados, error: errItems } = await supabase
        .from('inventario_items')
        .insert(chunk)
        .select('id');
      if (errItems) {
        // Si falla porque algún código ya existe, intentamos uno por uno para reportar específicos
        if (errItems.message?.includes('inventario_items_codigo_key')) {
          for (const item of chunk) {
            const { error: e } = await supabase.from('inventario_items').insert(item);
            if (e) {
              resultados.errores.push({
                producto: grupo.producto,
                mensaje: `Item ${item.codigo}: ${e.message?.includes('codigo_key') ? 'serial duplicado' : e.message}`
              });
            } else {
              resultados.items_creados++;
            }
          }
        } else {
          resultados.errores.push({ producto: grupo.producto, mensaje: errItems.message });
        }
      } else {
        resultados.items_creados += insertados.length;
        // Movimientos de creación
        await supabase.from('inventario_movimientos').insert(
          insertados.map((d) => ({
            item_id: d.id,
            tipo: 'creado',
            estado_nuevo: 'disponible',
            motivo: 'Import inicial desde Excel',
            usuario_id: currentUser?.id || null,
            usuario_nombre: currentUser?.nombre || ''
          }))
        );
      }
    }
  }

  return resultados;
}
