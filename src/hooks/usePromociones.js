import { useCallback, useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from '../data/supabase.js';
import { fetchPromociones, upsertPromocion, deletePromocion } from '../data/promociones.js';

// Hook drop-in de promociones. Expone la lista completa + CRUD.
// El portal del cliente filtra las vigentes con promoVigente().
export function usePromociones() {
  const [promos, setPromos] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  const reload = useCallback(async () => {
    if (!supabaseEnabled) { setHydrated(true); return; }
    try {
      setPromos(await fetchPromociones());
    } catch (e) {
      console.warn('[usePromociones] reload:', e);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    reload();
    if (!supabaseEnabled) return () => { mounted = false; };
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (!mounted) return;
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') reload();
    });
    return () => { mounted = false; sub?.subscription?.unsubscribe(); };
  }, [reload]);

  const guardar = useCallback(async (p, currentUser) => {
    const res = await upsertPromocion(p, currentUser);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  const eliminar = useCallback(async (id, currentUser) => {
    const res = await deletePromocion(id, currentUser);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  return { promos, hydrated, reload, guardar, eliminar };
}
