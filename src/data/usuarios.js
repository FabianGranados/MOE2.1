// =====================================================================
// MOE · Datos · Gestión de usuarios del equipo
//
// Lectura directa de la tabla (todos los autenticados pueden listar).
// Las escrituras sensibles (crear login, cambiar rol/estado, resetear
// contraseña) van SIEMPRE por la edge function `admin-usuarios`, que valida
// el rol de quien llama y el alcance permitido.
// =====================================================================

import { supabase } from './supabase.js';

export async function fetchUsuarios() {
  const { data, error } = await supabase
    .from('usuarios')
    .select('id, email, nombre, alias, telefono, role_id, activo, cliente_id, created_at')
    .order('activo', { ascending: false })
    .order('nombre');
  if (error) {
    console.error('fetchUsuarios', error);
    return [];
  }
  return data || [];
}

// Invoca la edge function y normaliza la respuesta a { ok, ... }.
async function invocarAdmin(payload) {
  const { data, error } = await supabase.functions.invoke('admin-usuarios', { body: payload });
  if (error) {
    let msg = error.message || 'ERROR_FUNCION';
    try {
      const j = await error.context?.json?.();
      if (j?.error) msg = j.error;
    } catch { /* sin cuerpo JSON */ }
    return { ok: false, error: msg };
  }
  return data || { ok: false, error: 'SIN_RESPUESTA' };
}

export const crearUsuario = (u) =>
  invocarAdmin({ accion: 'crear', ...u });

export const actualizarUsuario = (u) =>
  invocarAdmin({ accion: 'actualizar', ...u });

export const setActivoUsuario = (id, activo) =>
  invocarAdmin({ accion: 'set_activo', id, activo });

export const resetPasswordUsuario = (id, password) =>
  invocarAdmin({ accion: 'reset_password', id, password });

// Mensajes legibles para los códigos de error de la edge function.
export const ERRORES_USUARIO = {
  SIN_PERMISO: 'No tienes permiso para gestionar usuarios.',
  NO_PUEDE_GERENCIA: 'No puedes modificar cuentas de Gerencia.',
  ROL_NO_PERMITIDO: 'Solo puedes asignar roles comerciales.',
  FALTAN_DATOS: 'Faltan datos obligatorios (correo, nombre, contraseña y rol).',
  PASSWORD_CORTO: 'La contraseña debe tener al menos 6 caracteres.',
  NO_EXISTE: 'El usuario ya no existe.',
  NO_AUTORIZADO: 'Tu sesión expiró, vuelve a entrar.'
};

export const mensajeError = (code) =>
  ERRORES_USUARIO[code] || code || 'Ocurrió un error.';
