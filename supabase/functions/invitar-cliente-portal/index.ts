// =====================================================================
// MOE · Edge Function · invitar-cliente-portal
//
// Permite que un comercial (autenticado en MOE) cree el acceso al portal
// para un cliente. Dos modos:
//   · cliente_id      → invita a un cliente que ya existe en la BD
//   · nuevo_cliente   → crea un PROSPECTO (sin crédito) y lo invita en un paso
//
// La identidad se captura igual que en el autorregistro del cliente: el NIT
// se guarda en numero_doc (solo dígitos) y el DV aparte (calculado aquí), para
// que nunca se duplique un cliente por formato.
//
// Usa SERVICE_ROLE_KEY (solo server-side) para la Admin API de Auth.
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
  const charset = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pwd = '';
  for (let i = 0; i < 12; i++) pwd += charset[Math.floor(Math.random() * charset.length)];
  return pwd;
}

// Dígito de verificación del NIT — algoritmo oficial DIAN.
function calcularDV(nitBase: string): string {
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const s = (nitBase || '').replace(/\D/g, '');
  let suma = 0;
  for (let i = 0; i < s.length; i++) suma += parseInt(s[s.length - 1 - i], 10) * pesos[i];
  const r = suma % 11;
  return r > 1 ? String(11 - r) : String(r);
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResp({ ok: false, error: 'METODO_NO_PERMITIDO' }, 405);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  let clienteCreadoId: string | null = null;

  try {
    // 1. Validar caller
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return jsonResp({ ok: false, error: 'NO_AUTORIZADO' }, 401);
    const token = authHeader.replace('Bearer ', '');
    const { data: { user: caller }, error: callerErr } = await admin.auth.getUser(token);
    if (callerErr || !caller) return jsonResp({ ok: false, error: 'TOKEN_INVALIDO' }, 401);
    const { data: callerProfile } = await admin
      .from('usuarios').select('role_id').eq('id', caller.id).maybeSingle();
    if (!callerProfile || !ROLES_PERMITIDOS.has(callerProfile.role_id)) {
      return jsonResp({ ok: false, error: 'ROL_NO_PERMITIDO' }, 403);
    }

    // 2. Body
    let body: {
      email?: string; nombre?: string; cliente_id?: string;
      nuevo_cliente?: { razon_social?: string; numero_doc?: string; tipo_doc?: string; telefono?: string; tipo_cliente?: string };
    };
    try { body = await req.json(); } catch { return jsonResp({ ok: false, error: 'BODY_INVALIDO' }, 400); }

    const email = (body.email || '').trim().toLowerCase();
    const nombre = (body.nombre || '').trim() || 'Cliente';
    const clienteIdEntrada = (body.cliente_id || '').trim();
    const nuevo = body.nuevo_cliente;

    if (!email) return jsonResp({ ok: false, error: 'FALTAN_DATOS' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResp({ ok: false, error: 'EMAIL_INVALIDO' }, 400);
    if (!clienteIdEntrada && !(nuevo && nuevo.razon_social)) {
      return jsonResp({ ok: false, error: 'FALTAN_DATOS' }, 400);
    }

    // 3. Resolver el cliente: existente o crear prospecto
    let clienteId = '';
    let clienteNombre = '';

    if (clienteIdEntrada) {
      const { data: cliente } = await admin
        .from('clientes').select('id, razon_social').eq('id', clienteIdEntrada).maybeSingle();
      if (!cliente) return jsonResp({ ok: false, error: 'CLIENTE_NO_ENCONTRADO' }, 404);
      clienteId = cliente.id;
      clienteNombre = cliente.razon_social;
    } else {
      const tipoDoc = (nuevo!.tipo_doc || 'NIT').trim();
      const numeroBase = String(nuevo!.numero_doc || '').replace(/\D/g, '');
      const dv = tipoDoc === 'NIT' && numeroBase ? calcularDV(numeroBase) : null;
      const razonSocial = nuevo!.razon_social!.trim();

      // Dedup por numero_doc: reusar si ya existe
      let existente = null;
      if (numeroBase) {
        const { data } = await admin.from('clientes').select('id, razon_social').eq('numero_doc', numeroBase).maybeSingle();
        existente = data;
      }
      if (existente) {
        clienteId = existente.id;
        clienteNombre = existente.razon_social;
      } else {
        const { data: creado, error: cliErr } = await admin
          .from('clientes')
          .insert({
            numero_doc: numeroBase || null,
            dv,
            tipo_doc: tipoDoc,
            razon_social: razonSocial,
            tipo_cliente: nuevo!.tipo_cliente || 'Prospecto',
            estado_credito: 'sin_credito',
            contacto_principal_nombre: nombre,
            contacto_principal_email: email,
            contacto_principal_telefono: (nuevo!.telefono || '').trim() || null,
            creado_por: caller.id,
            activo: true
          })
          .select('id, razon_social')
          .single();
        if (cliErr || !creado) {
          return jsonResp({ ok: false, error: 'ERROR_CREANDO_CLIENTE', detalle: cliErr?.message }, 500);
        }
        clienteId = creado.id;
        clienteNombre = creado.razon_social;
        clienteCreadoId = creado.id;
      }
    }

    // 4. Email no debe estar ya en usuarios
    const { data: yaExiste } = await admin
      .from('usuarios').select('id, role_id').eq('email', email).maybeSingle();
    if (yaExiste) {
      if (clienteCreadoId) await admin.from('clientes').delete().eq('id', clienteCreadoId);
      return jsonResp({
        ok: false, error: 'EMAIL_YA_REGISTRADO',
        detalle: yaExiste.role_id === 'cliente' ? 'Este correo ya tiene acceso al portal.' : 'Este correo ya está en uso por otro rol.'
      }, 409);
    }

    // 5. Crear usuario en auth
    const password = generarPasswordSeguro();
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { invitado_por: caller.id, cliente_id: clienteId }
    });
    if (createErr || !created?.user) {
      if (clienteCreadoId) await admin.from('clientes').delete().eq('id', clienteCreadoId);
      return jsonResp({ ok: false, error: 'ERROR_AUTH', detalle: createErr?.message }, 500);
    }

    // 6. Insertar perfil en usuarios
    const { error: profileErr } = await admin
      .from('usuarios')
      .insert({ id: created.user.id, email, nombre, alias: 'cliente', role_id: 'cliente', cliente_id: clienteId, activo: true });
    if (profileErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      if (clienteCreadoId) await admin.from('clientes').delete().eq('id', clienteCreadoId);
      return jsonResp({ ok: false, error: 'ERROR_PERFIL', detalle: profileErr.message }, 500);
    }

    // 7. Credenciales para compartir
    return jsonResp({ ok: true, email, password, url: PORTAL_URL, cliente: clienteNombre });
  } catch (e) {
    try { if (clienteCreadoId) await admin.from('clientes').delete().eq('id', clienteCreadoId); } catch { /* noop */ }
    return jsonResp({ ok: false, error: 'ERROR_INESPERADO', detalle: String(e) }, 500);
  }
});
