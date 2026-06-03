// =====================================================================
// MOE · Adapter de Logística (vehículos + rutas + paradas)
// =====================================================================

import { supabase } from './supabase.js';
import { audit } from './audit.js';

// ---------------------------------------------------------------------
// MAPEO
// ---------------------------------------------------------------------
function rowToVehiculo(r) {
  if (!r) return null;
  return {
    id: r.id,
    placa: r.placa,
    marca: r.marca || '',
    modelo: r.modelo || '',
    ano: r.ano,
    tipo: r.tipo || 'otro',
    capacidadKg: r.capacidad_kg != null ? Number(r.capacidad_kg) : null,
    capacidadM3: r.capacidad_m3 != null ? Number(r.capacidad_m3) : null,
    conductorId: r.conductor_id,
    estado: r.estado || 'disponible',
    notas: r.notas || '',
    activo: r.activo !== false,
    creadoEn: r.creado_en
  };
}

function rowToRuta(r) {
  if (!r) return null;
  return {
    id: r.id,
    numero: r.numero,
    fecha: r.fecha,
    vehiculoId: r.vehiculo_id,
    cuadrillaId: r.cuadrilla_id || null,
    personalIds: r.personal_ids || [],
    bodegaId: r.bodega_id || null,
    conductorId: r.conductor_id,
    conductorNombre: r.conductor_nombre || '',
    estado: r.estado || 'planificada',
    horaSalidaEstimada: r.hora_salida_estimada,
    horaSalidaReal: r.hora_salida_real,
    horaRetornoEstimada: r.hora_retorno_estimada,
    horaRetornoReal: r.hora_retorno_real,
    kmIniciales: r.km_iniciales,
    kmFinales: r.km_finales,
    notas: r.notas || '',
    creadoPor: r.creado_por,
    creadoEn: r.creado_en
  };
}

function rowToParada(r) {
  if (!r) return null;
  return {
    id: r.id,
    rutaId: r.ruta_id,
    remisionId: r.remision_id,
    orden: r.orden || 1,
    tipo: r.tipo || 'entrega',
    horaEstimada: r.hora_estimada,
    horaReal: r.hora_real,
    estado: r.estado || 'pendiente',
    recibidoPorNombre: r.recibido_por_nombre || '',
    recibidoPorDoc: r.recibido_por_doc || '',
    firmaUrl: r.firma_url || '',
    fotoMontajeUrl: r.foto_montaje_url || '',
    observaciones: r.observaciones || '',
    recibidoBodegaEn: r.recibido_bodega_en || null,
    recibidoBodegaPor: r.recibido_bodega_por || null,
    recibidoBodegaCompleto: r.recibido_bodega_completo,
    recibidoBodegaObs: r.recibido_bodega_obs || '',
    creadoEn: r.creado_en
  };
}

// ---------------------------------------------------------------------
// VEHÍCULOS
// ---------------------------------------------------------------------
export async function fetchVehiculos() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('vehiculos')
    .select('*')
    .eq('activo', true)
    .order('placa', { ascending: true });
  if (error) { console.warn('[logistica.fetchVehiculos]', error.message); return []; }
  return (data || []).map(rowToVehiculo);
}

export async function crearVehiculo(datos) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.placa?.trim()) return { ok: false, error: 'PLACA_REQUERIDA' };
  const row = {
    placa: datos.placa.trim().toUpperCase(),
    marca: datos.marca?.trim() || null,
    modelo: datos.modelo?.trim() || null,
    ano: datos.ano ? Number(datos.ano) : null,
    tipo: datos.tipo || 'otro',
    capacidad_kg: datos.capacidadKg ? Number(datos.capacidadKg) : null,
    capacidad_m3: datos.capacidadM3 ? Number(datos.capacidadM3) : null,
    conductor_id: datos.conductorId || null,
    estado: datos.estado || 'disponible',
    notas: datos.notas?.trim() || null
  };
  const { data, error } = await supabase.from('vehiculos').insert(row).select().single();
  if (error) {
    if (error.message?.includes('vehiculos_placa_key')) return { ok: false, error: 'PLACA_DUPLICADA' };
    return { ok: false, error: error.message };
  }
  return { ok: true, data: rowToVehiculo(data) };
}

