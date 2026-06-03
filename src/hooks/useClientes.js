import { useCallback, useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from '../data/supabase.js';
import {
  fetchAll, fetchByNumeroDoc, crearCliente, actualizarCliente, asignarCabecera,
  fetchHistorialCredito,
  fetchDocumentos, subirDocumento, urlFirmadaDocumento, borrarDocumento
} from '../data/clientes.js';

export function useClientes() {
  const [clientes, setClientes] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  const refresh = useCallback(async () => {
    if (!supabaseEnabled) { setHydrated(true); return; }
    try {
      const list = await fetchAll();
      setClientes(list);
    } catch (e) {
      console.warn('[useClientes] refresh:', e);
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
      else if (event === 'SIGNED_OUT') setClientes([]);
    });
    return () => { mounted = false; sub?.subscription?.unsubscribe(); };
  }, [refresh]);

  const crear = useCallback(async (cliente, currentUser) => {
    const res = await crearCliente(cliente, currentUser);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const actualizar = useCallback(async (id, cambios, currentUser, motivo) => {
    const res = await actualizarCliente(id, cambios, currentUser, motivo);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const asignarComercial = useCallback(async (id, payload, currentUser) => {
    const res = await asignarCabecera(id, payload, currentUser);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  return {
    clientes, hydrated, refresh,
    crear, actualizar, asignarCabecera: asignarComercial,
    buscarPorNit: fetchByNumeroDoc,
    fetchHistorialCredito,
    // Documentos
    fetchDocumentos, subirDocumento, urlFirmadaDocumento, borrarDocumento
  };
}
