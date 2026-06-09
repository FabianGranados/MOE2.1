export const multiplicadorDias = (d) => {
  const n = Math.max(1, Math.min(30, Number(d) || 1));
  if (n === 1) return 1.0;
  if (n === 2) return 1.4;
  if (n === 3) return 1.8;
  if (n <= 8) return 1 + (n - 1) * 0.3;
  return 3.1 + (n - 8) * 0.07;
};

export const calcItemAuto = (it) =>
  (Number(it.cantidad) || 0) * (Number(it.precioBase) || 0) * multiplicadorDias(it.dias);

// Tope de descuento por producto: no se puede bajar de 65% del precio de lista.
export const TOPE_DESCUENTO_PCT = 35;
export const minBaseConDescuento = (precioBase) =>
  Math.round((Number(precioBase) || 0) * (1 - TOPE_DESCUENTO_PCT / 100));

// Precio base efectivo de venta: el de catálogo, o el especial con descuento
// si el comercial lo fijó (siempre respetando el tope del 35%).
const baseVenta = (it) => {
  const base = Number(it.precioBase) || 0;
  const desc = Number(it.precioBaseDesc);
  if (it.precioBaseDesc != null && it.precioBaseDesc !== '' && desc > 0) {
    return Math.max(desc, minBaseConDescuento(base));
  }
  return base;
};

// Total de venta del renglón (con descuento por línea si aplica).
export const calcItemTotal = (it) => {
  // Legacy: cotizaciones viejas con precio_manual (total fijo) y sin precio_base_desc.
  if ((it.precioBaseDesc == null || it.precioBaseDesc === '') && it.precioManual != null) {
    return Number(it.precioManual);
  }
  return (Number(it.cantidad) || 0) * baseVenta(it) * multiplicadorDias(it.dias);
};

export const esNoComisionable = (it) =>
  it.categoria === 'Servicios' && /transporte|montaje|desmontaje|hora[s]? *extra/i.test(it.nombre || '');

// Subtotal de productos a precio de VENTA (neto, ya con descuentos por línea).
// Es también la base comisionable.
export const calcProductos = (ev) =>
  (ev.items || [])
    .filter((i) => !esNoComisionable(i))
    .reduce((s, i) => s + calcItemTotal(i), 0);

// Subtotal de productos a precio de LISTA (sin descuentos) — lo que ve el cliente por renglón.
export const calcProductosLista = (ev) =>
  (ev.items || [])
    .filter((i) => !esNoComisionable(i))
    .reduce((s, i) => s + calcItemAuto(i), 0);

export const calcTransporte = (ev) =>
  (ev.items || []).filter(esNoComisionable).reduce((s, i) => s + calcItemTotal(i), 0);

// Descuento general = suma de los ahorros por línea (lista − venta). Es lo que
// se muestra al cliente como UNA sola línea, sin desglosar por producto.
export const calcDescuentoMonto = (ev) => Math.max(0, calcProductosLista(ev) - calcProductos(ev));

// Porcentaje implícito del descuento general (solo para mostrar).
export const calcDescuentoPct = (ev) => {
  const lista = calcProductosLista(ev);
  return lista > 0 ? Math.round((calcDescuentoMonto(ev) / lista) * 100) : 0;
};

// Neto de productos = ya viene neto por línea.
export const calcProductosNeto = (ev) => calcProductos(ev);

export const calcBaseIva = (ev) => calcProductosNeto(ev) + calcTransporte(ev);

export const aplicaIva = (ev) => (ev.tipoDocumento || 'COTIZACION') !== 'REMISION';

export const calcIva = (ev) => (aplicaIva(ev) ? Math.round(calcBaseIva(ev) * 0.19) : 0);

export const calcTotal = (ev) => calcBaseIva(ev) + calcIva(ev);
export const calcPagado = (ev) =>
  (ev.pagos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
