// =====================================================================
// MOE · Adapter de Clientes y Crédito
// =====================================================================

import { supabase } from './supabase.js';

// ---------------------------------------------------------------------
// rowToCliente · normaliza a camelCase para la UI
// ---------------------------------------------------------------------
function rowToCliente(r) {
  if (!r) return null;
  return {
    id: r.id,
    numeroDoc: r.numero_doc,
    tipoDoc: r.tipo_doc || 'NIT',
    razonSocial: r.razon_social,
    nombreComercial: r.nombre_comercial || '',
    tipoCliente: r.tipo_cliente || '',
    contactoPrincipalNombre: r.contacto_principal_nombre || '',
    contactoPrincipalTelefono: r.contacto_principal_telefono || '',
    contactoPrincipalEmail: r.contacto_principal_email || '',
    contactoCarteraNombre: r.contacto_cartera_nombre || '',
    contactoCarteraTelefono: r.contacto_cartera_telefono || '',
    contactoCarteraEmail: r.contacto_cartera_email || '',
    representanteLegal: r.representante_legal || '',
    representanteLegalDoc: r.representante_legal_doc || '',
    estadoCredito: r.estado_credito || 'sin_credito',
    montoAprobado: r.monto_aprobado != null ? Number(r.monto_aprobado) : null,
    nivelRiesgo: r.nivel_riesgo || '',
    documentosAlDia: !!r.documentos_al_dia,
    quienAprueba: r.quien_aprueba || '',
    fechaCreacionCredito: r.fecha_creacion_credito || null,
    fechaVencimientoCredito: r.fecha_vencimiento_credito || null,
    comentarios: r.comentarios || '',
    creadoPor: r.creado_por,
    creadoEn: r.creado_en,
    actualizadoPor: r.actualizado_por,
    actualizadoEn: r.actualizado_en,
    activo: r.activo !== false
  };
}

// ---------------------------------------------------------------------
// clienteToRow · de camelCase a snake_case para la BD
// ---------------------------------------------------------------------
function clienteToRow(c) {
  return {
    numero_doc: String(c.numeroDoc || '').trim(),
    tipo_doc: c.tipoDoc || 'NIT',
    razon_social: c.razonSocial?.trim() || null,
    nombre_comercial: c.nombreComercial?.trim() || null,
    tipo_cliente: c.tipoCliente || null,
    contacto_principal_nombre: c.contactoPrincipalNombre?.trim() || null,
    contacto_principal_telefono: c.contactoPrincipalTelefono?.trim() || null,
    contacto_principal_email: c.contactoPrincipalEmail?.trim() || null,
    contacto_cartera_nombre: c.contactoCarteraNombre?.trim() || null,
    contacto_cartera_telefono: c.contactoCarteraTelefono?.trim() || null,
    contacto_cartera_email: c.contactoCarteraEmail?.trim() || null,
    representante_legal: c.representanteLegal?.trim() || null,
    representante_legal_doc: c.representanteLegalDoc?.trim() || null,
    estado_credito: c.estadoCredito || 'sin_credito',
    monto_aprobado: c.montoAprobado != null && c.montoAprobado !== '' ? Number(c.montoAprobado) : null,
    nivel_riesgo: c.nivelRiesgo || null,
    documentos_al_dia: !!c.documentosAlDia,
    quien_aprueba: c.quienAprueba || null,
    fecha_creacion_credito: c.fechaCreacionCredito || null,
    fecha_vencimiento_credito: c.fechaVencimientoCredito || null,
    comentarios: c.comentarios?.trim() || null,
    activo: c.activo !== false
  };
}

// ---------------------------------------------------------------------
// fetchAll · todos los clientes activos
// ---------------------------------------------------------------------
export async function fetchAll() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('clientes')
    .select('*')
    .order('razon_social');
  if (error) {
    console.warn('[clientes.fetchAll]', error.message);
    return [];
  }
  return (data || []).map(rowToCliente);
}

// ---------------------------------------------------------------------
// fetchByNumeroDoc · busca un cliente por su NIT/CC
// (devuelve null si no existe — útil para autocompletar en cotización)
// ---------------------------------------------------------------------
export async function fetchByNumeroDoc(numeroDoc) {
  if (!supabase || !numeroDoc) return null;
  const limpio = String(numeroDoc).trim();
  const { data, error } = await supabase
    .from('clientes')
    .select('*')
    .eq('numero_doc', limpio)
    .maybeSingle();
  if (error) {
    console.warn('[clientes.fetchByNumeroDoc]', error.message);
    return null;
  }
  return rowToCliente(data);
}

