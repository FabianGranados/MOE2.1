// =====================================================================
// MOE · Adapter del Catálogo comercial (marketplace)
//
// Catálogo = vitrina de venta, agrupada por colecciones, con precio y foto.
// Separado del inventario operativo (unidades con serial).
// Los consumidores (Cotizador, EventForm, CatalogoView) esperan productos
// con forma "legacy": { id, codigo, nombre, categoria, precio, foto, stock,
// activo } — la mantenemos para no romper nada, y agregamos los campos
// nuevos (coleccionId, descripcion, esPaquete, incluye).
// =====================================================================

import { supabase } from './supabase.js';

const BUCKET = 'catalogo';

// ---------------------------------------------------------------------
// Normalización
// ---------------------------------------------------------------------
function rowToColeccion(r) {
  if (!r) return null;
  return {
    id: r.id,
    nombre: r.nombre,
    descripcion: r.descripcion || '',
    fotoUrl: r.foto_url || '',
    orden: Number(r.orden) || 0,
    activo: r.activo !== false,
    creadoEn: r.creado_en
  };
}

function rowToProducto(r, coleccionNombre = '') {
  if (!r) return null;
  return {
    id: r.id,
    coleccionId: r.coleccion_id || null,
    coleccionNombre,
    codigo: r.codigo || '',
    nombre: r.nombre,
    descripcion: r.descripcion || '',
    tipo: r.tipo || '',            // atajo por tipo de pieza (sofas, mesas, ...)
    precio: Number(r.precio) || 0,
    foto: r.foto_url || '',        // compat: FotoProducto / Cotizador usan p.foto
    fotoUrl: r.foto_url || '',
    esPaquete: !!r.es_paquete,
    incluye: r.incluye || '',
    orden: Number(r.orden) || 0,
    activo: r.activo !== false,
    // Compat con consumidores legacy:
    categoria: coleccionNombre,    // Cotizador filtra por p.categoria
    stock: null                    // el catálogo no maneja stock (null = sin límite)
  };
}

function productoToRow(p) {
  return {
    coleccion_id: p.coleccionId || null,
    codigo: p.codigo?.trim() || null,
    nombre: p.nombre?.trim() || null,
    descripcion: p.descripcion?.trim() || null,
    tipo: p.tipo || null,
    precio: Number(p.precio) || 0,
    foto_url: p.fotoUrl || p.foto || null,
    es_paquete: !!p.esPaquete,
    incluye: p.incluye?.trim() || null,
    orden: Number(p.orden) || 0,
    activo: p.activo !== false
  };
}

// ---------------------------------------------------------------------
// Lectura · el catálogo es un ESPEJO del inventario + capa de precios.
//   colecciones = categorías del inventario
//   productos   = productos del inventario (activos) con su precio (si lo tiene)
// La capa de precios (catalogo_precios) es invisible para logística (RLS):
// si falla la lectura, simplemente se muestran sin precio.
// ---------------------------------------------------------------------
export async function fetchCatalogo() {
  if (!supabase) return { colecciones: [], productos: [] };

  const [catRes, prodRes, precioRes] = await Promise.all([
    supabase.from('inventario_categorias').select('*').eq('activo', true).order('orden').order('nombre'),
    supabase.from('inventario_productos').select('*').eq('activo', true).order('nombre'),
    supabase.from('catalogo_precios').select('*')
  ]);

  if (catRes.error) console.warn('[catalogo.categorias]', catRes.error.message);
  if (prodRes.error) console.warn('[catalogo.productos]', prodRes.error.message);

  const precios = precioRes.error ? [] : (precioRes.data || []);
  const precioPorProd = new Map(precios.map((p) => [p.inventario_producto_id, p]));

  const colecciones = (catRes.data || []).map((c) => ({
    id: c.id,
    nombre: c.nombre,
    fotoUrl: c.foto_url || '',
    orden: Number(c.orden) || 0,
    activo: c.activo !== false
  }));
  const nombrePorId = new Map(colecciones.map((c) => [c.id, c.nombre]));

  const productos = (prodRes.data || []).map((r) => {
    const pr = precioPorProd.get(r.id);
    const coleccionNombre = nombrePorId.get(r.categoria_id) || '';
    return {
      id: r.id,                       // id del producto de INVENTARIO
      coleccionId: r.categoria_id || null,
      coleccionNombre,
      categoria: coleccionNombre,     // compat: Cotizador filtra por p.categoria
      codigo: r.codigo_base || '',
      nombre: r.nombre,
      descripcion: r.descripcion || '',
      medidas: r.medidas || '',
      medidaLargo: r.medida_largo != null ? Number(r.medida_largo) : null,
      medidaAlto: r.medida_alto != null ? Number(r.medida_alto) : null,
      medidaAncho: r.medida_ancho != null ? Number(r.medida_ancho) : null,
      medidaProfundidad: r.medida_profundidad != null ? Number(r.medida_profundidad) : null,
      medidaDiametro: r.medida_diametro != null ? Number(r.medida_diametro) : null,
      tipo: '',
      precio: pr ? Number(pr.precio) || 0 : 0,
      foto: r.foto_url || '',
      fotoUrl: r.foto_url || '',
      esPaquete: pr ? !!pr.es_paquete : false,
      incluye: pr?.incluye || '',
      orden: 0,
      activo: r.activo !== false,                       // activo en inventario
      publicado: pr ? pr.publicado !== false : true,    // visible al cliente
      precioPuesto: !!pr,                               // ya tiene precio cargado
      stock: null
    };
  });

  return { colecciones, productos };
}

