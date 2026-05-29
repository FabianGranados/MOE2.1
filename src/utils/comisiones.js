// =====================================================================
// MOE · Cálculo de comisiones progresivas
//
// Reglas operativas:
//   1. Comisiona el mes del EVENTO (fechaEvento), no el de venta ni pago.
//   2. Sólo cuentan cotizaciones VENDIDAS, en su versión vigente
//      (mayor número de version por numeroEvento), con cliente NO
//      bloqueado, y pagadas al 100% del total efectivo
//      (total − descuento).
//   3. Plazo máximo de pago: último día del 2do mes después del evento
//      (ej. evento 31-mayo → hasta 31-julio). Si no se pagó al 100%
//      antes, pierde definitivamente (NO arrastra).
//   4. Tramos progresivos:
//        V < umbral_minimo            → 0
//        V <= tramo1_hasta            → V × tramo1%
//        V >  tramo1_hasta            → (tramo1_hasta × tramo1%) + (V - tramo1_hasta) × tramo2%
//   5. Base comisionable por cotización:
//        base = sum(productos comisionables) − descuento_aplicado
//        (descuento se "come" la base comisionable primero)
//      Si descuento > base, base efectiva = 0.
//
// Casos de prueba (de la especificación):
//   V = 39.500.000  → comisión 0
//   V = 55.000.000  → comisión 825.000  (55M × 1.5%)
//   V = 85.000.000  → comisión 1.350.000 (1.05M + 15M × 2%)
// =====================================================================

import { calcProductos, calcPagado, calcTotal } from './calculos.js';

// Tramos por default (los reales viven en BD, pero esto sirve de
// fallback cuando todavía no se cargan).
export const TRAMOS_DEFAULT = {
  umbral_minimo: 40000000,
  tramo1_hasta: 70000000,
  tramo1_porcentaje: 1.5,
  tramo2_porcentaje: 2.0
};