// ---------------------------------------------------------------------
// crearCliente
// ---------------------------------------------------------------------
export async function crearCliente(cliente, currentUser) {
  if (!supabase) return { ok: false, error: 'Supabase off' };
  const row = clienteToRow(cliente);
  row.creado_por = currentUser?.id || null;
  const { data, error } = await supabase
    .from('clientes')
    .insert(row)
    .select()
    .single();
  if (error) {
    console.error('[clientes.crearCliente]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true, data: rowToCliente(data) };
}

// ---------------------------------------------------------------------
// actualizarCliente · update con audit de campos sensibles del crédito
// ---------------------------------------------------------------------
export async function actualizarCliente(id, cambios, currentUser, motivoCambio = null) {
  if (!supabase) return { ok: false, error: 'Supabase off' };

  // Si están cambiando algo del crédito, registramos historial
  const camposCredito = ['estadoCredito', 'montoAprobado', 'nivelRiesgo', 'fechaVencimientoCredito', 'documentosAlDia'];
  const cambioCredito = Object.keys(cambios).some((k) => camposCredito.includes(k));

  // Para el historial, primero leemos el cliente actual
  let actual = null;
  if (cambioCredito) {
    const { data } = await supabase.from('clientes').select('*').eq('id', id).maybeSingle();
    actual = rowToCliente(data);
  }

  const row = clienteToRow(cambios);
  row.actualizado_por = currentUser?.id || null;
  row.actualizado_en = new Date().toISOString();

  // Sólo enviamos los campos que cambiaron (no toda la fila)
  const rowParcial = {};
  Object.keys(row).forEach((k) => {
    if (row[k] !== undefined) rowParcial[k] = row[k];
  });

  const { data, error } = await supabase
    .from('clientes')
    .update(rowParcial)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('[clientes.actualizarCliente]', error);
    return { ok: false, error: error.message };
  }

  // Registrar historial de cambios de crédito
  if (cambioCredito && actual) {
    const historial = [];
    if (cambios.estadoCredito && cambios.estadoCredito !== actual.estadoCredito) {
      historial.push({
        cliente_id: id,
        campo: 'estado_credito',
        valor_anterior: actual.estadoCredito,
        valor_nuevo: cambios.estadoCredito,
        motivo: motivoCambio || 'Sin motivo registrado',
        cambiado_por: currentUser?.id || null,
        cambiado_por_nombre: currentUser?.nombre || null
      });
    }
    if (cambios.montoAprobado != null && Number(cambios.montoAprobado) !== Number(actual.montoAprobado || 0)) {
      historial.push({
        cliente_id: id,
        campo: 'monto_aprobado',
        valor_anterior: String(actual.montoAprobado ?? ''),
        valor_nuevo: String(cambios.montoAprobado),
        motivo: motivoCambio || 'Sin motivo registrado',
        cambiado_por: currentUser?.id || null,
        cambiado_por_nombre: currentUser?.nombre || null
      });
    }
    if (cambios.nivelRiesgo && cambios.nivelRiesgo !== actual.nivelRiesgo) {
      historial.push({
        cliente_id: id,
        campo: 'nivel_riesgo',
        valor_anterior: actual.nivelRiesgo || '',
        valor_nuevo: cambios.nivelRiesgo,
        motivo: motivoCambio || 'Sin motivo registrado',
        cambiado_por: currentUser?.id || null,
        cambiado_por_nombre: currentUser?.nombre || null
      });
    }
    if (historial.length > 0) {
      await supabase.from('clientes_credito_historial').insert(historial);
    }
  }

  return { ok: true, data: rowToCliente(data) };
}

// ---------------------------------------------------------------------
// fetchHistorialCredito · audit de cambios de un cliente
// ---------------------------------------------------------------------
export async function fetchHistorialCredito(clienteId) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('clientes_credito_historial')
    .select('*')
    .eq('cliente_id', clienteId)
    .order('cambiado_en', { ascending: false });
  if (error) {
    console.warn('[clientes.fetchHistorialCredito]', error.message);
    return [];
  }
  return (data || []).map((h) => ({
    id: h.id,
    campo: h.campo,
    valorAnterior: h.valor_anterior,
    valorNuevo: h.valor_nuevo,
    motivo: h.motivo,
    cambiadoPor: h.cambiado_por,
    cambiadoPorNombre: h.cambiado_por_nombre || '',
    cambiadoEn: h.cambiado_en
  }));
}
