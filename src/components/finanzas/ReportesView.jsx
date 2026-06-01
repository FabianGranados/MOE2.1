import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight, ArrowUpRight, Building2, Calendar, DollarSign, Download,
  Loader2, PieChart as PieIcon, ShoppingCart, TrendingDown, TrendingUp
} from 'lucide-react';
import {
  BarChart, Bar, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { money, fmtFechaCorta } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { fetchAllSolicitudes } from '../../data/gastos.js';

const COLOR_BRAND = '#E200CD';
const COLOR_INDIGO = '#4D23B8';
const COLOR_PURPURA = '#7B2CD6';
const COLOR_COBALTO = '#1B34D8';
const COLOR_ROSA = '#FF6FE6';
const COLOR_ORQUIDEA = '#B23BE0';
const COLOR_SUCCESS = '#10b981';
const COLOR_DANGER = '#ef4444';
const COLOR_WARNING = '#f59e0b';
const PALETA = [COLOR_BRAND, COLOR_INDIGO, COLOR_PURPURA, COLOR_COBALTO, COLOR_ROSA, COLOR_ORQUIDEA, '#0891b2', '#059669', '#dc2626', '#ea580c'];

const TABS = [
  { key: 'resumen',    label: 'Resumen' },
  { key: 'categoria',  label: 'Por categoría' },
  { key: 'proveedor',  label: 'Por proveedor' },
  { key: 'evento',     label: 'Por evento' },
  { key: 'mensual',    label: 'Evolución mensual' }
];

const RANGOS = [
  { key: 'mes_actual',    label: 'Este mes' },
  { key: 'mes_anterior',  label: 'Mes anterior' },
  { key: 'trimestre',     label: 'Últimos 3 meses' },
  { key: 'ano_actual',    label: 'Año en curso' },
  { key: 'ultimos_12',    label: 'Últimos 12 meses' }
];

function calcularRango(key) {
  const hoy = new Date();
  const inicio = new Date(hoy);
  const fin = new Date(hoy);
  if (key === 'mes_actual') {
    inicio.setDate(1);
    fin.setMonth(fin.getMonth() + 1); fin.setDate(0);
  } else if (key === 'mes_anterior') {
    inicio.setMonth(inicio.getMonth() - 1); inicio.setDate(1);
    fin.setDate(0);
  } else if (key === 'trimestre') {
    inicio.setMonth(inicio.getMonth() - 2); inicio.setDate(1);
    fin.setMonth(fin.getMonth() + 1); fin.setDate(0);
  } else if (key === 'ano_actual') {
    inicio.setMonth(0); inicio.setDate(1);
    fin.setMonth(11); fin.setDate(31);
  } else if (key === 'ultimos_12') {
    inicio.setMonth(inicio.getMonth() - 11); inicio.setDate(1);
  }
  return { inicio: inicio.toISOString().slice(0, 10), fin: fin.toISOString().slice(0, 10) };
}

function pagoEstado(p) { return p.estado || (p.validado ? 'validado' : 'pendiente'); }

export function ReportesView({ events, currentUser }) {
  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState('resumen');
  const [rangoKey, setRangoKey] = useState('mes_actual');

  useEffect(() => {
    fetchAllSolicitudes().then((s) => {
      setSolicitudes(s);
      setCargando(false);
    });
  }, []);

  const rango = useMemo(() => calcularRango(rangoKey), [rangoKey]);

  // Gastos ejecutados en el rango
  const gastosEjecutados = useMemo(() => {
    return solicitudes
      .filter((s) => ['pagada', 'conciliada'].includes(s.estado))
      .filter((s) => s.fechaPagoReal && s.fechaPagoReal >= rango.inicio && s.fechaPagoReal <= rango.fin);
  }, [solicitudes, rango]);

  // Ingresos en el rango (pagos validados)
  const ingresosValidados = useMemo(() => {
    const arr = [];
    (events || []).forEach((ev) => {
      (ev.pagos || []).forEach((p) => {
        if (pagoEstado(p) !== 'validado' || !p.fecha) return;
        if (p.fecha >= rango.inicio && p.fecha <= rango.fin) {
          arr.push({ ev, pago: p });
        }
      });
    });
    return arr;
  }, [events, rango]);

  // KPIs principales
  const stats = useMemo(() => {
    const ingresos = ingresosValidados.reduce((a, x) => a + Number(x.pago.monto), 0);
    const gastos = gastosEjecutados.reduce((a, s) => a + Number(s.monto), 0);
    const utilidad = ingresos - gastos;
    const margen = ingresos > 0 ? (utilidad / ingresos) * 100 : 0;
    return { ingresos, gastos, utilidad, margen };
  }, [ingresosValidados, gastosEjecutados]);

  const handleExportar = () => {
    const cols = ['Numero', 'Fecha pago', 'Concepto', 'Proveedor', 'NIT proveedor', 'Categoría', 'Centro costos', 'Monto', 'Banco origen', 'Solicitante', 'Estado'];
    const rows = gastosEjecutados.map((s) => [
      s.numero, s.fechaPagoReal, s.concepto, s.proveedorNombre, s.proveedorNit,
      s.categoria, s.centroCostosTipo, s.monto, s.bancoOrigen, s.solicitanteNombre, s.estado
    ]);
    const csv = [cols, ...rows].map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gastos_${rango.inicio}_${rango.fin}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header con filtros */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">Reportes</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            {rango.inicio} → {rango.fin}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={rangoKey}
            onChange={(e) => setRangoKey(e.target.value)}
            className="text-[11px] px-3 py-1.5 rounded-full border border-border bg-surface font-semibold"
          >
            {RANGOS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
          <button onClick={handleExportar} className="btn-ghost text-[11px]">
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </button>
        </div>
      </div>

      {/* KPIs principales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBox
          label="Ingresos"
          valor={money(stats.ingresos)}
          extra={`${ingresosValidados.length} ${ingresosValidados.length === 1 ? 'pago' : 'pagos'} validados`}
          color="success" Icon={ArrowUpRight}
        />
        <KpiBox
          label="Egresos"
          valor={money(stats.gastos)}
          extra={`${gastosEjecutados.length} ${gastosEjecutados.length === 1 ? 'gasto' : 'gastos'} ejecutados`}
          color="danger" Icon={ArrowDownRight}
        />
        <KpiBox
          label="Utilidad bruta"
          valor={money(stats.utilidad)}
          color={stats.utilidad >= 0 ? 'success' : 'danger'}
          Icon={stats.utilidad >= 0 ? TrendingUp : TrendingDown}
        />
        <KpiBox
          label="Margen"
          valor={`${stats.margen.toFixed(1)}%`}
          color={stats.margen >= 0 ? 'brand' : 'danger'}
          Icon={DollarSign}
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 text-[12px] font-semibold transition border-b-2 -mb-px ${
                active ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {cargando ? (
        <div className="card p-12 text-center">
          <Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" />
          <div className="text-[12px] text-fg-muted">Cargando reportes...</div>
        </div>
      ) : (
        <>
          {tab === 'resumen'   && <TabResumen events={events} gastos={gastosEjecutados} ingresos={ingresosValidados} solicitudes={solicitudes} rango={rango} />}
          {tab === 'categoria' && <TabCategoria gastos={gastosEjecutados} />}
          {tab === 'proveedor' && <TabProveedor gastos={gastosEjecutados} />}
          {tab === 'evento'    && <TabEvento gastos={gastosEjecutados} events={events} ingresos={ingresosValidados} />}
          {tab === 'mensual'   && <TabMensual events={events} solicitudes={solicitudes} />}
        </>
      )}
    </div>
  );
}

// =====================================================================
// TAB RESUMEN
// =====================================================================
function TabResumen({ events, gastos, ingresos, solicitudes, rango }) {
  // Bar chart 6 meses ingresos vs gastos
  const dataMensual = useMemo(() => {
    const hoy = new Date();
    const meses = [];
    for (let i = 5; i >= 0; i--) {
      const m = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const fin = new Date(hoy.getFullYear(), hoy.getMonth() - i + 1, 0);
      const ini = m.toISOString().slice(0, 10);
      const fn = fin.toISOString().slice(0, 10);
      let ing = 0, gas = 0;
      (events || []).forEach((ev) => {
        (ev.pagos || []).forEach((p) => {
          if (pagoEstado(p) !== 'validado' || !p.fecha) return;
          if (p.fecha >= ini && p.fecha <= fn) ing += Number(p.monto) || 0;
        });
      });
      solicitudes.forEach((s) => {
        if (!['pagada', 'conciliada'].includes(s.estado) || !s.fechaPagoReal) return;
        if (s.fechaPagoReal >= ini && s.fechaPagoReal <= fn) gas += Number(s.monto);
      });
      meses.push({ mes: m.toLocaleDateString('es-CO', { month: 'short' }), ingresos: ing, egresos: gas, utilidad: ing - gas });
    }
    return meses;
  }, [events, solicitudes]);

  // Top proveedores
  const topProveedores = useMemo(() => {
    const map = {};
    gastos.forEach((s) => {
      const k = s.proveedorNombre || 'Sin proveedor';
      if (!map[k]) map[k] = { nombre: k, total: 0, count: 0 };
      map[k].total += Number(s.monto);
      map[k].count++;
    });
    return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 5);
  }, [gastos]);

  // Top categorías
  const topCategorias = useMemo(() => {
    const map = {};
    gastos.forEach((s) => {
      const k = s.categoria || 'Sin categoría';
      if (!map[k]) map[k] = { name: k, value: 0 };
      map[k].value += Number(s.monto);
    });
    return Object.values(map).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [gastos]);

  return (
    <div className="grid lg:grid-cols-2 gap-3">
      <div className="card p-4 lg:col-span-2">
        <h2 className="text-sm font-semibold mb-3">Ingresos vs Egresos (últimos 6 meses)</h2>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={dataMensual} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
            <XAxis dataKey="mes" tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 11 }} stroke="rgb(var(--border))" />
            <YAxis tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 10 }} stroke="rgb(var(--border))" tickFormatter={(v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : v} />
            <Tooltip formatter={(v) => money(v)} contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="ingresos" name="Ingresos" fill={COLOR_SUCCESS} radius={[6, 6, 0, 0]} />
            <Bar dataKey="egresos" name="Egresos" fill={COLOR_DANGER} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="card p-4">
        <h2 className="text-sm font-semibold mb-3">Top categorías de gasto</h2>
        {topCategorias.length === 0 ? <SinDatos /> : (
          <>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={topCategorias} dataKey="value" innerRadius={50} outerRadius={80} paddingAngle={2}>
                  {topCategorias.map((_, i) => <Cell key={i} fill={PALETA[i % PALETA.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => money(v)} contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="space-y-1 mt-2 text-[11px]">
              {topCategorias.slice(0, 5).map((c, i) => (
                <li key={c.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: PALETA[i % PALETA.length] }} />
                    <span className="truncate">{c.name}</span>
                  </div>
                  <span className="font-mono">{money(c.value)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="card p-4">
        <h2 className="text-sm font-semibold mb-3">Top proveedores</h2>
        {topProveedores.length === 0 ? <SinDatos /> : (
          <ul className="space-y-2">
            {topProveedores.map((p, i) => (
              <li key={p.nombre} className="flex items-center justify-between p-2 rounded-lg border border-border">
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-semibold truncate">{p.nombre}</div>
                  <div className="text-[10px] text-fg-muted">{p.count} {p.count === 1 ? 'compra' : 'compras'}</div>
                </div>
                <div className="text-right">
                  <div className="text-[13px] font-bold tabular-nums">{money(p.total)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// TAB CATEGORÍA
// =====================================================================
function TabCategoria({ gastos }) {
  const data = useMemo(() => {
    const map = {};
    gastos.forEach((s) => {
      const k = s.categoria || 'Sin categoría';
      if (!map[k]) map[k] = { name: k, total: 0, count: 0 };
      map[k].total += Number(s.monto);
      map[k].count++;
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [gastos]);

  const totalGeneral = data.reduce((a, c) => a + c.total, 0);

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <h2 className="text-sm font-semibold mb-3">Gastos por categoría</h2>
        {data.length === 0 ? <SinDatos /> : (
          <ResponsiveContainer width="100%" height={Math.max(200, data.length * 32)}>
            <BarChart data={data} layout="vertical" margin={{ top: 8, right: 20, left: 90, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
              <XAxis type="number" tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 10 }} stroke="rgb(var(--border))" tickFormatter={(v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : v} />
              <YAxis type="category" dataKey="name" tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 11 }} stroke="rgb(var(--border))" />
              <Tooltip formatter={(v) => money(v)} contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="total" fill={COLOR_BRAND} radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {data.length > 0 && (
        <div className="card overflow-hidden">
          <table className="w-full text-[12px]">
            <thead className="bg-surface-sunken/50">
              <tr className="text-[10px] uppercase tracking-wider text-fg-muted">
                <th className="px-3 py-2 text-left">Categoría</th>
                <th className="px-3 py-2 text-right">Cantidad</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2 text-right">% del total</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.name} className="border-t border-border">
                  <td className="px-3 py-2 font-semibold">{c.name}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{c.count}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-mono font-bold">{money(c.total)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{((c.total / totalGeneral) * 100).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-surface-sunken/50 border-t-2 border-border">
              <tr className="text-[11px] font-bold">
                <td className="px-3 py-2">TOTAL</td>
                <td className="px-3 py-2 text-right">{data.reduce((a, c) => a + c.count, 0)}</td>
                <td className="px-3 py-2 text-right tabular-nums font-mono">{money(totalGeneral)}</td>
                <td className="px-3 py-2 text-right">100%</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// TAB PROVEEDOR
// =====================================================================
function TabProveedor({ gastos }) {
  const data = useMemo(() => {
    const map = {};
    gastos.forEach((s) => {
      const k = (s.proveedorNombre || 'Sin proveedor') + (s.proveedorNit ? ` (${s.proveedorNit})` : '');
      if (!map[k]) {
        map[k] = {
          nombre: s.proveedorNombre || 'Sin proveedor',
          nit: s.proveedorNit || '',
          total: 0,
          count: 0,
          ultimoPago: null
        };
      }
      map[k].total += Number(s.monto);
      map[k].count++;
      if (!map[k].ultimoPago || s.fechaPagoReal > map[k].ultimoPago) {
        map[k].ultimoPago = s.fechaPagoReal;
      }
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [gastos]);

  return data.length === 0 ? (
    <div className="card p-10 text-center text-[12px] text-fg-muted">Sin pagos a proveedores en el rango.</div>
  ) : (
    <div className="card overflow-hidden">
      <table className="w-full text-[12px]">
        <thead className="bg-surface-sunken/50">
          <tr className="text-[10px] uppercase tracking-wider text-fg-muted">
            <th className="px-3 py-2 text-left">Proveedor</th>
            <th className="px-3 py-2 text-left">NIT</th>
            <th className="px-3 py-2 text-right">Compras</th>
            <th className="px-3 py-2 text-right">Total</th>
            <th className="px-3 py-2 text-right">Último pago</th>
          </tr>
        </thead>
        <tbody>
          {data.map((p) => (
            <tr key={p.nombre + p.nit} className="border-t border-border hover:bg-surface-sunken/30">
              <td className="px-3 py-2 font-semibold">{p.nombre}</td>
              <td className="px-3 py-2 font-mono text-[11px] text-fg-muted">{p.nit || '—'}</td>
              <td className="px-3 py-2 text-right tabular-nums">{p.count}</td>
              <td className="px-3 py-2 text-right tabular-nums font-mono font-bold">{money(p.total)}</td>
              <td className="px-3 py-2 text-right tabular-nums text-[11px]">{p.ultimoPago ? fmtFechaCorta(p.ultimoPago) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// =====================================================================
// TAB EVENTO (rentabilidad por evento)
// =====================================================================
function TabEvento({ gastos, events, ingresos }) {
  // Cruzar: por cada evento, sus ingresos validados y sus gastos asociados (centro_costos=EVENTO)
  const data = useMemo(() => {
    const eventosVendidos = (events || []).filter((e) => e.estado === 'VENDIDO' || e.estado === 'EN ESPERA');
    return eventosVendidos.map((e) => {
      const total = calcTotal(e);
      const cobrado = (e.pagos || [])
        .filter((p) => pagoEstado(p) === 'validado')
        .reduce((a, p) => a + Number(p.monto), 0);
      const gastoAsociado = gastos
        .filter((s) => s.centroCostosTipo === 'EVENTO' && s.cotizacionId === e.id)
        .reduce((a, s) => a + Number(s.monto), 0);
      const utilidad = cobrado - gastoAsociado;
      return { ev: e, total, cobrado, gastoAsociado, utilidad, margen: cobrado > 0 ? (utilidad / cobrado) * 100 : 0 };
    })
      .filter((x) => x.cobrado > 0 || x.gastoAsociado > 0)
      .sort((a, b) => b.utilidad - a.utilidad);
  }, [gastos, events]);

  return data.length === 0 ? (
    <div className="card p-10 text-center text-[12px] text-fg-muted">
      Sin eventos con ingresos o gastos asociados en el rango.
    </div>
  ) : (
    <div className="card overflow-hidden">
      <table className="w-full text-[12px]">
        <thead className="bg-surface-sunken/50">
          <tr className="text-[10px] uppercase tracking-wider text-fg-muted">
            <th className="px-3 py-2 text-left">Evento</th>
            <th className="px-3 py-2 text-left">Cliente</th>
            <th className="px-3 py-2 text-right">Ingresos</th>
            <th className="px-3 py-2 text-right">Gastos</th>
            <th className="px-3 py-2 text-right">Utilidad</th>
            <th className="px-3 py-2 text-right">Margen</th>
          </tr>
        </thead>
        <tbody>
          {data.map((x) => (
            <tr key={x.ev.id} className="border-t border-border hover:bg-surface-sunken/30">
              <td className="px-3 py-2">
                <span className="font-mono text-[11px]">{x.ev.numeroEvento}-{x.ev.version}</span>
                <div className="text-[10px] text-fg-muted">{x.ev.tipoEvento}</div>
              </td>
              <td className="px-3 py-2 truncate max-w-[200px]">{x.ev.razonSocial}</td>
              <td className="px-3 py-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">{money(x.cobrado)}</td>
              <td className="px-3 py-2 text-right tabular-nums text-red-600 dark:text-red-400 font-semibold">{money(x.gastoAsociado)}</td>
              <td className={`px-3 py-2 text-right tabular-nums font-mono font-bold ${x.utilidad >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>{money(x.utilidad)}</td>
              <td className={`px-3 py-2 text-right tabular-nums ${x.margen >= 0 ? '' : 'text-red-600 dark:text-red-400'}`}>{x.margen.toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-3 py-2 text-[10px] text-fg-subtle bg-surface-sunken/30 border-t border-border">
        Solo se cuentan gastos con centro de costos EVENTO vinculados a la cotización. Los gastos generales no se distribuyen.
      </div>
    </div>
  );
}

// =====================================================================
// TAB MENSUAL (evolución)
// =====================================================================
function TabMensual({ events, solicitudes }) {
  const data = useMemo(() => {
    const hoy = new Date();
    const meses = [];
    for (let i = 11; i >= 0; i--) {
      const m = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const fin = new Date(hoy.getFullYear(), hoy.getMonth() - i + 1, 0);
      const ini = m.toISOString().slice(0, 10);
      const fn = fin.toISOString().slice(0, 10);
      let ing = 0, gas = 0;
      (events || []).forEach((ev) => {
        (ev.pagos || []).forEach((p) => {
          if (pagoEstado(p) !== 'validado' || !p.fecha) return;
          if (p.fecha >= ini && p.fecha <= fn) ing += Number(p.monto) || 0;
        });
      });
      solicitudes.forEach((s) => {
        if (!['pagada', 'conciliada'].includes(s.estado) || !s.fechaPagoReal) return;
        if (s.fechaPagoReal >= ini && s.fechaPagoReal <= fn) gas += Number(s.monto);
      });
      meses.push({
        mes: m.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }),
        ingresos: ing,
        egresos: gas,
        utilidad: ing - gas
      });
    }
    return meses;
  }, [events, solicitudes]);

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <h2 className="text-sm font-semibold mb-3">Evolución de utilidad (12 meses)</h2>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
            <XAxis dataKey="mes" tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 10 }} stroke="rgb(var(--border))" />
            <YAxis tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 10 }} stroke="rgb(var(--border))" tickFormatter={(v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : v} />
            <Tooltip formatter={(v) => money(v)} contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="ingresos" stroke={COLOR_SUCCESS} strokeWidth={2} dot={{ r: 3 }} name="Ingresos" />
            <Line type="monotone" dataKey="egresos" stroke={COLOR_DANGER} strokeWidth={2} dot={{ r: 3 }} name="Egresos" />
            <Line type="monotone" dataKey="utilidad" stroke={COLOR_BRAND} strokeWidth={3} dot={{ r: 4 }} name="Utilidad" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-[12px]">
          <thead className="bg-surface-sunken/50">
            <tr className="text-[10px] uppercase tracking-wider text-fg-muted">
              <th className="px-3 py-2 text-left">Mes</th>
              <th className="px-3 py-2 text-right">Ingresos</th>
              <th className="px-3 py-2 text-right">Egresos</th>
              <th className="px-3 py-2 text-right">Utilidad</th>
              <th className="px-3 py-2 text-right">Margen</th>
            </tr>
          </thead>
          <tbody>
            {data.slice().reverse().map((m) => (
              <tr key={m.mes} className="border-t border-border">
                <td className="px-3 py-2 font-semibold capitalize">{m.mes}</td>
                <td className="px-3 py-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400">{money(m.ingresos)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-red-600 dark:text-red-400">{money(m.egresos)}</td>
                <td className={`px-3 py-2 text-right tabular-nums font-bold ${m.utilidad >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{money(m.utilidad)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{m.ingresos > 0 ? `${((m.utilidad / m.ingresos) * 100).toFixed(1)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =====================================================================
// Subcomponentes
// =====================================================================
function KpiBox({ label, valor, extra, color, Icon }) {
  const colorMap = {
    brand:   'text-brand',
    success: 'text-emerald-600 dark:text-emerald-400',
    danger:  'text-red-600 dark:text-red-400',
    indigo:  'text-[#4D23B8] dark:text-purple-300'
  };
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${colorMap[color]}`} />}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
      {extra && <div className="text-[11px] text-fg-muted mt-0.5">{extra}</div>}
    </div>
  );
}

function SinDatos() {
  return <div className="py-12 text-center text-[11px] text-fg-muted">Sin datos para mostrar todavía</div>;
}
