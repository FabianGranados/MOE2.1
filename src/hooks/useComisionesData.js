import { useCallback, useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from '../data/supabase.js';
import {
  fetchRangosVigentes, fetchNitsBloqueados, fetchLiquidaciones,
  crearNuevosRangos, agregarNitBloqueado, quitarNitBloqueado,
  liquidarMes, aplicarDescuento
} from '../data/comisiones.js';
import { TRAMOS_DEFAULT } from '../utils/comisiones.js';

/**
 * Hook que carga (y mantiene actualizado) todo lo que necesita el
 * módulo de comisiones:
 *   · rangos vigentes
 *   · NITs bloqueados
 *   · liquidaciones mensuales
 *   · lista de comerciales (de public.usuarios)
 *
 * Refresca cuando el usuario hace login (SIGNED_IN).
 */
export function useComisionesData() {
  const [rangos, setRangos] = useState(TRAMOS_DEFAULT);
  const [nitsBloqueados, setNitsBloqueados] = useState([]);
  const [liquidaciones, setLiquidaciones] = useState([]);
  const [comerciales, setComerciales] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  const refresh = useCallback(async () => {
    if (!supabaseEnabled) {
      setHydrated(true);
      return;
    }
    try {
      const [r, n, l, c] = await Promise.all([
        fetchRangosVigentes(),
        fetchNitsBloqueados(),
        fetchLiquidaciones(),
        fetchComercialesAll()
      ]);
      if (r) setRangos(r);
      setNitsBloqueados(n);
      setLiquidaciones(l);
      setComerciales(c);
    } catch (e) {
      console.warn('[useComisionesData] refresh falló:', e);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    refresh();
    if (!supabaseEnabled) return () => { mounted = false; };
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (!mounted) return;
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') refresh();
      else if (event === 'SIGNED_OUT') {
        setRangos(TRAMOS_DEFAULT);
        setNitsBloqueados([]);
        setLiquidaciones([]);
        setComerciales([]);
      }
    });
    return () => { mounted = false; sub?.subscription?.unsubscribe(); };
  }, [refresh]);

  // Acciones (mutaciones) — refrescan tras éxito
  const guardarRangos = useCallback(async (tramos, currentUser, motivo) => {
    const res = await crearNuevosRangos(tramos, currentUser, motivo);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const agregarNit = useCallback(async (nit, razonSocial, motivo, currentUser) => {
    const res = await agregarNitBloqueado(nit, razonSocial, motivo, currentUser);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const quitarNit = useCallback(async (id) => {
    const res = await quitarNitBloqueado(id);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const cerrarMes = useCallback(async (anio, mes, resumenes, currentUser) => {
    const res = await liquidarMes(anio, mes, resumenes, rangos, currentUser);
    if (res.ok) await refresh();
    return res;
  }, [refresh, rangos]);

  const aplicarDesc = useCallback(async (cotizacionId, monto, motivo, currentUser) => {
    const res = await aplicarDescuento(cotizacionId, monto, motivo, currentUser);
    return res;
  }, []);

  return {
    rangos, nitsBloqueados, liquidaciones, comerciales,
    hydrated, refresh,
    guardarRangos, agregarNit, quitarNit, cerrarMes, aplicarDesc
  };
}

// Trae la lista de comerciales (asesores + direccion) para mostrar en
// los reportes. Filtra por roles relevantes.
async function fetchComercialesAll() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('usuarios')
    .select('id, email, nombre, alias, role_id, activo')
    .in('role_id', ['asesor_comercial', 'direccion_comercial'])
    .eq('activo', true)
    .order('nombre');
  if (error) {
    console.warn('[useComisionesData.fetchComerciales]', error.message);
    return [];
  }
  return (data || []).map((u) => ({
    id: u.id,
    email: u.email,
    nombre: u.nombre,
    alias: u.alias,
    rol: u.role_id
  }));
}
