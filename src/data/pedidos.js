// =====================================================================
// MOE · Adapter de Pedidos del cliente (autocotizador / carrito)
//
// El cliente envía un carrito → queda como "solicitud" (catalogo_pedidos).
// El comercial luego lo revisa y convierte en cotización formal.
// =====================================================================

import { supabase } from './supabase.js';
import { multiplicadorDias } from '../utils/calculos.js';

function rowToPedido(r, items = []) {
  if (!r) return null;
  return {
    id: r.id,
    clienteEmail: r.cliente_email,
    clienteNombre: r.cliente_nombre || '',
    fechaEvento: r.fecha_evento || '',
    tipoEvento: r.tipo_evento || '',
    ciudad: r.ciudad || '',
    direccion: r.direccion || '',
    notas: r.notas || '',
    montaje: r.montaje || null,
    desmontaje: r.desmontaje || null,
    totalEstimado: Number(r.total_estimado) || 0,
    estado: r.estado || 'enviado',
    comercialId: r.comercial_id || null,
    cotizacionId: r.cotizacion_id || null,
    motivoRechazo: r.motivo_rechazo || '',
    creadoEn: r.creado_en,
    items: items.map(rowToItem)
  };
}

function rowToItem(r) {
  return {
    id: r.id,
    catalogoProductoId: r.catalogo_producto_id || null,
    nombre: r.nombre,
    coleccion: r.coleccion || '',
    esPaquete: !!r.es_paquete,
    incluye: r.incluye || '',
    fotoUrl: r.foto_url || '',
    precioUnitario: Number(r.precio_unitario) || 0,
    cantidad: Number(r.cantidad) || 1,
    dias: Number(r.dias) || 1
  };
}

// Estimado de una línea: unidades × precio base × multiplicador por días
export function estimarLinea({ producto, cantidad, dias }) {
  return (Number(producto.precio) || 0) * (Number(cantidad) || 0) * multiplicadorDias(dias);
}

// ---------------------------------------------------------------------
// Crear pedido (cabecera + items) — lo usa el cliente al "Enviar"
// carrito: array de { producto, cantidad }
// datos:   { clienteEmail, clienteNombre, fechaEvento, tipoEvento, ciudad, direccion, notas }
// ---------------------------------------------------------------------
export async function crearPedido(datos, carrito) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  if (!carrito?.length) return { ok: false, error: 'El carrito está vacío' };

  const totalEstimado = carrito.reduce((s, linea) => s + estimarLinea(linea), 0);

  const { data: pedido, error: e1 } = await supabase
    .from('catalogo_pedidos')
    .insert({
      cliente_email: String(datos.clienteEmail || '').toLowerCase().trim(),
      cliente_nombre: datos.clienteNombre?.trim() || null,
      fecha_evento: datos.fechaEvento || null,
      tipo_evento: datos.tipoEvento?.trim() || null,
      ciudad: datos.ciudad?.trim() || null,
      direccion: datos.direccion?.trim() || null,
      notas: datos.notas?.trim() || null,
      montaje: datos.montaje || null,
      desmontaje: datos.desmontaje || null,
      // Comercial elegido por el cliente (sólo aplica si no tiene cabecera;
      // si la tiene, un trigger lo fuerza a su comercial a cargo).
      comercial_id: datos.comercialId || null,
      total_estimado: totalEstimado
    })
    .select()
    .single();

  if (e1) return { ok: false, error: e1.message };

  const itemsRows = carrito.map(({ producto, cantidad, dias }) => ({
    pedido_id: pedido.id,
    catalogo_producto_id: producto.id || null,
    nombre: producto.nombre,
    coleccion: producto.coleccionNombre || producto.categoria || null,
    es_paquete: !!producto.esPaquete,
    incluye: producto.incluye || null,
    foto_url: producto.fotoUrl || producto.foto || null,
    precio_unitario: Number(producto.precio) || 0,
    cantidad: Number(cantidad) || 1,
    dias: Number(dias) || 1
  }));

  const { error: e2 } = await supabase.from('catalogo_pedido_items').insert(itemsRows);
  if (e2) return { ok: false, error: e2.message };

  return { ok: true, data: rowToPedido(pedido, []) };
}

// ---------------------------------------------------------------------
// Pedidos del cliente logueado (RLS filtra por su email)
// ---------------------------------------------------------------------
export async function fetchMisPedidos() {
  if (!supabase) return [];
  const { data: peds, error } = await supabase
    .from('catalogo_pedidos')
    .select('*')
    .order('creado_en', { ascending: false });
  if (error) { console.warn('[pedidos.fetchMisPedidos]', error.message); return []; }
  if (!peds?.length) return [];

  const ids = peds.map((p) => p.id);
  const { data: items } = await supabase
    .from('catalogo_pedido_items')
    .select('*')
    .in('pedido_id', ids);

  const porPedido = new Map();
  (items || []).forEach((it) => {
    if (!porPedido.has(it.pedido_id)) porPedido.set(it.pedido_id, []);
    porPedido.get(it.pedido_id).push(it);
  });

  return peds.map((p) => rowToPedido(p, porPedido.get(p.id) || []));
}

// Para el área comercial: la RLS ya segmenta (asesor ve los suyos + el
// pozo común; Dirección/Gerencia ven todo). Misma consulta.
export const fetchPedidos = fetchMisPedidos;

// ---------------------------------------------------------------------
// Cabecera del cliente logueado · { id, nombre } o null
// (para mostrar "Te atiende: X" en el portal)
// ---------------------------------------------------------------------
export async function fetchMiCabecera() {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('mi_cabecera');
  if (error) { console.warn('[pedidos.fetchMiCabecera]', error.message); return null; }
  const row = Array.isArray(data) ? data[0] : data;
  return row ? { id: row.id, nombre: row.nombre } : null;
}

// ---------------------------------------------------------------------
// Comerciales disponibles para el selector (cliente sin cabecera) y para
// asignar cabecera desde la ficha del cliente · [{ id, nombre }]
// ---------------------------------------------------------------------
export async function fetchComercialesDisponibles() {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('comerciales_disponibles');
  if (error) { console.warn('[pedidos.fetchComercialesDisponibles]', error.message); return []; }
  return (data || []).map((r) => ({ id: r.id, nombre: r.nombre }));
}

// ---------------------------------------------------------------------
// Actualizar estado / asignación del pedido (área comercial)
// ---------------------------------------------------------------------
export async function actualizarPedido(id, patch) {
  if (!supabase) return { ok: false, error: 'SIN_SUPABASE' };
  const row = { actualizado_en: new Date().toISOString() };
  if (patch.estado !== undefined) row.estado = patch.estado;
  if (patch.comercialId !== undefined) row.comercial_id = patch.comercialId;
  if (patch.cotizacionId !== undefined) row.cotizacion_id = patch.cotizacionId;
  if (patch.motivoRechazo !== undefined) row.motivo_rechazo = patch.motivoRechazo;
  const { error } = await supabase.from('catalogo_pedidos').update(row).eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
