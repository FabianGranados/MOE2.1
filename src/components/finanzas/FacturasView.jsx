import { useMemo, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ChevronRight, Clock, Download, FileText,
  Receipt, Search, TrendingUp, XCircle
} from 'lucide-react';
import { money, fmtFechaCorta, fmtFechaLarga, diasHasta } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { ModalRegistrarFactura } from './ModalRegistrarFactura.jsx';

function pagoEstado(p) {
  return p.estado || (p.validado ? 'validado' : 'pendiente');
}
function pagadoValidado(ev) {
  return (ev.pagos || [])
    .filter((p) => pagoEstado(p) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

const TABS = [
  { key: 'por_facturar', label: 'Por facturar', icon: Clock },
  { key: 'facturadas',   label: 'Facturadas',   icon: CheckCircle2 },
  { key: 'con_saldo',    label: 'Facturadas con saldo', icon: AlertCircle }
];

export function FacturasView({ events, currentUser, onOpenEvento, onReloadEvents }) {
  const [tab, setTab] = useState('por_facturar');
  const [busqueda, setBusqueda] = useState('');
  const [seleccion, setSeleccion] = useState(null);

  // Cotizaciones vendidas que aplican para el módulo (excluye históricos)
  const vendidas = useMemo(
    () => (events || []).filter((e) => e.estado === 'VENDIDO' && e.fuente !== 'import_historico'),
    [events]
  );

  // Particionamos por tab
  const { porFacturar, facturadas, conSaldo, stats } = useMemo(() => {
    const pf = [];
    const fa = [];
    const cs = [];
    let montoFacturado = 0;
    let montoPorFacturar = 0;
    let cantidadMes = 0;
    const inicioMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    vendidas.forEach((e) => {
      const total = calcTotal(e);
      const pagado = pagadoValidado(e);
      const saldo = Math.max(0, total - pagado);
      const esFacturada = !!e.numeroFactura && !e.facturaAnulada;
      const ctx = { evento: e, total, pagado, saldo };

      if (!esFacturada) {
        pf.push(ctx);
        montoPorFacturar += total;
      } else {
        fa.push(ctx);
        montoFacturado += Number(e.montoFacturado) || total;
        if (e.fechaFactura) {
          const f = new Date(e.fechaFactura + 'T00:00:00');
          if (f >= inicioMes) cantidadMes++;
        }
        if (saldo > 0) cs.push(ctx);
      }
    });

    // Ordenar:
    // - por_facturar: por fecha del evento ascendente (más urgentes arriba)
    pf.sort((a, b) => (a.evento.fechaEvento || '') < (b.evento.fechaEvento || '') ? -1 : 1);
    // - facturadas: por fecha de factura descendente (más recientes arriba)
    fa.sort((a, b) => (b.evento.fechaFactura || '') < (a.evento.fechaFactura || '') ? -1 : 1);
    cs.sort((a, b) => (b.evento.fechaFactura || '') < (a.evento.fechaFactura || '') ? -1 : 1);

    return {
      porFacturar: pf,
      facturadas: fa,
      conSaldo: cs,
      stats: {
        cantidadPorFacturar: pf.length,
        cantidadFacturadas: fa.length,
        cantidadConSaldo: cs.length,
        montoFacturado,
        montoPorFacturar,
        cantidadMes
      }
    };
  }, [vendidas]);

  // Lista visible según tab + búsqueda
  const visibles = useMemo(() => {
    const base = tab === 'por_facturar' ? porFacturar : tab === 'facturadas' ? facturadas : conSaldo;
    if (!busqueda) return base;
    const q = busqueda.toLowerCase();
    return base.filter(({ evento: e }) => {
      const t = `${e.razonSocial || ''} ${e.numeroDocId || ''} ${e.numeroEvento} ${e.numeroFactura || ''}`.toLowerCase();
      return t.includes(q);
    });
  }, [tab, porFacturar, facturadas, conSaldo, busqueda]);

  const handleExportar = () => {
    const cols = [
      'N° Factura', 'Fecha emisión', 'Cotización', 'Cliente', 'NIT/Doc',
      'Tipo evento', 'Fecha evento', 'Monto facturado', 'Pagado validado', 'Saldo', 'Comercial'
    ];
    const filas = (tab === 'por_facturar' ? facturadas : visibles).map(({ evento: e, total, pagado, saldo }) => [
      e.numeroFactura || '',
      e.fechaFactura || '',
      `${e.numeroEvento}-${e.version}`,
      e.razonSocial || '',
      e.numeroDocId || '',
      e.tipoEvento || '',
      e.fechaEvento || '',
      Number(e.montoFacturado) || total,
      pagado,
      saldo,
      e.comercial || ''
    ]);
    const csv = [cols, ...filas]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `facturas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">Facturas</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            Registro de facturas emitidas en Sigo · MOE sólo lleva el control.
          </p>
        </div>
        <button onClick={handleExportar} className="btn-ghost text-[11px]">
          <Download className="w-3.5 h-3.5" /> Exportar para contador
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBox label="Por facturar" valor={stats.cantidadPorFacturar} extra={money(stats.montoPorFacturar)} color="amber" Icon={Clock} />
        <KpiBox label="Facturadas este mes" valor={stats.cantidadMes} color="indigo" Icon={Receipt} />
        <KpiBox label="Total facturado" valor={money(stats.montoFacturado)} color="brand" Icon={TrendingUp} />
        <KpiBox label="Con saldo pendiente" valor={stats.cantidadConSaldo} color="red" Icon={AlertCircle} />
      </div>

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-2 border-b border-border">
        {TABS.map((t) => {
          const { icon: Icon } = t;
          const count = t.key === 'por_facturar' ? stats.cantidadPorFacturar
            : t.key === 'facturadas' ? stats.cantidadFacturadas
            : stats.cantidadConSaldo;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 text-[12px] font-semibold transition flex items-center gap-1.5 border-b-2 -mb-px ${
                active
                  ? 'border-brand text-brand'
                  : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
              {count > 0 && (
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

      {/* Búsqueda */}
      <div className="relative max-w-md">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Cliente, NIT, N° cotización o N° factura..."
          className="w-full pl-9 pr-3 py-1.5 rounded-full border border-border bg-surface text-[11px]"
        />
      </div>

      {/* Lista */}
      {visibles.length === 0 ? (
        <div className="card p-10 text-center">
          <FileText className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">
            {tab === 'por_facturar' && stats.cantidadPorFacturar === 0
              ? 'Todo facturado 🎉'
              : tab === 'con_saldo' && stats.cantidadConSaldo === 0
              ? 'Sin facturas con saldo pendiente'
              : 'Sin resultados para esta búsqueda'}
          </div>
          <div className="text-xs text-fg-muted">
            {tab === 'por_facturar'
              ? 'No hay cotizaciones vendidas pendientes de facturar.'
              : 'Cambia los filtros o la búsqueda.'}
          </div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {visibles.map((ctx) => (
            <FilaFactura
              key={ctx.evento.id}
              ctx={ctx}
              tab={tab}
              onRegistrar={() => setSeleccion(ctx.evento)}
              onAbrirEvento={() => onOpenEvento?.(ctx.evento.id)}
            />
          ))}
        </div>
      )}

      {seleccion && (
        <ModalRegistrarFactura
          open={!!seleccion}
          onClose={() => setSeleccion(null)}
          evento={seleccion}
          currentUser={currentUser}
          onRegistrada={async () => {
            setSeleccion(null);
            if (onReloadEvents) await onReloadEvents();
          }}
        />
      )}
    </div>
  );
}

function KpiBox({ label, valor, extra, color, Icon }) {
  const colorMap = {
    brand:  'text-brand',
    amber:  'text-amber-600 dark:text-amber-400',
    red:    'text-red-600 dark:text-red-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300'
  };
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${colorMap[color]}`} />}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
      {extra && <div className="text-[11px] text-fg-muted mt-1">{extra}</div>}
    </div>
  );
}

