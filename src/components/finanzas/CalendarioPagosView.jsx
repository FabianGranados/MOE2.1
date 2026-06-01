import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Calendar, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock,
  Loader2, ShoppingCart, Zap
} from 'lucide-react';
import { money, fmtFechaCorta, fmtFechaLarga } from '../../utils/format.js';
import { fetchAllSolicitudes, fetchAprobacionesBySolicitud } from '../../data/gastos.js';
import { ModalDetalleGasto } from './ModalDetalleGasto.jsx';
import { ESTADO_META } from './GastosView.jsx';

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

  // Pagos por día (programados o ejecutados ese día)
  const pagosPorDia = useMemo(() => {
    const map = {};
    solicitudes.forEach((s) => {
      // Programadas con fecha futura o pasada
      if (s.fechaPagoProgramada && ['programada', 'lista_para_pagar'].includes(s.estado)) {
        const k = s.fechaPagoProgramada;
        if (!map[k]) map[k] = { programadas: [], ejecutadas: [], urgentes: [] };
        map[k].programadas.push(s);
        if (s.urgente) map[k].urgentes.push(s);
      }
      // Ejecutadas / conciliadas
      if (s.fechaPagoReal && ['pagada', 'conciliada'].includes(s.estado)) {
        const k = s.fechaPagoReal;
        if (!map[k]) map[k] = { programadas: [], ejecutadas: [], urgentes: [] };
        map[k].ejecutadas.push(s);
      }
    });
    return map;
  }, [solicitudes]);

  // Stats de las 2 semanas a la vista
  const statsRango = useMemo(() => {
    let totalProgramado = 0;
    let totalPagado = 0;
    let cantidadProg = 0;
    dias.forEach((d) => {
      const k = toISODate(d);
      const data = pagosPorDia[k];
      if (data) {
        totalProgramado += data.programadas.reduce((a, s) => a + Number(s.monto), 0);
        totalPagado += data.ejecutadas.reduce((a, s) => a + Number(s.monto), 0);
        cantidadProg += data.programadas.length;
      }
    });
    return { totalProgramado, totalPagado, cantidadProg };
  }, [dias, pagosPorDia]);

  // Pagos sin fecha programada (necesitan asignación)
  const sinFecha = useMemo(
    () => solicitudes.filter((s) => s.estado === 'aprobada' && !s.fechaPagoProgramada),
    [solicitudes]
  );

  const datosDiaActivo = diaActivo ? pagosPorDia[diaActivo] : null;

  const rangoLabel = useMemo(() => {
    const inicio = dias[0];
    const fin = dias[dias.length - 1];
    const fmtMes = (d) => d.toLocaleDateString('es-CO', { month: 'long' });
    if (inicio.getMonth() === fin.getMonth()) {
      return `${inicio.getDate()} – ${fin.getDate()} de ${fmtMes(inicio)} ${inicio.getFullYear()}`;
    }
    return `${inicio.getDate()} ${fmtMes(inicio)} – ${fin.getDate()} ${fmtMes(fin)} ${fin.getFullYear()}`;
  }, [dias]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">Calendario de pagos</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            Programación semanal de salidas de dinero · Viernes resaltados (día oficial de pagos)
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setOffset((o) => o - 1)} className="btn-ghost text-[11px]" title="Semana anterior">
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setOffset(0)} className="btn-ghost text-[11px]" disabled={offset === 0}>
            Hoy
          </button>
          <button onClick={() => setOffset((o) => o + 1)} className="btn-ghost text-[11px]" title="Semana siguiente">
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPIs del rango */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBox label={`Pagos programados (${rangoLabel.split('–')[0].trim()}...)`} valor={statsRango.cantidadProg} color="brand" />
        <KpiBox label="Total a pagar en el rango" valor={money(statsRango.totalProgramado)} color="indigo" />
        <KpiBox label="Pagado en el rango" valor={money(statsRango.totalPagado)} color="success" />
        <KpiBox label="Sin fecha asignada" valor={sinFecha.length} extra={money(sinFecha.reduce((a, s) => a + Number(s.monto), 0))} color="amber" />
      </div>

      {/* Sin fecha alerta */}
      {sinFecha.length > 0 && (
        <div className="card p-3 border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/5">
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 mb-2">
            <Clock className="w-4 h-4" />
            <strong className="text-[12px]">{sinFecha.length} {sinFecha.length === 1 ? 'solicitud aprobada' : 'solicitudes aprobadas'} esperando ser programadas</strong>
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
              const data = pagosPorDia[k] || { programadas: [], ejecutadas: [], urgentes: [] };
              const total = data.programadas.reduce((a, s) => a + Number(s.monto), 0)
                + data.ejecutadas.reduce((a, s) => a + Number(s.monto), 0);
              const tieneAlgo = data.programadas.length + data.ejecutadas.length > 0;
              return (
                <button
                  key={k}
                  onClick={() => setDiaActivo(k)}
                  className={`p-2 rounded-lg border min-h-[88px] text-left transition relative ${
                    esHoy(d) ? 'border-brand bg-brand/5'
                    : esViernes(d) ? 'border-purple-200 dark:border-purple-500/30 bg-purple-50/40 dark:bg-purple-500/5'
                    : 'border-border hover:border-border-strong bg-surface'
                  }`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className={`text-[14px] font-bold ${esHoy(d) ? 'text-brand' : ''}`}>
                      {d.getDate()}
                    </span>
                    {esHoy(d) && <span className="text-[8px] uppercase font-bold text-brand">Hoy</span>}
                    {esViernes(d) && !esHoy(d) && <span className="text-[8px] uppercase font-bold text-purple-600 dark:text-purple-400">Pagos</span>}
                  </div>
                  {data.urgentes.length > 0 && (
                    <div className="absolute top-1 right-1">
                      <Zap className="w-3 h-3 text-red-500" />
                    </div>
                  )}
                  {tieneAlgo && (
                    <div className="mt-2 space-y-0.5">
                      {data.programadas.length > 0 && (
                        <div className="text-[10px] flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5 text-amber-500" />
                          <span className="font-semibold">{data.programadas.length}</span>
                          <span className="text-fg-muted">por pagar</span>
                        </div>
                      )}
                      {data.ejecutadas.length > 0 && (
                        <div className="text-[10px] flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />
                          <span className="font-semibold">{data.ejecutadas.length}</span>
                          <span className="text-fg-muted">pagado</span>
                        </div>
                      )}
                      <div className="text-[10px] font-mono font-semibold tabular-nums text-fg pt-0.5">
                        {money(total)}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal del día */}
      {diaActivo && datosDiaActivo && (
        <ModalDiaPagos
          fecha={diaActivo}
          datos={datosDiaActivo}
          onClose={() => setDiaActivo(null)}
          onAbrirSolicitud={(s) => {
            setDiaActivo(null);
            setSolicitudActiva(s);
          }}
        />
      )}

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

function ModalDiaPagos({ fecha, datos, onClose, onAbrirSolicitud }) {
  const d = new Date(fecha + 'T00:00:00');
  const total = datos.programadas.concat(datos.ejecutadas).reduce((a, s) => a + Number(s.monto), 0);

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
      subtitle={`${datos.programadas.length + datos.ejecutadas.length} pago${datos.programadas.length + datos.ejecutadas.length === 1 ? '' : 's'} · Total ${money(total)}`}
    >
      <div className="space-y-3 p-1">
        {datos.programadas.length > 0 && (
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-amber-700 dark:text-amber-400 mb-2 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Por pagar ({datos.programadas.length})
            </div>
            <div className="space-y-2">
              {datos.programadas.map((s) => (
                <FilaPago key={s.id} s={s} onClick={() => onAbrirSolicitud(s)} />
              ))}
            </div>
          </div>
        )}
        {datos.ejecutadas.length > 0 && (
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-700 dark:text-emerald-400 mb-2 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Pagado ({datos.ejecutadas.length})
            </div>
            <div className="space-y-2">
              {datos.ejecutadas.map((s) => (
                <FilaPago key={s.id} s={s} onClick={() => onAbrirSolicitud(s)} />
              ))}
            </div>
          </div>
        )}

        <button onClick={onClose} className="btn-ghost w-full mt-2">Cerrar</button>
      </div>
    </Modal>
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
