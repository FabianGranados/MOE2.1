// =====================================================================
// MOE · Acciones cliente / comercial relativas al portal
// =====================================================================

import { supabase } from './supabase.js';

/**
 * Aceptar una cotización (EN ESPERA → VENDIDO) como cliente.
 * Llama a la RPC SECURITY DEFINER que valida por contacto_email.
 */
export async function aceptarCotizacion(cotizacionId) {
  if (!supabase || !cotizacionId) return { ok: false, error: 'COTIZACION_REQUERIDA' };
  const { data, error } = await supabase.rpc('aceptar_cotizacion_como_cliente', {
    p_cotizacion_id: cotizacionId
  });
  if (error) return { ok: false, error: error.message };
  return data || { ok: false, error: 'SIN_RESPUESTA' };
}

/**
 * Invitar a un cliente al portal · llamado desde el comercial.
 * Invoca la Edge Function `invitar-cliente-portal` que:
 *   · valida que el caller es comercial/dir/gerencia
 *   · si llega `clienteId`, usa ese cliente; si no, crea un PROSPECTO con
 *     `nuevoCliente` ({ razonSocial, numeroDoc?, telefono?, tipoCliente? })
 *   · crea el auth.user con una contraseña aleatoria
 *   · inserta el perfil en public.usuarios con role_id=cliente
 *   · devuelve { email, password, url, cliente } para compartir
 */
export async function invitarClienteAlPortal({ email, nombre, clienteId, nuevoCliente }) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!email || (!clienteId && !nuevoCliente?.razonSocial)) {
    return { ok: false, error: 'FALTAN_DATOS' };
  }
  const body = { email, nombre };
  if (clienteId) {
    body.cliente_id = clienteId;
  } else {
    body.nuevo_cliente = {
      razon_social: nuevoCliente.razonSocial,
      numero_doc: nuevoCliente.numeroDoc || '',
      tipo_doc: nuevoCliente.tipoDoc || 'NIT',
      telefono: nuevoCliente.telefono || '',
      tipo_cliente: nuevoCliente.tipoCliente || 'Prospecto'
    };
  }
  const { data, error } = await supabase.functions.invoke('invitar-cliente-portal', { body });
  if (error) {
    // El SDK convierte error de la edge function en este formato
    return { ok: false, error: error.message || 'ERROR_INVOCANDO_FUNCION' };
  }
  return data || { ok: false, error: 'SIN_RESPUESTA' };
}

/**
 * Registrar un pago desde el portal cliente.
 * Sube la foto del comprobante a Storage (bucket comprobantes-pagos)
 * y luego inserta la fila en public.pagos con estado=pendiente.
 * Contabilidad lo valida después.
 *
 * @param {object} datos
 *   cotizacionId, monto, fecha, metodo, banco, referencia, notas, tipoPago
 * @param {File} archivo  - foto del comprobante
 */
export async function registrarPagoComoCliente(datos, archivo) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!datos?.cotizacionId) return { ok: false, error: 'COTIZACION_REQUERIDA' };
  if (!Number(datos.monto) || Number(datos.monto) <= 0) return { ok: false, error: 'MONTO_INVALIDO' };
  if (!datos.fecha) return { ok: false, error: 'FECHA_REQUERIDA' };
  if (!datos.metodo) return { ok: false, error: 'METODO_REQUERIDO' };
  if (!archivo) return { ok: false, error: 'COMPROBANTE_REQUERIDO' };

  // 1) Subir foto del comprobante
  const ext = (archivo.name?.split('.').pop() || 'jpg').toLowerCase();
  const fileName = `${datos.cotizacionId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('comprobantes-pagos')
    .upload(fileName, archivo, {
      contentType: archivo.type || 'image/jpeg',
      upsert: false
    });
  if (upErr) {
    return { ok: false, error: 'ERROR_SUBIENDO_COMPROBANTE', detalle: upErr.message };
  }

  // 2) URL firmada (válida 30 días) — Storage es bucket privado
  const { data: signed } = await supabase.storage
    .from('comprobantes-pagos')
    .createSignedUrl(fileName, 60 * 60 * 24 * 30);
  const fotoUrl = signed?.signedUrl || null;

  // 3) Insertar en pagos
  const { data, error } = await supabase
    .from('pagos')
    .insert({
      cotizacion_id: datos.cotizacionId,
      tipo_pago: datos.tipoPago || 'ANTICIPO',
      monto: Number(datos.monto),
      fecha: datos.fecha,
      metodo: datos.metodo,
      banco: datos.banco || null,
      referencia: datos.referencia || null,
      notas: datos.notas || null,
      foto_url: fotoUrl,
      estado: 'pendiente',
      validado: false
    })
    .select()
    .single();

  if (error) {
    // Limpiar el archivo subido para no dejar basura
    await supabase.storage.from('comprobantes-pagos').remove([fileName]).catch(() => {});
    return { ok: false, error: 'ERROR_REGISTRANDO_PAGO', detalle: error.message };
  }

  return { ok: true, pagoId: data.id };
}

/**
 * Enviar email de restablecimiento de contraseña.
 * Usa el flujo nativo de Supabase Auth.
 */
export async function pedirResetPassword(email) {
  if (!supabase || !email) return { ok: false, error: 'EMAIL_REQUERIDO' };
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
