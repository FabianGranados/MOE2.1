// =====================================================================
// MOE · Candado de crédito
//
// Evalúa si una cotización se puede confirmar como VENDIDA cuando es una
// venta A CRÉDITO (el cliente se lleva el material sin pagar todo). El
// responsable del crédito y la cartera es contabilidad/financiero, así que
// SOLO esos roles (y gerencia) pueden levantar el candado o autorizar una
// excepción. El comercial nunca.
//
// Devuelve:
//   · bloqueos     → impiden confirmar (salvo excepción autorizada)
//   · advertencias → no impiden, solo avisan
// =====================================================================

import { calcTotal } from './calculos.js';
import { money } from './format.js';

// Formas de pago que implican crédito (el cliente queda debiendo).
export const FORMAS_CREDITO = ['CREDITO', 'CREDICONTADO'];

const soloDigitos = (s) => String(s || '').replace(/\D/g, '');

function pagadoValidado(ev) {
  return (ev.pagos || [])
    .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

// Cartera pendiente del cliente: suma del saldo de sus ventas VENDIDO.
// Se excluye la cotización actual para no contarla dos veces.
export function carteraPendienteCliente(numeroDoc, eventos, excluirId) {
  const doc = soloDigitos(numeroDoc);
  if (!doc) return 0;
  return (eventos || [])
    .filter((e) =>
      e.estado === 'VENDIDO' &&
      e.id !== excluirId &&
      soloDigitos(e.numeroDocId) === doc
    )
    .reduce((acc, e) => acc + Math.max(0, calcTotal(e) - pagadoValidado(e)), 0);
}

// Roles que pueden levantar el candado / autorizar excepciones de crédito.
export const ROLES_AUTORIZA_CREDITO = new Set([
  'gerencia_general',
  'coord_admin_financiero',
  'asistente_contable',
  'contador_externo'
]);
export const puedeAutorizarCredito = (rol) => ROLES_AUTORIZA_CREDITO.has(rol);

// Evalúa el crédito para confirmar la venta. Solo aplica a ventas a crédito;
// las de contado pasan siempre (ya están pagas, no hay riesgo de cartera).
export function evaluarCreditoVenta({ ev, cliente, eventos }) {
  const bloqueos = [];
  const advertencias = [];
  const esCredito = FORMAS_CREDITO.includes(ev?.formaPago);
  if (!esCredito || !ev) {
    return { esCredito, bloqueos, advertencias, total: 0, cartera: 0, cupo: 0 };
  }

  const total = calcTotal(ev);

  if (!cliente) {
    bloqueos.push(
      'El cliente no está en el maestro de clientes, así que no tiene crédito aprobado. ' +
      'Para venderle a crédito, contabilidad debe registrarlo y aprobarle un cupo.'
    );
    return { esCredito, bloqueos, advertencias, total, cartera: 0, cupo: 0, cliente: null };
  }

  const estado = cliente.estadoCredito;
  const cupo = Number(cliente.montoAprobado) || 0;
  const cartera = carteraPendienteCliente(cliente.numeroDoc, eventos, ev.id);

  if (estado === 'suspendido') {
    bloqueos.push(
      'El crédito del cliente está SUSPENDIDO (normalmente por mora). No se puede vender ' +
      'a crédito hasta que contabilidad lo levante (al confirmar pago o un acuerdo).'
    );
  } else if (estado === 'sin_credito' || estado === 'en_proceso') {
    bloqueos.push(
      `El cliente no tiene crédito aprobado (estado: ${estado}). Para venderle a crédito, ` +
      'contabilidad debe aprobarle un cupo.'
    );
  } else if (estado === 'al_dia') {
    if (cupo <= 0) {
      bloqueos.push('El cliente está al día pero no tiene un cupo (monto aprobado) definido. Contabilidad debe asignarlo.');
    } else if (cartera + total > cupo) {
      bloqueos.push(
        `Esta venta dejaría al cliente con ${money(cartera + total)} de deuda y su cupo aprobado es ` +
        `${money(cupo)}. Supera el cupo en ${money(cartera + total - cupo)}.`
      );
    }
  }

  if (cliente.documentosAlDia === false) {
    advertencias.push('El cliente tiene documentos sin estar al día. Conviene verificar con contabilidad.');
  }

  return { esCredito, bloqueos, advertencias, total, cartera, cupo, cliente };
}
