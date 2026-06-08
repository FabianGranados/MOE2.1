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

export const calcItemTotal = (it) =>
  it.precioManual != null ? Number(it.precioManual) : calcItemAuto(it);

export const esNoComisionable = (it) =>
  it.categoria === 'Servicios' && /transporte|montaje|desmontaje|hora[s]? *extra/i.test(it.nombre || '');

export const calcProductos = (ev) =>
  (ev.items || [])
    .filter((i) => !esNoComisionable(i))
    .reduce((s, i) => s + calcItemTotal(i), 0);

export const calcTransporte = (ev) =>
  (ev.items || []).filter(esNoComisionable).reduce((s, i) => s + calcItemTotal(i), 0);

// Descuento del comercial: porcentaje (0–15) aplicado SOLO al subtotal de
// productos. El transporte y los adicionales no se descuentan.
export const calcDescuentoPct = (ev) =>
  Math.max(0, Math.min(15, Math.round(Number(ev.descuentoPct) || 0)));

export const calcDescuentoMonto = (ev) =>
  Math.round(calcProductos(ev) * calcDescuentoPct(ev) / 100);

export const calcProductosNeto = (ev) => calcProductos(ev) - calcDescuentoMonto(ev);

export const calcBaseIva = (ev) => calcProductosNeto(ev) + calcTransporte(ev);

export const aplicaIva = (ev) => (ev.tipoDocumento || 'COTIZACION') !== 'REMISION';

export const calcIva = (ev) => (aplicaIva(ev) ? Math.round(calcBaseIva(ev) * 0.19) : 0);

export const calcTotal = (ev) => calcBaseIva(ev) + calcIva(ev);
export const calcPagado = (ev) =>
  (ev.pagos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
