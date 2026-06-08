import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Check, Tag, Info } from 'lucide-react';
import { fetchNotificaciones, marcarLeida, marcarTodasLeidas } from '../../data/notificaciones.js';
import { fmtFechaCorta, fmtHora } from '../../utils/format.js';

const ICONO = { descuento: Tag };

export function NotificacionesBell() {
  const [abierto, setAbierto] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);

  const cargar = async () => setItems(await fetchNotificaciones());

  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 60000); // refresco cada minuto
    return () => clearInterval(t);
  }, []);

  // Cerrar al hacer clic fuera
  useEffect(() => {
    if (!abierto) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [abierto]);

  const noLeidas = items.filter((n) => !n.leido).length;

  const abrir = async () => {
    setAbierto((v) => !v);
    if (!abierto) cargar();
  };

  const onClickItem = async (n) => {
    if (!n.leido) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, leido: true } : x)));
      await marcarLeida(n.id);
    }
  };

  const leerTodas = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, leido: true })));
    await marcarTodasLeidas();
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={abrir} className="btn-icon relative" aria-label="Notificaciones" title="Notificaciones">
        <Bell className="w-4 h-4" />
        {noLeidas > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-[#E200CD] text-white text-[9px] font-bold rounded-full min-w-[16px] h-[16px] px-1 flex items-center justify-center">
            {noLeidas > 9 ? '9+' : noLeidas}
          </span>
        )}
      </button>

      <AnimatePresence>
        {abierto && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface-elev border border-border rounded-2xl shadow-pop z-50 overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <span className="text-sm font-bold text-fg">Notificaciones</span>
              {noLeidas > 0 && (
                <button onClick={leerTodas} className="text-[11px] text-brand font-semibold inline-flex items-center gap-1">
                  <Check className="w-3 h-3" /> Marcar leídas
                </button>
              )}
            </div>
            <div className="max-h-[60vh] overflow-y-auto divide-y divide-border">
              {items.length === 0 ? (
                <div className="px-4 py-8 text-center text-[12px] text-fg-muted">Sin notificaciones.</div>
              ) : (
                items.map((n) => {
                  const Icon = ICONO[n.tipo] || Info;
                  return (
                    <button
                      key={n.id}
                      onClick={() => onClickItem(n)}
                      className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-surface-sunken transition ${n.leido ? 'opacity-60' : ''}`}
                    >
                      <span className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${n.leido ? 'bg-surface-sunken text-fg-muted' : 'bg-brand/15 text-brand'}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-1.5">
                          {!n.leido && <span className="w-1.5 h-1.5 rounded-full bg-[#E200CD] flex-shrink-0" />}
                          <span className="text-[12px] font-semibold text-fg truncate">{n.titulo}</span>
                        </span>
                        {n.cuerpo && <span className="block text-[11px] text-fg-muted mt-0.5">{n.cuerpo}</span>}
                        <span className="block text-[10px] text-fg-subtle mt-1">
                          {fmtFechaCorta(n.created_at)} · {fmtHora(n.created_at)}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
