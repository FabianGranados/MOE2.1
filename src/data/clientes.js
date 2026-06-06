// =====================================================================
// MOE · Adapter de Clientes y Crédito
// =====================================================================

import { supabase } from './supabase.js';
import { calcularDV } from '../utils/nit.js';

// ---------------------------------------------------------------------
// rowToCliente · normaliza a camelCase para la UI
// ---------------------------------------------------------------------
function rowToCliente(r) {
  if (!r) return null;
  return {
    id: r.id,
    numeroDoc: r.numero_doc,
    dv: r.dv || '',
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
    asesorId: r.asesor_id || null,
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
  const tipoDoc = c.tipoDoc || 'NIT';
  // El número se guarda SOLO con dígitos (base); el DV va aparte. Así nunca se
  // duplica un cliente por escribir "901473603" vs "901473603-9".
  const numeroBase = String(c.numeroDoc || '').replace(/\D/g, '');
  return {
    numero_doc: numeroBase,
    dv: tipoDoc === 'NIT' ? (c.dv || calcularDV(numeroBase) || null) : null,
    tipo_doc: tipoDoc,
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
  // Normaliza a solo dígitos para que coincida sin importar el formato
  // ("901473603-9", "901.473.603", etc.) → todos buscan "901473603".
  const limpio = String(numeroDoc).replace(/\D/g, '');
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

// Busca un cliente por el correo de su contacto principal (para autollenar la
// cotización a partir del pedido del cliente). Case-insensitive.
export async function fetchByEmail(email) {
  if (!supabase || !email) return null;
  const e = String(email).trim().toLowerCase();
  const { data, error } = await supabase
    .from('clientes')
    .select('*')
    .ilike('contacto_principal_email', e)
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn('[clientes.fetchByEmail]', error.message);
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
// asignarCabecera · define/cambia el comercial a cargo del cliente.
// Sólo gerencia/dirección (lo refuerza un trigger en BD). Queda en el
// historial del cliente para trazabilidad.
//   payload: { asesorId, asesorNombre, anteriorNombre }
// ---------------------------------------------------------------------
export async function asignarCabecera(clienteId, payload, currentUser) {
  if (!supabase) return { ok: false, error: 'Supabase off' };
  if (!clienteId) return { ok: false, error: 'Falta el cliente' };

  const { error } = await supabase
    .from('clientes')
    .update({
      asesor_id: payload.asesorId || null,
      actualizado_por: currentUser?.id || null,
      actualizado_en: new Date().toISOString()
    })
    .eq('id', clienteId);

  if (error) {
    console.error('[clientes.asignarCabecera]', error);
    return { ok: false, error: error.message };
  }

  // Historial visible en la ficha del cliente
  await supabase.from('clientes_credito_historial').insert({
    cliente_id: clienteId,
    campo: 'cabecera',
    valor_anterior: payload.anteriorNombre || '(sin asignar)',
    valor_nuevo: payload.asesorNombre || '(sin asignar)',
    motivo: 'Asignación de comercial a cargo',
    cambiado_por: currentUser?.id || null,
    cambiado_por_nombre: currentUser?.nombre || null
  });

  return { ok: true };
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

// =====================================================================
// DOCUMENTOS · cámara, RUT, cédula, certif bancaria, otros
// =====================================================================

const BUCKET = 'documentos-clientes';

export const TIPOS_DOCUMENTO = [
  { key: 'camara_comercio',  label: 'Cámara de Comercio', vence: true,  ayuda: 'Existencia y representación legal · suele tener 30 días de vigencia' },
  { key: 'rut',              label: 'RUT',                vence: false, ayuda: 'Registro Único Tributario' },
  { key: 'cedula_rep_legal', label: 'Cédula rep. legal',  vence: false, ayuda: 'Ambas caras de la cédula' },
  { key: 'certif_bancaria',  label: 'Certificación bancaria', vence: true, ayuda: 'Para pagos · usualmente 30 días de vigencia' },
  { key: 'otro',             label: 'Otro',               vence: false, ayuda: 'Cualquier otro documento' }
];

// Lista todos los documentos de un cliente
export async function fetchDocumentos(clienteId) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('clientes_documentos')
    .select('*')
    .eq('cliente_id', clienteId)
    .order('subido_en', { ascending: false });
  if (error) {
    console.warn('[clientes.fetchDocumentos]', error.message);
    return [];
  }
  return (data || []).map((d) => ({
    id: d.id,
    clienteId: d.cliente_id,
    tipo: d.tipo,
    nombreArchivo: d.nombre_archivo,
    rutaStorage: d.ruta_storage,
    fechaVigencia: d.fecha_vigencia,
    notas: d.notas || '',
    subidoPor: d.subido_por,
    subidoPorNombre: d.subido_por_nombre || '',
    subidoEn: d.subido_en
  }));
}

// Sube un archivo al storage y registra metadatos
export async function subirDocumento(clienteId, tipo, file, opts, currentUser) {
  if (!supabase) return { ok: false, error: 'Supabase off' };
  if (!file) return { ok: false, error: 'Falta el archivo' };

  // Ruta: clienteId/tipo/timestamp_nombrelimpio
  const nombreLimpio = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const ruta = `${clienteId}/${tipo}/${Date.now()}_${nombreLimpio}`;

  const { error: errUpload } = await supabase.storage
    .from(BUCKET)
    .upload(ruta, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type
    });

  if (errUpload) {
    console.error('[clientes.subirDocumento] upload:', errUpload);
    return { ok: false, error: errUpload.message };
  }

  // Registrar metadatos
  const { data, error: errInsert } = await supabase
    .from('clientes_documentos')
    .insert({
      cliente_id: clienteId,
      tipo,
      nombre_archivo: file.name,
      ruta_storage: ruta,
      fecha_vigencia: opts?.fechaVigencia || null,
      notas: opts?.notas || null,
      subido_por: currentUser?.id || null,
      subido_por_nombre: currentUser?.nombre || null
    })
    .select()
    .single();

  if (errInsert) {
    console.error('[clientes.subirDocumento] insert:', errInsert);
    // Si el insert falla, intentamos limpiar el archivo huérfano
    await supabase.storage.from(BUCKET).remove([ruta]);
    return { ok: false, error: errInsert.message };
  }

  return { ok: true, data };
}

// Genera URL firmada (1 hora) para ver/descargar
export async function urlFirmadaDocumento(ruta) {
  if (!supabase) return null;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(ruta, 3600);
  if (error) {
    console.warn('[clientes.urlFirmadaDocumento]', error.message);
    return null;
  }
  return data?.signedUrl || null;
}

// Borra un documento (file + metadatos)
export async function borrarDocumento(docId, rutaStorage) {
  if (!supabase) return { ok: false, error: 'Supabase off' };
  // Borrar archivo del storage
  await supabase.storage.from(BUCKET).remove([rutaStorage]);
  // Borrar fila de metadatos
  const { error } = await supabase
    .from('clientes_documentos')
    .delete()
    .eq('id', docId);
  if (error) {
    console.error('[clientes.borrarDocumento]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
