import React from 'react';
import ReactDOM from 'react-dom/client';
import { Toaster } from 'sonner';
import MOEApp from './MOEApp.jsx';
import { FirmaOSPublica } from './components/os/FirmaOSPublica.jsx';
import './index.css';

// Tras un nuevo deploy, una pestaña vieja puede pedir un chunk JS que ya no
// existe (cambió de hash) → "Failed to fetch dynamically imported module".
// Recargamos UNA vez para traer la versión nueva. El guard evita bucles.
function recargarPorChunkViejo() {
  const KEY = 'moe-chunk-reload';
  if (sessionStorage.getItem(KEY)) return; // ya recargamos una vez
  sessionStorage.setItem(KEY, '1');
  window.location.reload();
}
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', recargarPorChunkViejo);
  window.addEventListener('error', (e) => {
    const msg = e?.message || '';
    if (/dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(msg)) {
      recargarPorChunkViejo();
    }
  });
  // Si la app carga bien, limpiamos el guard para permitir futuras recargas.
  window.addEventListener('load', () => {
    setTimeout(() => sessionStorage.removeItem('moe-chunk-reload'), 4000);
  });
}

// Ruta pública del magic link de firma de OS · NO requiere login.
// Se evalúa antes de montar MOEApp para evitar cargar la sesión y
// hooks del app interno cuando un cliente externo abre el link.
function detectarTokenFirmaOS() {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/os\/firma\/([A-Za-z0-9_\-]+)\/?$/);
  return match ? match[1] : null;
}

const tokenFirmaOS = detectarTokenFirmaOS();
const Root = tokenFirmaOS ? <FirmaOSPublica token={tokenFirmaOS} /> : <MOEApp />;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {Root}
    <Toaster
      position="top-center"
      offset={16}
      toastOptions={{
        classNames: {
          toast: '!bg-surface !border !border-border !text-fg !shadow-elev !rounded-xl !font-sans',
          description: '!text-fg-muted',
          success: '!border-emerald-500/30',
          error: '!border-red-500/30',
          warning: '!border-amber-500/30'
        }
      }}
    />
  </React.StrictMode>
);
