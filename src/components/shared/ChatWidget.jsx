import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, MessageCircle, X } from 'lucide-react';
import { ChatHilo } from './ChatHilo.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { fetchConversaciones, suscribirBandejaComercial, suscribirHilo } from '../../data/mensajes.js';

// Si algo falla dentro de la burbuja, mostramos una cajita flotante con el
// error en vez de tumbar todo el portal (pantalla en blanco).
function BurbujaError(error) {
  return (
    <div className="fixed z-50 right-4 sm:right-5 bottom-20 sm:bottom-5 w-[min(92vw,320px)] bg-surface border border-red-300 dark:border-red-500/40 rounded-2xl shadow-2xl p-4">
      <div className="flex items-center gap-2 text-red-600 dark:text-red-400 mb-1">
        <AlertTriangle className="w-4 h-4" />
        <span className="text-[12px] font-semibold">No se pudo abrir el chat</span>
      </div>
      <p className="text-[11px] text-fg-muted break-words">{String(error?.message || error)}</p>
    </div>
  );
}

const norm = (e) => String(e || '').trim().toLowerCase();
function horaCorta(iso) {
  try { return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  catch { return ''; }
}

/**
 * Burbuja flotante de chat (canal general cliente ↔ comercial).
 *  - rol cliente: abre directo el hilo con su comercial.
 *  - rol asesor_comercial: muestra la bandeja de clientes y abre cada hilo.
 * Se monta una vez en el shell de cada experiencia.
 */
export function ChatWidget({ currentUser, events = [] }) {
  const esCliente = currentUser?.rol === 'cliente';
  const esComercial = currentUser?.rol === 'asesor_comercial';
  if (!esCliente && !esComercial) return null;
  return (
    <ErrorBoundary fallback={BurbujaError}>
      {esCliente
        ? <ChatWidgetCliente currentUser={currentUser} events={events} />
        : <ChatWidgetComercial currentUser={currentUser} events={events} />}
    </ErrorBoundary>
  );
}

// ---------------------------------------------------------------------
// Contenedor visual común (botón + panel)
// ---------------------------------------------------------------------
function Burbuja({ noLeidos, abierto, setAbierto, children }) {
  return (
    <div className="fixed z-50 right-4 sm:right-5 bottom-20 sm:bottom-5">
      <AnimatePresence>
        {abierto && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-16 right-0 w-[min(92vw,380px)] h-[min(70vh,560px)] bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
      <button
        onClick={() => setAbierto((v) => !v)}
        className="relative w-14 h-14 rounded-full bg-brand text-white shadow-lg flex items-center justify-center hover:scale-105 transition-transform"
        aria-label="Mensajes"
      >
        {abierto ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
        {!abierto && noLeidos > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#E200CD] text-white text-[11px] font-bold flex items-center justify-center">
            {noLeidos > 99 ? '99+' : noLeidos}
          </span>
        )}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------
// CLIENTE · hilo único con su comercial
// ---------------------------------------------------------------------
function ChatWidgetCliente({ currentUser, events }) {
  const [abierto, setAbierto] = useState(false);
  const [noLeidos, setNoLeidos] = useState(0);

  // El comercial del cliente = el de su cotización más reciente con dueño.
  const comercial = useMemo(() => {
    const conDueno = (events || []).filter((e) => e.createdBy);
    if (conDueno.length === 0) return null;
    conDueno.sort((a, b) => new Date(b.fechaConfirmacionVenta || b.fechaCreacion || 0) - new Date(a.fechaConfirmacionVenta || a.fechaCreacion || 0));
    const e = conDueno[0];
    return { id: e.createdBy, alias: e.comercial || 'tu comercial' };
  }, [events]);

  const clienteEmail = norm(currentUser?.email);

  const refrescar = () => {
    if (!comercial?.id || !clienteEmail) return;
    fetchConversaciones(comercial.id, currentUser?.id).then((convs) => {
      const mia = convs.find((c) => c.clienteEmail === clienteEmail);
      setNoLeidos(mia?.noLeidos || 0);
    });
  };

  useEffect(() => {
    refrescar();
    if (!comercial?.id || !clienteEmail) return undefined;
    const off = suscribirHilo(comercial.id, clienteEmail, 'cliente', () => refrescar());
    return () => off();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comercial?.id, clienteEmail]);

  useEffect(() => { if (abierto) setNoLeidos(0); }, [abierto]);

  return (
    <Burbuja noLeidos={noLeidos} abierto={abierto} setAbierto={setAbierto}>
      <div className="px-3 py-2.5 bg-brand text-white flex items-center justify-between">
        <span className="text-sm font-semibold">Chat con {comercial?.alias || 'tu comercial'}</span>
        <button onClick={() => setAbierto(false)} className="opacity-80 hover:opacity-100"><X className="w-4 h-4" /></button>
      </div>
      <div className="flex-1 min-h-0">
        {comercial?.id ? (
          <ChatHilo
            comercialId={comercial.id}
            clienteEmail={clienteEmail}
            currentUser={currentUser}
            titulo={null}
            alturaMax={9999}
            onLeido={refrescar}
            placeholder="Escríbele a tu comercial…"
          />
        ) : (
          <div className="p-6 text-center text-[12px] text-fg-muted">
            Cuando tengas una cotización con un comercial asignado, podrás escribirle aquí.
          </div>
        )}
      </div>
    </Burbuja>
  );
}

// ---------------------------------------------------------------------
// COMERCIAL · bandeja de clientes
// ---------------------------------------------------------------------
function ChatWidgetComercial({ currentUser, events }) {
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(null); // { email, nombre }
  const [datos, setDatos] = useState({}); // email -> { noLeidos, ultimoTexto, ultimoEn }

  // Clientes derivados de mis cotizaciones (uno por correo).
  const clientes = useMemo(() => {
    const mias = (events || []).filter((e) => e.createdBy === currentUser?.id || e.comercial === currentUser?.alias);
    const map = new Map();
    for (const e of mias) {
      const email = norm(e.contactoEmail);
      if (!email) continue;
      if (!map.has(email)) map.set(email, { email, nombre: e.contactoNombre || e.razonSocial || email });
    }
    return Array.from(map.values());
  }, [events, currentUser?.id, currentUser?.alias]);

  const refrescar = () => {
    if (!currentUser?.id) return;
    fetchConversaciones(currentUser.id, currentUser.id).then((convs) => {
      const m = {};
      for (const c of convs) m[c.clienteEmail] = c;
      setDatos(m);
    });
  };

  useEffect(() => {
    refrescar();
    const off = suscribirBandejaComercial(currentUser?.id, () => refrescar());
    return () => off();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  // Lista ordenada: con mensajes primero (por fecha), luego el resto.
  const lista = useMemo(() => {
    return [...clientes].sort((a, b) => {
      const da = datos[a.email]?.ultimoEn ? new Date(datos[a.email].ultimoEn).getTime() : 0;
      const db = datos[b.email]?.ultimoEn ? new Date(datos[b.email].ultimoEn).getTime() : 0;
      return db - da;
    });
  }, [clientes, datos]);

  const totalNoLeidos = useMemo(
    () => Object.values(datos).reduce((acc, c) => acc + (c.noLeidos || 0), 0),
    [datos]
  );

  return (
    <Burbuja noLeidos={totalNoLeidos} abierto={abierto} setAbierto={setAbierto}>
      <div className="px-3 py-2.5 bg-brand text-white flex items-center gap-2">
        {activo && (
          <button onClick={() => { setActivo(null); refrescar(); }} className="opacity-90 hover:opacity-100">
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <span className="text-sm font-semibold flex-1 truncate">{activo ? activo.nombre : 'Mensajes con clientes'}</span>
        <button onClick={() => setAbierto(false)} className="opacity-80 hover:opacity-100"><X className="w-4 h-4" /></button>
      </div>

      {activo ? (
        <div className="flex-1 min-h-0">
          <ChatHilo
            comercialId={currentUser.id}
            clienteEmail={activo.email}
            currentUser={currentUser}
            titulo={null}
            alturaMax={9999}
            onLeido={refrescar}
            placeholder={`Escríbele a ${activo.nombre}…`}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {lista.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-fg-muted">
              Aún no tienes clientes con cotizaciones.
            </div>
          ) : (
            lista.map((c) => {
              const d = datos[c.email];
              return (
                <button
                  key={c.email}
                  onClick={() => setActivo(c)}
                  className="w-full text-left px-3 py-2.5 border-b border-border hover:bg-surface-sunken/60 flex items-center gap-2"
                >
                  <div className="w-9 h-9 rounded-full bg-brand/10 text-brand flex items-center justify-center text-[13px] font-bold flex-shrink-0">
                    {(c.nombre || c.email).charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold truncate">{c.nombre}</span>
                      {d?.ultimoEn && <span className="text-[10px] text-fg-subtle flex-shrink-0">{horaCorta(d.ultimoEn)}</span>}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-fg-muted truncate">{d?.ultimoTexto || 'Sin mensajes aún'}</span>
                      {d?.noLeidos > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E200CD] text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                          {d.noLeidos}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </Burbuja>
  );
}
