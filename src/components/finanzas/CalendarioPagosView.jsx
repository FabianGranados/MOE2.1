import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock,
  Loader2, Plus, ShieldCheck, Zap
} from 'lucide-react';
import { money, fmtFechaLarga } from '../../utils/format.js';
import { fetchAllSolicitudes, fetchAprobacionesBySolicitud } from '../../data/gastos.js';
import { ModalDetalleGasto } from './ModalDetalleGasto.jsx';
import { ModalNuevaSolicitud } from './ModalNuevaSolicitud.jsx';
import { ESTADO_META } from './GastosView.jsx';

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

  const puedeProgramar = ROLES_PROGRAMA.includes(currentUser?.rol);
  const abrirNueva = (fecha) => { if (!puedeProgramar) return; setNuevaFecha(fecha || ''); setShowNueva(true); };

  const dias = useMemo(() => rangoSemanas(offset, 2), [offset]);

  const reload = async () => {
    setCargando(true);
    const sols = await fetchAllSolicitudes();
    setSolicitudes(sols);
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
    return map;
  }, [solicitudes]);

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

      {/* Barra de navegación: semana/mes grande, JUSTO encima del calendario */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setOffset((o) => o - 1)}
            className="p-1.5 rounded-lg border border-border hover:border-brand/50 hover:bg-surface-sunken/50 transition"
            title="Semana anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center min-w-[150px] sm:min-w-[230px]">
            <div className="text-base sm:text-lg font-serif font-semibold tracking-tight leading-tight">
              {rangoLabel}
            </div>
          </div>
          <button
            onClick={() => setOffset((o) => o + 1)}
            className="p-1.5 rounded-lg border border-border hover:border-brand/50 hover:bg-surface-sunken/50 transition"
            title="Semana siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setOffset(0)}
            disabled={offset === 0}
            className="px-2.5 py-1 rounded-lg border border-border text-[12px] font-medium hover:border-brand/50 disabled:opacity-40 disabled:cursor-default transition"
            title="Volver a la semana actual"
          >
            Hoy
          </button>
        </div>
        {puedeProgramar && (
          <button onClick={() => abrirNueva('')} className="btn-primary">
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
                    puedeProgramar && !pasado && (
                      <div
                        role="button"
                        tabIndex={-1}
                        onClick={(e) => { e.stopPropagation(); abrirNueva(k); }}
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

      {/* Modal del día */}
      {diaActivo && (
        <ModalDiaPagos
          fecha={diaActivo}
          datos={datosDiaActivo || { poraprobar: [], porpagar: [], pagado: [], urgentes: [] }}
          puedeProgramar={puedeProgramar}
          onClose={() => setDiaActivo(null)}
          onAbrirSolicitud={(s) => {
            setDiaActivo(null);
            setSolicitudActiva(s);
          }}
          onProgramar={() => {
            const f = diaActivo;
            setDiaActivo(null);
            abrirNueva(f);
          }}
        />
      )}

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
