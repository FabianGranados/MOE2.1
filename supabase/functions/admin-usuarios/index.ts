// =====================================================================
// MOE · Edge Function · admin-usuarios
//
// Gestión de usuarios del equipo para Gerencia y Dirección Comercial.
// Centraliza TODAS las escrituras sensibles (crear login, resetear
// contraseña, cambiar rol/estado) usando el service role, validando antes
// quién llama:
//   · Solo gerencia_general o direccion_comercial pueden usarla.
//   · direccion_comercial NO puede tocar cuentas de gerencia ni asignar el
//     rol gerencia_general (evita escalamiento de privilegios).
//
// Acciones (body.accion):
//   · crear           { email, password, nombre, alias?, telefono?, role_id }
//   · actualizar      { id, nombre?, alias?, telefono?, role_id? }
//   · set_activo      { id, activo }
//   · reset_password  { id, password }
//
// Deploy:
//   supabase functions deploy admin-usuarios
//   (verifica JWT por defecto: requiere sesión activa)
// =====================================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// Roles que la Dirección Comercial puede crear/editar/asignar.
const ROLES_DIRCOM = new Set(['asesor_comercial', 'direccion_comercial']);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

function jsonResp(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResp({ ok: false, error: 'METODO_NO_PERMITIDO' }, 405);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // 1) Identificar a quien llama por su JWT
  const authHeader = req.headers.get('Authorization') || '';
  const jwt = authHeader.replace('Bearer ', '').trim();
  if (!jwt) return jsonResp({ ok: false, error: 'NO_AUTORIZADO' }, 401);

  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  const caller = userData?.user;
  if (userErr || !caller) return jsonResp({ ok: false, error: 'NO_AUTORIZADO' }, 401);

  const { data: perfil } = await admin
    .from('usuarios')
    .select('role_id')
    .eq('id', caller.id)
    .maybeSingle();
  const rolCaller = perfil?.role_id;
  if (rolCaller !== 'gerencia_general' && rolCaller !== 'direccion_comercial') {
    return jsonResp({ ok: false, error: 'SIN_PERMISO' }, 403);
  }
  const esDirCom = rolCaller === 'direccion_comercial';

  // Helpers de validación de alcance
  const rolPermitido = (rol: string) => !esDirCom || ROLES_DIRCOM.has(rol);
  const validarObjetivo = async (id: string) => {
    const { data } = await admin.from('usuarios').select('role_id').eq('id', id).maybeSingle();
    if (!data) return { ok: false, error: 'NO_EXISTE' };
    if (esDirCom && data.role_id === 'gerencia_general') return { ok: false, error: 'NO_PUEDE_GERENCIA' };
    return { ok: true };
  };

  let body: any;
  try { body = await req.json(); } catch { return jsonResp({ ok: false, error: 'BODY_INVALIDO' }, 400); }
  const accion = body?.accion;

  try {
    if (accion === 'crear') {
      const email = String(body.email || '').toLowerCase().trim();
      const password = String(body.password || '');
      const nombre = String(body.nombre || '').trim();
      const role_id = String(body.role_id || '');
      if (!email || !password || !nombre || !role_id) return jsonResp({ ok: false, error: 'FALTAN_DATOS' }, 400);
      if (password.length < 6) return jsonResp({ ok: false, error: 'PASSWORD_CORTO' }, 400);
      if (!rolPermitido(role_id)) return jsonResp({ ok: false, error: 'ROL_NO_PERMITIDO' }, 403);

      const { data: created, error: cerr } = await admin.auth.admin.createUser({
        email, password, email_confirm: true
      });
      if (cerr || !created?.user) return jsonResp({ ok: false, error: cerr?.message || 'NO_SE_CREO_AUTH' }, 400);

      const newId = created.user.id;
      const { error: ierr } = await admin.from('usuarios').insert({
        id: newId, email, nombre,
        alias: body.alias ? String(body.alias).trim() : null,
        telefono: body.telefono ? String(body.telefono).trim() : null,
        role_id, activo: true
      });
      if (ierr) {
        await admin.auth.admin.deleteUser(newId); // rollback
        return jsonResp({ ok: false, error: ierr.message }, 400);
      }
      return jsonResp({ ok: true, id: newId });
    }

    if (accion === 'actualizar') {
      const id = String(body.id || '');
      if (!id) return jsonResp({ ok: false, error: 'FALTA_ID' }, 400);
      const chk = await validarObjetivo(id);
      if (!chk.ok) return jsonResp({ ok: false, error: chk.error }, 403);
      if (body.role_id !== undefined && !rolPermitido(String(body.role_id))) {
        return jsonResp({ ok: false, error: 'ROL_NO_PERMITIDO' }, 403);
      }
      const patch: Record<string, unknown> = {};
      if (body.nombre !== undefined) patch.nombre = String(body.nombre).trim();
      if (body.alias !== undefined) patch.alias = body.alias ? String(body.alias).trim() : null;
      if (body.telefono !== undefined) patch.telefono = body.telefono ? String(body.telefono).trim() : null;
      if (body.role_id !== undefined) patch.role_id = String(body.role_id);
      if (Object.keys(patch).length === 0) return jsonResp({ ok: false, error: 'NADA_QUE_ACTUALIZAR' }, 400);

      const { error } = await admin.from('usuarios').update(patch).eq('id', id);
      if (error) return jsonResp({ ok: false, error: error.message }, 400);
      return jsonResp({ ok: true });
    }

    if (accion === 'set_activo') {
      const id = String(body.id || '');
      if (!id) return jsonResp({ ok: false, error: 'FALTA_ID' }, 400);
      const chk = await validarObjetivo(id);
      if (!chk.ok) return jsonResp({ ok: false, error: chk.error }, 403);
      const { error } = await admin.from('usuarios').update({ activo: !!body.activo }).eq('id', id);
      if (error) return jsonResp({ ok: false, error: error.message }, 400);
      // Sincroniza el bloqueo de login en auth (ban indefinido / desbanear)
      await admin.auth.admin.updateUserById(id, { ban_duration: body.activo ? 'none' : '876000h' });
      return jsonResp({ ok: true });
    }

    if (accion === 'reset_password') {
      const id = String(body.id || '');
      const password = String(body.password || '');
      if (!id) return jsonResp({ ok: false, error: 'FALTA_ID' }, 400);
      if (password.length < 6) return jsonResp({ ok: false, error: 'PASSWORD_CORTO' }, 400);
      const chk = await validarObjetivo(id);
      if (!chk.ok) return jsonResp({ ok: false, error: chk.error }, 403);
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) return jsonResp({ ok: false, error: error.message }, 400);
      return jsonResp({ ok: true });
    }

    return jsonResp({ ok: false, error: 'ACCION_DESCONOCIDA' }, 400);
  } catch (e) {
    return jsonResp({ ok: false, error: String((e as Error)?.message || e) }, 500);
  }
});
