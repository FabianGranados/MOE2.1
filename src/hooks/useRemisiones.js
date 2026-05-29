import { useCallback, useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from '../data/supabase.js';
import {
  fetchAll, upsertRemision, finalizeRemision, addAddendum
} from '../data/remisiones.js';

/**
 * Hook para gestionar la colección de remisiones del usuario actual.
 *
 * En modo Supabase: lee con RLS (asesor sólo ve las suyas, bodega/log
 * sólo finalizadas, gerencia ve todo). Se suscribe a auth para
 * refrescar cuando el usuario entra (el primer fetch corrió antes del
 * login y volvió vacío). En modo demo: no carga remisiones.
 *
 * Devuelve:
 *   { remisiones, hydrated, refresh, save, finalize, addNote }
 */
export function useRemisiones() {
  const [remisiones, setRemisiones] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  const refresh = useCallback(async () => {
    if (!supabaseEnabled) {
      setHydrated(true);
      return;
    }
    // Timeout de seguridad: si fetchAll se cuelga (token vencido +
    // refresh colgado de Supabase), igual marcamos hydrated.
    let resolved = false;
    const timeoutId = setTimeout(() => {
      if (!resolved) {
        console.warn('[useRemisiones] fetchAll no respondió en 5s, mostrando lista vacía');
        setHydrated(true);
      }
    }, 5000);

    try {
      const list = await fetchAll();
      resolved = true;
      setRemisiones(list);
    } catch (e) {
      resolved = true;
      console.warn('[useRemisiones] refresh falló:', e);
    } finally {
      clearTimeout(timeoutId);
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    refresh();

    if (!supabaseEnabled) return () => { mounted = false; };

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (!mounted) return;
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        refresh();
      } else if (event === 'SIGNED_OUT') {
        setRemisiones([]);
      }
    });

    return () => {
      mounted = false;
      sub?.subscription?.unsubscribe();
    };
  }, [refresh]);

  // Crea o actualiza la remisión (sólo si no está finalizada).
  // Devuelve { ok, data, error } para que el caller muestre el motivo si falla.
  const save = useCallback(async (rem) => {
    const result = await upsertRemision(rem);
    if (result.ok) await refresh();
    return result;
  }, [refresh]);

  // Finaliza la remisión: marca finalizada=true, llena fecha y correlativo.
  const finalize = useCallback(async (rem, cotizacion) => {
    const result = await finalizeRemision(rem, cotizacion);
    if (result.ok) await refresh();
    return result;
  }, [refresh]);

  // Anexa un otrosí. La UI debe refrescar para mostrarlo en la lista.
  const addNote = useCallback(async (remisionId, texto, currentUser) => {
    const note = await addAddendum(remisionId, texto, currentUser);
    if (note) await refresh();
    return note;
  }, [refresh]);

  return { remisiones, hydrated, refresh, save, finalize, addNote };
}