// ---------------------------------------------------------------------
// Helpers de fecha
// ---------------------------------------------------------------------
function parseFecha(s) {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function ultimoDiaDelMes(year, monthIdx) {
  // monthIdx: 0=enero, 11=diciembre
  return new Date(year, monthIdx + 1, 0);
}

/**
 * Plazo máximo de cobro: último día del 2do mes después del evento.
 * Evento 31-mayo (mes=4) → último día del 4+2=6 (julio) = 31-jul.
 * Evento 15-jun  (mes=5) → último día del 5+2=7 (agosto) = 31-ago.
 */
export function plazoMaximoCobro(fechaEvento) {
  const d = parseFecha(fechaEvento);
  if (!d) return null;
  return ultimoDiaDelMes(d.getFullYear(), d.getMonth() + 2);
}

/** Días restantes para que la cotización pierda el derecho a comisión. */
export function diasRestantesParaPerder(fechaEvento, fechaActual = new Date()) {
  const plazo = plazoMaximoCobro(fechaEvento);
  if (!plazo) return null;
  const diff = plazo.getTime() - fechaActual.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

// ---------------------------------------------------------------------
// Helpers de cotización
// ---------------------------------------------------------------------

/**
 * De un conjunto de cotizaciones, devuelve sólo la versión más alta
 * (vigente) por cada numeroEvento. Las versiones obsoletas no comisionan.
 */
export function soloVersionesVigentes(cotizaciones) {
  const maxPorNumero = new Map();
  cotizaciones.forEach((c) => {
    const numero = c.numeroEvento || c.numero;
    const version = c.version || 1;
    const actual = maxPorNumero.get(numero);
    if (!actual || version > actual.version) {
      maxPorNumero.set(numero, c);
    }
  });
  return Array.from(maxPorNumero.values());
}

/**
 * Total efectivo = lo que el cliente debe pagar después de descuento.
 * Si no hay descuento, es el total normal.
 */
export function totalEfectivo(ev) {
  const total = calcTotal(ev);
  const desc = Number(ev.descuentoAplicado) || 0;
  return Math.max(0, total - desc);
}

/**
 * Suma de pagos VALIDADOS (los no validados no cuentan).
 */
export function pagosValidados(ev) {
  return (ev.pagos || [])
    .filter((p) => p.validado === true)
    .reduce((s, p) => s + (Number(p.monto) || 0), 0);
}

/**
 * ¿La cotización está 100% pagada (en pagos validados)?
 */
export function pagadaAl100(ev) {
  const objetivo = totalEfectivo(ev);
  if (objetivo <= 0) return false;
  return pagosValidados(ev) >= objetivo;
}

/**
 * Base comisionable de una cotización individual.
 *   base = productos_comisionables − descuento_aplicado
 * Si descuento > productos, base efectiva = 0 (no comisión negativa).
 */
export function baseComisionableEvento(ev) {
  const base = calcProductos(ev);
  const desc = Number(ev.descuentoAplicado) || 0;
  return Math.max(0, base - desc);
}

// ---------------------------------------------------------------------
// Estado de una cotización respecto a comisión (en un mes dado)
// ---------------------------------------------------------------------

/**
 * Determina qué pasa con esta cotización respecto a la comisión.
 * Devuelve un objeto con:
 *   estado: 'pagada' | 'pendiente' | 'perdida' | 'no_aplica'
 *   motivo: explicación legible
 *   base:  cuánto suma a V si estado === 'pagada'
 *   diasRestantes: días para perder (si pendiente) o vencidos (si perdida)
 */
export function estadoCotizacionParaComision(ev, opts = {}) {
  const { nitsBloqueados = new Set(), fechaActual = new Date() } = opts;

  if (ev.estado !== 'VENDIDO') {
    return { estado: 'no_aplica', motivo: 'No está vendida', base: 0 };
  }
  const total = totalEfectivo(ev);
  if (total <= 0) {
    return { estado: 'no_aplica', motivo: 'Total efectivo = 0', base: 0 };
  }
  if (nitsBloqueados.has((ev.numeroDocId || '').trim())) {
    return { estado: 'no_aplica', motivo: 'NIT bloqueado por gerencia', base: 0 };
  }

  const base = baseComisionableEvento(ev);
  const diasRestantes = diasRestantesParaPerder(ev.fechaEvento, fechaActual);

  if (pagadaAl100(ev)) {
    return { estado: 'pagada', motivo: 'Pago validado al 100%', base, diasRestantes };
  }
  if (diasRestantes === null) {
    return { estado: 'no_aplica', motivo: 'Sin fecha de evento', base: 0 };
  }
  if (diasRestantes < 0) {
    return {
      estado: 'perdida',
      motivo: `Pasaron ${Math.abs(diasRestantes)} días del plazo · perdida definitivamente`,
      base: 0,
      diasRestantes
    };
  }
  return {
    estado: 'pendiente',
    motivo: `Faltan ${diasRestantes} día(s) para que se pierda`,
    base,
    diasRestantes
  };
}

// ---------------------------------------------------------------------
// Aplicar tramos progresivos sobre un V acumulado
// ---------------------------------------------------------------------

export function aplicarTramos(V, tramos = TRAMOS_DEFAULT) {
  const { umbral_minimo, tramo1_hasta, tramo1_porcentaje, tramo2_porcentaje } = tramos;
  if (V < umbral_minimo) return 0;
  if (V <= tramo1_hasta) {
    return Math.round(V * (tramo1_porcentaje / 100));
  }
  const baseFijaTramo1 = tramo1_hasta * (tramo1_porcentaje / 100);
  const excedente = (V - tramo1_hasta) * (tramo2_porcentaje / 100);
  return Math.round(baseFijaTramo1 + excedente);
}

// ---------------------------------------------------------------------
// Cálculo principal: comisión de un comercial en un mes calendario
// ---------------------------------------------------------------------

/**
 * Para un comercial en (año, mes), calcula:
 *   · V (sumatoria de bases comisionables de cotizaciones ELEGIBLES)
 *   · comisión = aplicarTramos(V, tramosVigentes)
 *   · detalle por cotización (estado, motivo, base)
 *
 * Parámetros:
 *   comercialId: uuid (o alias en fallback)
 *   comercialAlias: para fallback si el id no matchea
 *   anio, mes: 1-based (mes 1-12)
 *   cotizaciones: array completo de eventos visibles
 *   tramos: rangos vigentes (o TRAMOS_DEFAULT)
 *   nitsBloqueados: Set<string> de NITs/CC bloqueados
 *   fechaActual: Date para evaluar plazos (default: ahora)
 */
export function calcularComisionMensual({
  comercialId,
  comercialAlias,
  anio,
  mes,
  cotizaciones,
  tramos = TRAMOS_DEFAULT,
  nitsBloqueados = new Set(),
  fechaActual = new Date()
}) {
  // 1) Filtrar por comercial (uuid o alias) y por mes del evento
  const mesEvento = (c) => {
    const d = parseFecha(c.fechaEvento);
    return d && d.getFullYear() === anio && (d.getMonth() + 1) === mes;
  };
  const esDelComercial = (c) =>
    (comercialId && c.createdBy === comercialId)
    || (comercialAlias && (c.comercial || '').toUpperCase() === String(comercialAlias).toUpperCase());

  const candidatas = cotizaciones.filter((c) => esDelComercial(c) && mesEvento(c));

  // 2) Sólo versiones vigentes
  const vigentes = soloVersionesVigentes(candidatas);

  // 3) Estado de cada una respecto a comisión
  const detalles = vigentes.map((ev) => ({
    cotizacion: ev,
    ...estadoCotizacionParaComision(ev, { nitsBloqueados, fechaActual })
  }));

  // 4) Sumar V de las pagadas
  const V = detalles
    .filter((d) => d.estado === 'pagada')
    .reduce((s, d) => s + d.base, 0);

  // 5) Aplicar tramos
  const comision = aplicarTramos(V, tramos);

  return { V, comision, detalles, tramos };
}

// ---------------------------------------------------------------------
// Resumen por comercial (para vistas de equipo)
// ---------------------------------------------------------------------

export function resumenPorComercial({
  anio,
  mes,
  cotizaciones,
  comerciales, // [{id, alias, nombre}]
  tramos = TRAMOS_DEFAULT,
  nitsBloqueados = new Set(),
  fechaActual = new Date()
}) {
  return comerciales.map((u) => {
    const calc = calcularComisionMensual({
      comercialId: u.id,
      comercialAlias: u.alias,
      anio, mes,
      cotizaciones,
      tramos,
      nitsBloqueados,
      fechaActual
    });
    return {
      comercial: u,
      V: calc.V,
      comision: calc.comision,
      eventosPagados: calc.detalles.filter((d) => d.estado === 'pagada').length,
      eventosPendientes: calc.detalles.filter((d) => d.estado === 'pendiente').length,
      eventosPerdidos: calc.detalles.filter((d) => d.estado === 'perdida').length
    };
  });
}
