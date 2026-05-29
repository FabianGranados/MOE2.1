import { useCallback, useEffect, useRef, useState } from 'react';
import { loadJSON, saveJSON } from '../data/storage.js';
import { supabaseEnabled } from '../data/supabase.js';
import { fetchAll, upsertEvent, deleteEvent } from '../data/cotizaciones.js';

/**
 * Reemplazo drop-in de usePersistedState('events', []) para cotizaciones.
 *
 * Mantiene la misma firma → [events, persistEvents, hydrated] — para que
 * MOEApp no se entere de si está hablando con localStorage o con la nube.
 *
 * Modo Supabase:
 *   · En el mount: fetchAll() trae todo lo visible por RLS.
 *   · persistEvents(next) compara contra el snapshot anterior y aplica
 *     diff: borra los desaparecidos, upsertea los nuevos o cambiados.
 *
 * Modo demo (sin Supabase):
 *   · Igual que usePersistedState: lee/escribe en localStorage.
 */
export function useCotizaciones() {
  const [value, setValue] = useState([]);
  const [hydrated, setHydrated] = useState(false);
  const prevRef = useRef([]);

  // ----- carga inicial ------------------------------------------------
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (supabaseEnabled) {
          const events = await fetchAll();
          if (!mounted) return;
          setValue(events);
          prevRef.current = events;
        } else {
          const v = await loadJSON('events', []);
          if (!mounted) return;
          setValue(v);
          prevRef.current = v;
        }
      } catch (e) {
        // Si falla la carga (RLS, red, etc.) no dejamos al usuario en
        // pantalla de spinner para siempre — arrancamos vacío y que vea
        // los errores en consola.
        console.warn('[useCotizaciones] hidratación falló, arranco vacío:', e);
      } finally {
        if (mounted) setHydrated(true);
      }
    })();
    return () => { mounted = false; };
  }, []);

  // ----- persist ------------------------------------------------------
  // Devuelve { ok, errors } para que la UI sepa si algo falló y muestre
  // banner. errors es un array con { eventId, error, code, hint } por
  // cada upsert que no pudo persistir.
  const persist = useCallback(async (next) => {
    setValue(next);

    if (!supabaseEnabled) {
      await saveJSON('events', next);
      prevRef.current = next;
      return { ok: true, errors: [] };
    }

    // Supabase: diff contra prev y aplicar
    const prevList = prevRef.current || [];
    const nextById = new Map(next.map((e) => [e.id, e]));

    // 1) Deletes: estaban antes y ya no están
    const toDelete = prevList.filter((e) => !nextById.has(e.id));

    // 2) Upserts: nuevos o cambiados (por referencia)
    const prevById = new Map(prevList.map((e) => [e.id, e]));
    const toUpsert = next.filter((e) => prevById.get(e.id) !== e);

    // Aplicar en paralelo (operaciones independientes)
    const results = await Promise.all([
      ...toDelete.map((e) => deleteEvent(e.id).then((ok) => ({ kind: 'delete', ok, eventId: e.id }))),
      ...toUpsert.map((e) => upsertEvent(e).then((r) => ({ kind: 'upsert', ...r, eventId: e.id })))
    ]);

    const errors = results
      .filter((r) => r.ok === false)
      .map((r) => ({ eventId: r.eventId, error: r.error, code: r.code, hint: r.hint }));

    // Actualizar prevRef solo con lo que SÍ se guardó. Los que fallaron
    // los mantenemos como "dirty" para que el siguiente diff los reintente.
    if (errors.length === 0) {
      prevRef.current = next;
    } else {
      const okIds = new Set(
        results.filter((r) => r.kind === 'upsert' && r.ok === true).map((r) => r.eventId)
      );
      prevRef.current = next.map((e) => {
        // Si este evento se guardó OK, lo dejamos como referencia nueva.
        // Si no, lo dejamos como estaba antes para que el diff lo detecte
        // como cambiado en el próximo intento.
        if (okIds.has(e.id)) return e;
        const prev = prevById.get(e.id);
        return prev || e;
      });
    }

    return { ok: errors.length === 0, errors };
  }, []);

  return [value, persist, hydrated];
}
