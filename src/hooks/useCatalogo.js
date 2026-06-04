import { useCallback, useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from '../data/supabase.js';
import {
  fetchCatalogo,
  upsertColeccion, deleteColeccion,
  upsertProducto, deleteProducto,
  guardarPrecio,
  subirFotoCatalogo
} from '../data/catalogo.js';
import { fetchSets, upsertSet, deleteSet } from '../data/sets.js';

// Hook drop-in del catálogo. Expone:
//   catalogo     · array plano de productos (forma legacy para Cotizador/EventForm)
//   colecciones  · array de colecciones (para agrupar/gestionar)
//   hydrated     · ya cargó al menos una vez
//   reload       · recarga ambos
//   + CRUD de colecciones y productos (recargan al terminar)
export function useCatalogo() {
  const [catalogo, setCatalogo] = useState([]);
  const [colecciones, setColecciones] = useState([]);
  const [sets, setSets] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  const reload = useCallback(async () => {
    if (!supabaseEnabled) { setHydrated(true); return; }
    try {
      const [{ colecciones: cols, productos }, listaSets] = await Promise.all([
        fetchCatalogo(),
        fetchSets().catch(() => [])
      ]);
      setColecciones(cols);
      setCatalogo(productos);
      setSets(listaSets);
    } catch (e) {
      console.warn('[useCatalogo] reload:', e);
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

  const guardarColeccion = useCallback(async (col, currentUser) => {
    const res = await upsertColeccion(col, currentUser);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  const eliminarColeccion = useCallback(async (id) => {
    const res = await deleteColeccion(id);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  const guardarProducto = useCallback(async (p, currentUser) => {
    const res = await upsertProducto(p, currentUser);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  const eliminarProducto = useCallback(async (id) => {
    const res = await deleteProducto(id);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  const ponerPrecio = useCallback(async (inventarioProductoId, cambios, currentUser) => {
    const res = await guardarPrecio(inventarioProductoId, cambios, currentUser);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  const guardarSet = useCallback(async (set, piezas, currentUser) => {
    const res = await upsertSet(set, piezas, currentUser);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  const eliminarSet = useCallback(async (id, currentUser) => {
    const res = await deleteSet(id, currentUser);
    if (res.ok) await reload();
    return res;
  }, [reload]);

  return {
    catalogo, colecciones, sets, hydrated, reload,
    guardarColeccion, eliminarColeccion,
    guardarProducto, eliminarProducto,
    guardarPrecio: ponerPrecio,
    guardarSet, eliminarSet,
    subirFoto: subirFotoCatalogo
  };
}
