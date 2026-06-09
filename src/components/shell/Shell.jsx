import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Boxes, Briefcase, Building2, CalendarDays, ChartBarBig, Crown, DollarSign, Banknote, Database, Inbox, LayoutDashboard, Loader2, Package,
  PackageCheck, PieChart, Receipt, Route, ShieldCheck, ShoppingCart, Sun, Truck, UserCog, FileSearch
} from 'lucide-react';
import { Sidebar } from './Sidebar.jsx';
import { Topbar } from './Topbar.jsx';
import { MobileNav } from './MobileNav.jsx';
import { CommandPalette } from './CommandPalette.jsx';
import { ChatWidget } from '../shared/ChatWidget.jsx';
import { useBackGuard } from '../../hooks/useBackGuard.js';
import { HoyView } from '../hoy/HoyView.jsx';
import { DashboardView } from '../dashboard/DashboardView.jsx';
import { FinanzasView } from '../finanzas/FinanzasView.jsx';
import { CarteraView } from '../finanzas/CarteraView.jsx';
import { FacturasView } from '../finanzas/FacturasView.jsx';
import { GastosView } from '../finanzas/GastosView.jsx';
import { CalendarioPagosView } from '../finanzas/CalendarioPagosView.jsx';
import { ProveedoresView } from '../finanzas/ProveedoresView.jsx';
import { ReportesView } from '../finanzas/ReportesView.jsx';
import { PanelContabilidadView } from '../finanzas/PanelContabilidadView.jsx';
import { ImportarHistoricoView } from '../finanzas/ImportarHistoricoView.jsx';
import { InventarioView } from '../inventario/InventarioView.jsx';
import { BodegaView } from '../bodega/BodegaView.jsx';
import { LogisticaView } from '../logistica/LogisticaView.jsx';
import { GerenciaView } from '../gerencia/GerenciaView.jsx';
import { LeadsView } from '../leads/LeadsView.jsx';
import { ComisionesView } from '../comisiones/ComisionesView.jsx';
import { CatalogoView } from '../catalogo/CatalogoView.jsx';
import { BandejaPedidosView } from '../pedidos/BandejaPedidosView.jsx';
import { RemisionesView } from '../remisiones/RemisionesView.jsx';
import { ValidacionPagosView } from '../pagos/ValidacionPagosView.jsx';
import { ClientesView } from '../clientes/ClientesView.jsx';
import { AuditoriaComercialView } from '../auditoria/AuditoriaComercialView.jsx';
import { UsuariosView } from '../usuarios/UsuariosView.jsx';
import { EventForm } from '../evento/EventForm.jsx';
import { audit } from '../../data/audit.js';
import { useHotkey } from '../../hooks/useHotkey.js';
import { usePedidos } from '../../hooks/usePedidos.js';
import { fetchComercialesDisponibles } from '../../data/pedidos.js';
import { useTheme } from '../../hooks/useTheme.js';
import { useDirtyGuard } from '../../hooks/useDirtyGuard.jsx';
import { newEvent, nextNumero, diffDatos } from '../../utils/eventos.js';
import { nextNumeroFromDb } from '../../data/cotizaciones.js';
import { fetchByEmail as fetchClientePorEmail } from '../../data/clientes.js';
import { supabaseEnabled } from '../../data/supabase.js';
import { ErrorBoundary } from '../shared/ErrorBoundary.jsx';