// ---------------------------------------------------------------------
// Precio · capa aparte sobre el producto de inventario (oculta a logística)
// ---------------------------------------------------------------------
export async function guardarPrecio(inventarioProductoId, cambios, currentUser) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  if (!inventarioProductoId) return { ok: false, error: 'FALTA_PRODUCTO' };
  const row = {
    inventario_producto_id: inventarioProductoId,
    actualizado_por: currentUser?.id || null,
    actualizado_en: new Date().toISOString()
  };
  if (cambios.precio !== undefined) row.precio = Number(cambios.precio) || 0;
  if (cambios.publicado !== undefined) row.publicado = !!cambios.publicado;
  if (cambios.esPaquete !== undefined) row.es_paquete = !!cambios.esPaquete;
  if (cambios.incluye !== undefined) row.incluye = cambios.incluye?.trim() || null;
  const { error } = await supabase
    .from('catalogo_precios')
    .upsert(row, { onConflict: 'inventario_producto_id' });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}


// ---------------------------------------------------------------------
// Colecciones (CRUD)
// ---------------------------------------------------------------------
export async function upsertColeccion(col, currentUser) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const row = {
    nombre: col.nombre?.trim() || null,
    descripcion: col.descripcion?.trim() || null,
    foto_url: col.fotoUrl || null,
    orden: Number(col.orden) || 0,
    activo: col.activo !== false
  };
  if (col.id) {
    const { error } = await supabase.from('catalogo_colecciones').update(row).eq('id', col.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
  row.creado_por = currentUser?.id || null;
  const { data, error } = await supabase.from('catalogo_colecciones').insert(row).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToColeccion(data) };
}

export async function deleteColeccion(id) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const { error } = await supabase.from('catalogo_colecciones').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------
// Productos (CRUD)
// ---------------------------------------------------------------------
export async function upsertProducto(p, currentUser) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const row = productoToRow(p);
  if (p.id) {
    row.actualizado_en = new Date().toISOString();
    const { error } = await supabase.from('catalogo_productos').update(row).eq('id', p.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
  row.creado_por = currentUser?.id || null;
  const { data, error } = await supabase.from('catalogo_productos').insert(row).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToProducto(data) };
}

export async function deleteProducto(id) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const { error } = await supabase.from('catalogo_productos').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------
// Foto · bucket público 'catalogo' → URL pública (sin firmar)
// ---------------------------------------------------------------------
export async function subirFotoCatalogo(file) {
  if (!supabase || !file) return { ok: false, error: 'PARAMS_INVALIDOS' };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: 'La foto no puede pesar más de 5 MB' };
  const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase();
  const path = `productos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type || 'image/jpeg' });
  if (upErr) return { ok: false, error: upErr.message };
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { ok: true, url: data?.publicUrl || null };
}