export async function actualizarVehiculo(id, patch) {
  if (!supabase || !id) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const row = {};
  if (patch.placa !== undefined) row.placa = patch.placa.trim().toUpperCase();
  if (patch.marca !== undefined) row.marca = patch.marca?.trim() || null;
  if (patch.modelo !== undefined) row.modelo = patch.modelo?.trim() || null;
  if (patch.ano !== undefined) row.ano = patch.ano ? Number(patch.ano) : null;
  if (patch.tipo !== undefined) row.tipo = patch.tipo;
  if (patch.capacidadKg !== undefined) row.capacidad_kg = patch.capacidadKg ? Number(patch.capacidadKg) : null;
  if (patch.capacidadM3 !== undefined) row.capacidad_m3 = patch.capacidadM3 ? Number(patch.capacidadM3) : null;
  if (patch.conductorId !== undefined) row.conductor_id = patch.conductorId || null;
  if (patch.estado !== undefined) row.estado = patch.estado;
  if (patch.notas !== undefined) row.notas = patch.notas?.trim() || null;
  if (patch.activo !== undefined) row.activo = !!patch.activo;
  row.actualizado_en = new Date().toISOString();
  const { error } = await supabase.from('vehiculos').update(row).eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------
// RUTAS + PARADAS
// ---------------------------------------------------------------------
export async function fetchRutas(desde, hasta) {
  if (!supabase) return [];
  let q = supabase.from('rutas').select('*').order('fecha', { ascending: false });
  if (desde) q = q.gte('fecha', desde);
  if (hasta) q = q.lte('fecha', hasta);
  const { data, error } = await q;
  if (error) { console.warn('[logistica.fetchRutas]', error.message); return []; }
  return (data || []).map(rowToRuta);
}

export async function fetchParadasByRuta(rutaId) {
  if (!supabase || !rutaId) return [];
  const { data, error } = await supabase
    .from('rutas_paradas')
    .select('*')
    .eq('ruta_id', rutaId)
    .order('orden', { ascending: true });
  if (error) return [];
  return (data || []).map(rowToParada);
}

export async function fetchTodasParadas() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('rutas_paradas')
    .select('*');
  if (error) return [];
  return (data || []).map(rowToParada);
}

export async function crearRuta(datos, currentUser) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos.fecha) return { ok: false, error: 'FECHA_REQUERIDA' };
  const row = {
    fecha: datos.fecha,
    vehiculo_id: datos.vehiculoId || null,
    bodega_id: datos.bodegaId || null,
    cuadrilla_id: datos.cuadrillaId || null,
    conductor_id: datos.conductorId || null,
    conductor_nombre: datos.conductorNombre?.trim() || null,
    hora_salida_estimada: datos.horaSalidaEstimada || null,
    hora_retorno_estimada: datos.horaRetornoEstimada || null,
    notas: datos.notas?.trim() || null,
    creado_por: currentUser?.id || null
  };
  const { data: ruta, error } = await supabase.from('rutas').insert(row).select().single();
  if (error) return { ok: false, error: error.message };

  // Asignar remisiones como paradas
  if (Array.isArray(datos.remisionIds) && datos.remisionIds.length > 0) {
    const paradas = datos.remisionIds.map((rid, i) => ({
      ruta_id: ruta.id,
      remision_id: rid,
      orden: i + 1,
      tipo: 'entrega'
    }));
    const { error: errP } = await supabase.from('rutas_paradas').insert(paradas);
    if (errP) {
      // Rollback: borrar la ruta
      await supabase.from('rutas').delete().eq('id', ruta.id);
      return { ok: false, error: 'ERROR_ASIGNANDO_REMISIONES', detalle: errP.message };
    }
  }

  return { ok: true, data: rowToRuta(ruta) };
}

