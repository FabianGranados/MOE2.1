import { useMemo } from 'react';
import {
  AlertCircle, AlertTriangle, ArrowRight, Banknote, Calendar, Clock,
  DollarSign, FileText, ShieldCheck, TrendingDown, TrendingUp, Users
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, CartesianGrid
} from 'recharts';
import { money, fmtFechaCorta, diasHasta, diffDias } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';

const COLOR_BRAND = '#E200CD';
const COLOR_PURPURA = '#7B2CD6';
const COLOR_INDIGO = '#4D23B8';
const COLOR_MEDIANOCHE = '#121A4A';
const COLOR_SUCCESS = '#10b981';
const COLOR_WARNING = '#f59e0b';
const COLOR_DANGER = '#ef4444';

function pagoEstado(p) {
  return p.estado || (p.validado ? 'validado' : 'pendiente');
}

function pagadoValidado(ev) {
  return (ev.pagos || [])
    .filter((p) => pagoEstado(p) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

function mesIsoCorto(d) {
  return d.toLocaleDateString('es-CO', { month: 'short' });
}

export function FinanzasView({ events, currentUser, onOpenEvento, onNavigate }) {
  const hoy = new Date();
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);

  // ----- KPIs principales -----
  const stats = useMemo(() => {
    const vendidas = (events || []).filter((e) => e.estado === 'VENDIDO');
    const ventasMes = vendidas
      .filter((e) => {
        if (!e.fechaEvento) return false;
        const f = new Date(e.fechaEvento + 'T00:00:00');
        return f >= inicioMes && f <= new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
      })
      .reduce((a, e) => a + calcTotal(e), 0);

    const cartera = vendidas.reduce((a, e) => a + Math.max(0, calcTotal(e) - pagadoValidado(e)), 0);

    let validadoMes = 0;
    let pendientes = 0;
    let pendientesMonto = 0;
    let pagosPorEstado = { validado: 0, pendiente: 0, rechazado: 0 };
    let pagosCantidad = { validado: 0, pendiente: 0, rechazado: 0 };

    (events || []).forEach((e) => {
      (e.pagos || []).forEach((p) => {
        const est = pagoEstado(p);
        pagosPorEstado[est] = (pagosPorEstado[est] || 0) + (Number(p.monto) || 0);
        pagosCantidad[est] = (pagosCantidad[est] || 0) + 1;
        if (est === 'pendiente') {
          pendientes++;
          pendientesMonto += Number(p.monto) || 0;
        }
        if (est === 'validado' && p.fecha) {
          const f = new Date(p.fecha + 'T00:00:00');
          if (f >= inicioMes) validadoMes += Number(p.monto) || 0;
        }
      });
    });

    return { ventasMes, cartera, validadoMes, pendientes, pendientesMonto, pagosPorEstado, pagosCantidad };
  }, [events, hoy.getMonth(), hoy.getFullYear()]);

  // ----- Gráfica: ventas últimos 6 meses -----
  const dataIngresos = useMemo(() => {
    const meses = [];
    for (let i = 5; i >= 0; i--) {
      const m = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const finMes = new Date(hoy.getFullYear(), hoy.getMonth() - i + 1, 0);
      const ventas = (events || [])
        .filter((e) => e.estado === 'VENDIDO' && e.fechaEvento)
        .filter((e) => {
          const f = new Date(e.fechaEvento + 'T00:00:00');
          return f >= m && f <= finMes;
        })
        .reduce((a, e) => a + calcTotal(e), 0);
      let cobrado = 0;
      (events || []).forEach((e) => {
        (e.pagos || []).forEach((p) => {
          if (pagoEstado(p) !== 'validado' || !p.fecha) return;
          const fp = new Date(p.fecha + 'T00:00:00');
          if (fp >= m && fp <= finMes) cobrado += Number(p.monto) || 0;
        });
      });
      meses.push({ mes: mesIsoCorto(m), ventas, cobrado });
    }
    return meses;
  }, [events]);

  // ----- Gráfica: distribución de pagos -----
  const dataPagosPie = useMemo(() => {
    const out = [];
    if (stats.pagosPorEstado.validado > 0) out.push({ name: 'Validados', value: stats.pagosPorEstado.validado, color: COLOR_SUCCESS });
    if (stats.pagosPorEstado.pendiente > 0) out.push({ name: 'En revisión', value: stats.pagosPorEstado.pendiente, color: COLOR_WARNING });
    if (stats.pagosPorEstado.rechazado > 0) out.push({ name: 'Rechazados', value: stats.pagosPorEstado.rechazado, color: COLOR_DANGER });
    return out;
  }, [stats]);

  // Cotizaciones vendidas que faltan facturar (excluye históricos)
  const pendientesFacturar = useMemo(() => {
    return (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fuente !== 'import_historico')
      .filter((e) => !e.numeroFactura || e.facturaAnulada)
      .map((e) => {
        const total = calcTotal(e);
        const dias = e.fechaEvento ? -diasHasta(e.fechaEvento) : null;
        return { ev: e, total, dias };
      })
      .sort((a, b) => (b.dias ?? -999) - (a.dias ?? -999))
      .slice(0, 5);
  }, [events]);

  // ----- Alertas (excluyen históricos) -----
  const alertaMora = useMemo(() => {
    return (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fechaEvento && e.fuente !== 'import_historico')
      .map((e) => {
        const saldo = Math.max(0, calcTotal(e) - pagadoValidado(e));
        const diasDesdeEvento = -diasHasta(e.fechaEvento); // si es negativo (pasó), aquí da positivo
        return { ev: e, saldo, diasMora: diasDesdeEvento };
      })
      .filter((x) => x.saldo > 0 && x.diasMora > 0)
      .sort((a, b) => b.diasMora - a.diasMora)
      .slice(0, 5);
  }, [events]);

  const pagosPendientesViejos = useMemo(() => {
    const out = [];
    (events || []).forEach((e) => {
      (e.pagos || []).forEach((p) => {
        if (pagoEstado(p) !== 'pendiente' || !p.fecha) return;
        const diasEspera = diffDias(new Date().toISOString().slice(0, 10), p.fecha);
        if (diasEspera >= 2) {
          out.push({ ev: e, pago: p, dias: diasEspera });
        }
      });
    });
    return out.sort((a, b) => b.dias - a.dias).slice(0, 5);
  }, [events]);

  const eventosProximosConSaldo = useMemo(() => {
    return (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fechaEvento && e.fuente !== 'import_historico')
      .map((e) => {
        const saldo = Math.max(0, calcTotal(e) - pagadoValidado(e));
        const dias = diasHasta(e.fechaEvento);
        return { ev: e, saldo, dias };
      })
      .filter((x) => x.saldo > 0 && x.dias !== null && x.dias >= 0 && x.dias <= 14)
      .sort((a, b) => a.dias - b.dias)
      .slice(0, 5);
  }, [events]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-serif font-semibold tracking-tight">Finanzas</h1>
        <p className="text-xs text-fg-muted mt-0.5">
          Panel de control financiero · {hoy.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })}
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Ventas del mes"
          valor={money(stats.ventasMes)}
          Icon={TrendingUp}
          color="brand"
        />
        <KpiCard
          label="Cartera total"
          valor={money(stats.cartera)}
          Icon={Banknote}
          color="indigo"
          accion="Ver cartera"
          onClick={() => onNavigate?.('cartera')}
        />
        <KpiCard
          label="Cobrado este mes"
          valor={money(stats.validadoMes)}
          Icon={ShieldCheck}
          color="success"
        />
        <KpiCard
          label="Pagos en revisión"
          valor={`${stats.pendientes}`}
          extra={money(stats.pendientesMonto)}
          Icon={Clock}
          color="warning"
          accion="Validar pagos"
          onClick={() => onNavigate?.('pagos')}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-3">
        {/* Gráfica de ingresos */}
        <div className="card p-4 lg:col-span-2">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="text-sm font-semibold">Ventas vs cobrado (últimos 6 meses)</h2>
            <span className="text-[10px] text-fg-muted">Ventas por fecha del evento · Cobros por fecha del pago</span>
          </div>
          {dataIngresos.every((d) => d.ventas === 0 && d.cobrado === 0) ? (
            <SinDatos />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={dataIngresos} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
                <XAxis dataKey="mes" tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 11 }} stroke="rgb(var(--border))" />
                <YAxis
                  tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 10 }}
                  stroke="rgb(var(--border))"
                  tickFormatter={(v) => v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${(v / 1000).toFixed(0)}K` : v}
                />
                <Tooltip
                  formatter={(value) => money(value)}
                  contentStyle={{
                    background: 'rgb(var(--surface))',
                    border: '1px solid rgb(var(--border))',
                    borderRadius: 8,
                    fontSize: 12
                  }}
                />
                <Bar dataKey="ventas" name="Ventas" fill={COLOR_BRAND} radius={[6, 6, 0, 0]} />
                <Bar dataKey="cobrado" name="Cobrado" fill={COLOR_INDIGO} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Pie de pagos */}
        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-3">Pagos por estado</h2>
          {dataPagosPie.length === 0 ? (
            <SinDatos />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={dataPagosPie} dataKey="value" innerRadius={45} outerRadius={75} paddingAngle={2}>
                    {dataPagosPie.map((d, i) => <Cell key={i} fill={d.color} stroke="none" />)}
                  </Pie>
                  <Tooltip
                    formatter={(value) => money(value)}
                    contentStyle={{
                      background: 'rgb(var(--surface))',
                      border: '1px solid rgb(var(--border))',
                      borderRadius: 8,
                      fontSize: 12
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {dataPagosPie.map((d) => (
                  <div key={d.name} className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: d.color }} />
                      {d.name}
                    </div>
                    <span className="font-mono">{money(d.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Alertas */}
      <div className="grid lg:grid-cols-2 xl:grid-cols-4 gap-3">
        <PanelAlerta
          titulo="Clientes en mora"
          subtitulo="Eventos pasados con saldo pendiente"
          Icon={AlertCircle}
          color="danger"
          items={alertaMora}
          renderItem={(x) => (
            <button
              onClick={() => onOpenEvento?.(x.ev.id)}
              className="w-full text-left p-2.5 rounded-lg border border-border hover:border-red-400 dark:hover:border-red-500/40 hover:bg-red-50/50 dark:hover:bg-red-500/5 transition group"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
                  {x.ev.numeroEvento}-{x.ev.version}
                </span>
                <span className="text-[10px] font-bold text-red-600 dark:text-red-400 uppercase">
                  {x.diasMora} {x.diasMora === 1 ? 'día' : 'días'}
                </span>
              </div>
              <div className="text-[12px] font-semibold truncate">{x.ev.razonSocial || 'Sin nombre'}</div>
              <div className="flex justify-between text-[11px] mt-1">
                <span className="text-fg-muted">Saldo</span>
                <span className="font-mono font-semibold">{money(x.saldo)}</span>
              </div>
            </button>
          )}
          vacioMensaje="Sin clientes en mora 🎉"
        />

        <PanelAlerta
          titulo="Pagos a validar"
          subtitulo="Pendientes hace 2+ días"
          Icon={AlertTriangle}
          color="warning"
          items={pagosPendientesViejos}
          renderItem={(x) => (
            <button
              onClick={() => onOpenEvento?.(x.ev.id)}
              className="w-full text-left p-2.5 rounded-lg border border-border hover:border-amber-400 dark:hover:border-amber-500/40 hover:bg-amber-50/50 dark:hover:bg-amber-500/5 transition"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
                  {x.ev.numeroEvento}-{x.ev.version}
                </span>
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">
                  {x.dias}d
                </span>
              </div>
              <div className="text-[12px] font-semibold truncate">{x.ev.razonSocial}</div>
              <div className="flex justify-between text-[11px] mt-1">
                <span className="text-fg-muted">{x.pago.metodo} · {fmtFechaCorta(x.pago.fecha)}</span>
                <span className="font-mono font-semibold">{money(x.pago.monto)}</span>
              </div>
            </button>
          )}
          vacioMensaje="Sin pagos atrasados ✓"
          accion="Ir a Validación"
          onAccion={() => onNavigate?.('pagos')}
        />

        <PanelAlerta
          titulo="Pendientes por facturar"
          subtitulo="Cotizaciones VENDIDO sin factura Sigo"
          Icon={FileText}
          color="warning"
          items={pendientesFacturar}
          renderItem={(x) => (
            <button
              onClick={() => onNavigate?.('facturas')}
              className="w-full text-left p-2.5 rounded-lg border border-border hover:border-amber-400 dark:hover:border-amber-500/40 hover:bg-amber-50/50 dark:hover:bg-amber-500/5 transition"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
                  {x.ev.numeroEvento}-{x.ev.version}
                </span>
                {x.dias !== null && x.dias > 0 && (
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">
                    pasó {x.dias}d
                  </span>
                )}
              </div>
              <div className="text-[12px] font-semibold truncate">{x.ev.razonSocial}</div>
              <div className="flex justify-between text-[11px] mt-1">
                <span className="text-fg-muted">A facturar</span>
                <span className="font-mono font-semibold">{money(x.total)}</span>
              </div>
            </button>
          )}
          vacioMensaje="Todo facturado ✓"
          accion="Ir a Facturas"
          onAccion={() => onNavigate?.('facturas')}
        />

        <PanelAlerta
          titulo="Eventos cercanos sin pagar"
          subtitulo="Próximos 14 días con saldo"
          Icon={Calendar}
          color="brand"
          items={eventosProximosConSaldo}
          renderItem={(x) => (
            <button
              onClick={() => onOpenEvento?.(x.ev.id)}
              className="w-full text-left p-2.5 rounded-lg border border-border hover:border-brand/60 hover:bg-brand/5 transition"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
                  {x.ev.numeroEvento}-{x.ev.version}
                </span>
                <span className="text-[10px] font-bold text-brand uppercase">
                  {x.dias === 0 ? 'Hoy' : x.dias === 1 ? 'Mañana' : `En ${x.dias}d`}
                </span>
              </div>
              <div className="text-[12px] font-semibold truncate">{x.ev.razonSocial}</div>
              <div className="flex justify-between text-[11px] mt-1">
                <span className="text-fg-muted">Saldo</span>
                <span className="font-mono font-semibold">{money(x.saldo)}</span>
              </div>
            </button>
          )}
          vacioMensaje="Sin pagos próximos pendientes ✓"
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Subcomponentes
// ---------------------------------------------------------------------

function KpiCard({ label, valor, extra, Icon, color = 'brand', accion, onClick }) {
  const colorClasses = {
    brand:   'from-[#E200CD]/15 to-[#E200CD]/5 text-[#E200CD]',
    indigo:  'from-[#4D23B8]/15 to-[#4D23B8]/5 text-[#4D23B8]',
    success: 'from-emerald-500/15 to-emerald-500/5 text-emerald-600 dark:text-emerald-400',
    warning: 'from-amber-500/15 to-amber-500/5 text-amber-600 dark:text-amber-400',
    danger:  'from-red-500/15 to-red-500/5 text-red-600 dark:text-red-400'
  };
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      onClick={onClick}
      className={`card p-4 text-left bg-gradient-to-br ${colorClasses[color]} relative ${onClick ? 'hover:border-brand/40 transition' : ''}`}
    >
      <div className="flex items-start justify-between mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">{label}</span>
        <Icon className={`w-4 h-4 ${colorClasses[color].split(' ').filter((c) => c.startsWith('text-')).join(' ')}`} />
      </div>
      <div className="text-2xl font-bold tabular-nums tracking-tight">{valor}</div>
      {extra && <div className="text-[11px] text-fg-muted mt-1">{extra}</div>}
      {accion && (
        <div className="mt-2 text-[10px] font-semibold flex items-center gap-1 opacity-80">
          {accion} <ArrowRight className="w-3 h-3" />
        </div>
      )}
    </Wrapper>
  );
}

function PanelAlerta({ titulo, subtitulo, Icon, color, items, renderItem, vacioMensaje, accion, onAccion }) {
  const ringColor = {
    danger: 'border-red-200 dark:border-red-500/30',
    warning: 'border-amber-200 dark:border-amber-500/30',
    brand: 'border-border'
  }[color];
  const iconColor = {
    danger: 'text-red-600 dark:text-red-400',
    warning: 'text-amber-600 dark:text-amber-400',
    brand: 'text-brand'
  }[color];

  return (
    <div className={`card p-4 ${ringColor}`}>
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className={`text-[13px] font-semibold flex items-center gap-1.5 ${iconColor}`}>
            <Icon className="w-4 h-4" />
            {titulo}
          </h3>
          <p className="text-[10px] text-fg-muted">{subtitulo}</p>
        </div>
        {items.length > 0 && (
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ringColor} ${iconColor}`}>
            {items.length}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <div className="py-6 text-center text-[11px] text-fg-muted">{vacioMensaje}</div>
      ) : (
        <div className="space-y-2">
          {items.map((x, i) => <div key={i}>{renderItem(x)}</div>)}
        </div>
      )}
      {accion && items.length > 0 && (
        <button
          onClick={onAccion}
          className="mt-3 w-full btn-ghost text-[11px] justify-center"
        >
          {accion} <ArrowRight className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

function SinDatos() {
  return (
    <div className="py-12 text-center text-[11px] text-fg-muted">
      Sin datos para mostrar todavía
    </div>
  );
}
