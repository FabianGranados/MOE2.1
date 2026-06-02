import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, Calendar, ChevronRight, Download, Filter, MessageCircle,
  Phone, Search, TrendingDown, Users, X
} from 'lucide-react';
import { money, fmtFechaCorta, diasHasta } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { fetchAllNotas } from '../../data/cobranza.js';
import { ModalDetalleCartera } from './ModalDetalleCartera.jsx';

function pagoEstado(p) {
  return p.estado || (p.validado ? 'validado' : 'pendiente');
}
function pagadoValidado(ev) {
  return (ev.pagos || [])
    .filter((p) => pagoEstado(p) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

// Semáforo según días desde el evento (negativo = futuro, positivo = pasado/mora)
function semaforo(diasMora) {
  if (diasMora === null || diasMora < 0) return { tono: 'futuro', label: 'Por vencer', dot: 'bg-stone-400', chip: 'bg-stone-100 text-stone-700 dark:bg-stone-700/40 dark:text-stone-300 border-stone-300 dark:border-stone-600' };
  if (diasMora === 0) return { tono: 'hoy', label: 'Hoy', dot: 'bg-blue-500', chip: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border-blue-200 dark:border-blue-500/30' };
  if (diasMora <= 15) return { tono: 'leve', label: 'Mora leve', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30' };
  if (diasMora <= 30) return { tono: 'alta', label: 'Mora alta', dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300 border-orange-200 dark:border-orange-500/30' };
  return { tono: 'critica', label: 'Crítica', dot: 'bg-red-500', chip: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border-red-200 dark:border-red-500/30' };
}

const FILTROS = [
  { key: 'todas',   label: 'Todas' },
  { key: 'mora',    label: 'En mora' },
  { key: 'criticas', label: 'Críticas (+30d)' },
  { key: 'futuras', label: 'Por vencer' }
];

export function CarteraView({ events, currentUser, onOpenEvento, onBack }) {
  const [notas, setNotas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todas');
  const [comercialFiltro, setComercialFiltro] = useState('todos');
  const [carteraSeleccionada, setCarteraSeleccionada] = useState(null);

  const reloadNotas = async () => {
    const ns = await fetchAllNotas();
    setNotas(ns);
  };

  useEffect(() => {
    reloadNotas();
  }, []);

  // Cuentas por cobrar: cotizaciones VENDIDO con saldo > 0 (excluye históricos)
  const cuentas = useMemo(() => {
    return (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fuente !== 'import_historico')
      .map((e) => {
        const total = calcTotal(e);
        const pagado = pagadoValidado(e);
        const saldo = Math.max(0, total - pagado);
        const diasMora = e.fechaEvento ? -diasHasta(e.fechaEvento) : null;
        const notasDelCliente = notas.filter((n) => n.cotizacionId === e.id);
        const ultimoContacto = notasDelCliente[0]; // ya están ordenadas desc
        return {
          evento: e,
          total,
          pagado,
          saldo,
          diasMora,
          semaforo: semaforo(diasMora),
          notas: notasDelCliente,
          ultimoContacto
        };
      })
      .filter((c) => c.saldo > 0);
  }, [events, notas]);

  // KPIs
  const kpis = useMemo(() => {
    const total = cuentas.reduce((a, c) => a + c.saldo, 0);
    const vencida = cuentas.filter((c) => c.diasMora !== null && c.diasMora > 0).reduce((a, c) => a + c.saldo, 0);
    const porVencer = cuentas.filter((c) => c.diasMora === null || c.diasMora < 0).reduce((a, c) => a + c.saldo, 0);
    const criticas = cuentas.filter((c) => c.diasMora !== null && c.diasMora > 30).reduce((a, c) => a + c.saldo, 0);
    return { total, vencida, porVencer, criticas, cantidad: cuentas.length };
  }, [cuentas]);

  // Comerciales únicos para filtro
  const comerciales = useMemo(() => {
    const set = new Set();
    cuentas.forEach((c) => { if (c.evento.comercial) set.add(c.evento.comercial); });
    return Array.from(set).sort();
  }, [cuentas]);

  // Cuentas filtradas
  const visibles = useMemo(() => {
    return cuentas
      .filter((c) => {
        if (filtro === 'mora' && (c.diasMora === null || c.diasMora <= 0)) return false;
        if (filtro === 'criticas' && (c.diasMora === null || c.diasMora <= 30)) return false;
        if (filtro === 'futuras' && c.diasMora !== null && c.diasMora > 0) return false;
        if (comercialFiltro !== 'todos' && c.evento.comercial !== comercialFiltro) return false;
        if (busqueda) {
          const q = busqueda.toLowerCase();
          const t = `${c.evento.razonSocial} ${c.evento.numeroDocId} ${c.evento.numeroEvento}`.toLowerCase();
          if (!t.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Críticos primero, luego por mora descendente
        if ((a.diasMora ?? -999) === (b.diasMora ?? -999)) return b.saldo - a.saldo;
        return (b.diasMora ?? -999) - (a.diasMora ?? -999);
      });
  }, [cuentas, filtro, comercialFiltro, busqueda]);

  const handleExportar = () => {
    const cols = ['Cotizacion', 'Cliente', 'NIT', 'Comercial', 'Fecha evento', 'Total', 'Pagado', 'Saldo', 'Dias mora', 'Ultimo contacto'];
    const rows = visibles.map((c) => [
      `${c.evento.numeroEvento}-${c.evento.version}`,
      c.evento.razonSocial || '',
      c.evento.numeroDocId || '',
      c.evento.comercial || '',
      c.evento.fechaEvento || '',
      c.total,
      c.pagado,
      c.saldo,
      c.diasMora ?? '',
      c.ultimoContacto ? fmtFechaCorta(c.ultimoContacto.creadoEn.slice(0, 10)) : ''
    ]);
    const csv = [cols, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cartera_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">Cartera</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            Gestión de cuentas por cobrar · {kpis.cantidad} {kpis.cantidad === 1 ? 'cuenta abierta' : 'cuentas abiertas'}
          </p>
        </div>
        <button onClick={handleExportar} className="btn-ghost text-[11px]" disabled={visibles.length === 0}>
          <Download className="w-3.5 h-3.5" /> Exportar CSV
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBox label="Cartera total" valor={money(kpis.total)} color="brand" />
        <KpiBox label="Vencida" valor={money(kpis.vencida)} color="amber" />
        <KpiBox label="Por vencer" valor={money(kpis.porVencer)} color="indigo" />
        <KpiBox label="Críticas (+30d)" valor={money(kpis.criticas)} color="red" />
      </div>

      {/* Filtros */}
      <div className="card p-3 flex items-center flex-wrap gap-2">
        <div className="flex gap-1.5 flex-wrap">
          {FILTROS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFiltro(f.key)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition border ${
                filtro === f.key
                  ? 'bg-brand text-white border-brand'
                  : 'bg-surface border-border hover:border-border-strong'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="w-px h-5 bg-border mx-1 hidden sm:block" />
        <select
          value={comercialFiltro}
          onChange={(e) => setComercialFiltro(e.target.value)}
          className="text-[11px] px-2.5 py-1.5 rounded-full border border-border bg-surface"
        >
          <option value="todos">Todos los comerciales</option>
          {comerciales.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Cliente, NIT o número..."
            className="w-full pl-7 pr-2.5 py-1.5 rounded-full border border-border bg-surface text-[11px]"
          />
        </div>
      </div>

      {/* Tabla / lista */}
      {visibles.length === 0 ? (
        <div className="card p-10 text-center">
          <Users className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">
            {cuentas.length === 0 ? 'Sin cuentas por cobrar 🎉' : 'Sin resultados para este filtro'}
          </div>
          <div className="text-xs text-fg-muted">
            {cuentas.length === 0
              ? 'Todas las cotizaciones vendidas están al día.'
              : 'Cambia los filtros o la búsqueda para ver más cuentas.'}
          </div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {visibles.map((c) => (
            <FilaCuenta
              key={c.evento.id}
              cuenta={c}
              onAbrir={() => setCarteraSeleccionada(c)}
            />
          ))}
        </div>
      )}

      {carteraSeleccionada && (
        <ModalDetalleCartera
          open={!!carteraSeleccionada}
          onClose={() => setCarteraSeleccionada(null)}
          cuenta={carteraSeleccionada}
          currentUser={currentUser}
          onNotaCreada={reloadNotas}
          onAbrirEvento={(id) => {
            setCarteraSeleccionada(null);
            onOpenEvento?.(id);
          }}
        />
      )}
    </div>
  );
}

function KpiBox({ label, valor, color }) {
  const colorMap = {
    brand: 'text-brand',
    amber: 'text-amber-600 dark:text-amber-400',
    red: 'text-red-600 dark:text-red-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300'
  };
  return (
    <div className="card p-4">
      <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1.5">
        {label}
      </div>
      <div className={`text-xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
    </div>
  );
}

function FilaCuenta({ cuenta, onAbrir }) {
  const { evento: ev, total, pagado, saldo, diasMora, semaforo: s, ultimoContacto } = cuenta;
  const tel = (ev.contactoTelefono || '').replace(/\D/g, '');
  const whatsapp = tel
    ? `https://wa.me/57${tel}?text=${encodeURIComponent(`Hola ${ev.contactoNombre || ev.razonSocial}, te escribo de Decolounge sobre tu cotización ${ev.numeroEvento}-${ev.version}.`)}`
    : null;

  return (
    <div className="p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap">
      <div className={`w-2.5 h-2.5 rounded-full ${s.dot} flex-shrink-0`} />
      <button onClick={onAbrir} className="flex-1 min-w-0 text-left">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
            {ev.numeroEvento}-{ev.version}
          </span>
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${s.chip}`}>
            {s.label}{diasMora && diasMora > 0 ? ` · ${diasMora}d` : ''}
          </span>
          {ultimoContacto && (
            <span className="text-[10px] text-fg-subtle">
              Último contacto {fmtFechaCorta(ultimoContacto.creadoEn.slice(0, 10))}
            </span>
          )}
        </div>
        <div className="text-[13px] font-semibold truncate mt-1">{ev.razonSocial || 'Sin nombre'}</div>
        <div className="text-[11px] text-fg-muted">
          {ev.contactoNombre} · {ev.tipoEvento || 'Evento'}
          {ev.fechaEvento ? ` · ${fmtFechaCorta(ev.fechaEvento)}` : ''}
        </div>
      </button>

      <div className="text-right flex-shrink-0">
        <div className="text-[10px] text-fg-subtle uppercase tracking-wider">Saldo</div>
        <div className="text-base font-bold tabular-nums text-amber-600 dark:text-amber-400">{money(saldo)}</div>
        <div className="text-[10px] text-fg-muted">de {money(total)}</div>
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="btn-icon hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
            title="Contactar por WhatsApp"
          >
            <MessageCircle className="w-3.5 h-3.5" />
          </a>
        )}
        <button onClick={onAbrir} className="btn-icon" title="Ver detalle y notas">
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
