// =====================================================================
// MOE · Edge Function · invitar-cliente-portal
//
// Permite que un comercial (autenticado en MOE) cree una cuenta para
// uno de sus clientes finales sin perder su propia sesión. Usa el
// SERVICE_ROLE_KEY (sólo accesible server-side) para llamar a la
// Admin API de Supabase Auth.
//
// Flujo:
//   1. Valida que quien llama está autenticado y es comercial/dirección/gerencia
//   2. Genera una contraseña aleatoria
//   3. Crea el usuario en auth.users (email confirmado automáticamente)
//   4. Inserta la fila correspondiente en public.usuarios con role_id=cliente
//      y cliente_id apuntando al cliente que el comercial seleccionó
//   5. Si algo falla en (4), borra el auth.user para no dejar usuarios
//      huérfanos
//   6. Devuelve { email, password, url } para que el comercial los
//      copie y se los envíe al cliente por WhatsApp/email
//
// Deploy:
//   Opción A (Dashboard):
//     Supabase Dashboard → Edge Functions → New function
//     Nombre: invitar-cliente-portal
//     Pega este archivo · Deploy
//
//   Opción B (CLI):
//     supabase functions deploy invitar-cliente-portal
// =====================================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const PORTAL_URL = Deno.env.get('PORTAL_URL') || 'https://moe-three-swart.vercel.app';

const ROLES_PERMITIDOS = new Set([
  'gerencia_general',
  'direccion_comercial',
  'asesor_comercial'
]);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type'
};

function jsonResp(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

function generarPasswordSeguro(): string {
  // 12 caracteres legibles, sin ambiguos (0/O, 1/l/I)
  const charset = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pwd = '';
  for (let i = 0; i < 12; i++) {
    pwd += charset[Math.floor(Math.random() * charset.length)];
  }
  return pwd;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResp({ ok: false, error: 'METODO_NO_PERMITIDO' }, 405);
  }

  try {
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // 1. Validar caller
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResp({ ok: false, error: 'NO_AUTORIZADO' }, 401);
    }
    const token = authHeader.replace('Bearer ', '');
    const { data: { user: caller }, error: callerErr } =
      await admin.auth.getUser(token);
    if (callerErr || !caller) {
      return jsonResp({ ok: false, error: 'TOKEN_INVALIDO' }, 401);
    }
    const { data: callerProfile } = await admin
      .from('usuarios')
      .select('role_id')
      .eq('id', caller.id)
      .maybeSingle();
    if (!callerProfile || !ROLES_PERMITIDOS.has(callerProfile.role_id)) {
      return jsonResp({ ok: false, error: 'ROL_NO_PERMITIDO' }, 403);
    }

    // 2. Leer body
    let body: { email?: string; nombre?: string; cliente_id?: string };
    try {
      body = await req.json();
    } catch {
      return jsonResp({ ok: false, error: 'BODY_INVALIDO' }, 400);
    }
    const email = (body.email || '').trim().toLowerCase();
    const nombre = (body.nombre || '').trim() || 'Cliente';
    const clienteId = (body.cliente_id || '').trim();
    if (!email || !clienteId) {
      return jsonResp({ ok: false, error: 'FALTAN_DATOS' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResp({ ok: false, error: 'EMAIL_INVALIDO' }, 400);
    }

    // 3. Validar que el cliente existe
    const { data: cliente } = await admin
      .from('clientes')
      .select('id, razon_social')
      .eq('id', clienteId)
      .maybeSingle();
    if (!cliente) {
      return jsonResp({ ok: false, error: 'CLIENTE_NO_ENCONTRADO' }, 404);
    }

    // 4. Validar que el email no esté ya en uso en public.usuarios
    const { data: yaExiste } = await admin
      .from('usuarios')
      .select('id, role_id')
      .eq('email', email)
      .maybeSingle();
    if (yaExiste) {
      return jsonResp({
        ok: false,
        error: 'EMAIL_YA_REGISTRADO',
        detalle:
          yaExiste.role_id === 'cliente'
            ? 'Este correo ya tiene acceso al portal.'
            : 'Este correo ya está en uso por otro rol del sistema.'
      }, 409);
    }

    // 5. Crear usuario en auth
    const password = generarPasswordSeguro();
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { invitado_por: caller.id, cliente_id: clienteId }
    });
    if (createErr || !created?.user) {
      return jsonResp({
        ok: false,
        error: 'ERROR_AUTH',
        detalle: createErr?.message || 'no se pudo crear el usuario'
      }, 500);
    }

    // 6. Insertar fila en public.usuarios
    const { error: profileErr } = await admin
      .from('usuarios')
      .insert({
        id: created.user.id,
        email,
        nombre,
        alias: 'cliente',
        role_id: 'cliente',
        cliente_id: clienteId,
        activo: true
      });

    if (profileErr) {
      // Rollback: borrar el auth.user creado
      await admin.auth.admin.deleteUser(created.user.id);
      return jsonResp({
        ok: false,
        error: 'ERROR_PERFIL',
        detalle: profileErr.message
      }, 500);
    }

    // 7. Devolver credenciales para que el comercial las comparta
    return jsonResp({
      ok: true,
      email,
      password,
      url: PORTAL_URL,
      cliente: cliente.razon_social
    });
  } catch (e) {
    return jsonResp({
      ok: false,
      error: 'ERROR_INESPERADO',
      detalle: String(e)
    }, 500);
  }
});
