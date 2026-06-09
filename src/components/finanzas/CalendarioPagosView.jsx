import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, ChevronRight as ChevR, Clock,
  FileText, Loader2, Lock, Plus, Repeat, ShieldCheck, Upload, Zap
} from 'lucide-react';
import { money, fmtFechaLarga } from '../../utils/format.js';
import { fetchAllSolicitudes, fetchAprobacionesBySolicitud } from '../../data/gastos.js';
import { fetchPagosProgramados, marcarPagoRealizado } from '../../data/pagosProgramados.js';
import { ModalDetalleGasto } from './ModalDetalleGasto.jsx';
import { ModalNuevaSolicitud } from './ModalNuevaSolicitud.jsx';
import { ModalPagoProgramado } from './ModalPagoProgramado.jsx';
import { ESTADO_META } from './GastosView.jsx';

// Normaliza un pago programado (propio de Financiero) a la forma de "item" del
// calendario, para mezclarlo con las solicitudes de gasto.
function propioAItem(p) {
  return {
    id: p.id, _propio: true, recurrente: p.recurrente,
    numero: 'PROPIO', concepto: p.concepto, monto: p.monto,
    proveedorNombre: p.categoria || 'Pago propio',
    bancoOrigen: p.banco || p.cuenta || '',
    estado: p.estado === 'pagado' ? 'pagada' : 'aprobada',
    urgente: false, fecha: p.fecha, comprobanteUrl: p.comprobanteUrl, _raw: p
  };
}

// Ubica cada solicitud en una fecha del calendario y en su etapa:
//  · poraprobar (pendiente) → fecha necesaria
//  · porpagar (aprobada/programada/lista) → fecha programada o necesaria
//  · pagado (pagada/conciliada) → fecha de pago real
function ubicarPago(s) {
  if (['rechazada', 'anulada'].includes(s.estado)) return null;
  if (['pagada', 'conciliada'].includes(s.estado)) return { fecha: s.fechaPagoReal || s.fechaPagoProgramada || s.fechaNecesaria, stage: 'pagado' };
  if (s.estado === 'pendiente_aprobacion') return { fecha: s.fechaNecesaria, stage: 'poraprobar' };
  return { fecha: s.fechaPagoProgramada || s.fechaNecesaria, stage: 'porpagar' };
}

// Días del rango actual (2 semanas por defecto)
function rangoSemanas(offsetSemanas, cantidadSemanas) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  // Lunes de la semana actual + offset
  const dia = hoy.getDay() === 0 ? 7 : hoy.getDay();
  const lunes = new Date(hoy);
  lunes.setDate(hoy.getDate() - (dia - 1) + offsetSemanas * 7);

  const dias = [];
  for (let i = 0; i < cantidadSemanas * 7; i++) {
    const d = new Date(lunes);
    d.setDate(lunes.getDate() + i);
    dias.push(d);
  }
  return dias;
}

const NOMBRES_DIA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

// Programar (crear) pagos en el calendario es exclusivo de Contabilidad / Financiera
// (y Gerencia). CAC solo aprueba; no programa.
const ROLES_PROGRAMA = ['gerencia_general', 'asistente_contable', 'coord_admin_financiero', 'contador_externo'];

function toISODate(d) {
  return d.toISOString().slice(0, 10);
}

function esViernes(d) {
  return d.getDay() === 5;
}

function esHoy(d) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return d.getTime() === hoy.getTime();
}