function FilaFactura({ ctx, tab, onRegistrar, onAbrirEvento }) {
  const { evento: e, total, pagado, saldo } = ctx;
  const diasDesdeEvento = e.fechaEvento ? -diasHasta(e.fechaEvento) : null;
  const urgente = tab === 'por_facturar' && diasDesdeEvento !== null && diasDesdeEvento > 0;

  return (
    <div className="p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
            {e.numeroEvento}-{e.version}
          </span>
          {e.numeroFactura && !e.facturaAnulada && (
            <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full border bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30">
              FAC {e.numeroFactura}
            </span>
          )}
          {e.facturaAnulada && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/30">
              FAC ANULADA
            </span>
          )}
          {urgente && (
            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">
              Pasó hace {diasDesdeEvento}d
            </span>
          )}
        </div>
        <div className="text-[13px] font-semibold truncate">{e.razonSocial || 'Sin nombre'}</div>
        <div className="text-[11px] text-fg-muted">
          {e.tipoEvento || 'Evento'}
          {e.fechaEvento && ` · Evento ${fmtFechaCorta(e.fechaEvento)}`}
          {e.fechaFactura && ` · Factura ${fmtFechaCorta(e.fechaFactura)}`}
          {e.comercial && ` · ${e.comercial}`}
        </div>
      </div>

      <div className="text-right flex-shrink-0">
        <div className="text-[10px] text-fg-subtle uppercase tracking-wider">
          {e.numeroFactura ? 'Facturado' : 'Total'}
        </div>
        <div className="text-base font-bold tabular-nums">
          {money(Number(e.montoFacturado) || total)}
        </div>
        {saldo > 0 && (
          <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
            Saldo {money(saldo)}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {(!e.numeroFactura || e.facturaAnulada) ? (
          <button onClick={onRegistrar} className="btn-primary text-[11px]">
            <Receipt className="w-3.5 h-3.5" />
            Registrar factura
          </button>
        ) : (
          <button onClick={onRegistrar} className="btn-ghost text-[11px]" title="Ver / anular factura">
            <FileText className="w-3.5 h-3.5" /> Ver
          </button>
        )}
        <button onClick={onAbrirEvento} className="btn-icon" title="Abrir cotización">
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
