import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, MessageCircle, Plus, Search, X } from 'lucide-react';
import { ChatHilo } from './ChatHilo.jsx';
import { ChatHiloInterno } from './ChatHiloInterno.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import {
  fetchConversaciones, suscribirBandejaComercial, suscribirHilo,
  fetchNoLeidosPorArea, fetchConversacionesContabilidad, suscribirBandejaContabilidad
} from '../../data/mensajes.js';
import { fetchConversacionesInternas, suscribirInternos, fetchDirectorioStaff } from '../../data/mensajesInternos.js';
import { fetchAll as fetchClientes } from '../../data/clientes.js';

// Roles que atienden la bandeja de contabilidad (chat con clientes).
const ROLES_CONTAB = new Set(['asistente_contable', 'coord_admin_financiero', 'contador_externo']);
const ROL_LABEL = {
  gerencia_general: 'Gerencia', direccion_comercial: 'Dirección comercial', asesor_comercial: 'Comercial',
  coord_admin_control: 'CAC', coord_admin_financiero: 'Admin financiera', asistente_contable: 'Contabilidad',
  contador_externo: 'Contador', jefe_bodega: 'Bodega', coord_logistica: 'Logística', logistico_campo: 'Logística'
};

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
  const rol = currentUser?.rol;
  if (!rol) return null;
  return (
    <ErrorBoundary fallback={BurbujaError}>
      {rol === 'cliente'
        ? <ChatWidgetCliente currentUser={currentUser} events={events} />
        : <ChatWidgetStaff currentUser={currentUser} events={events} />}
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
  const [area, setArea] = useState('comercial'); // 'comercial' | 'contabilidad'
  const [noLeidos, setNoLeidos] = useState({ comercial: 0, contabilidad: 0 });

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
    if (!clienteEmail) return;
    fetchNoLeidosPorArea(clienteEmail, currentUser?.id).then(setNoLeidos);
  };

  useEffect(() => {
    refrescar();
    if (!comercial?.id || !clienteEmail) return undefined;
    const offC = suscribirHilo(comercial.id, clienteEmail, 'comercial', 'cliente', () => refrescar());
    const offK = suscribirHilo(comercial.id, clienteEmail, 'contabilidad', 'cliente', () => refrescar());
    return () => { offC(); offK(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comercial?.id, clienteEmail]);

  const total = noLeidos.comercial + noLeidos.contabilidad;
  const tabs = [
    { key: 'comercial', label: comercial?.alias ? `Mi comercial` : 'Comercial', n: noLeidos.comercial },
    { key: 'contabilidad', label: 'Contabilidad', n: noLeidos.contabilidad }
  ];

  return (
    <Burbuja noLeidos={total} abierto={abierto} setAbierto={setAbierto}>
      <div className="px-3 py-2.5 bg-brand text-white flex items-center justify-between">
        <span className="text-sm font-semibold">¿Con quién quieres hablar?</span>
        <button onClick={() => setAbierto(false)} className="opacity-80 hover:opacity-100"><X className="w-4 h-4" /></button>
      </div>

      {/* Selector de área */}
      <div className="flex border-b border-border flex-shrink-0">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setArea(t.key)}
            className={`flex-1 px-3 py-2 text-[12px] font-semibold flex items-center justify-center gap-1.5 border-b-2 -mb-px transition ${
              area === t.key ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'}`}>
            {t.label}
            {t.n > 0 && <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#E200CD] text-white text-[9px] font-bold flex items-center justify-center">{t.n}</span>}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0">
        {comercial?.id ? (
          <ChatHilo
            comercialId={comercial.id}
            clienteEmail={clienteEmail}
            currentUser={currentUser}
            area={area}
            titulo={null}
            fill
            onLeido={refrescar}
            placeholder={area === 'contabilidad' ? 'Escríbele a Contabilidad (factura, pago…)' : `Escríbele a ${comercial.alias}…`}
          />
        ) : (
          <div className="p-6 text-center text-[12px] text-fg-muted">
            Cuando tengas una cotización con un comercial asignado, podrás escribir aquí.
          </div>
        )}
      </div>
    </Burbuja>
  );
}

// ---------------------------------------------------------------------
// CONTABILIDAD · bandeja de equipo (clientes que escribieron a contabilidad)
// ---------------------------------------------------------------------
function ChatWidgetContabilidad({ currentUser }) {
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(null); // { clienteEmail, clienteNombre, comercialId }
  const [convs, setConvs] = useState([]);

  const refrescar = () => fetchConversacionesContabilidad(currentUser?.id).then(setConvs);

  useEffect(() => {
    refrescar();
    const off = suscribirBandejaContabilidad(() => refrescar());
    return () => off();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  const total = useMemo(() => convs.reduce((a, c) => a + (c.noLeidos || 0), 0), [convs]);
  const lista = useMemo(
    () => [...convs].sort((a, b) => new Date(b.ultimoEn || 0) - new Date(a.ultimoEn || 0)),
    [convs]
  );

  return (
    <Burbuja noLeidos={total} abierto={abierto} setAbierto={setAbierto}>
      <div className="px-3 py-2.5 bg-brand text-white flex items-center gap-2">
        {activo && (
          <button onClick={() => { setActivo(null); refrescar(); }} className="opacity-90 hover:opacity-100"><ArrowLeft className="w-4 h-4" /></button>
        )}
        <span className="text-sm font-semibold flex-1 truncate">{activo ? (activo.clienteNombre || activo.clienteEmail) : 'Mensajes de clientes'}</span>
        <button onClick={() => setAbierto(false)} className="opacity-80 hover:opacity-100"><X className="w-4 h-4" /></button>
      </div>

      {activo ? (
        <div className="flex-1 min-h-0">
          <ChatHilo
            comercialId={activo.comercialId}
            clienteEmail={activo.clienteEmail}
            currentUser={currentUser}
            area="contabilidad"
            titulo={null}
            fill
            onLeido={refrescar}
            placeholder={`Responder a ${activo.clienteNombre || 'cliente'}…`}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {lista.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-fg-muted">Aún no hay mensajes de clientes para contabilidad.</div>
          ) : lista.map((c) => (
            <button key={c.clienteEmail} onClick={() => setActivo(c)}
              className="w-full text-left px-3 py-2.5 border-b border-border hover:bg-surface-sunken/60 flex items-center gap-2">
              <div className="w-9 h-9 rounded-full bg-brand/10 text-brand flex items-center justify-center text-[13px] font-bold flex-shrink-0">
                {(c.clienteNombre || c.clienteEmail).charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold truncate">{c.clienteNombre || c.clienteEmail}</span>
                  {c.ultimoEn && <span className="text-[10px] text-fg-subtle flex-shrink-0">{horaCorta(c.ultimoEn)}</span>}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-fg-muted truncate">{c.ultimoTexto || ''}</span>
                  {c.noLeidos > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E200CD] text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">{c.noLeidos}</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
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
            fill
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

// ---------------------------------------------------------------------
// STAFF · bandeja unificada (DMs internos + chats con clientes) + "+ Nuevo"
// ---------------------------------------------------------------------
function ChatWidgetStaff({ currentUser, events }) {
  const rol = currentUser?.rol;
  const esComercial = rol === 'asesor_comercial';
  const esContab = ROLES_CONTAB.has(rol);
  const puedeClientes = esComercial || esContab;
  const cu = currentUser?.id;

  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(null);
  const [nuevo, setNuevo] = useState(false);
  const [pickTab, setPickTab] = useState('staff');
  const [busca, setBusca] = useState('');

  const [internos, setInternos] = useState([]);
  const [clientesConv, setClientesConv] = useState([]);
  const [directorio, setDirectorio] = useState([]);
  const [clientesPicker, setClientesPicker] = useState([]);

  const dirMap = useMemo(() => { const m = {}; directorio.forEach((u) => { m[u.id] = u; }); return m; }, [directorio]);

  const misClientes = useMemo(() => {
    if (!esComercial) return [];
    const map = new Map();
    (events || []).filter((e) => e.createdBy === cu || e.comercial === currentUser?.alias).forEach((e) => {
      const email = norm(e.contactoEmail); if (!email) return;
      if (!map.has(email)) map.set(email, { email, nombre: e.contactoNombre || e.razonSocial || email });
    });
    return Array.from(map.values());
  }, [events, esComercial, cu, currentUser?.alias]);
  const nombreCliente = (email) => misClientes.find((c) => c.email === email)?.nombre;

  const refrescar = async () => {
    setInternos(await fetchConversacionesInternas(cu));
    if (esComercial) {
      const cs = await fetchConversaciones(cu, cu);
      setClientesConv(cs.map((c) => ({ ...c, area: 'comercial', comercialId: cu })));
    } else if (esContab) {
      const cs = await fetchConversacionesContabilidad(cu);
      setClientesConv(cs.map((c) => ({ ...c, area: 'contabilidad' })));
    }
  };

  useEffect(() => {
    if (!cu) return undefined;
    refrescar();
    fetchDirectorioStaff().then(setDirectorio);
    const offInt = suscribirInternos(cu, () => refrescar());
    let offCli = () => {};
    if (esComercial) offCli = suscribirBandejaComercial(cu, () => refrescar());
    else if (esContab) offCli = suscribirBandejaContabilidad(() => refrescar());
    return () => { offInt(); offCli(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cu]);

  useEffect(() => {
    if (nuevo && esContab && clientesPicker.length === 0) {
      fetchClientes().then((cs) => setClientesPicker(
        cs.filter((c) => c.contactoPrincipalEmail).map((c) => ({ email: norm(c.contactoPrincipalEmail), nombre: c.razonSocial || c.contactoPrincipalEmail }))
      ));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nuevo, esContab]);

  const convs = useMemo(() => {
    const out = [];
    internos.forEach((c) => {
      const u = dirMap[c.otroId];
      out.push({ tipo: 'interno', key: `i-${c.otroId}`, otroId: c.otroId, nombre: u?.nombre || 'Usuario', sub: ROL_LABEL[u?.rol] || '', ultimoTexto: c.ultimoTexto, ultimoEn: c.ultimoEn, noLeidos: c.noLeidos });
    });
    clientesConv.forEach((c) => {
      out.push({ tipo: 'cliente', key: `c-${c.clienteEmail}`, clienteEmail: c.clienteEmail, comercialId: c.comercialId, area: c.area, nombre: c.clienteNombre || nombreCliente(c.clienteEmail) || c.clienteEmail, sub: 'Cliente', ultimoTexto: c.ultimoTexto, ultimoEn: c.ultimoEn, noLeidos: c.noLeidos });
    });
    return out.sort((a, b) => new Date(b.ultimoEn || 0) - new Date(a.ultimoEn || 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [internos, clientesConv, dirMap, misClientes]);

  const total = convs.reduce((a, c) => a + (c.noLeidos || 0), 0);

  const dirFiltrado = directorio.filter((u) => u.id !== cu && (u.nombre || '').toLowerCase().includes(busca.toLowerCase()));
  const cliFuente = esComercial ? misClientes : clientesPicker;
  const cliFiltrado = cliFuente.filter((c) => (c.nombre || c.email).toLowerCase().includes(busca.toLowerCase()));

  const abrirInterno = (u) => { setActivo({ tipo: 'interno', otroId: u.id, nombre: u.nombre }); setNuevo(false); setBusca(''); };
  const abrirCliente = (cli) => { setActivo({ tipo: 'cliente', clienteEmail: cli.email, comercialId: esComercial ? cu : null, area: esComercial ? 'comercial' : 'contabilidad', nombre: cli.nombre }); setNuevo(false); setBusca(''); };
  const volver = () => { setActivo(null); setNuevo(false); setBusca(''); refrescar(); };

  return (
    <Burbuja noLeidos={total} abierto={abierto} setAbierto={setAbierto}>
      <div className="px-3 py-2.5 bg-brand text-white flex items-center gap-2">
        {(activo || nuevo) && <button onClick={volver} className="opacity-90 hover:opacity-100"><ArrowLeft className="w-4 h-4" /></button>}
        <span className="text-sm font-semibold flex-1 truncate">{activo ? activo.nombre : nuevo ? 'Nuevo mensaje' : 'Mensajes'}</span>
        <button onClick={() => setAbierto(false)} className="opacity-80 hover:opacity-100"><X className="w-4 h-4" /></button>
      </div>

      {activo ? (
        <div className="flex-1 min-h-0">
          {activo.tipo === 'interno'
            ? <ChatHiloInterno otroId={activo.otroId} currentUser={currentUser} fill onLeido={refrescar} placeholder={`Escríbele a ${activo.nombre}…`} />
            : <ChatHilo comercialId={activo.comercialId} clienteEmail={activo.clienteEmail} currentUser={currentUser} area={activo.area} titulo={null} fill onLeido={refrescar} placeholder={`Escríbele a ${activo.nombre}…`} />}
        </div>
      ) : nuevo ? (
        <div className="flex-1 min-h-0 flex flex-col">
          {puedeClientes && (
            <div className="flex border-b border-border flex-shrink-0">
              <PickTab activo={pickTab === 'staff'} onClick={() => setPickTab('staff')} label="Compañeros" />
              <PickTab activo={pickTab === 'clientes'} onClick={() => setPickTab('clientes')} label="Clientes" />
            </div>
          )}
          <div className="p-2 flex-shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar…" className="input pl-9 w-full" autoFocus />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {(!puedeClientes || pickTab === 'staff') ? (
              dirFiltrado.length === 0 ? <Vacio txt="Sin personas." /> : dirFiltrado.map((u) => (
                <FilaPick key={u.id} nombre={u.nombre} sub={ROL_LABEL[u.rol] || u.rol} onClick={() => abrirInterno(u)} />
              ))
            ) : (
              cliFiltrado.length === 0 ? <Vacio txt="Sin clientes." /> : cliFiltrado.map((c) => (
                <FilaPick key={c.email} nombre={c.nombre} sub="Cliente" onClick={() => abrirCliente(c)} />
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="p-2 flex-shrink-0">
            <button onClick={() => { setNuevo(true); setBusca(''); setPickTab('staff'); }} className="btn-primary w-full justify-center text-[12px]">
              <Plus className="w-4 h-4" /> Nuevo mensaje
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {convs.length === 0 ? <Vacio txt="No tienes conversaciones aún." /> : convs.map((c) => (
              <button key={c.key} onClick={() => setActivo(c.tipo === 'interno' ? { tipo: 'interno', otroId: c.otroId, nombre: c.nombre } : { tipo: 'cliente', clienteEmail: c.clienteEmail, comercialId: c.comercialId, area: c.area, nombre: c.nombre })}
                className="w-full text-left px-3 py-2.5 border-b border-border hover:bg-surface-sunken/60 flex items-center gap-2">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-bold flex-shrink-0 ${c.tipo === 'cliente' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-brand/10 text-brand'}`}>
                  {(c.nombre || '?').charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold truncate">{c.nombre} <span className="text-[10px] text-fg-subtle font-normal">· {c.sub}</span></span>
                    {c.ultimoEn && <span className="text-[10px] text-fg-subtle flex-shrink-0">{horaCorta(c.ultimoEn)}</span>}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-fg-muted truncate">{c.ultimoTexto || ''}</span>
                    {c.noLeidos > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E200CD] text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">{c.noLeidos}</span>}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </Burbuja>
  );
}

function PickTab({ activo, onClick, label }) {
  return <button onClick={onClick} className={`flex-1 px-3 py-2 text-[12px] font-semibold border-b-2 -mb-px transition ${activo ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'}`}>{label}</button>;
}
function FilaPick({ nombre, sub, onClick }) {
  return (
    <button onClick={onClick} className="w-full text-left px-3 py-2.5 border-b border-border hover:bg-surface-sunken/60 flex items-center gap-2">
      <div className="w-8 h-8 rounded-full bg-surface-sunken flex items-center justify-center text-[12px] font-bold text-fg-muted flex-shrink-0">{(nombre || '?').charAt(0).toUpperCase()}</div>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold truncate">{nombre}</div>
        <div className="text-[10px] text-fg-muted">{sub}</div>
      </div>
    </button>
  );
}
function Vacio({ txt }) { return <div className="p-6 text-center text-[12px] text-fg-muted">{txt}</div>; }
