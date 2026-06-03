import { useCallback, useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from '../data/supabase.js';
import { fetchPedidos, actualizarPedido } from '../data/pedidos.js';

// Bandeja de pedidos del cliente para el área comercial.
// enabled=false evita la consulta para roles que no la usan.
export function usePedidos(enabled = true) {
  const [pedidos, setPedidos] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  const reload = useCallback(async () => {
    if (!supabaseEnabled || !enabled) { setHydrated(true); return; }
    try {
      setPedidos(await fetchPedidos());
    } catch (e) {
      console.warn('[usePedidos] reload:', e);
    } finally {
      setHydrated(true);
    }
  }, [enabled]);

  useEffect(() => {
    let mounted = true;
    reload();
    if (!supabaseEnabled || !enabled) return () => { mounted = false; };
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (!mounted) return;
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') reload();
    });
    return () => { mounted = false; sub?.subscription?.unsubscribe(); };
  }, [reload, enabled]);

  const actualizar = useCallback(async (id, patch) => {
    const res = await actualizarPedido(id, patch);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  return { pedidos, hydrated, reload, actualizar };
}