const MENU = [
  { key: 'hoy',        label: 'HOY',                  short: 'Hoy',       icon: Sun,             roles: ['direccion_comercial', 'asesor_comercial'] },
  { key: 'gerencia',   label: 'Panel Ejecutivo',      short: 'Gerencia',  icon: Crown,           roles: ['gerencia_general'] },
  { key: 'dashboard',  label: 'Dashboard',            short: 'Dashboard', icon: LayoutDashboard, roles: ['gerencia_general', 'direccion_comercial'] },
  { key: 'inicio_conta', label: 'Inicio',             short: 'Inicio',    icon: LayoutDashboard, roles: ['asistente_contable'] },
  { key: 'finanzas',   label: 'Finanzas',             short: 'Finanzas',  icon: PieChart,        roles: ['gerencia_general', 'contador_externo', 'coord_admin_financiero'] },
  { key: 'cartera',    label: 'Cartera',              short: 'Cartera',   icon: Banknote,        roles: ['gerencia_general', 'asistente_contable', 'contador_externo', 'coord_admin_financiero', 'direccion_comercial'] },
  { key: 'facturas',   label: 'Facturas',             short: 'Facturas',  icon: Receipt,         roles: ['gerencia_general', 'asistente_contable', 'contador_externo', 'coord_admin_financiero'] },
  { key: 'gastos',     label: 'Compras y gastos',     short: 'Gastos',    icon: ShoppingCart,    roles: ['gerencia_general', 'coord_admin_control', 'coord_admin_financiero', 'asistente_contable', 'contador_externo', 'direccion_comercial', 'asesor_comercial', 'jefe_bodega', 'coord_logistica'] },
  { key: 'calendario', label: 'Calendario pagos',     short: 'Calendario',icon: CalendarDays,    roles: ['gerencia_general', 'coord_admin_control', 'coord_admin_financiero', 'asistente_contable', 'contador_externo'] },
  { key: 'proveedores',label: 'Proveedores',          short: 'Proveedores',icon: Truck,          roles: ['gerencia_general', 'coord_admin_control', 'coord_admin_financiero', 'asistente_contable', 'contador_externo'] },
  { key: 'reportes',   label: 'Reportes',             short: 'Reportes',  icon: ChartBarBig,        roles: ['gerencia_general', 'coord_admin_financiero', 'contador_externo'] },
  { key: 'importar',   label: 'Importar histórico',   short: 'Importar',  icon: Database,           roles: ['gerencia_general', 'asistente_contable', 'contador_externo', 'coord_admin_financiero'] },
  { key: 'leads',      label: 'Leads & Cotizaciones', short: 'Leads',     icon: Briefcase,       roles: ['gerencia_general', 'direccion_comercial', 'asesor_comercial'] },
  { key: 'pedidos',    label: 'Solicitudes de clientes', short: 'Solicitudes', icon: Inbox,       roles: ['gerencia_general', 'direccion_comercial', 'asesor_comercial'], badge: 'pedidos_pendientes' },
  { key: 'remisiones', label: 'Remisiones de pedido', short: 'Remisiones',icon: Truck,           roles: ['gerencia_general', 'direccion_comercial', 'asesor_comercial', 'jefe_bodega', 'coord_logistica', 'logistico_campo'], badge: 'remisiones_pendientes' },
  { key: 'bodega',     label: 'Bodega',               short: 'Bodega',    icon: PackageCheck,    roles: ['gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control'] },
  { key: 'inventario', label: 'Inventario',           short: 'Inventario',icon: Boxes,           roles: ['gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control', 'direccion_comercial', 'asesor_comercial'] },
  { key: 'logistica',  label: 'Logística',            short: 'Logística', icon: Route,           roles: ['gerencia_general', 'coord_logistica', 'jefe_bodega', 'coord_admin_control'] },
  { key: 'pagos',      label: 'Validación de pagos',  short: 'Pagos',     icon: ShieldCheck,     roles: ['gerencia_general', 'contador_externo', 'asistente_contable', 'coord_admin_financiero'], badge: 'pagos_pendientes' },
  { key: 'clientes',   label: 'Clientes',             short: 'Clientes',  icon: Building2,       roles: ['gerencia_general', 'direccion_comercial', 'asesor_comercial', 'asistente_contable', 'contador_externo', 'coord_admin_control', 'coord_admin_financiero'] },
  { key: 'comisiones', label: 'Comisiones',           short: 'Comisión',  icon: DollarSign,      roles: ['gerencia_general', 'direccion_comercial', 'asesor_comercial', 'coord_admin_financiero', 'contador_externo'] },
  { key: 'catalogo',   label: 'Catálogo y precios',   short: 'Catálogo',  icon: Package,         roles: ['gerencia_general', 'direccion_comercial', 'asesor_comercial'] },
  { key: 'auditoria',  label: 'Auditoría comercial',  short: 'Auditoría', icon: FileSearch,      roles: ['gerencia_general', 'direccion_comercial'] },
  { key: 'usuarios',   label: 'Usuarios',             short: 'Usuarios',  icon: UserCog,         roles: ['gerencia_general', 'direccion_comercial'] }
];

