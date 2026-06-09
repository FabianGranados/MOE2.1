import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Award,
  Banknote, Briefcase, Calendar, CheckCircle2, Clock, DollarSign,
  FileText, Loader2, Receipt, ShieldAlert, ShoppingCart, Sparkles,
  Star, TrendingDown, TrendingUp, Truck, Users
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie,
  PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { money, fmtFechaCorta, fmtFechaLarga, diasHasta } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { fetchAllSolicitudes } from '../../data/gastos.js';
import { fetchDanos } from '../../data/bodega.js';
import { fetchAllNotas } from '../../data/cobranza.js';
import { UMBRAL_APROBACION_GERENCIA } from '../../constants.js';

const COLOR_BRAND = '#E200CD';
const COLOR_INDIGO = '#4D23B8';
const COLOR_PURPURA = '#7B2CD6';
const COLOR_SUCCESS = '#10b981';
const COLOR_DANGER = '#ef4444';
const COLOR_WARNING = '#f59e0b';
const PALETA = [COLOR_BRAND, COLOR_INDIGO, COLOR_PURPURA, '#1B34D8', '#FF6FE6', '#B23BE0', '#0891b2', '#059669'];

function pagoEstado(p) { return p.estado || (p.validado ? 'validado' : 'pendiente'); }
function pagadoValidado(ev) {
  return (ev.pagos || []).filter((p) => pagoEstado(p) === 'validado').reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

const RANGOS = [
  { key: 'mes_actual', label: 'Este mes' },
  { key: 'trimestre',  label: 'Trimestre' },
  { key: 'ano',        label: 'Año en curso' }
];

function calcRango(key) {
  const hoy = new Date();
  const ini = new Date(hoy);
  const fin = new Date(hoy);
  if (key === 'mes_actual') { ini.setDate(1); fin.setMonth(fin.getMonth() + 1); fin.setDate(0); }
  else if (key === 'trimestre') { ini.setMonth(ini.getMonth() - 2); ini.setDate(1); fin.setMonth(fin.getMonth() + 1); fin.setDate(0); }
  else if (key === 'ano') { ini.setMonth(0); ini.setDate(1); fin.setMonth(11); fin.setDate(31); }
  return { ini: ini.toISOString().slice(0, 10), fin: fin.toISOString().slice(0, 10) };
}

/**
 * Panel ejecutivo transversal para gerencia general.
 * Vista 360° del negocio: comercial, financiero, operativo, equipo.
 */
export function GerenciaView({ events, remisionesApi, currentUser, onNavigate }) {
  const [rangoKey, setRangoKey] = useState('mes_actual');
  const rango = useMemo(() => calcRango(rangoKey), [rangoKey]);

  const [gastos, setGastos] = useState([]);
  const [danos, setDanos] = useState([]);
  const [cobranzaNotas, setCobranzaNotas] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    Promise.all([fetchAllSolicitudes(), fetchDanos(), fetchAllNotas()]).then(([g, d, n]) => {
      setGastos(g);
      setDanos(d);
      setCobranzaNotas(n);
      setCargando(false);
    });
  }, []);

  const inicioMes = useMemo(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10), []);
  const inicioMesPasado = useMemo(() => new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString().slice(0, 10), []);
  const finMesPasado = useMemo(() => new Date(new Date().getFullYear(), new Date().getMonth(), 0).toISOString().slice(0, 10), []);

  // ----- KPIs principales -----
  const stats = useMemo(() => {
    const vendidasEnRango = (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fechaEvento && e.fechaEvento >= rango.ini && e.fechaEvento <= rango.fin);
    const ventasMonto = vendidasEnRango.reduce((a, e) => a + calcTotal(e), 0);

    const cartera = (events || [])
      .filter((e) => e.estado === 'VENDIDO')
      .reduce((a, e) => a + Math.max(0, calcTotal(e) - pagadoValidado(e)), 0);

    let ingresos = 0;
    (events || []).forEach((ev) => {
      (ev.pagos || []).forEach((p) => {
        if (pagoEstado(p) !== 'validado' || !p.fecha) return;
        if (p.fecha >= rango.ini && p.fecha <= rango.fin) ingresos += Number(p.monto) || 0;
      });
    });

    const egresos = gastos
      .filter((g) => ['pagada', 'conciliada'].includes(g.estado) && g.fechaPagoReal && g.fechaPagoReal >= rango.ini && g.fechaPagoReal <= rango.fin)
      .reduce((a, g) => a + Number(g.monto), 0);

    const utilidad = ingresos - egresos;
    const margen = ingresos > 0 ? (utilidad / ingresos) * 100 : 0;

    // Ventas mes pasado para comparar
    let ventasMesAnterior = 0;
    (events || []).forEach((e) => {
      if (e.estado !== 'VENDIDO' || !e.fechaEvento) return;
      if (e.fechaEvento >= inicioMesPasado && e.fechaEvento <= finMesPasado) {
        ventasMesAnterior += calcTotal(e);
      }
    });

    let ventasMesActual = 0;
    (events || []).forEach((e) => {
      if (e.estado !== 'VENDIDO' || !e.fechaEvento) return;
      if (e.fechaEvento >= inicioMes) ventasMesActual += calcTotal(e);
    });

    const crecimiento = ventasMesAnterior > 0
      ? ((ventasMesActual - ventasMesAnterior) / ventasMesAnterior) * 100
      : 0;

    return {
      ventasMonto, cartera, ingresos, egresos, utilidad, margen,
      cantidadVendidas: vendidasEnRango.length,
      crecimiento, ventasMesActual, ventasMesAnterior
    };
  }, [events, gastos, rango, inicioMes, inicioMesPasado, finMesPasado]);

  // ----- Ventas/cobros mensuales (12 meses) -----
  const datosEvolucion = useMemo(() => {
    const hoy = new Date();
    const meses = [];
    for (let i = 11; i >= 0; i--) {
      const m = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const fin = new Date(hoy.getFullYear(), hoy.getMonth() - i + 1, 0);
      const ini = m.toISOString().slice(0, 10);
      const fn = fin.toISOString().slice(0, 10);
      let ventas = 0, cobros = 0, gastosM = 0;
      (events || []).forEach((ev) => {
        if (ev.estado === 'VENDIDO' && ev.fechaEvento && ev.fechaEvento >= ini && ev.fechaEvento <= fn) {
          ventas += calcTotal(ev);
        }
        (ev.pagos || []).forEach((p) => {
          if (pagoEstado(p) !== 'validado' || !p.fecha) return;
          if (p.fecha >= ini && p.fecha <= fn) cobros += Number(p.monto) || 0;
        });
      });
      gastos.forEach((g) => {
        if (['pagada', 'conciliada'].includes(g.estado) && g.fechaPagoReal >= ini && g.fechaPagoReal <= fn) {
          gastosM += Number(g.monto);
        }
      });
      meses.push({
        mes: m.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }),
        ventas, cobros, gastos: gastosM, utilidad: cobros - gastosM
      });
    }
    return meses;
  }, [events, gastos]);

  // ----- Ranking de comerciales -----
  const rankingComerciales = useMemo(() => {
    const map = {};
    (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fechaEvento && e.fechaEvento >= rango.ini && e.fechaEvento <= rango.fin)
      .forEach((e) => {
        const k = e.comercial || 'Sin comercial';
        if (!map[k]) map[k] = { nombre: k, count: 0, total: 0 };
        map[k].count++;
        map[k].total += calcTotal(e);
      });
    return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 5);
  }, [events, rango]);

  // ----- Top clientes -----
  const topClientes = useMemo(() => {
    const map = {};
    (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fechaEvento && e.fechaEvento >= rango.ini && e.fechaEvento <= rango.fin)
      .forEach((e) => {
        const k = e.razonSocial || 'Sin nombre';
        if (!map[k]) map[k] = { nombre: k, count: 0, total: 0 };
        map[k].count++;
        map[k].total += calcTotal(e);
      });
    return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 5);
  }, [events, rango]);

  // ----- Eventos próximos -----
  const eventosProximos = useMemo(() => {
    return (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fechaEvento && e.fuente !== 'import_historico')
      .map((e) => ({ ev: e, dias: diasHasta(e.fechaEvento) }))
      .filter((x) => x.dias !== null && x.dias >= 0 && x.dias <= 14)
      .sort((a, b) => a.dias - b.dias)
      .slice(0, 6);
  }, [events]);

  // ----- Alertas críticas -----
  const alertasCriticas = useMemo(() => {
    const lista = [];
    // Cartera crítica (>30d)
    const carteraCritica = (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fechaEvento && e.fuente !== 'import_historico')
      .map((e) => ({ ev: e, saldo: Math.max(0, calcTotal(e) - pagadoValidado(e)), dias: -diasHasta(e.fechaEvento) }))
      .filter((x) => x.saldo > 0 && x.dias > 30);
    if (carteraCritica.length > 0) {
      lista.push({
        tipo: 'cartera',
        titulo: 'Cartera crítica (+30d)',
        cantidad: carteraCritica.length,
        monto: carteraCritica.reduce((a, x) => a + x.saldo, 0),
        Icon: AlertCircle,
        color: 'danger',
        accion: 'cartera'
      });
    }

    // Gastos pendientes mi aprobación gerencia
    const gastosPendientesGerencia = gastos.filter((g) =>
      g.estado === 'pendiente_aprobacion' && Number(g.monto) > UMBRAL_APROBACION_GERENCIA
    );
    if (gastosPendientesGerencia.length > 0) {
      lista.push({
        tipo: 'gastos',
        titulo: 'Gastos > $2M esperando tu firma',
        cantidad: gastosPendientesGerencia.length,
        monto: gastosPendientesGerencia.reduce((a, g) => a + Number(g.monto), 0),
        Icon: ShoppingCart,
        color: 'warning',
        accion: 'gastos'
      });
    }

    // Daños sin cobrar
    const danosSinCobrar = danos.filter((d) => !d.cobradoAlCliente);
    if (danosSinCobrar.length > 0) {
      lista.push({
        tipo: 'danos',
        titulo: 'Daños por cobrar al cliente',
        cantidad: danosSinCobrar.length,
        monto: danosSinCobrar.reduce((a, d) => a + (Number(d.montoReposicion) || 0), 0),
        Icon: ShieldAlert,
        color: 'danger',
        accion: 'bodega'
      });
    }

    // Facturas pendientes de emisión (vendidas sin factura)
    const pendFacturar = (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fuente !== 'import_historico' && (!e.numeroFactura || e.facturaAnulada));
    if (pendFacturar.length > 0) {
      lista.push({
        tipo: 'facturas',
        titulo: 'Pendientes de facturar',
        cantidad: pendFacturar.length,
        monto: pendFacturar.reduce((a, e) => a + calcTotal(e), 0),
        Icon: Receipt,
        color: 'warning',
        accion: 'facturas'
      });
    }

    return lista;
  }, [events, gastos, danos]);

  // Distribución estados de operación
  const distribEstados = useMemo(() => {
    const map = { 'En espera': 0, 'Vendido': 0, 'Cerrado': 0 };
    (events || []).forEach((e) => {
      if (e.estado === 'EN ESPERA') map['En espera']++;
      else if (e.estado === 'VENDIDO') map['Vendido']++;
      else if (e.estado === 'PERDIDO') map['Cerrado']++;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [events]);

  if (cargando) {
    return (
      <div className="card p-12 text-center">
        <Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" />
        <div className="text-[12px] text-fg-muted">Cargando panel ejecutivo...</div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-serif font-semibold tracking-tight">Panel Ejecutivo</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            Visión 360° de Decolounge · {new Date().toLocaleDateString('es-CO', { dateStyle: 'long' })}
          </p>
        </div>
        <select
          value={rangoKey}
          onChange={(e) => setRangoKey(e.target.value)}
          className="text-[12px] px-3 py-1.5 rounded-full border border-border bg-surface font-semibold"
        >
          {RANGOS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
        </select>
      </div>

      {/* KPIs principales - 6 cards grandes */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiGrande
          label="Ventas confirmadas"
          valor={money(stats.ventasMonto)}
          extra={`${stats.cantidadVendidas} eventos`}
          color="brand" Icon={TrendingUp}
        />
        <KpiGrande
          label="Ingresos validados"
          valor={money(stats.ingresos)}
          color="success" Icon={ArrowUp}
        />
        <KpiGrande
          label="Egresos pagados"
          valor={money(stats.egresos)}
          color="danger" Icon={ArrowDown}
        />
        <KpiGrande
          label="Utilidad bruta"
          valor={money(stats.utilidad)}
          extra={`Margen ${stats.margen.toFixed(1)}%`}
          color={stats.utilidad >= 0 ? 'success' : 'danger'}
          Icon={stats.utilidad >= 0 ? TrendingUp : TrendingDown}
        />
        <KpiGrande
          label="Cartera por cobrar"
          valor={money(stats.cartera)}
          color="amber" Icon={Banknote}
          onClick={() => onNavigate?.('cartera')}
        />
        <KpiGrande
          label="Crecimiento vs mes pasado"
          valor={`${stats.crecimiento >= 0 ? '+' : ''}${stats.crecimiento.toFixed(1)}%`}
          extra={money(stats.ventasMesActual) + ' este mes'}
          color={stats.crecimiento >= 0 ? 'success' : 'danger'}
          Icon={stats.crecimiento >= 0 ? Sparkles : TrendingDown}
        />
      </div>

      {/* Alertas críticas */}
      {alertasCriticas.length > 0 && (
        <div className="card p-3 border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/5">
          <div className="text-[10px] uppercase tracking-wider font-bold text-amber-700 dark:text-amber-400 mb-2 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            Alertas que necesitan tu atención
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {alertasCriticas.map((a) => {
              const { Icon } = a;
              const colorClass = a.color === 'danger' ? 'text-red-600 dark:text-red-400'
                : a.color === 'warning' ? 'text-amber-600 dark:text-amber-400'
                : 'text-brand';
              return (
                <button
                  key={a.tipo}
                  onClick={() => onNavigate?.(a.accion)}
                  className="text-left p-2 rounded-lg border border-border hover:border-brand/50 hover:bg-brand/5 transition"
                >
                  <div className={`text-[10px] flex items-center gap-1 ${colorClass}`}>
                    <Icon className="w-3 h-3" />
                    <strong className="uppercase tracking-wider">{a.titulo}</strong>
                  </div>
                  <div className="text-[18px] font-bold tabular-nums mt-0.5">{a.cantidad}</div>
                  <div className="text-[10px] text-fg-muted font-mono">{money(a.monto)}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Gráfica grande: 12 meses */}
      <div className="card p-4">
        <h2 className="text-sm font-semibold mb-3">Evolución del negocio (12 meses)</h2>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={datosEvolucion} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
            <XAxis dataKey="mes" tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 10 }} stroke="rgb(var(--border))" />
            <YAxis tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 10 }} stroke="rgb(var(--border))" tickFormatter={(v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : v} />
            <Tooltip formatter={(v) => money(v)} contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="ventas" stroke={COLOR_BRAND} strokeWidth={2} dot={{ r: 3 }} name="Ventas" />
            <Line type="monotone" dataKey="cobros" stroke={COLOR_SUCCESS} strokeWidth={2} dot={{ r: 3 }} name="Cobros" />
            <Line type="monotone" dataKey="gastos" stroke={COLOR_DANGER} strokeWidth={2} dot={{ r: 3 }} name="Gastos" />
            <Line type="monotone" dataKey="utilidad" stroke={COLOR_INDIGO} strokeWidth={3} dot={{ r: 4 }} name="Utilidad" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Ranking + Top clientes + Eventos próximos */}
      <div className="grid lg:grid-cols-3 gap-3">
        {/* Ranking comerciales */}
        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-brand" />
            Top comerciales
          </h2>
          {rankingComerciales.length === 0 ? <SinDatos /> : (
            <ol className="space-y-2">
              {rankingComerciales.map((c, i) => (
                <li key={c.nombre} className="flex items-center gap-2 text-[12px]">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold flex-shrink-0 ${
                    i === 0 ? 'bg-amber-400 text-stone-900'
                    : i === 1 ? 'bg-stone-300 text-stone-900'
                    : i === 2 ? 'bg-amber-700 text-white'
                    : 'bg-surface-sunken text-fg-muted'
                  }`}>{i + 1}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{c.nombre}</div>
                    <div className="text-[10px] text-fg-muted">{c.count} eventos</div>
                  </div>
                  <div className="text-right font-mono font-bold tabular-nums">{money(c.total)}</div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Top clientes */}
        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-1.5">
            <Star className="w-4 h-4 text-brand" />
            Top clientes
          </h2>
          {topClientes.length === 0 ? <SinDatos /> : (
            <ol className="space-y-2">
              {topClientes.map((c, i) => (
                <li key={c.nombre} className="flex items-center gap-2 text-[12px]">
                  <div className="w-6 h-6 rounded-full bg-brand/10 text-brand flex items-center justify-center text-[11px] font-bold flex-shrink-0">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{c.nombre}</div>
                    <div className="text-[10px] text-fg-muted">{c.count} eventos</div>
                  </div>
                  <div className="text-right font-mono font-bold tabular-nums">{money(c.total)}</div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Eventos próximos */}
        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-brand" />
            Próximos 14 días
          </h2>
          {eventosProximos.length === 0 ? <SinDatos /> : (
            <ul className="space-y-2">
              {eventosProximos.map((x) => (
                <li key={x.ev.id} className="text-[11px] p-2 rounded-lg border border-border">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="font-mono text-[10px]">{x.ev.numeroEvento}-{x.ev.version}</span>
                    <span className={`text-[10px] font-bold uppercase ${
                      x.dias <= 2 ? 'text-red-600 dark:text-red-400' : 'text-fg-muted'
                    }`}>
                      {x.dias === 0 ? 'Hoy' : x.dias === 1 ? 'Mañana' : `En ${x.dias}d`}
                    </span>
                  </div>
                  <div className="text-[12px] font-semibold truncate">{x.ev.razonSocial}</div>
                  <div className="text-[10px] text-fg-muted">{x.ev.tipoEvento}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Operativo: pipeline + distribución */}
      <div className="grid lg:grid-cols-2 gap-3">
        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-1.5">
            <Briefcase className="w-4 h-4 text-brand" />
            Pipeline comercial
          </h2>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={distribEstados} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                {distribEstados.map((d, i) => (
                  <Cell key={i} fill={i === 0 ? COLOR_WARNING : i === 1 ? COLOR_SUCCESS : COLOR_DANGER} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
          <ul className="mt-2 space-y-1 text-[11px]">
            {distribEstados.map((d, i) => (
              <li key={d.name} className="flex justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ background: i === 0 ? COLOR_WARNING : i === 1 ? COLOR_SUCCESS : COLOR_DANGER }} />
                  {d.name}
                </span>
                <span className="font-mono font-bold">{d.value}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-brand" />
            Salud del equipo
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <MiniKpi label="Pagos por validar" valor={(events || []).reduce((a, e) => a + (e.pagos || []).filter((p) => pagoEstado(p) === 'pendiente').length, 0)} color="amber" onClick={() => onNavigate?.('pagos')} />
            <MiniKpi label="Solicitudes en flujo" valor={gastos.filter((g) => !['rechazada', 'anulada', 'conciliada', 'pagada'].includes(g.estado)).length} color="brand" onClick={() => onNavigate?.('gastos')} />
            <MiniKpi label="OS pendientes firma" valor="—" color="indigo" />
            <MiniKpi label="Remisiones por armar" valor={(remisionesApi?.remisiones || []).filter((r) => r.finalizada && r.estadoBodega === 'pendiente_armado').length} color="warning" onClick={() => onNavigate?.('bodega')} />
            <MiniKpi label="Notas cobranza esta semana" valor={cobranzaNotas.filter((n) => n.creadoEn >= new Date(Date.now() - 7 * 86400000).toISOString()).length} color="success" />
            <MiniKpi label="Daños sin cobrar" valor={danos.filter((d) => !d.cobradoAlCliente).length} color="danger" onClick={() => onNavigate?.('bodega')} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Subcomponentes
// ---------------------------------------------------------------------
function KpiGrande({ label, valor, extra, color, Icon, onClick }) {
  const colorMap = {
    brand: 'text-brand from-[#E200CD]/15 to-[#E200CD]/5',
    success: 'text-emerald-600 dark:text-emerald-400 from-emerald-500/15 to-emerald-500/5',
    danger: 'text-red-600 dark:text-red-400 from-red-500/15 to-red-500/5',
    amber: 'text-amber-600 dark:text-amber-400 from-amber-500/15 to-amber-500/5',
    indigo: 'text-[#4D23B8] dark:text-purple-300 from-[#4D23B8]/15 to-[#4D23B8]/5'
  };
  const cls = colorMap[color] || colorMap.brand;
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper onClick={onClick} className={`card p-4 text-left bg-gradient-to-br ${cls.split(' ').slice(1).join(' ')} ${onClick ? 'hover:border-brand/40 transition' : ''}`}>
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${cls.split(' ').filter((c) => c.startsWith('text-')).join(' ')}`} />}
      </div>
      <div className={`text-[22px] font-bold tabular-nums ${cls.split(' ').filter((c) => c.startsWith('text-')).join(' ')}`}>{valor}</div>
      {extra && <div className="text-[10px] text-fg-muted mt-0.5">{extra}</div>}
    </Wrapper>
  );
}

function MiniKpi({ label, valor, color, onClick }) {
  const colorMap = {
    brand: 'text-brand',
    success: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400',
    danger: 'text-red-600 dark:text-red-400',
    warning: 'text-amber-600 dark:text-amber-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300'
  };
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper onClick={onClick} className={`p-2 rounded-lg border border-border bg-surface-sunken/40 ${onClick ? 'hover:border-brand/50 transition text-left' : ''}`}>
      <div className="text-[9px] uppercase tracking-wider text-fg-muted">{label}</div>
      <div className={`text-lg font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
    </Wrapper>
  );
}

function SinDatos() {
  return <div className="py-6 text-center text-[11px] text-fg-muted">Sin datos</div>;
}
