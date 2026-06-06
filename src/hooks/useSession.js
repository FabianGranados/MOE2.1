import { useCallback, useEffect, useState } from 'react';
import { loadJSON, saveJSON, storage } from '../data/storage.js';
import { supabase, supabaseEnabled } from '../data/supabase.js';
import { audit } from '../data/audit.js';
import { USUARIOS } from '../constants.js';

const PROFILE_CACHE_KEY = 'moe-user-profile';

function readCachedProfile(authUserId) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PROFILE_CACHE_KEY) : null;
    const cached = raw ? JSON.parse(raw) : null;
    if (cached && cached.id === authUserId && cached.rol) return cached;
  } catch {}
  return null;
}

function writeCachedProfile(profile) {
  try {
    if (typeof localStorage !== 'undefined' && profile?.id && profile?.rol) {
      localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    }
  } catch {}
}

/**
 * Hook de sesión.
 * - Si Supabase está activo: usa supabase.auth (fuente de verdad).
 * - Si no: cae al flujo demo en localStorage.
 *
 * El currentUser expuesto tiene la forma:
 *   { id, email, nombre, alias, rol }
 *
 * Optimización (mayo 2026): si tenemos el perfil cacheado en
 * localStorage de un login previo, lo devolvemos al instante mientras
 * refrescamos en background. Resuelve el cuelgue del query a
 * public.usuarios después de SIGNED_IN, que dejaba al usuario atrapado
 * en loading aunque la sesión sí estaba creada.
 */