// Reordenar paradas de una ruta. Recibe [{ id, orden }, ...]
export async function actualizarOrdenParadas(cambios) {
  if (!supabase || !Array.isArray(cambios) || cambios.length === 0) {
    return { ok: false, error: 'PARAMS_INVALIDOS' };
  }
  for (const c of cambios) {
    const { error } = await supabase
      .from('rutas_paradas')
      .update({ orden: c.orden, actualizado_en: new Date().toISOString() })
      .eq('id', c.id);
    if (error) return { ok: false, error: error.message };
  }
  return { ok: true };
}

// Actualizar datos de la ruta (vehículo, cuadrilla, hora de citación, notas)
export async function actualizarRuta(rutaId, patch) {
  if (!supabase || !rutaId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const row = {};
  if (patch.vehiculoId !== undefined) row.vehiculo_id = patch.vehiculoId || null;
  if (patch.cuadrillaId !== undefined) row.cuadrilla_id = patch.cuadrillaId || null;
  if (patch.personalIds !== undefined) row.personal_ids = Array.isArray(patch.personalIds) ? patch.personalIds : [];
  if (patch.conductorNombre !== undefined) row.conductor_nombre = patch.conductorNombre?.trim() || null;
  if (patch.horaSalidaEstimada !== undefined) row.hora_salida_estimada = patch.horaSalidaEstimada || null;
  if (patch.notas !== undefined) row.notas = patch.notas?.trim() || null;
  if (Object.keys(row).length === 0) return { ok: true };
  const { error } = await supabase.from('rutas').update(row).eq('id', rutaId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// Agregar una parada (montaje=entrega / desmontaje=recogida) a una ruta
export async function agregarParada(rutaId, remisionId, tipo, orden) {
  if (!supabase || !rutaId || !remisionId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { data, error } = await supabase
    .from('rutas_paradas')
    .insert({ ruta_id: rutaId, remision_id: remisionId, tipo: tipo || 'entrega', orden: orden || 1 })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: rowToParada(data) };
}

// Cierra el ciclo de una parada: confirma que se hizo, que NO se hizo, o la
// reabre. Deja rastro en audit_log (control anti-fraude: confirmar trabajo).
// estado: 'completada' | 'no_realizada' | 'pendiente'
export async function cerrarParada(paradaId, estado, { motivo, tipo, cliente } = {}, currentUser) {
  if (!supabase || !paradaId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  if (!['completada', 'no_realizada', 'pendiente'].includes(estado)) {
    return { ok: false, error: 'ESTADO_INVALIDO' };
  }
  const update = { estado, actualizado_en: new Date().toISOString() };
  if (estado === 'completada') update.hora_real = new Date().toISOString();
  else update.hora_real = null;
  if (estado === 'no_realizada') update.observaciones = (motivo || '').trim() || null;
  const { error } = await supabase.from('rutas_paradas').update(update).eq('id', paradaId);
  if (error) return { ok: false, error: error.message };

  await audit({
    modulo: 'logistica',
    accion: estado === 'completada' ? 'confirmar_parada' : estado === 'no_realizada' ? 'parada_no_realizada' : 'reabrir_parada',
    entidadTipo: 'rutas_paradas',
    entidadId: paradaId,
    despues: { estado, tipo: tipo || null, cliente: cliente || null },
    observaciones: estado === 'no_realizada' ? (motivo || '').trim() || 'Sin motivo' : null
  }, currentUser);

  return { ok: true };
}

// Recepción en bodega de un desmontaje: bodega confirma que el material
// recogido llegó (completo o con novedad). Cierra el ciclo del desmontaje.
export async function recibirEnBodega(paradaId, { completo, obs, cliente } = {}, currentUser) {
  if (!supabase || !paradaId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const update = {
    estado: 'completada',
    hora_real: new Date().toISOString(),
    recibido_bodega_en: new Date().toISOString(),
    recibido_bodega_por: currentUser?.id || null,
    recibido_bodega_completo: completo === true,
    recibido_bodega_obs: (obs || '').trim() || null,
    actualizado_en: new Date().toISOString()
  };
  const { error } = await supabase.from('rutas_paradas').update(update).eq('id', paradaId);
  if (error) return { ok: false, error: error.message };

  await audit({
    modulo: 'logistica',
    accion: 'recepcion_bodega',
    entidadTipo: 'rutas_paradas',
    entidadId: paradaId,
    despues: { recibido: true, completo: completo === true, cliente: cliente || null },
    observaciones: completo === true ? 'Llegó completo' : `Con novedad: ${(obs || '').trim() || 'sin detalle'}`
  }, currentUser);

  return { ok: true };
}

// Quitar una parada de la ruta (vuelve al pozo)
export async function quitarParada(paradaId) {
  if (!supabase || !paradaId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase.from('rutas_paradas').delete().eq('id', paradaId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function cambiarEstadoRuta(rutaId, nuevoEstado) {
  if (!supabase || !rutaId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const update = { estado: nuevoEstado };
  if (nuevoEstado === 'en_ruta') update.hora_salida_real = new Date().toISOString();
  if (nuevoEstado === 'completada') update.hora_retorno_real = new Date().toISOString();
  const { error } = await supabase.from('rutas').update(update).eq('id', rutaId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function eliminarRuta(rutaId) {
  if (!supabase || !rutaId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const { error } = await supabase.from('rutas').delete().eq('id', rutaId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// Confirmar entrega de una parada (logístico de campo)
export async function confirmarParada(paradaId, datos) {
  if (!supabase || !paradaId) return { ok: false, error: 'PARAMS_INVALIDOS' };
  const update = {
    estado: 'completada',
    hora_real: new Date().toISOString(),
    recibido_por_nombre: datos.recibidoPorNombre?.trim() || null,
    recibido_por_doc: datos.recibidoPorDoc?.trim() || null,
    observaciones: datos.observaciones?.trim() || null,
    actualizado_en: new Date().toISOString()
  };
  // Si hay foto/firma como data URL, las subimos a Storage
  if (datos.fotoMontajeArchivo) {
    const ext = (datos.fotoMontajeArchivo.name?.split('.').pop() || 'jpg').toLowerCase();
    const path = `montaje/${paradaId}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('comprobantes-pagos')
      .upload(path, datos.fotoMontajeArchivo, { contentType: datos.fotoMontajeArchivo.type || 'image/jpeg' });
    if (!upErr) {
      const { data: signed } = await supabase.storage
        .from('comprobantes-pagos')
        .createSignedUrl(path, 60 * 60 * 24 * 365);
      update.foto_montaje_url = signed?.signedUrl || null;
    }
  }
  if (datos.firmaDataUrl) {
    // La firma viene como data URL base64 desde canvas — convertir a blob y subir
    try {
      const fetchRes = await fetch(datos.firmaDataUrl);
      const blob = await fetchRes.blob();
      const path = `firmas/${paradaId}/${Date.now()}.png`;
      const { error: upErr } = await supabase.storage
        .from('comprobantes-pagos')
        .upload(path, blob, { contentType: 'image/png' });
      if (!upErr) {
        const { data: signed } = await supabase.storage
          .from('comprobantes-pagos')
          .createSignedUrl(path, 60 * 60 * 24 * 365);
        update.firma_url = signed?.signedUrl || null;
      }
    } catch (e) {
      console.warn('[confirmarParada] firma upload', e);
    }
  }

  const { error } = await supabase.from('rutas_paradas').update(update).eq('id', paradaId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
