// =====================================================================
// MOE · Adapter de importación de datos históricos (2024, 2025...)
// =====================================================================

import { supabase } from './supabase.js';

// ---------------------------------------------------------------------
// CSV parser sencillo · maneja comillas y comas dentro de campos
// ---------------------------------------------------------------------
export function parsearCSV(texto) {
  if (!texto || typeof texto !== 'string') return { headers: [], rows: [] };
  // Normalizar saltos de línea y quitar BOM
  const limpio = texto.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lineas = limpio.split('\n').filter((l) => l.trim().length > 0);
  if (lineas.length === 0) return { headers: [], rows: [] };

  // Detectar separador: coma o punto y coma (Excel CO suele usar ;)
  const primeraLinea = lineas[0];
  const sep = (primeraLinea.match(/;/g) || []).length > (primeraLinea.match(/,/g) || []).length ? ';' : ',';

  const parsearLinea = (linea) => {
    const out = [];
    let actual = '';
    let dentroComillas = false;
    for (let i = 0; i < linea.length; i++) {
      const c = linea[i];
      if (c === '"') {
        if (dentroComillas && linea[i + 1] === '"') { actual += '"'; i++; }
        else dentroComillas = !dentroComillas;
      } else if (c === sep && !dentroComillas) {
        out.push(actual.trim());
        actual = '';
      } else {
        actual += c;
      }
    }
    out.push(actual.trim());
    return out;
  };

  const headers = parsearLinea(lineas[0]).map((h) => h.toLowerCase().trim());
  const rows = [];
  for (let i = 1; i < lineas.length; i++) {
    const valores = parsearLinea(lineas[i]);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = (valores[idx] || '').trim(); });
    rows.push(obj);
  }
  return { headers, rows };
}

// ---------------------------------------------------------------------
// Validar cotizaciones — devuelve { validas, errores }
// ---------------------------------------------------------------------
const REQUERIDOS_COT = ['fecha_evento', 'razon_social', 'total_vendido'];

export function validarCotizaciones(rows) {
  const errores = [];
  const validas = [];
  rows.forEach((r, idx) => {
    const errsFila = [];
    REQUERIDOS_COT.forEach((campo) => {
      if (!r[campo]) errsFila.push(`falta ${campo}`);
    });
    if (r.fecha_evento && !/^\d{4}-\d{2}-\d{2}$/.test(r.fecha_evento)) {
      errsFila.push('fecha_evento debe ser YYYY-MM-DD');
    }
    if (r.total_vendido && isNaN(Number(r.total_vendido.replace(/[^\d.-]/g, '')))) {
      errsFila.push('total_vendido no es un número');
    }
    if (errsFila.length > 0) {
      errores.push({ fila: idx + 2, mensaje: errsFila.join(' · '), raw: r });
    } else {
      validas.push(limpiarNumeros(r, ['total_vendido', 'monto_facturado', 'version']));
    }
  });
  return { validas, errores };
}

const REQUERIDOS_PAGO = ['numero_cotizacion', 'fecha', 'monto'];

export function validarPagos(rows) {
  const errores = [];
  const validas = [];
  rows.forEach((r, idx) => {
    const errsFila = [];
    REQUERIDOS_PAGO.forEach((campo) => { if (!r[campo]) errsFila.push(`falta ${campo}`); });
    if (r.fecha && !/^\d{4}-\d{2}-\d{2}$/.test(r.fecha)) errsFila.push('fecha debe ser YYYY-MM-DD');
    if (r.monto && isNaN(Number(r.monto.replace(/[^\d.-]/g, '')))) errsFila.push('monto no es número');
    if (errsFila.length > 0) errores.push({ fila: idx + 2, mensaje: errsFila.join(' · '), raw: r });
    else validas.push(limpiarNumeros(r, ['monto']));
  });
  return { validas, errores };
}

const REQUERIDOS_GASTO = ['fecha_pago', 'concepto', 'monto'];