export function CalendarioPagosView({ events, currentUser }) {
  const [solicitudes, setSolicitudes] = useState([]);
  const [aprobsPorSol, setAprobsPorSol] = useState({});
  const [offset, setOffset] = useState(0);          // semanas desde la actual
  const [cargando, setCargando] = useState(true);
  const [diaActivo, setDiaActivo] = useState(null);
  const [solicitudActiva, setSolicitudActiva] = useState(null);
  const [showNueva, setShowNueva] = useState(false);
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [pagosProp, setPagosProp] = useState([]);   // pagos propios de Financiero
  const [showProg, setShowProg] = useState(false);
  const [progFecha, setProgFecha] = useState('');

  // Pagar y crear pagos propios (arriendo/nómina) es de Financiera/Gerencia.
  const esFinanciero = ['coord_admin_financiero', 'gerencia_general'].includes(currentUser?.rol);
  const puedeProgramar = ROLES_PROGRAMA.includes(currentUser?.rol);

  // "Programar pago": Financiero crea pagos propios; el resto, una solicitud de gasto.
  const programar = (fecha) => {
    if (esFinanciero) { setProgFecha(fecha || ''); setShowProg(true); return; }
    if (!puedeProgramar) return;
    setNuevaFecha(fecha || ''); setShowNueva(true);
  };

  // Calendario amplio (4 semanas) para todos.
  const dias = useMemo(() => rangoSemanas(offset, 4), [offset]);

  const reload = async () => {
    setCargando(true);
    const [sols, props] = await Promise.all([
      fetchAllSolicitudes(),
      fetchPagosProgramados()   // los pagos propios los ven todos los del calendario
    ]);
    setSolicitudes(sols);
    setPagosProp(props);
    // Aprobaciones de las que están en flujo activo
    const map = {};
    await Promise.all(
      sols
        .filter((s) => !['rechazada', 'anulada', 'conciliada'].includes(s.estado))
        .map(async (s) => {
          map[s.id] = await fetchAprobacionesBySolicitud(s.id);
        })
    );
    setAprobsPorSol(map);
    setCargando(false);
  };

  useEffect(() => {
    reload();
  }, []);

  // Pagos por día agrupados por etapa del flujo (por aprobar / por pagar / pagado)
  const pagosPorDia = useMemo(() => {
    const map = {};
    const nuevo = () => ({ poraprobar: [], porpagar: [], pagado: [], urgentes: [] });
    solicitudes.forEach((s) => {
      const u = ubicarPago(s);
      if (!u || !u.fecha) return;
      const k = u.fecha;
      if (!map[k]) map[k] = nuevo();
      map[k][u.stage].push(s);
      if (s.urgente && u.stage !== 'pagado') map[k].urgentes.push(s);
    });
    // Pagos propios de Financiero (no pasan por CAC): por pagar o pagado.
    pagosProp.forEach((p) => {
      if (!p.fecha) return;
      if (!map[p.fecha]) map[p.fecha] = nuevo();
      map[p.fecha][p.estado === 'pagado' ? 'pagado' : 'porpagar'].push(propioAItem(p));
    });
    return map;
  }, [solicitudes, pagosProp]);

  // Stats de las 2 semanas a la vista
  const statsRango = useMemo(() => {
    let totalPorPagar = 0;
    let totalPagado = 0;
    let cantPorAprobar = 0;
    let cantPorPagar = 0;
    dias.forEach((d) => {
      const data = pagosPorDia[toISODate(d)];
      if (data) {
        totalPorPagar += data.porpagar.reduce((a, s) => a + Number(s.monto), 0);
        totalPagado += data.pagado.reduce((a, s) => a + Number(s.monto), 0);
        cantPorAprobar += data.poraprobar.length;
        cantPorPagar += data.porpagar.length;
      }
    });
    return { totalPorPagar, totalPagado, cantPorAprobar, cantPorPagar };
  }, [dias, pagosPorDia]);

  // Pagos aprobados sin NINGUNA fecha (ni programada ni necesaria): no se sabe cuándo van.
  const sinFecha = useMemo(
    () => solicitudes.filter((s) => s.estado === 'aprobada' && !s.fechaPagoProgramada && !s.fechaNecesaria),
    [solicitudes]
  );

  const datosDiaActivo = diaActivo ? pagosPorDia[diaActivo] : null;

  // Etiqueta del rango visible (con mes y año, para no perderse al navegar)
  const rangoLabel = useMemo(() => {
    const inicio = dias[0];
    const fin = dias[dias.length - 1];
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const mes = (d) => cap(d.toLocaleDateString('es-CO', { month: 'long' }));
    if (inicio.getFullYear() !== fin.getFullYear()) {
      return `${inicio.getDate()} ${mes(inicio)} ${inicio.getFullYear()} – ${fin.getDate()} ${mes(fin)} ${fin.getFullYear()}`;
    }
    if (inicio.getMonth() === fin.getMonth()) {
      return `${inicio.getDate()} – ${fin.getDate()} de ${mes(inicio)} ${inicio.getFullYear()}`;
    }
    return `${inicio.getDate()} ${mes(inicio)} – ${fin.getDate()} ${mes(fin)} ${fin.getFullYear()}`;
  }, [dias]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-serif font-semibold tracking-tight">Calendario de pagos</h1>
        <p className="text-xs text-fg-muted mt-0.5">
          Programación semanal de salidas de dinero · Viernes resaltados (día oficial de pagos)
        </p>
      </div>

      {/* Leyenda del flujo */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fg-muted">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Por aprobar <span className="text-fg-subtle">(CAC)</span></span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Aprobado · por pagar <span className="text-fg-subtle">(Financiera/Contabilidad)</span></span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Pagado</span>
        <span className="flex items-center gap-1.5"><Zap className="w-3 h-3 text-red-500" /> Urgente</span>
      </div>

      {/* KPIs del rango */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBox label="Por aprobar (CAC)" valor={statsRango.cantPorAprobar} color="amber" />
        <KpiBox label="Aprobado · por pagar" valor={statsRango.cantPorPagar} extra={money(statsRango.totalPorPagar)} color="indigo" />
        <KpiBox label="Pagado en el rango" valor={money(statsRango.totalPagado)} color="success" />
        <KpiBox label="Sin fecha asignada" valor={sinFecha.length} extra={money(sinFecha.reduce((a, s) => a + Number(s.monto), 0))} color="brand" />
      </div>

      {/* Sin fecha alerta */}
      {sinFecha.length > 0 && (
        <div className="card p-3 border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/5">
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 mb-2">
            <Clock className="w-4 h-4" />
            <strong className="text-[12px]">{sinFecha.length} {sinFecha.length === 1 ? 'solicitud aprobada' : 'solicitudes aprobadas'} sin fecha de pago — defínela</strong>
          </div>
          <ul className="space-y-1 text-[11px]">
            {sinFecha.slice(0, 3).map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => setSolicitudActiva(s)}
                  className="text-left hover:underline text-fg-muted hover:text-fg"
                >
                  · {s.numero} · {s.concepto} · <strong>{money(s.monto)}</strong>
                </button>
              </li>
            ))}
            {sinFecha.length > 3 && (
              <li className="text-fg-subtle">y {sinFecha.length - 3} más en Compras y gastos...</li>
            )}
          </ul>
        </div>
      )}

      {/* Barra de navegación: navegador en pastilla, JUSTO encima del calendario */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          {/* Navegador redondeado */}
          <div className="inline-flex items-center rounded-full border border-border bg-surface p-1 shadow-sm">
            <button
              onClick={() => setOffset((o) => o - 1)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-fg-muted hover:bg-surface-sunken hover:text-fg active:scale-95 transition"
              title="Anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 px-3 sm:px-4 min-w-[150px] sm:min-w-[210px] justify-center select-none">
              <CalendarDays className="w-4 h-4 text-brand hidden sm:block flex-shrink-0" />
              <span className="text-[13px] sm:text-[15px] font-serif font-semibold tracking-tight leading-none whitespace-nowrap">
                {rangoLabel}
              </span>
            </div>
            <button
              onClick={() => setOffset((o) => o + 1)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-fg-muted hover:bg-surface-sunken hover:text-fg active:scale-95 transition"
              title="Siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={() => setOffset(0)}
            disabled={offset === 0}
            className="h-9 px-3.5 rounded-full text-[12px] font-semibold border border-border text-fg-muted hover:text-brand hover:border-brand/50 disabled:opacity-30 disabled:hover:text-fg-muted disabled:hover:border-border transition"
            title="Volver a hoy"
          >
            Hoy
          </button>
        </div>
        {(puedeProgramar || esFinanciero) && (
          <button onClick={() => programar('')} className="btn-primary rounded-full">
            <Plus className="w-4 h-4" /> Programar pago
          </button>
        )}
      </div>

      {/* Calendario semanal (2 semanas, grid 7 cols x 2 rows) */}
      {cargando ? (
        <div className="card p-12 text-center">
          <Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" />
          <div className="text-[12px] text-fg-muted">Cargando calendario...</div>
        </div>
      ) : (
        <div className="card p-2">
          {/* Cabecera con nombres de días */}
          <div className="grid grid-cols-7 gap-1 mb-1 px-1">
            {NOMBRES_DIA.map((n, i) => (
              <div key={n} className={`text-[10px] font-bold uppercase tracking-wider text-center py-1 ${
                i === 4 ? 'text-brand' : 'text-fg-muted'
              }`}>
                {n}
              </div>
            ))}
          </div>
          {/* Grid de días */}
          <div className="grid grid-cols-7 gap-1">
            {dias.map((d) => {
              const k = toISODate(d);
              const data = pagosPorDia[k] || { poraprobar: [], porpagar: [], pagado: [], urgentes: [] };
              const total = ['poraprobar', 'porpagar', 'pagado']
                .reduce((a, st) => a + data[st].reduce((b, s) => b + Number(s.monto), 0), 0);
              const tieneAlgo = data.poraprobar.length + data.porpagar.length + data.pagado.length > 0;
              const pasado = d < new Date(new Date().setHours(0, 0, 0, 0));
              return (
                <button
                  key={k}
                  onClick={() => setDiaActivo(k)}
                  title={tieneAlgo ? `${money(total)} en pagos` : undefined}
                  className={`group p-1.5 sm:p-2 rounded-lg border min-h-[56px] sm:min-h-[88px] text-left transition relative ${
                    esHoy(d) ? 'border-brand bg-brand/5'
                    : esViernes(d) ? 'border-purple-200 dark:border-purple-500/30 bg-purple-50/40 dark:bg-purple-500/5'
                    : 'border-border hover:border-border-strong bg-surface'
                  }`}
                >
                  <div className="flex items-center justify-between gap-0.5">
                    <span className={`text-[13px] sm:text-[14px] font-bold leading-none ${esHoy(d) ? 'text-brand' : ''}`}>
                      {d.getDate()}
                    </span>
                    {esHoy(d) && <span className="text-[7px] sm:text-[8px] uppercase font-bold text-brand">Hoy</span>}
                    {esViernes(d) && !esHoy(d) && <span className="hidden sm:inline text-[8px] uppercase font-bold text-purple-600 dark:text-purple-400">Pagos</span>}
                    {data.urgentes.length > 0 && <Zap className="w-3 h-3 text-red-500 ml-auto" />}
                  </div>

                  {tieneAlgo ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {data.poraprobar.length > 0 && <ChipDia n={data.poraprobar.length} clase="bg-amber-500" titulo="por aprobar" />}
                      {data.porpagar.length > 0 && <ChipDia n={data.porpagar.length} clase="bg-blue-500" titulo="por pagar" />}
                      {data.pagado.length > 0 && <ChipDia n={data.pagado.length} clase="bg-emerald-500" titulo="pagado" />}
                    </div>
                  ) : (
                    (puedeProgramar || esFinanciero) && !pasado && (
                      <div
                        role="button"
                        tabIndex={-1}
                        onClick={(e) => { e.stopPropagation(); programar(k); }}
                        className="mt-1.5 hidden group-hover:flex items-center gap-1 text-[10px] text-brand"
                      >
                        <Plus className="w-3 h-3" /> Programar
                      </div>
                    )
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal del día (mismo para todos; las acciones dependen del rol) */}
      {diaActivo && (
        <ModalDiaFinanciero
          fecha={diaActivo}
          datos={datosDiaActivo || { poraprobar: [], porpagar: [], pagado: [], urgentes: [] }}
          currentUser={currentUser}
          puedePagarPropios={esFinanciero}
          esAprobador={['coord_admin_control', 'gerencia_general'].includes(currentUser?.rol)}
          puedeProgramar={puedeProgramar || esFinanciero}
          onClose={() => setDiaActivo(null)}
          onAbrirSolicitud={(s) => { setDiaActivo(null); setSolicitudActiva(s); }}
          onPagado={reload}
          onProgramar={() => { const f = diaActivo; setDiaActivo(null); programar(f); }}
        />
      )}

      {/* Programar pago propio de Financiero (no pasa por CAC) */}
      <ModalPagoProgramado
        open={showProg}
        fechaInicial={progFecha}
        currentUser={currentUser}
        onClose={() => setShowProg(false)}
        onCreado={async () => { setShowProg(false); await reload(); }}
      />

      {/* Programar nuevo pago (solicitud) */}
      <ModalNuevaSolicitud
        open={showNueva}
        fechaInicial={nuevaFecha}
        currentUser={currentUser}
        events={events}
        onClose={() => setShowNueva(false)}
        onCreada={async () => {
          setShowNueva(false);
          await reload();
        }}
      />

      {/* Modal detalle */}
      {solicitudActiva && (
        <ModalDetalleGasto
          open={!!solicitudActiva}
          onClose={() => setSolicitudActiva(null)}
          solicitud={solicitudActiva}
          currentUser={currentUser}
          onReload={async () => {
            await reload();
            const fresh = (await fetchAllSolicitudes()).find((x) => x.id === solicitudActiva.id);
            setSolicitudActiva(fresh || null);
          }}
          onAnular={async () => true}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Modal de día (lista de pagos)
// ---------------------------------------------------------------------
import { Modal } from '../shared/Modal.jsx';

function ModalDiaPagos({ fecha, datos, puedeProgramar, onClose, onAbrirSolicitud, onProgramar }) {
  const cantidad = datos.poraprobar.length + datos.porpagar.length + datos.pagado.length;
  const total = ['poraprobar', 'porpagar', 'pagado']
    .reduce((a, st) => a + datos[st].reduce((b, s) => b + Number(s.monto), 0), 0);

  return (
    <Modal
      open={true}
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-brand" />
          {fmtFechaLarga(fecha)}
        </span>
      }
      subtitle={`${cantidad} pago${cantidad === 1 ? '' : 's'} · Total ${money(total)}`}
    >
      <div className="space-y-3 p-1">
        {cantidad === 0 ? (
          <div className="text-center text-fg-muted py-6">
            <CalendarDays className="w-8 h-8 mx-auto text-fg-subtle mb-2" />
            <div className="text-[12px]">
              No hay pagos para este día{puedeProgramar ? ' todavía' : ''}.
            </div>
          </div>
        ) : (
          <>
            <GrupoPagos
              titulo="Por aprobar" icon={<Clock className="w-3.5 h-3.5" />}
              clase="text-amber-700 dark:text-amber-400"
              lista={datos.poraprobar} onAbrir={onAbrirSolicitud}
              nota="Esperan aprobación de CAC"
            />
            <GrupoPagos
              titulo="Aprobado · por pagar" icon={<ShieldCheck className="w-3.5 h-3.5" />}
              clase="text-blue-700 dark:text-blue-400"
              lista={datos.porpagar} onAbrir={onAbrirSolicitud}
              nota="Financiera puede ejecutar el pago"
            />
            <GrupoPagos
              titulo="Pagado" icon={<CheckCircle2 className="w-3.5 h-3.5" />}
              clase="text-emerald-700 dark:text-emerald-400"
              lista={datos.pagado} onAbrir={onAbrirSolicitud}
            />
          </>
        )}

        {puedeProgramar && (
          <button onClick={onProgramar} className="btn-primary w-full justify-center text-[12px]">
            <Plus className="w-4 h-4" /> Programar pago en este día
          </button>
        )}
        <button onClick={onClose} className="btn-ghost w-full">Cerrar</button>
      </div>
    </Modal>
  );
}

function GrupoPagos({ titulo, icon, clase, lista, onAbrir, nota }) {
  if (!lista.length) return null;
  return (
    <div>
      <div className={`text-[10px] uppercase tracking-wider font-bold mb-2 flex items-center gap-1 ${clase}`}>
        {icon} {titulo} ({lista.length})
      </div>
      {nota && <div className="text-[10px] text-fg-subtle mb-2 -mt-1">{nota}</div>}
      <div className="space-y-2">
        {lista.map((s) => (
          <FilaPago key={s.id} s={s} onClick={() => onAbrir(s)} />
        ))}
      </div>
    </div>
  );
}

function FilaPago({ s, onClick }) {
  const meta = ESTADO_META[s.estado] || ESTADO_META.pendiente_aprobacion;
  return (
    <button
      onClick={onClick}
      className="w-full text-left p-2.5 rounded-lg border border-border hover:border-brand/40 transition flex items-center gap-3"
    >
      <div className={`w-2 h-2 rounded-full ${meta.dot}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className="font-mono text-[10px] px-1 py-0.5 bg-surface-sunken border border-border rounded">
            {s.numero}
          </span>
          {s.urgente && <Zap className="w-3 h-3 text-red-500" />}
        </div>
        <div className="text-[12px] font-semibold truncate">{s.concepto}</div>
        <div className="text-[10px] text-fg-muted">
          {s.proveedorNombre || '—'}
          {s.bancoOrigen && ` · ${s.bancoOrigen}`}
        </div>
      </div>
      <div className="text-right">
        <div className="text-[13px] font-bold tabular-nums">{money(s.monto)}</div>
      </div>
      <ChevronRight className="w-3.5 h-3.5 text-fg-subtle" />
    </button>
  );
}

// Chip compacto con el conteo de pagos de una etapa (sin texto, solo color + número)
function ChipDia({ n, clase, titulo }) {
  return (
    <span
      title={`${n} ${titulo}`}
      className={`inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold tabular-nums ${clase}`}
    >
      {n}
    </span>
  );
}

// ---------------------------------------------------------------------
// Modal del día para FINANCIERO: tarjeta completa con los pagos a hacer.
//  · Aprobados/propios → datos completos + pagar (comprobante).
//  · Sin aprobar por CAC → bloqueado, sin datos.
// ---------------------------------------------------------------------
function ModalDiaFinanciero({ fecha, datos, currentUser, puedePagarPropios = false, esAprobador = false, puedeProgramar = false, onClose, onAbrirSolicitud, onPagado, onProgramar }) {
  const [pagandoId, setPagandoId] = useState(null);
  const [archivo, setArchivo] = useState(null);
  const [busy, setBusy] = useState(false);

  const porPagar = datos.porpagar || [];
  const pagado = datos.pagado || [];
  const bloqueados = datos.poraprobar || [];
  const totalPorPagar = porPagar.reduce((a, s) => a + Number(s.monto), 0);

  const confirmar = async (item) => {
    setBusy(true);
    const r = await marcarPagoRealizado(item.id, archivo, currentUser);
    setBusy(false);
    if (!r.ok) { toast.error('No se pudo registrar el pago', { description: r.error }); return; }
    toast.success('Pago registrado');
    setPagandoId(null); setArchivo(null);
    await onPagado();
  };

  return (
    <Modal open onClose={onClose} size="lg"
      title={<span className="flex items-center gap-2"><CalendarDays className="w-5 h-5 text-brand" /> {fmtFechaLarga(fecha)}</span>}
      subtitle={`${porPagar.length} por pagar · Total ${money(totalPorPagar)}`}>
      <div className="space-y-4 p-1">
        {/* POR PAGAR */}
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold text-blue-700 dark:text-blue-400 mb-2 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Por pagar ({porPagar.length})</div>
          {porPagar.length === 0 ? (
            <div className="text-[12px] text-fg-muted">Nada por pagar este día.</div>
          ) : (
            <div className="space-y-2">
              {porPagar.map((item) => (
                <div key={item.id} className="rounded-lg border border-border p-2.5">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold truncate flex items-center gap-1.5">
                        {item._propio && <Repeat className={`w-3 h-3 ${item.recurrente ? 'text-brand' : 'text-fg-subtle'}`} />}
                        {item.concepto}
                      </div>
                      <div className="text-[10px] text-fg-muted">
                        {item.proveedorNombre}{item.bancoOrigen ? ` · ${item.bancoOrigen}` : ''}{item._propio ? ' · Pago propio' : ` · ${item.numero}`}
                      </div>
                    </div>
                    <div className="text-[14px] font-bold tabular-nums">{money(item.monto)}</div>
                  </div>

                  {item._propio ? (
                    !puedePagarPropios ? (
                      <div className="text-[10px] text-fg-subtle mt-2 flex items-center gap-1"><Lock className="w-3 h-3" /> Lo paga Financiera</div>
                    ) : pagandoId === item.id ? (
                      <div className="mt-2 space-y-2">
                        <label className="block">
                          <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => setArchivo(e.target.files?.[0] || null)} />
                          <span className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-lg border cursor-pointer ${archivo ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10' : 'border-dashed border-border hover:border-brand/50'}`}>
                            {archivo ? <FileText className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
                            {archivo ? archivo.name : 'Adjuntar comprobante (opcional)'}
                          </span>
                        </label>
                        <div className="flex gap-2">
                          <button onClick={() => { setPagandoId(null); setArchivo(null); }} className="btn-ghost flex-1 text-[11px]" disabled={busy}>Cancelar</button>
                          <button onClick={() => confirmar(item)} className="btn-primary flex-1 justify-center text-[11px]" disabled={busy}>
                            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />} Confirmar pago
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button onClick={() => { setPagandoId(item.id); setArchivo(null); }} className="btn-primary w-full justify-center text-[11px] mt-2">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Marcar pagado
                      </button>
                    )
                  ) : (
                    <button onClick={() => onAbrirSolicitud(item)} className="btn-ghost w-full justify-center text-[11px] mt-2 border border-border">
                      Registrar pago <ChevR className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* PAGADO */}
        {pagado.length > 0 && (
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-700 dark:text-emerald-400 mb-2 flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> Pagado ({pagado.length})</div>
            <div className="space-y-1.5">
              {pagado.map((item) => (
                <div key={item.id} className="flex items-center gap-2 text-[12px] rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5 p-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  <span className="flex-1 min-w-0 truncate">{item.concepto}</span>
                  {item.comprobanteUrl && <a href={item.comprobanteUrl} target="_blank" rel="noopener noreferrer" className="text-brand text-[10px] hover:underline flex-shrink-0">Comprobante</a>}
                  <span className="font-bold tabular-nums">{money(item.monto)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* POR APROBAR: el CAC/Gerencia lo abre y aprueba; el resto lo ve bloqueado */}
        {bloqueados.length > 0 && (
          esAprobador ? (
            <div>
              <div className="text-[10px] uppercase tracking-wider font-bold text-amber-700 dark:text-amber-400 mb-2 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Por aprobar · tu visto bueno ({bloqueados.length})</div>
              <div className="space-y-2">
                {bloqueados.map((s) => (
                  <button key={s.id} onClick={() => onAbrirSolicitud(s)} className="w-full text-left rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/5 p-2.5 flex items-center gap-2 hover:border-amber-400 transition">
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold truncate flex items-center gap-1.5">{s.urgente && <Zap className="w-3 h-3 text-red-500" />}{s.concepto}</div>
                      <div className="text-[10px] text-fg-muted">{s.proveedorNombre || s.solicitanteNombre || '—'} · {s.numero}</div>
                    </div>
                    <div className="text-[13px] font-bold tabular-nums">{money(s.monto)}</div>
                    <ChevR className="w-3.5 h-3.5 text-fg-subtle flex-shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-surface-sunken/40 p-3 flex items-center gap-2 text-[11px] text-fg-muted">
              <Lock className="w-4 h-4 flex-shrink-0" />
              <span>{bloqueados.length} pago{bloqueados.length !== 1 ? 's' : ''} esperando aprobación del CAC. Verás monto y cuenta cuando lo aprueben.</span>
            </div>
          )
        )}

        {puedeProgramar && (
          <button onClick={onProgramar} className="btn-primary w-full justify-center text-[12px]">
            <Plus className="w-4 h-4" /> Programar un pago en este día
          </button>
        )}
        <button onClick={onClose} className="btn-ghost w-full">Cerrar</button>
      </div>
    </Modal>
  );
}

function KpiBox({ label, valor, extra, color }) {
  const colorMap = {
    brand: 'text-brand', amber: 'text-amber-600 dark:text-amber-400',
    success: 'text-emerald-600 dark:text-emerald-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300'
  };
  return (
    <div className="card p-4">
      <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1.5 truncate">{label}</div>
      <div className={`text-xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
      {extra && <div className="text-[11px] text-fg-muted mt-0.5">{extra}</div>}
    </div>
  );
}