export function useSession() {
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);

  // --------- Modo Supabase ----------------------------------------------
  const fetchProfileFromDb = useCallback(async (authUser) => {
    const fetchPromise = supabase
      .from('usuarios')
      .select('id,email,nombre,alias,role_id,cliente_id,activo')
      .eq('id', authUser.id)
      .maybeSingle();
    const timeoutPromise = new Promise((resolve) =>
      setTimeout(() => resolve({ data: null, error: { message: 'TIMEOUT' } }), 8000)
    );
    return Promise.race([fetchPromise, timeoutPromise]);
  }, []);

  const loadSupabaseUser = useCallback(async (authUser) => {
    if (!authUser) return null;

    // 1) Si tenemos cache válida, devolvemos inmediatamente y refrescamos
    //    en background sin bloquear la UI.
    const cached = readCachedProfile(authUser.id);
    if (cached) {
      console.log('💾 [loadSupabaseUser] usando perfil cacheado para', authUser.email);
      // Refresh en background (no awaited, no bloquea)
      fetchProfileFromDb(authUser).then(({ data, error }) => {
        if (!error?.message && data) {
          const fresh = { id: data.id, email: data.email, nombre: data.nombre, alias: data.alias, rol: data.role_id, clienteId: data.cliente_id };
          writeCachedProfile(fresh);
          setCurrentUser((curr) => (curr?.id === fresh.id ? fresh : curr));
        }
      }).catch(() => {});
      return cached;
    }

    // 2) Sin cache: fetch con timeout
    const { data, error } = await fetchProfileFromDb(authUser);

    if (error?.message === 'TIMEOUT') {
      console.warn('⏱️ [loadSupabaseUser] query a usuarios tardó >8s. Devolviendo stub sinVincular para que el usuario pueda reintentar.');
      return {
        id: authUser.id,
        email: authUser.email,
        nombre: authUser.email,
        alias: null,
        rol: null,
        sinVincular: true
      };
    }
    if (error) {
      console.error('[useSession] ERROR leyendo public.usuarios:', error);
    }
    if (!data) {
      console.warn('[useSession] Usuario sin fila en public.usuarios');
      console.warn('  Fix: insertar fila en public.usuarios con ese id y role_id.');
    }
    if (error || !data) {
      return {
        id: authUser.id,
        email: authUser.email,
        nombre: authUser.email,
        alias: null,
        rol: null,
        sinVincular: true
      };
    }
    if (data.activo === false) {
      console.warn('[useSession] usuario inactivo');
      await supabase.auth.signOut();
      return null;
    }
    const profile = {
      id: data.id,
      email: data.email,
      nombre: data.nombre,
      alias: data.alias,
      rol: data.role_id,
      clienteId: data.cliente_id
    };
    writeCachedProfile(profile);
    return profile;
  }, [fetchProfileFromDb]);

  useEffect(() => {
    if (supabaseEnabled) {
      let mounted = true;
      let initialResolved = false;

      const resolveInitial = () => {
        if (mounted && !initialResolved) {
          initialResolved = true;
          setLoading(false);
        }
      };

      // Suscribirse a auth state. INITIAL_SESSION dispara casi de
      // inmediato (con o sin sesión cacheada). Eso resuelve el loading.
      // SIGNED_IN dispara después de login exitoso → carga el perfil
      // y dispara audit. SIGNED_OUT limpia.
      const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
        console.log('🔔 [useSession] onAuthStateChange event:', event, 'session?', !!session);
        if (!mounted) return;
        try {
          if (session?.user) console.log('  → cargando perfil de:', session.user.email);
          const u = await loadSupabaseUser(session?.user);
          console.log('  → perfil cargado:', u ? `rol=${u.rol}, alias=${u.alias}` : 'null');
          if (mounted) setCurrentUser(u);
          // Audit sólo cuando es un login real (no la sesión inicial)
          if (event === 'SIGNED_IN' && u && !u.sinVincular) {
            audit({ modulo: 'auth', accion: 'login', entidadTipo: 'usuario', entidadId: u.id }, u);
          }
        } catch (e) {
          console.error('❌ [useSession] onAuthStateChange ERROR:', e);
        } finally {
          resolveInitial();
        }
      });

      // Red de seguridad: si por la razón que sea onAuthStateChange no
      // dispara INITIAL_SESSION en 5s (token refresh colgado, red mala),
      // forzamos loading=false. El usuario verá el login; si tenía sesión
      // válida, vuelve a entrar limpio. Mejor que un spinner eterno.
      const timeoutId = setTimeout(() => {
        if (!initialResolved && mounted) {
          console.warn('[useSession] auth no respondió en 5s, asumiendo sin sesión');
          resolveInitial();
        }
      }, 5000);

      return () => {
        mounted = false;
        clearTimeout(timeoutId);
        sub?.subscription?.unsubscribe();
      };
    }
    // Modo demo: lee de localStorage
    (async () => {
      try {
        const s = await loadJSON('session', null);
        if (s) {
          const u = USUARIOS.find((x) => x.id === s.userId);
          if (u) setCurrentUser({ id: u.id, email: u.email, nombre: u.nombre, alias: u.alias, rol: u.rol });
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [loadSupabaseUser]);

  // --------- Login ------------------------------------------------------
  const login = useCallback(async (email, password) => {
    if (supabaseEnabled) {
      console.log('🔐 [login] iniciando signInWithPassword para:', email);
      const t0 = Date.now();

      const authPromise = supabase.auth.signInWithPassword({
        email: email.toLowerCase().trim(),
        password: password.trim()
      });
      const timeoutPromise = new Promise((resolve) =>
        setTimeout(() => resolve({ error: { message: 'TIMEOUT' } }), 25000)
      );
      const result = await Promise.race([authPromise, timeoutPromise]);
      const { data, error } = result;
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

      console.log(`🔐 [login] signInWithPassword respondió en ${elapsed}s · error?`, error?.message || 'no');
      if (data?.session) console.log('  → session creada ✓');
      if (data?.user) console.log('  → user.id:', data.user.id);

      if (error?.message === 'TIMEOUT') {
        return {
          ok: false,
          error: 'La conexión está lenta. Recarga la página (F5) — es muy probable que ya hayas entrado.'
        };
      }
      if (error) return { ok: false, error: 'Email o contraseña incorrectos' };

      // No esperamos loadSupabaseUser ni hacemos audit acá — el
      // listener onAuthStateChange lo hace cuando dispara SIGNED_IN.
      return { ok: true, user: data?.user };
    }
    // Modo demo
    const u = USUARIOS.find(
      (x) =>
        x.email.toLowerCase() === email.toLowerCase().trim() &&
        x.password === password.trim()
    );
    if (!u) return { ok: false, error: 'Email o contraseña incorrectos' };
    const user = { id: u.id, email: u.email, nombre: u.nombre, alias: u.alias, rol: u.rol };
    setCurrentUser(user);
    await saveJSON('session', { userId: u.id });
    audit({ modulo: 'auth', accion: 'login', entidadTipo: 'usuario', entidadId: u.id }, user);
    return { ok: true, user };
  }, [loadSupabaseUser]);

  const logout = useCallback(async () => {
    // Limpiar UI primero — si signOut o audit fallan, el usuario igual sale.
    setCurrentUser(null);
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(PROFILE_CACHE_KEY);
    } catch {}
    try {
      if (currentUser) {
        audit({ modulo: 'auth', accion: 'logout', entidadTipo: 'usuario', entidadId: currentUser.id }, currentUser);
      }
      if (supabaseEnabled) {
        await supabase.auth.signOut();
      } else {
        await storage.delete('session');
      }
    } catch (e) {
      console.warn('[useSession] logout error (sesión local ya cerrada):', e);
    }
  }, [currentUser]);

  return { loading, currentUser, login, logout, session: currentUser };
}
