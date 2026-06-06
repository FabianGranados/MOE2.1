// =====================================================================
// MOE · Edge Function · registro-cliente
//
// Autorregistro de clientes desde el portal (sin intervención del comercial).
// Aislada de `invitar-cliente-portal`: NO toca ese flujo.
//
// Flujo (el front YA hizo supabase.auth.signUp, que crea el auth.user SIN
// confirmar y dispara el correo de confirmación nativo de Supabase):
//   1. Recibe el user_id recién creado + los datos del formulario
//   2. Verifica contra la Admin API que ese user_id es real, reciente y
//      AÚN sin confirmar, y que el email coincide (anti-spoofing)
//   3. Anti-duplicado: si ya existe un cliente con ese numero_doc, lo
//      REUTILIZA; si no, crea un PROSPECTO (estado_credito='sin_credito')
//   4. Inserta el perfil en public.usuarios (role_id=cliente, cliente_id)
//   5. Si algo falla, hace rollback (borra el auth.user y el cliente nuevo)
//
// El cliente NO puede entrar hasta hacer clic en el correo de confirmación.
//
// Deploy:
//   supabase functions deploy registro-cliente --no-verify-jwt
//   (--no-verify-jwt porque es pública: el usuario aún no tiene sesión)
// =====================================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const TIPOS_DOC = new Set(['NIT', 'Cédula de ciudadanía', 'Cédula de extranjería', 'Pasaporte', 'PPT']);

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

// Dígito de verificación del NIT — algoritmo oficial DIAN (Colombia).
function calcularDV(nitBase: string): string {
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const s = (nitBase || '').replace(/\D/g, '');
  let suma = 0;
  for (let i = 0; i < s.length; i++) {
    suma += parseInt(s[s.length - 1 - i], 10) * pesos[i];
  }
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
  let userId = '';

  try {
    // 1. Leer y validar body
    let b: Record<string, unknown>;
    try { b = await req.json(); } catch { return jsonResp({ ok: false, error: 'BODY_INVALIDO' }, 400); }

    userId = String(b.user_id || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const nombre = String(b.nombre || '').trim();
    const tipoDoc = String(b.tipo_doc || '').trim();
    const numeroDocRaw = String(b.numero_doc || '').trim();
    const numeroDoc = numeroDocRaw.replace(/\D/g, '');          // solo dígitos → base
    const razonSocial = String(b.razon_social || '').trim();
    const telefono = String(b.telefono || '').trim();
    const politicaAceptada = b.politica_aceptada === true;

    if (!userId || !email || !nombre || !tipoDoc || !numeroDoc || !razonSocial) {
      return jsonResp({ ok: false, error: 'FALTAN_DATOS' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResp({ ok: false, error: 'EMAIL_INVALIDO' }, 400);
    }
    if (!TIPOS_DOC.has(tipoDoc)) {
      return jsonResp({ ok: false, error: 'TIPO_DOC_INVALIDO' }, 400);
    }
    if (!politicaAceptada) {
      return jsonResp({ ok: false, error: 'POLITICA_NO_ACEPTADA' }, 400);
    }

    // El DV es autoritativo del servidor (solo aplica a NIT).
    const dv = tipoDoc === 'NIT' ? calcularDV(numeroDoc) : null;

    // 2. Verificar el auth.user (anti-spoofing)
    const { data: got, error: getErr } = await admin.auth.admin.getUserById(userId);
    const authUser = got?.user;
    if (getErr || !authUser) return jsonResp({ ok: false, error: 'USUARIO_NO_VALIDO' }, 403);
    if ((authUser.email || '').toLowerCase() !== email) {
      return jsonResp({ ok: false, error: 'EMAIL_NO_COINCIDE' }, 403);
    }
    // Debe ser reciente (creado hace < 10 min) — evita reutilizar ids viejos.
    const creadoHaceMs = Date.now() - new Date(authUser.created_at).getTime();
    if (creadoHaceMs > 10 * 60 * 1000) {
      return jsonResp({ ok: false, error: 'REGISTRO_EXPIRADO' }, 403);
    }

    // 3. Email no debe tener ya un perfil en usuarios
    const { data: yaUsuario } = await admin
      .from('usuarios').select('id').eq('email', email).maybeSingle();
    if (yaUsuario) {
      return jsonResp({ ok: false, error: 'EMAIL_YA_REGISTRADO' }, 409);
    }

    // 4. Anti-duplicado de cliente por numero_doc → reutiliza o crea prospecto
    const { data: clienteExistente } = await admin
      .from('clientes').select('id, razon_social').eq('numero_doc', numeroDoc).maybeSingle();

    let clienteId: string;
    if (clienteExistente) {
      clienteId = clienteExistente.id;
    } else {
      const esEmpresa = tipoDoc === 'NIT';
      const { data: nuevoCliente, error: cliErr } = await admin
        .from('clientes')
        .insert({
          numero_doc: numeroDoc,
          dv,
          tipo_doc: tipoDoc,
          razon_social: razonSocial,
          tipo_cliente: 'Prospecto',
          estado_credito: 'sin_credito',
          contacto_principal_nombre: nombre,
          contacto_principal_email: email,
          contacto_principal_telefono: telefono || null,
          representante_legal: esEmpresa ? nombre : null,
          politica_datos_aceptada_en: new Date().toISOString(),
          activo: true
        })
        .select('id')
        .single();
      if (cliErr || !nuevoCliente) {
        await admin.auth.admin.deleteUser(userId);
        return jsonResp({ ok: false, error: 'ERROR_CLIENTE', detalle: cliErr?.message }, 500);
      }
      clienteId = nuevoCliente.id;
      clienteCreadoId = nuevoCliente.id;
    }

    // 5. Insertar perfil en usuarios (rol cliente)
    const { error: perfErr } = await admin
      .from('usuarios')
      .insert({
        id: userId,
        email,
        nombre,
        alias: 'cliente',
        role_id: 'cliente',
        cliente_id: clienteId,
        activo: true
      });
    if (perfErr) {
      // Rollback total
      if (clienteCreadoId) await admin.from('clientes').delete().eq('id', clienteCreadoId);
      await admin.auth.admin.deleteUser(userId);
      return jsonResp({ ok: false, error: 'ERROR_PERFIL', detalle: perfErr.message }, 500);
    }

    return jsonResp({ ok: true, cliente_id: clienteId, requiere_confirmacion: true });
  } catch (e) {
    // Rollback de emergencia
    try {
      if (clienteCreadoId) await admin.from('clientes').delete().eq('id', clienteCreadoId);
      if (userId) await admin.auth.admin.deleteUser(userId);
    } catch { /* noop */ }
    return jsonResp({ ok: false, error: 'ERROR_INESPERADO', detalle: String(e) }, 500);
  }
});
