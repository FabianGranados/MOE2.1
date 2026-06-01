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
 *   · crea el auth.user con una contraseña aleatoria
 *   · inserta el perfil en public.usuarios con role_id=cliente
 *   · devuelve { email, password, url } para compartir
 */
export async function invitarClienteAlPortal({ email, nombre, clienteId }) {
  if (!supabase) return { ok: false, error: 'SUPABASE_NO_ACTIVO' };
  if (!email || !clienteId) return { ok: false, error: 'FALTAN_DATOS' };
  const { data, error } = await supabase.functions.invoke('invitar-cliente-portal', {
    body: { email, nombre, cliente_id: clienteId }
  });
  if (error) {
    // El SDK convierte error de la edge function en este formato
    return { ok: false, error: error.message || 'ERROR_INVOCANDO_FUNCION' };
  }
  return data || { ok: false, error: 'SIN_RESPUESTA' };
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
