import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle, AlertTriangle, ArrowRight, Building2, Calendar, CheckCircle2,
  ChevronRight, ClipboardList, Clock, Download, Loader2, Paperclip, Plus, Receipt, Search, ShieldCheck,
  ShoppingCart, Truck, X, XCircle, Zap
} from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { ModalSolicitarOT } from '../leads/ModalSolicitarOT.jsx';
import { money, fmtFechaCorta, fmtFechaLarga, diasHasta } from '../../utils/format.js';
import { ROLES, UMBRAL_APROBACION_GERENCIA } from '../../constants.js';
import {
  fetchAllSolicitudes, fetchAprobacionesBySolicitud,
  siguienteAccion, anularSolicitud
} from '../../data/gastos.js';
import { ModalNuevaSolicitud } from './ModalNuevaSolicitud.jsx';
import { ModalDetalleGasto } from './ModalDetalleGasto.jsx';
import { OrdenesTrabajoView } from './OrdenesTrabajoView.jsx';
import { ControlGastoCAC } from './ControlGastoCAC.jsx';
import { ControlLogisticoCAC } from './ControlLogisticoCAC.jsx';
import { fetchOTs } from '../../data/ordenesTrabajo.js';

const ROLES_OT = ['gerencia_general', 'coord_admin_control', 'coord_admin_financiero', 'asistente_contable', 'contador_externo', 'direccion_comercial', 'asesor_comercial'];
const ROLES_CONTROL = ['coord_admin_control', 'gerencia_general', 'coord_admin_financiero'];
import { MiGestionCAC } from './MiGestionCAC.jsx';

