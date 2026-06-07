import { useEffect, useRef } from 'react';

/**
 * Mantiene al usuario dentro de la app (SPA sin router): intercepta el botón
 * "atrás" del navegador (PC y móvil) y lo convierte en un "atrás" interno.
 *
 * `onBack` debe cerrar la capa más profunda que esté abierta (un modal, un
 * detalle, etc.). Tras manejarlo, siempre re-empujamos un estado para que el
 * siguiente "atrás" también quede capturado y nunca se salga de MOE por error.
 *
 * Como leemos `onBack` desde un ref, el handler siempre ve el estado actual
 * sin necesidad de re-suscribir el listener.
 */
export function useBackGuard(onBack) {
  const ref = useRef(onBack);
  ref.current = onBack;

  useEffect(() => {
    // Punto de retorno inicial: la primera vez que toquen "atrás" caerá acá
    // en vez de salir del sitio.
    window.history.pushState({ moeGuard: true }, '');
    const onPop = () => {
      try { ref.current?.(); } finally {
        window.history.pushState({ moeGuard: true }, '');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