// Sección de arranque según el rol (lo más útil para empezar el día).
const SECCION_INICIAL_POR_ROL = {
  gerencia_general:        'gerencia',
  direccion_comercial:     'hoy',
  asesor_comercial:        'hoy',
  contador_externo:        'reportes',
  asistente_contable:      'inicio_conta',
  coord_admin_financiero:  'calendario',
  coord_admin_control:     'gastos',
  jefe_bodega:             'bodega',
  coord_logistica:         'logistica',
  logistico_campo:         'remisiones'
};

export function Shell({
  currentUser, events, persistEvents, reloadEvents, catalogoApi,
  remisionesApi, comisionesData, clientesApi, onLogout
}) {
  // Forma legacy (array plano) para Cotizador/EventForm; la API completa
  // (colecciones + CRUD) va sólo a la pantalla de Catálogo.
  const catalogo = catalogoApi?.catalogo || [];

  // Bandeja de pedidos del cliente (sólo área comercial)
  const esComercial = ['gerencia_general', 'direccion_comercial', 'asesor_comercial'].includes(currentUser.rol);
  const pedidosApi = usePedidos(esComercial);
  const { theme, toggle: toggleTheme } = useTheme();
  const { confirmLeave } = useDirtyGuard();
  const [section, setSection] = useState(
    () => SECCION_INICIAL_POR_ROL[currentUser.rol] || 'hoy'
  );
  const [activeId, setActiveId] = useState(null);
  const [view, setView] = useState('list');
  const [menuOpen, setMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  // Cuando se abre una cotización nueva, computamos el siguiente número
  // contra la base de datos (no contra la lista local) para evitar colisiones
  // entre asesores. Hasta que llegue, el formulario no se renderiza.
  const [newEventDraft, setNewEventDraft] = useState(null);
  // Pedido del cliente que se está convirtiendo (para marcarlo al guardar)
  const [convertingPedidoId, setConvertingPedidoId] = useState(null);

  // Sub-pestaña opcional al navegar (p. ej. abrir Gastos directo en "Órdenes de trabajo").
  const [sectionTab, setSectionTab] = useState(null);
  const navigateTo = (k, tab = null) => {
    if (!confirmLeave()) return;
    setSection(k);
    setSectionTab(tab);
    setView('list');
    setActiveId(null);
  };

  // El botón "atrás" del navegador no debe sacar al usuario de MOE. Cierra
  // overlays y, desde un detalle/formulario, vuelve a la lista respetando el
  // aviso de cambios sin guardar.
  useBackGuard(() => {
    if (cmdOpen) setCmdOpen(false);
    else if (menuOpen) setMenuOpen(false);
    else if (view !== 'list') {
      if (confirmLeave()) { setView('list'); setActiveId(null); setNewEventDraft(null); }
    }
  });
  const openNew = async () => {
    if (!confirmLeave()) return;
    setConvertingPedidoId(null);
    setSection('leads');
    setView('new');
    let n = null;
    if (supabaseEnabled) {
      try { n = await nextNumeroFromDb(); } catch { /* fallback abajo */ }
    }
    if (!n) n = nextNumero(events); // fallback en demo o si la BD falla
    setNewEventDraft(newEvent(n, currentUser));
  };
  const goBackToList = () => {
    if (!confirmLeave()) return;
    setView('list');
    setActiveId(null);
    setNewEventDraft(null);
    setConvertingPedidoId(null);
  };

  // Convierte un pedido del cliente en una cotización nueva pre-cargada.
  // El comercial valida disponibilidad, agrega transporte/montaje y finaliza.
  const convertirPedido = async (pedido) => {
    if (!confirmLeave()) return;
    setSection('leads');
    setView('new');
    let n = null;
    if (supabaseEnabled) { try { n = await nextNumeroFromDb(); } catch { /* fallback abajo */ } }
    if (!n) n = nextNumero(events);

    const seed = newEvent(n, currentUser);

    // La cotización pertenece al comercial RUTEADO (cabecera/dueño del
    // pedido), no necesariamente a quien convierte. Así la comisión queda
    // con el comercial correcto aunque Dirección/Gerencia haga la conversión.
    // Si el pedido está en el pozo (sin asignar), lo reclama quien convierte.
    const dueñoId = pedido.comercialId || currentUser.id;
    seed.createdBy = dueñoId;
    if (dueñoId !== currentUser.id) {
      const lista = await fetchComercialesDisponibles();
      const dueño = lista.find((c) => c.id === dueñoId);
      if (dueño?.nombre) seed.comercial = dueño.nombre.split(' ')[0].toUpperCase();
    }

    seed.fechaEvento = pedido.fechaEvento || '';
    seed.contactoEmail = pedido.clienteEmail || '';
    seed.contactoNombre = pedido.clienteNombre || '';
    seed.direccion = pedido.direccion || '';
    seed.ciudad = pedido.ciudad || '';
    seed.comentarios = [
      pedido.tipoEvento ? `Tipo: ${pedido.tipoEvento}` : '',
      pedido.notas || '',
      '(Generado desde un pedido del cliente)'
    ].filter(Boolean).join(' · ');
    seed.items = (pedido.items || []).map((it) => {
      const prod = catalogo.find((p) => p.id === it.catalogoProductoId);
      return {
        id: `it_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        codigo: prod?.codigo || it.codigo || '',
        nombre: it.nombre,
        categoria: it.coleccion || prod?.categoria || '',
        foto: it.fotoUrl || prod?.foto || '',
        cantidad: it.cantidad || 1,
        dias: it.dias || 1,
        precioBase: it.precioUnitario || prod?.precio || 0,
        precioManual: null
      };
    });
    // Autollenar la identidad desde la ficha del cliente (registro), para no
    // volver a pedir razón social / NIT / tipo de cliente.
    try {
      const cli = await fetchClientePorEmail(pedido.clienteEmail);
      if (cli) {
        if (cli.razonSocial) seed.razonSocial = cli.razonSocial;
        if (cli.tipoDoc) seed.tipoDocId = cli.tipoDoc;
        if (cli.numeroDoc) seed.numeroDocId = cli.dv ? `${cli.numeroDoc}-${cli.dv}` : cli.numeroDoc;
        if (cli.tipoCliente) seed.tipoCliente = cli.tipoCliente;
        seed.tipoPersona = cli.tipoDoc === 'NIT' ? 'JURIDICA' : 'NATURAL';
        if (!seed.contactoNombre && cli.contactoPrincipalNombre) seed.contactoNombre = cli.contactoPrincipalNombre;
        if (cli.contactoPrincipalTelefono) seed.contactoTelefono = cli.contactoPrincipalTelefono;
      }
    } catch { /* si falla, el comercial llena a mano */ }

    // Horarios de montaje/desmontaje que pidió el cliente
    if (pedido.montaje) {
      seed.montaje = {
        fecha: pedido.montaje.fecha || '',
        tipo: pedido.montaje.tipo || 'abierto',
        franja: pedido.montaje.franja || 'manana',
        hora: pedido.montaje.hora || ''
      };
    }
    if (pedido.desmontaje) {
      seed.desmontaje = {
        fecha: pedido.desmontaje.fecha || '',
        tipo: pedido.desmontaje.tipo || 'abierto',
        franja: pedido.desmontaje.franja || 'tarde',
        hora: pedido.desmontaje.hora || ''
      };
    }

    setNewEventDraft(seed);
    setConvertingPedidoId(pedido.id);

    // Lo marcamos "en revisión" y lo dejamos asignado a su dueño ruteado
    // (o a quien lo reclama del pozo); pasará a "convertido" al guardar.
    await pedidosApi.actualizar(pedido.id, { estado: 'en_revision', comercialId: dueñoId });
  };

  useHotkey('mod+k', () => setCmdOpen(true), []);
  useHotkey('mod+n', openNew, []);

  // Contadores que aparecen como badge al lado del item del sidebar.
  const pagosPendientesCount = useMemo(() => {
    let n = 0;
    (events || []).forEach((ev) => {
      (ev.pagos || []).forEach((p) => {
        const estado = p.estado || (p.validado ? 'validado' : 'pendiente');
        if (estado === 'pendiente') n++;
      });
    });
    return n;
  }, [events]);

  const pedidosPendientesCount = useMemo(
    () => (pedidosApi.pedidos || []).filter((p) => p.estado === 'enviado' || p.estado === 'en_revision').length,
    [pedidosApi.pedidos]
  );

  // Ventas (cotizaciones aceptadas) que aún no tienen remisión finalizada:
  // es lo que el comercial debe preparar para que bodega/logística lo lleve.
  const remisionesPendientesCount = useMemo(() => {
    const rems = remisionesApi?.remisiones || [];
    const finalizadas = new Set(
      rems.filter((r) => r.finalizada).map((r) => `${r.cotizacionId}|${r.cotizacionVersion || 1}`)
    );
    const visibles = currentUser.rol === 'asesor_comercial'
      ? (events || []).filter((e) => e.comercial === currentUser.alias || e.createdBy === currentUser.id)
      : (events || []);
    return visibles.filter(
      (e) => e.estado === 'VENDIDO' && e.finalizado && !finalizadas.has(`${e.id}|${e.version || 1}`)
    ).length;
  }, [events, remisionesApi, currentUser]);

  const menu = useMemo(
    () => MENU
      .filter((m) => m.roles.includes(currentUser.rol))
      .map((m) => {
        // El CAC ve "Compras y gastos" como su centro de gestión/control.
        if (m.key === 'gastos' && currentUser.rol === 'coord_admin_control') m = { ...m, label: 'Gestión', short: 'Gestión' };
        if (m.badge === 'pagos_pendientes') return { ...m, badge: pagosPendientesCount };
        if (m.badge === 'pedidos_pendientes') return { ...m, badge: pedidosPendientesCount };
        if (m.badge === 'remisiones_pendientes') return { ...m, badge: remisionesPendientesCount };
        return m;
      }),
    [currentUser.rol, pagosPendientesCount, pedidosPendientesCount, remisionesPendientesCount]
  );

  const eventosVisibles = useMemo(() => {
    if (currentUser.rol === 'asesor_comercial') {
      return events.filter(
        (e) => e.comercial === currentUser.alias || e.createdBy === currentUser.id
      );
    }
    return events;
  }, [events, currentUser]);

  const saveEvent = async (ev) => {
    const idx = events.findIndex((x) => x.id === ev.id);
    let evFinal = ev;
    if (idx >= 0) {
      const cambios = diffDatos(events[idx], ev, currentUser);
      if (cambios.length > 0) evFinal = { ...ev, historial: [...(ev.historial || []), ...cambios] };
    }
    const esNueva = idx < 0;
    const next = esNueva ? [evFinal, ...events] : events.map((x) => (x.id === ev.id ? evFinal : x));
    const result = await persistEvents(next);
    setActiveId(evFinal.id);

    // Si esta cotización nació de un pedido del cliente, al guardarse por
    // primera vez marcamos ese pedido como convertido.
    if (esNueva && convertingPedidoId && result?.ok !== false) {
      pedidosApi.actualizar(convertingPedidoId, { estado: 'convertido' });
      setConvertingPedidoId(null);
    }

    // No cambiamos a 'detail' aquí porque el autoguardado se queda en wizard.
    // Devolvemos el resultado para que EventForm muestre éxito o error.
    return result;
  };

  const finalizar = async (ev) => {
    const evFinal = { ...ev, finalizado: true, estado: 'EN ESPERA' };
    const idx = events.findIndex((x) => x.id === ev.id);
    const next = idx >= 0 ? events.map((x) => (x.id === ev.id ? evFinal : x)) : [evFinal, ...events];
    try {
      const result = await persistEvents(next);
      if (result?.ok === false) {
        const err = result.errors?.[0] || {};
        toast.error('No se pudo finalizar', {
          description: err.error
            ? `${err.error}${err.hint ? ' · ' + err.hint : ''}`
            : 'Revisa la conexión e intenta de nuevo.'
        });
        // No navegamos: el usuario queda en el wizard para reintentar.
        return { ok: false };
      }
      toast.success('Cotización finalizada', { description: `${evFinal.numeroEvento}-${evFinal.version} quedó bloqueada` });
      setActiveId(null);
      setView('list');
      setSection('leads');
      return { ok: true };
    } catch (e) {
      console.warn('[finalizar] persist falló:', e);
      toast.error('No se pudo guardar el estado finalizado', { description: 'Reintenta desde la lista.' });
      return { ok: false };
    }
  };

  const marcarVendida = async (ev, datosOp) => {
    const { pagoInicial, creditoExcepcion, ...otros } = datosOp;
    const cambios = diffDatos(ev, { ...ev, ...otros }, currentUser);
    const entradaVenta = {
      id: `h_${Date.now()}_v`,
      campo: '_estado',
      label: 'Estado',
      anterior: 'EN ESPERA',
      nuevo: 'VENDIDO',
      usuarioId: currentUser.id,
      usuarioNombre: currentUser.nombre,
      fecha: new Date().toISOString()
    };
    const historialEventos = [entradaVenta, ...cambios];
    if (creditoExcepcion) {
      historialEventos.push({
        id: `h_${Date.now()}_cred`,
        campo: '_credito',
        label: 'Excepción de crédito autorizada',
        anterior: creditoExcepcion.bloqueos?.join(' | ') || '',
        nuevo: `${creditoExcepcion.por} (${creditoExcepcion.rol}): ${creditoExcepcion.motivo}`,
        usuarioId: currentUser.id,
        usuarioNombre: currentUser.nombre,
        fecha: new Date().toISOString()
      });
    }
    let pagos = ev.pagos || [];
    if (pagoInicial) {
      pagos = [...pagos, pagoInicial];
      historialEventos.push({
        id: `h_${Date.now()}_pg`,
        campo: '_pago',
        label: 'Pago registrado',
        anterior: '',
        nuevo: `${pagoInicial.tipoPago} · ${pagoInicial.metodo} · $${pagoInicial.monto.toLocaleString('es-CO')}`,
        usuarioId: currentUser.id,
        usuarioNombre: currentUser.nombre,
        fecha: new Date().toISOString()
      });
    }
    const evVendido = {
      ...ev,
      ...otros,
      pagos,
      estado: 'VENDIDO',
      historial: [...(ev.historial || []), ...historialEventos]
    };
    await persistEvents(events.map((x) => (x.id === ev.id ? evVendido : x)));
    toast.success('¡Venta registrada! 🎉', {
      description: pagoInicial
        ? `Pago de $${pagoInicial.monto.toLocaleString('es-CO')} queda pendiente de validación por contabilidad`
        : `${ev.numeroEvento}-${ev.version} marcada como VENDIDA`
    });
  };

  const marcarPerdida = async (ev, motivo) => {
    await persistEvents(
      events.map((x) => (x.id === ev.id ? { ...x, estado: 'PERDIDO', motivoPerdida: motivo } : x))
    );
    toast('Cotización marcada como perdida', { description: `Motivo: ${motivo}` });
  };

  const nuevaVersion = async (ev) => {
    // Versión nueva COPIA los datos de la versión anterior — en la
    // práctica cliente, dirección, productos casi siempre se mantienen
    // y el comercial sólo ajusta lo que pidió cambiar el cliente.
    // Reseteamos lo que sí tiene que arrancar de cero por versión:
    // estado, pagos, historial, fechas de confirmación.
    const versiones = events.filter((e) => e.numeroEvento === ev.numeroEvento);
    const maxV = Math.max(...versiones.map((e) => e.version || 1));
    const clone = {
      ...ev,
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      version: maxV + 1,
      estado: 'EN ESPERA',
      finalizado: false,
      motivoPerdida: '',
      pagos: [],
      historial: [],
      fechaCreacion: ev.fechaCreacion, // se respeta la del padre para auditoría
      fechaConfirmacionVenta: null,
      horariosConfirmados: false,
      createdBy: currentUser?.id,
      comercial: currentUser?.alias || ev.comercial,
      // Items con id nuevo para no chocar con la versión anterior en la BD
      items: (ev.items || []).map((it) => ({
        ...it,
        id: `it_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`
      }))
    };
    await persistEvents([clone, ...events]);
    toast.success(`Versión ${clone.version} creada`, { description: 'Copiada de la anterior · ajusta lo que cambió' });
    setActiveId(clone.id);
    setView('detail');
    setSection('leads');
  };

  const deleteEvent = async (id) => {
    const ev = events.find((x) => x.id === id);
    await persistEvents(events.filter((x) => x.id !== id));
    toast('Cotización eliminada', { description: ev ? `${ev.numeroEvento}-${ev.version}` : '' });
    setView('list');
    setActiveId(null);
  };

  const openEvent = (id) => { setActiveId(id); setView('detail'); };

  const activeEv = events.find((e) => e.id === activeId);

  return (
    <div className="flex min-h-screen bg-surface-sunken">
      <Sidebar
        menu={menu}
        section={section}
        onNavigate={navigateTo}
        currentUser={currentUser}
        onLogout={onLogout}
        theme={theme}
        onToggleTheme={toggleTheme}
        mobileOpen={menuOpen}
        onCloseMobile={() => setMenuOpen(false)}
      />

      <div className="flex-1 md:ml-[240px] min-w-0 pb-20 md:pb-0">
        <Topbar
          currentUser={currentUser}
          onLogout={onLogout}
          onOpenMenu={() => setMenuOpen(true)}
          onOpenSearch={() => setCmdOpen(true)}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <main className="p-4 md:p-8 max-w-[1400px] mx-auto">
          <ErrorBoundary key={`${section}-${view}-${activeId || ''}-boundary`}>
            <motion.div
              key={`${section}-${view}-${activeId || ''}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {view === 'list' && section === 'hoy' && (
                <HoyView
                  events={eventosVisibles}
                  currentUser={currentUser}
                  rangosComision={comisionesData?.rangos}
                  onOpen={openEvent}
                  onNew={openNew}
                  onMarcarVendida={marcarVendida}
                  onMarcarPerdida={marcarPerdida}
                />
              )}
              {view === 'list' && section === 'dashboard' && (
                <DashboardView events={events} onOpen={openEvent} />
              )}
              {view === 'list' && section === 'finanzas' && (
                <FinanzasView
                  events={events}
                  currentUser={currentUser}
                  onOpenEvento={openEvent}
                  onNavigate={navigateTo}
                />
              )}
              {view === 'list' && section === 'cartera' && (
                <CarteraView
                  events={events}
                  currentUser={currentUser}
                  onOpenEvento={openEvent}
                />
              )}
              {view === 'list' && section === 'facturas' && (
                <FacturasView
                  events={events}
                  currentUser={currentUser}
                  onOpenEvento={openEvent}
                  onReloadEvents={reloadEvents}
                />
              )}
              {view === 'list' && section === 'gastos' && (
                <GastosView
                  events={events}
                  currentUser={currentUser}
                  initialTab={sectionTab}
                />
              )}
              {view === 'list' && section === 'inicio_conta' && (
                <PanelContabilidadView
                  currentUser={currentUser}
                  events={events}
                  onNavigate={navigateTo}
                />
              )}
              {view === 'list' && section === 'calendario' && (
                <CalendarioPagosView
                  events={events}
                  currentUser={currentUser}
                />
              )}
              {view === 'list' && section === 'proveedores' && (
                <ProveedoresView currentUser={currentUser} />
              )}
              {view === 'list' && section === 'reportes' && (
                <ReportesView
                  events={events}
                  currentUser={currentUser}
                />
              )}
              {view === 'list' && section === 'importar' && (
                <ImportarHistoricoView
                  onReloadEvents={reloadEvents}
                />
              )}
              {view === 'list' && section === 'inventario' && (
                <InventarioView
                  currentUser={currentUser}
                  catalogoApi={catalogoApi}
                />
              )}
              {view === 'list' && section === 'bodega' && (
                <BodegaView
                  events={events}
                  remisionesApi={remisionesApi}
                  currentUser={currentUser}
                />
              )}
              {view === 'list' && section === 'logistica' && (
                <LogisticaView
                  events={events}
                  remisionesApi={remisionesApi}
                  currentUser={currentUser}
                />
              )}
              {view === 'list' && section === 'gerencia' && (
                <GerenciaView
                  events={events}
                  remisionesApi={remisionesApi}
                  currentUser={currentUser}
                  onNavigate={navigateTo}
                />
              )}
              {view === 'list' && section === 'leads' && (
                <LeadsView
                  events={eventosVisibles}
                  currentUser={currentUser}
                  onOpen={openEvent}
                  onNew={openNew}
                  onMarcarVendida={marcarVendida}
                  onMarcarPerdida={marcarPerdida}
                  onNuevaVersion={nuevaVersion}
                  onEliminar={deleteEvent}
                  reloadEvents={reloadEvents}
                />
              )}
              {view === 'list' && section === 'pagos' && (
                <ValidacionPagosView
                  events={events}
                  currentUser={currentUser}
                  reloadEvents={reloadEvents}
                />
              )}
              {view === 'list' && section === 'clientes' && (
                <ClientesView
                  clientesApi={clientesApi}
                  currentUser={currentUser}
                />
              )}
              {view === 'list' && section === 'comisiones' && (
                <ComisionesView
                  events={events}
                  currentUser={currentUser}
                  comisionesData={comisionesData}
                />
              )}
              {view === 'list' && section === 'catalogo' && (
                <CatalogoView catalogoApi={catalogoApi} currentUser={currentUser} />
              )}
              {view === 'list' && section === 'auditoria' && (
                <AuditoriaComercialView
                  events={events}
                  currentUser={currentUser}
                  onOpen={openEvent}
                />
              )}
              {view === 'list' && section === 'usuarios' && (
                <UsuariosView currentUser={currentUser} />
              )}
              {view === 'list' && section === 'pedidos' && (
                <BandejaPedidosView pedidosApi={pedidosApi} onConvertir={convertirPedido} currentUser={currentUser} />
              )}
              {view === 'list' && section === 'remisiones' && remisionesApi && (
                <RemisionesView
                  events={eventosVisibles}
                  remisiones={remisionesApi.remisiones}
                  hydrated={remisionesApi.hydrated}
                  refresh={remisionesApi.refresh}
                  saveRemision={async (rem) => {
                    const result = await remisionesApi.save(rem);
                    if (result?.ok && result.data && !rem.id) {
                      audit({
                        modulo: 'logistica',
                        accion: 'crear_remision',
                        entidadTipo: 'remision',
                        entidadId: result.data.id,
                        observaciones: `Cotización ${rem.cotizacionId}`
                      }, currentUser);
                    }
                    return result;
                  }}
                  finalizeRemision={remisionesApi.finalize}
                  addAddendum={remisionesApi.addNote}
                  currentUser={currentUser}
                />
              )}
              {view === 'new' && !newEventDraft && (
                <div className="flex items-center justify-center py-20 text-sm text-fg-muted">
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Asignando número de cotización...
                </div>
              )}
              {view === 'new' && newEventDraft && (
                <EventForm
                  initial={newEventDraft}
                  onCancel={goBackToList}
                  onSave={saveEvent}
                  onFinalize={finalizar}
                  catalogo={catalogo}
                  allEvents={events}
                  currentUser={currentUser}
                  isNew
                />
              )}
              {view === 'detail' && activeEv && (
                <EventForm
                  key={activeEv.id}
                  initial={activeEv}
                  onCancel={goBackToList}
                  onSave={saveEvent}
                  onFinalize={finalizar}
                  onDelete={() => deleteEvent(activeEv.id)}
                  onNuevaVersion={() => nuevaVersion(activeEv)}
                  onAplicarDescuento={async (cotizacionId, monto, motivo) => {
                    const res = await comisionesData?.aplicarDesc(cotizacionId, monto, motivo, currentUser);
                    // Refrescamos cotizaciones para que el evento muestre el nuevo descuento
                    return res;
                  }}
                  catalogo={catalogo}
                  allEvents={events}
                  currentUser={currentUser}
                />
              )}
            </motion.div>
          </ErrorBoundary>
        </main>
      </div>

      <MobileNav
        menu={menu}
        section={section}
        onNavigate={navigateTo}
      />

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        events={eventosVisibles}
        menu={menu}
        onNavigate={navigateTo}
        onOpenEvent={openEvent}
        onNew={openNew}
      />

      <ChatWidget currentUser={currentUser} events={eventosVisibles} />
    </div>
  );
}