const ESTADO_META = {
  pendiente_aprobacion: { label: 'Pendiente aprobación', color: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30', dot: 'bg-amber-500' },
  aprobada:             { label: 'Aprobada',             color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30', dot: 'bg-emerald-500' },
  programada:           { label: 'Programada',           color: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border-blue-200 dark:border-blue-500/30', dot: 'bg-blue-500' },
  lista_para_pagar:     { label: 'Lista para pagar',     color: 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30', dot: 'bg-purple-500' },
  pagada:               { label: 'Pagada',               color: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30', dot: 'bg-indigo-500' },
  conciliada:           { label: 'Conciliada ✓',         color: 'bg-stone-50 text-stone-700 dark:bg-stone-500/10 dark:text-stone-300 border-stone-200 dark:border-stone-500/30', dot: 'bg-stone-500' },
  rechazada:            { label: 'Rechazada',            color: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border-red-200 dark:border-red-500/30', dot: 'bg-red-500' },
  anulada:              { label: 'Anulada',              color: 'bg-stone-100 text-stone-600 dark:bg-stone-500/10 dark:text-stone-400 border-stone-300 dark:border-stone-500/30', dot: 'bg-stone-400' }
};

const TABS = [
  { key: 'mi_accion',  label: 'Mi acción pendiente' },
  { key: 'ot',         label: 'Órdenes de trabajo', solo: ROLES_OT },
  { key: 'control',    label: 'Control del gasto', solo: ROLES_CONTROL },
  { key: 'control_log',label: 'Control logístico', solo: ['coord_admin_control'] },
  { key: 'mi_gestion', label: 'Mi gestión', solo: ROLES_CONTROL },
  { key: 'en_curso',   label: 'En curso' },
  { key: 'pagadas',    label: 'Pagadas' },
  { key: 'cerradas',   label: 'Cerradas' },
  { key: 'todas',      label: 'Todas' }
];

export function GastosView({ events, currentUser, onReloadEvents, initialTab }) {
  const [solicitudes, setSolicitudes] = useState([]);
  const [aprobacionesPorSolicitud, setAprobacionesPorSolicitud] = useState({});
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState(initialTab || (currentUser?.rol === 'coord_admin_control' ? 'mi_gestion' : 'mi_accion'));
  const [busqueda, setBusqueda] = useState('');
  // Permitir abrir Gastos directo en una pestaña (p. ej. desde el panel de contabilidad).
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);
  const [mostrandoNueva, setMostrandoNueva] = useState(false);
  const [eligiendoTipo, setEligiendoTipo] = useState(false);   // chooser OT vs compra
  const [eligiendoQuote, setEligiendoQuote] = useState(false); // picker de cotización para OT
  const [otQuote, setOtQuote] = useState(null);                // cotización elegida para la OT
  const [solicitudActiva, setSolicitudActiva] = useState(null);
  const [ots, setOts] = useState([]);

  const rol = currentUser?.rol;
  const esCAC = rol === 'coord_admin_control';          // solo aprueba/controla, no pide
  const esControl = ROLES_CONTROL.includes(rol);

  // El CAC/control ve KPIs de aprobación + OT, así que traemos las OT.
  useEffect(() => {
    if (esControl) fetchOTs().then(setOts);
  }, [esControl]);

  const reload = async () => {
    setCargando(true);
    const sols = await fetchAllSolicitudes();
    setSolicitudes(sols);

    // Para cada solicitud no cerrada, traer aprobaciones (para saber siguiente paso)
    const map = {};
    await Promise.all(
      sols.map(async (s) => {
        if (['rechazada', 'anulada', 'conciliada'].includes(s.estado)) return;
        const a = await fetchAprobacionesBySolicitud(s.id);
        map[s.id] = a;
      })
    );
    setAprobacionesPorSolicitud(map);
    setCargando(false);
  };

  useEffect(() => {
    reload();
  }, []);

  // Solicitudes con "siguiente paso" computado
  const enriquecidas = useMemo(() => {
    return solicitudes.map((s) => {
      const aprobs = aprobacionesPorSolicitud[s.id] || [];
      const sig = siguienteAccion(s, aprobs);
      const meAplica = sig && sig.rolesPermitidos.includes(currentUser?.rol) && s.solicitanteId !== currentUser?.id;
      return { ...s, siguiente: sig, meAplica };
    });
  }, [solicitudes, aprobacionesPorSolicitud, currentUser]);

  // KPIs
  const stats = useMemo(() => {
    const total = enriquecidas.length;
    const enCurso = enriquecidas.filter((s) => !['rechazada', 'anulada', 'conciliada'].includes(s.estado)).length;
    const miAccion = enriquecidas.filter((s) => s.meAplica).length;
    const pagadasMes = (() => {
      const inicioMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      return enriquecidas
        .filter((s) => ['pagada', 'conciliada'].includes(s.estado) && s.fechaPagoReal)
        .filter((s) => new Date(s.fechaPagoReal + 'T00:00:00') >= inicioMes)
        .reduce((a, s) => a + Number(s.monto), 0);
    })();
    const pendientesMonto = enriquecidas
      .filter((s) => !['rechazada', 'anulada', 'conciliada', 'pagada'].includes(s.estado))
      .reduce((a, s) => a + Number(s.monto), 0);
    // Control (CAC): OT por aprobar + comprometido incluyendo OT aprobadas.
    const otPorAprobar = ots.filter((o) => o.estado === 'pendiente_cac').length;
    const otComprometido = ots.filter((o) => o.estado === 'aprobada').reduce((a, o) => a + (Number(o.totalCompra) || 0), 0);
    return { total, enCurso, miAccion, pagadasMes, pendientesMonto, otPorAprobar, comprometidoTotal: pendientesMonto + otComprometido };
  }, [enriquecidas, ots]);

  // Filtrado por tab + búsqueda
  const visibles = useMemo(() => {
    if (['mi_gestion', 'control', 'control_log'].includes(tab)) return []; // estos tabs muestran su propia vista
    let lista = enriquecidas;
    if (tab === 'mi_accion') lista = lista.filter((s) => s.meAplica);
    else if (tab === 'en_curso') lista = lista.filter((s) => !['rechazada', 'anulada', 'conciliada'].includes(s.estado));
    else if (tab === 'pagadas') lista = lista.filter((s) => ['pagada', 'conciliada'].includes(s.estado));
    else if (tab === 'cerradas') lista = lista.filter((s) => ['rechazada', 'anulada'].includes(s.estado));

    if (busqueda) {
      const q = busqueda.toLowerCase();
      lista = lista.filter((s) =>
        `${s.numero} ${s.concepto} ${s.proveedorNombre} ${s.solicitanteNombre} ${s.categoria}`.toLowerCase().includes(q)
      );
    }
    return lista;
  }, [enriquecidas, tab, busqueda]);

  const handleAnular = async (sol, motivo) => {
    const res = await anularSolicitud(sol.id, motivo, currentUser);
    if (!res?.ok) {
      toast.error('No se pudo anular', { description: res?.error });
      return false;
    }
    toast.success('Solicitud anulada');
    await reload();
    return true;
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">{esCAC ? 'Gestión' : 'Compras y gastos'}</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            {esCAC ? 'Tu centro de control y aprobación' : 'Compras, gastos y órdenes de trabajo'} · {stats.enCurso} en curso
          </p>
        </div>
        {!esCAC && (
          <button onClick={() => setEligiendoTipo(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            Nueva solicitud
          </button>
        )}
      </div>

      {/* KPIs — control (CAC/gerencia/financiero) vs. genéricos */}
      {esControl ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiBox label="Gastos por aprobar" valor={stats.miAccion} color="brand" Icon={Zap}
            accion={stats.miAccion > 0 ? 'Revisar' : null} onClick={() => setTab('mi_accion')} />
          <KpiBox label="OT por aprobar" valor={stats.otPorAprobar} color="amber" Icon={ShoppingCart}
            accion={stats.otPorAprobar > 0 ? 'Revisar OT' : null} onClick={() => setTab('ot')} />
          <KpiBox label="Comprometido" valor={money(stats.comprometidoTotal)} color="indigo" Icon={Clock} />
          <KpiBox label="Pagado este mes" valor={money(stats.pagadasMes)} color="success" Icon={CheckCircle2}
            accion="Ver control" onClick={() => setTab('control')} />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiBox label="Mi acción pendiente" valor={stats.miAccion} color="brand" Icon={Zap}
            accion={stats.miAccion > 0 ? 'Ver mis pendientes' : null} onClick={() => setTab('mi_accion')} />
          <KpiBox label="En curso" valor={stats.enCurso} color="amber" Icon={Clock} />
          <KpiBox label="Pagado este mes" valor={money(stats.pagadasMes)} color="success" Icon={CheckCircle2} />
          <KpiBox label="Comprometido" valor={money(stats.pendientesMonto)} color="indigo" Icon={ShoppingCart} />
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-1 border-b border-border">
        {TABS.filter((t) => !t.solo || t.solo.includes(currentUser?.rol)).map((t) => {
          const count = t.key === 'mi_accion' ? stats.miAccion
            : t.key === 'en_curso' ? stats.enCurso
            : null;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 text-[12px] font-semibold transition border-b-2 -mb-px flex items-center gap-1.5 ${
                active ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              {t.key === 'mi_accion' && esControl ? 'Por aprobar' : t.label}
              {count !== null && count > 0 && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  active ? 'bg-brand/15 text-brand' : 'bg-surface-sunken text-fg-muted'
                }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Búsqueda · no aplica en vistas especiales */}
      {!['mi_gestion', 'ot', 'control', 'control_log'].includes(tab) && (
        <div className="relative max-w-md">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Concepto, proveedor, número, solicitante..."
            className="w-full pl-9 pr-3 py-1.5 rounded-full border border-border bg-surface text-[11px]"
          />
        </div>
      )}

      {/* Tab Órdenes de trabajo: board propio (comercial / contabilidad / CAC) */}
      {tab === 'ot' && <OrdenesTrabajoView currentUser={currentUser} />}

      {/* Tab Control del gasto: en qué se va la plata (CAC) */}
      {tab === 'control' && <ControlGastoCAC solicitudes={solicitudes} ots={ots} />}

      {/* Tab Control logístico: rutas y horarios de los últimos días (CAC, solo lectura) */}
      {tab === 'control_log' && <ControlLogisticoCAC />}

      {/* Tab Mi gestión: dashboard personal */}
      {tab === 'mi_gestion' && (
        <MiGestionCAC
          currentUser={currentUser}
          solicitudes={solicitudes}
          pendientes={enriquecidas.filter((s) => s.meAplica)}
          otPendientes={stats.otPorAprobar}
          onAbrir={(s) => setSolicitudActiva(s)}
          onVerOT={() => setTab('ot')}
          onVerTodas={() => setTab('mi_accion')}
        />
      )}

      {/* Lista normal */}
      {!['mi_gestion', 'ot', 'control', 'control_log'].includes(tab) && (
        cargando ? (
          <div className="card p-12 text-center">
            <Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" />
            <div className="text-[12px] text-fg-muted">Cargando solicitudes...</div>
          </div>
        ) : visibles.length === 0 ? (
          <div className="card p-10 text-center">
            <ShoppingCart className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
            <div className="text-sm font-semibold mb-1">
              {tab === 'mi_accion' ? 'Sin pendientes en tu bandeja 🎉' : 'Sin solicitudes para mostrar'}
            </div>
            <div className="text-xs text-fg-muted">
              {tab === 'mi_accion' ? 'Nada espera tu acción en este momento.' : 'Crea una nueva o cambia el filtro.'}
            </div>
          </div>
        ) : (
          <div className="card divide-y divide-border overflow-hidden">
            {visibles.map((s) => (
              <FilaSolicitud
                key={s.id}
                s={s}
                onAbrir={() => setSolicitudActiva(s)}
              />
            ))}
          </div>
        )
      )}

      {/* Paso 0: ¿qué tipo de solicitud? */}
      {eligiendoTipo && (
        <Modal open onClose={() => setEligiendoTipo(false)} size="md"
          title={<span className="flex items-center gap-2"><Plus className="w-5 h-5 text-brand" /> ¿Qué necesitas solicitar?</span>}>
          <div className="grid sm:grid-cols-2 gap-3 p-1">
            <button onClick={() => { setEligiendoTipo(false); setEligiendoQuote(true); }}
              className="card p-4 text-left hover:border-brand/50 hover:bg-brand/5 transition">
              <ClipboardList className="w-7 h-7 text-brand mb-2" />
              <div className="text-[14px] font-semibold">Alquiler para un evento</div>
              <div className="text-[11px] text-fg-muted mt-0.5">Orden de trabajo a un proveedor (tercerización), atada a una cotización vendida.</div>
            </button>
            <button onClick={() => { setEligiendoTipo(false); setMostrandoNueva(true); }}
              className="card p-4 text-left hover:border-brand/50 hover:bg-brand/5 transition">
              <ShoppingCart className="w-7 h-7 text-fg-muted mb-2" />
              <div className="text-[14px] font-semibold">Compra o gasto</div>
              <div className="text-[11px] text-fg-muted mt-0.5">Insumos, equipos, transporte y demás (p. ej. puntillas o un computador).</div>
            </button>
          </div>
        </Modal>
      )}

      {/* Paso 1 (OT): elegir la cotización vendida */}
      {eligiendoQuote && (
        <PickerCotizacion events={events} currentUser={currentUser}
          onClose={() => setEligiendoQuote(false)}
          onElegir={(ev) => { setEligiendoQuote(false); setOtQuote(ev); }} />
      )}

      {/* Paso 2 (OT): formulario de la orden de trabajo */}
      <ModalSolicitarOT
        open={!!otQuote}
        evento={otQuote}
        currentUser={currentUser}
        onClose={() => setOtQuote(null)}
        onCreada={() => { setOtQuote(null); setTab('ot'); }}
      />

      {mostrandoNueva && (
        <ModalNuevaSolicitud
          open={mostrandoNueva}
          onClose={() => setMostrandoNueva(false)}
          currentUser={currentUser}
          events={events}
          onCreada={async () => {
            setMostrandoNueva(false);
            await reload();
          }}
        />
      )}

      {solicitudActiva && (
        <ModalDetalleGasto
          open={!!solicitudActiva}
          onClose={() => setSolicitudActiva(null)}
          solicitud={solicitudActiva}
          currentUser={currentUser}
          onReload={async () => {
            await reload();
            // Actualizar la referencia activa con los datos frescos
            const fresh = (await fetchAllSolicitudes()).find((x) => x.id === solicitudActiva.id);
            setSolicitudActiva(fresh || null);
          }}
          onAnular={handleAnular}
        />
      )}
    </div>
  );
}

function KpiBox({ label, valor, color, Icon, accion, onClick }) {
  const colorMap = {
    brand: 'text-brand', amber: 'text-amber-600 dark:text-amber-400',
    success: 'text-emerald-600 dark:text-emerald-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300', red: 'text-red-600 dark:text-red-400'
  };
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper onClick={onClick} className={`card p-4 text-left ${onClick ? 'hover:border-brand/40 transition' : ''}`}>
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${colorMap[color]}`} />}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
      {accion && (
        <div className="mt-2 text-[10px] font-semibold flex items-center gap-1 opacity-80">
          {accion} <ArrowRight className="w-3 h-3" />
        </div>
      )}
    </Wrapper>
  );
}

function FilaSolicitud({ s, onAbrir }) {
  const meta = ESTADO_META[s.estado] || ESTADO_META.pendiente_aprobacion;
  return (
    <button
      onClick={onAbrir}
      className="w-full text-left p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap"
    >
      <div className={`w-2.5 h-2.5 rounded-full ${meta.dot} flex-shrink-0`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
            {s.numero}
          </span>
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>
            {meta.label}
          </span>
          {s.urgente && (
            <span className="text-[10px] font-bold text-red-600 dark:text-red-400 uppercase flex items-center gap-0.5">
              <Zap className="w-3 h-3" /> Urgente
            </span>
          )}
          {Number(s.monto) > UMBRAL_APROBACION_GERENCIA && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30">
              Requiere Gerencia
            </span>
          )}
          {s.cotizacionProveedorUrl && (
            <span className="text-[10px] font-semibold text-fg-muted flex items-center gap-0.5" title="Tiene cotización del proveedor adjunta">
              <Paperclip className="w-3 h-3" /> Cotización
            </span>
          )}
          {s.meAplica && (
            <span className="text-[10px] font-bold text-brand uppercase">
              · Tu acción
            </span>
          )}
        </div>
        <div className="text-[13px] font-semibold truncate">{s.concepto}</div>
        <div className="text-[11px] text-fg-muted">
          {s.proveedorNombre && `${s.proveedorNombre} · `}
          {s.categoria && `${s.categoria} · `}
          Sol. {s.solicitanteNombre || '—'}
          {s.fechaNecesaria && ` · Necesario ${fmtFechaCorta(s.fechaNecesaria)}`}
        </div>
      </div>

      <div className="text-right flex-shrink-0">
        <div className="text-[10px] text-fg-subtle uppercase tracking-wider">Monto</div>
        <div className="text-base font-bold tabular-nums">{money(s.monto)}</div>
        {s.siguiente && s.meAplica && (
          <div className="text-[10px] font-semibold text-brand">{s.siguiente.label}</div>
        )}
      </div>
      <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
    </button>
  );
}

// Picker de cotización vendida para arrancar una OT. El comercial ve las suyas.
function PickerCotizacion({ events, currentUser, onClose, onElegir }) {
  const [q, setQ] = useState('');
  const esComercial = ['direccion_comercial', 'asesor_comercial'].includes(currentUser?.rol)
    && currentUser?.rol !== 'gerencia_general';
  const lista = useMemo(() => {
    let l = (events || []).filter((e) => e.estado === 'VENDIDO');
    if (esComercial) l = l.filter((e) => e.comercial === currentUser?.alias || e.createdBy === currentUser?.id);
    if (q) {
      const s = q.toLowerCase();
      l = l.filter((e) => `${e.numeroEvento} ${e.razonSocial} ${e.contactoNombre}`.toLowerCase().includes(s));
    }
    return l.sort((a, b) => (b.numeroEvento || '').localeCompare(a.numeroEvento || ''));
  }, [events, esComercial, currentUser, q]);

  return (
    <Modal open onClose={onClose} size="lg"
      title={<span className="flex items-center gap-2"><Truck className="w-5 h-5 text-brand" /> ¿Para cuál evento es la OT?</span>}
      subtitle="Elige la cotización vendida que vas a tercerizar">
      <div className="space-y-3 p-1">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cliente, contacto, número…"
            className="w-full pl-9 pr-3 py-2 rounded-full border border-border bg-surface text-[12px]" autoFocus />
        </div>
        {lista.length === 0 ? (
          <div className="card p-8 text-center text-[12px] text-fg-muted">No hay cotizaciones vendidas para mostrar.</div>
        ) : (
          <div className="card divide-y divide-border overflow-hidden max-h-[50vh] overflow-y-auto">
            {lista.map((e) => (
              <button key={e.id} onClick={() => onElegir(e)} className="w-full text-left p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">{e.numeroEvento}-{e.version}</span>
                    <span className="text-[13px] font-semibold truncate">{e.razonSocial || 'Sin nombre'}</span>
                  </div>
                  <div className="text-[10px] text-fg-muted mt-0.5">{e.fechaEvento ? fmtFechaCorta(e.fechaEvento) : 'Sin fecha'}{e.contactoNombre ? ` · ${e.contactoNombre}` : ''}</div>
                </div>
                <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

export { ESTADO_META };