export function validarGastos(rows) {
  const errores = [];
  const validas = [];
  rows.forEach((r, idx) => {
    const errsFila = [];
    REQUERIDOS_GASTO.forEach((campo) => { if (!r[campo]) errsFila.push(`falta ${campo}`); });
    if (r.fecha_pago && !/^\d{4}-\d{2}-\d{2}$/.test(r.fecha_pago)) errsFila.push('fecha_pago debe ser YYYY-MM-DD');
    if (r.monto && isNaN(Number(r.monto.replace(/[^\d.-]/g, '')))) errsFila.push('monto no es número');
    if (errsFila.length > 0) errores.push({ fila: idx + 2, mensaje: errsFila.join(' · '), raw: r });
    else validas.push(limpiarNumeros(r, ['monto']));
  });
  return { validas, errores };
}

function limpiarNumeros(obj, campos) {
  const out = { ...obj };
  campos.forEach((c) => {
    if (out[c] && typeof out[c] === 'string') {
      out[c] = out[c].replace(/[^\d.-]/g, '');
    }
  });
  return out;
}

// ---------------------------------------------------------------------
// IMPORTAR — llama a RPCs en lote (uno a uno para ver errores)
// onProgress(actual, total, ultimoResultado) para mostrar avance
// ---------------------------------------------------------------------
export async function importarCotizaciones(filas, onProgress) {
  const resultados = { ok: 0, errores: [] };
  for (let i = 0; i < filas.length; i++) {
    const { data, error } = await supabase.rpc('importar_cotizacion_historica', { p_data: filas[i] });
    if (error) {
      resultados.errores.push({ fila: i + 2, mensaje: error.message, raw: filas[i] });
    } else if (data?.ok === false) {
      resultados.errores.push({ fila: i + 2, mensaje: data.error || 'error', raw: filas[i] });
    } else {
      resultados.ok++;
    }
    if (onProgress) onProgress(i + 1, filas.length);
  }
  return resultados;
}

export async function importarPagos(filas, onProgress) {
  const resultados = { ok: 0, errores: [] };
  for (let i = 0; i < filas.length; i++) {
    const { data, error } = await supabase.rpc('importar_pago_historico', { p_data: filas[i] });
    if (error) {
      resultados.errores.push({ fila: i + 2, mensaje: error.message, raw: filas[i] });
    } else if (data?.ok === false) {
      resultados.errores.push({ fila: i + 2, mensaje: `${data.error}${data.detalle ? ' · ' + data.detalle : ''}`, raw: filas[i] });
    } else {
      resultados.ok++;
    }
    if (onProgress) onProgress(i + 1, filas.length);
  }
  return resultados;
}

export async function importarGastos(filas, onProgress) {
  const resultados = { ok: 0, errores: [] };
  for (let i = 0; i < filas.length; i++) {
    const { data, error } = await supabase.rpc('importar_gasto_historico', { p_data: filas[i] });
    if (error) {
      resultados.errores.push({ fila: i + 2, mensaje: error.message, raw: filas[i] });
    } else if (data?.ok === false) {
      resultados.errores.push({ fila: i + 2, mensaje: data.error || 'error', raw: filas[i] });
    } else {
      resultados.ok++;
    }
    if (onProgress) onProgress(i + 1, filas.length);
  }
  return resultados;
}

// ---------------------------------------------------------------------
// Contadores de lo importado
// ---------------------------------------------------------------------
export async function contarHistorico() {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('contar_historico');
  if (error) return null;
  return data;
}

// ---------------------------------------------------------------------
// Generar CSV de plantilla (descarga) — para cuando confirmemos columnas
// ---------------------------------------------------------------------
export function generarPlantilla(columnas, ejemplo = null) {
  const headers = columnas.join(',');
  const filaEjemplo = ejemplo ? columnas.map((c) => `"${(ejemplo[c] || '').toString().replace(/"/g, '""')}"`).join(',') : '';
  return '﻿' + headers + (filaEjemplo ? '\n' + filaEjemplo : '');
}

export function descargarPlantilla(nombre, columnas, ejemplo = null) {
  const csv = generarPlantilla(columnas, ejemplo);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre.endsWith('.csv') ? nombre : `${nombre}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
