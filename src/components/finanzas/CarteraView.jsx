import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, Banknote, CheckCircle2, ChevronRight, Clock, Download, MessageCircle,
  Pencil, Plus, Search, Trash2, TrendingDown, TrendingUp, Users
} from 'lucide-react';
import { money, fmtFechaCorta, diasHasta } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { fetchAllNotas } from '../../data/cobranza.js';
import {
  fetchCarteraManual, marcarPagadaCarteraManual, eliminarCarteraManual
} from '../../data/carteraManual.js';
import { ModalDetalleCartera } from './ModalDetalleCartera.jsx';
import { ModalCarteraManual } from './ModalCarteraManual.jsx';
import { Confirm } from '../shared/Confirm.jsx';
import { toast } from 'sonner';

// Roles que pueden cargar/gestionar la cartera manual.
const ROLES_GESTIONA = new Set([
  'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
  'asistente_contable', 'contador_externo'
]);

function pagoEstado(p) {
  return p.estado || (p.validado ? 'validado' : 'pendiente');
}
function pagadoValidado(ev) {
  return (ev.pagos || [])
    .filter((p) => pagoEstado(p) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

// Semáforo MIRANDO LA FECHA DE PAGO (hacia adelante):
// dias = días que faltan para el vencimiento. Negativo = ya venció.
function semaforoPago(dias) {
  if (dias === null || dias === undefined) {
    return { label: 'Sin fecha', dot: 'bg-stone-400', chip: 'bg-stone-100 text-stone-700 dark:bg-stone-700/40 dark:text-stone-300 border-stone-300 dark:border-stone-600' };
  }
  if (dias < 0) {
    const critica = dias < -30;
    return {
      label: `Vencida hace ${-dias}d`,
      critica,
      dot: critica ? 'bg-red-600' : 'bg-red-500',
      chip: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border-red-200 dark:border-red-500/30'
    };
  }
  if (dias === 0) return { label: 'Vence hoy', dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300 border-orange-200 dark:border-orange-500/30' };
  if (dias <= 3) return { label: `Faltan ${dias}d`, dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300 border-orange-200 dark:border-orange-500/30' };
  if (dias <= 15) return { label: `Faltan ${dias}d`, dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30' };
  return { label: `Faltan ${dias}d`, dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' };
}

const FILTROS = [
  { key: 'todas',   label: 'Todas' },
  { key: 'mora',    label: 'Vencidas' },
  { key: 'criticas', label: 'Críticas (+30d)' },
  { key: 'futuras', label: 'Por vencer' }
];

export function CarteraView({ events, currentUser, onOpenEvento }) {
  const [notas, setNotas] = useState([]);
  const [manuales, setManuales] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todas');
  const [comercialFiltro, setComercialFiltro] = useState('todos');
  const [carteraSeleccionada, setCarteraSeleccionada] = useState(null); // auto → ModalDetalle
  const [editandoManual, setEditandoManual] = useState(undefined); // undefined=cerrado, null=nuevo, obj=editar
  const [aPagar, setAPagar] = useState(null);
  const [aEliminar, setAEliminar] = useState(null);

  const puedeGestionar = ROLES_GESTIONA.has(currentUser?.rol);

  const reloadNotas = async () => setNotas(await fetchAllNotas());
  const reloadManuales = async () => setManuales(await fetchCarteraManual());

  useEffect(() => { reloadNotas(); reloadManuales(); }, []);

  // ----- Cuentas automáticas (cotizaciones VENDIDO con saldo) -----
  const cuentasAuto = useMemo(() => {
    return (events || [])
      .filter((e) => e.estado === 'VENDIDO' && e.fuente !== 'import_historico')
      .map((e) => {
        const total = calcTotal(e);
        const pagado = pagadoValidado(e);
        const saldo = Math.max(0, total - pagado);
        const fechaPago = e.fechaEvento || null;
        const dias = fechaPago ? diasHasta(fechaPago) : null;
        const notasDelCliente = notas.filter((n) => n.cotizacionId === e.id);
        return {
          origen: 'auto',
          id: `auto-${e.id}`,
          evento: e,
          clienteNombre: e.razonSocial || 'Sin nombre',
          contactoNombre: e.contactoNombre || '',
          telefono: e.contactoTelefono || '',
          numeroDoc: e.numeroDocId || '',
          referencia: `${e.numeroEvento}-${e.version}`,
          comercial: e.comercial || '',
          subtitulo: `${e.contactoNombre || ''}${e.tipoEvento ? ` · ${e.tipoEvento}` : ''}`,
          total, pagado, saldo, fechaPago, dias,
          diasMora: dias === null ? null : -dias, // compat con ModalDetalleCartera
          semaforo: semaforoPago(dias),
          notas: notasDelCliente,
          ultimoContacto: notasDelCliente[0]
        };
      })
      .filter((c) => c.saldo > 0);
  }, [events, notas]);

  // ----- Cuentas manuales (pendientes) -----
  const cuentasManual = useMemo(() => {
    return (manuales || [])
      .filter((m) => m.estado === 'pendiente' && m.monto > 0)
      .map((m) => {
        const dias = m.fechaVencimiento ? diasHasta(m.fechaVencimiento) : null;
        return {
          origen: 'manual',
          id: `man-${m.id}`,
          manual: m,
          clienteNombre: m.clienteNombre || 'Sin nombre',
          contactoNombre: '',
          telefono: m.telefono || '',
          numeroDoc: m.numeroDoc || '',
          referencia: m.concepto || 'Manual',
          comercial: m.comercial || '',
          subtitulo: m.concepto || 'Cuenta cargada a mano',
          total: m.monto, pagado: 0, saldo: m.monto,
          fechaPago: m.fechaVencimiento, dias,
          semaforo: semaforoPago(dias)
        };
      });
  }, [manuales]);

  const cuentas = useMemo(() => [...cuentasAuto, ...cuentasManual], [cuentasAuto, cuentasManual]);

  // KPIs
  const kpis = useMemo(() => {
    const sum = (arr) => arr.reduce((a, c) => a + c.saldo, 0);
    const vencidas = cuentas.filter((c) => c.dias !== null && c.dias < 0);
    const porVencer = cuentas.filter((c) => c.dias === null || c.dias >= 0);
    const criticas = cuentas.filter((c) => c.dias !== null && c.dias < -30);
    return {
      total: sum(cuentas), vencida: sum(vencidas), porVencer: sum(porVencer),
      criticas: sum(criticas), cantidad: cuentas.length, manual: cuentasManual.length
    };
  }, [cuentas, cuentasManual]);

  const comerciales = useMemo(() => {
    const set = new Set();
    cuentas.forEach((c) => { if (c.comercial) set.add(c.comercial); });
    return Array.from(set).sort();
  }, [cuentas]);

  const visibles = useMemo(() => {
    return cuentas
      .filter((c) => {
        if (filtro === 'mora' && !(c.dias !== null && c.dias < 0)) return false;
        if (filtro === 'criticas' && !(c.dias !== null && c.dias < -30)) return false;
        if (filtro === 'futuras' && c.dias !== null && c.dias < 0) return false;
        if (comercialFiltro !== 'todos' && c.comercial !== comercialFiltro) return false;
        if (busqueda) {
          const q = busqueda.toLowerCase();
          const t = `${c.clienteNombre} ${c.numeroDoc} ${c.referencia}`.toLowerCase();
          if (!t.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Más urgente primero: menor "dias" (más vencido) arriba. Sin fecha al final.
        const da = a.dias === null ? 99999 : a.dias;
        const db = b.dias === null ? 99999 : b.dias;
        if (da === db) return b.saldo - a.saldo;
        return da - db;
      });
  }, [cuentas, filtro, comercialFiltro, busqueda]);

  const confirmarPago = async () => {
    if (!aPagar) return;
    const res = await marcarPagadaCarteraManual(aPagar.manual.id, true);
    setAPagar(null);
    if (!res.ok) return toast.error('No se pudo marcar como pagada', { description: res.error });
    toast.success('Cuenta marcada como pagada');
    reloadManuales();
  };

  const confirmarEliminar = async () => {
    if (!aEliminar) return;
    const res = await eliminarCarteraManual(aEliminar.manual.id);
    setAEliminar(null);
    if (!res.ok) return toast.error('No se pudo eliminar', { description: res.error });
    toast.success('Cuenta eliminada');
    reloadManuales();
  };

  const handleExportar = () => {
    const cols = ['Origen', 'Referencia', 'Cliente', 'Doc', 'Comercial', 'Fecha pago', 'Saldo', 'Dias', 'Estado'];
    const rows = visibles.map((c) => [
      c.origen, c.referencia, c.clienteNombre, c.numeroDoc, c.comercial,
      c.fechaPago || '', c.saldo,
      c.dias === null ? '' : c.dias, c.semaforo.label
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
            Cuentas por cobrar · {kpis.cantidad} {kpis.cantidad === 1 ? 'cuenta abierta' : 'cuentas abiertas'}
            {kpis.manual > 0 && ` · ${kpis.manual} cargadas a mano`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {puedeGestionar && (
            <button onClick={() => setEditandoManual(null)} className="btn-primary text-[11px]">
              <Plus className="w-3.5 h-3.5" /> Agregar cuenta por cobrar
            </button>
          )}
          <button onClick={handleExportar} className="btn-ghost text-[11px]" disabled={visibles.length === 0}>
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </button>
        </div>
      </div>

      {/* KPIs (estilo Finanzas) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total por cobrar" valor={money(kpis.total)} Icon={Banknote} color="brand" />
        <KpiCard label="Por vencer" valor={money(kpis.porVencer)} Icon={Clock} color="indigo" />
        <KpiCard label="Vencida" valor={money(kpis.vencida)} Icon={TrendingDown} color="warning" />
        <KpiCard label="Crítica (+30d)" valor={money(kpis.criticas)} Icon={AlertCircle} color="danger" />
      </div>

      {/* Filtros */}
      <div className="card p-3 flex items-center flex-wrap gap-2">
        <div className="flex gap-1.5 flex-wrap">
          {FILTROS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFiltro(f.key)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition border ${
                filtro === f.key ? 'bg-brand text-white border-brand' : 'bg-surface border-border hover:border-border-strong'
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
            placeholder="Cliente, documento o referencia..."
            className="w-full pl-7 pr-2.5 py-1.5 rounded-full border border-border bg-surface text-[11px]"
          />
        </div>
      </div>

      {/* Lista */}
      {visibles.length === 0 ? (
        <div className="card p-10 text-center">
          <Users className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">
            {cuentas.length === 0 ? 'Sin cuentas por cobrar' : 'Sin resultados para este filtro'}
          </div>
          <div className="text-xs text-fg-muted">
            {cuentas.length === 0
              ? puedeGestionar
                ? 'Carga las deudas actuales con “Agregar cuenta por cobrar”, o aparecerán solas con las ventas y pagos reales.'
                : 'Aún no hay cuentas por cobrar.'
              : 'Cambia los filtros o la búsqueda para ver más cuentas.'}
          </div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {visibles.map((c) => (
            <FilaCuenta
              key={c.id}
              cuenta={c}
              puedeGestionar={puedeGestionar}
              onAbrir={() => c.origen === 'auto' ? setCarteraSeleccionada(c) : setEditandoManual(c.manual)}
              onEditar={() => setEditandoManual(c.manual)}
              onPagar={() => setAPagar(c)}
              onEliminar={() => setAEliminar(c)}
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
          onAbrirEvento={(id) => { setCarteraSeleccionada(null); onOpenEvento?.(id); }}
        />
      )}

      <ModalCarteraManual
        open={editandoManual !== undefined}
        cuenta={editandoManual || null}
        currentUser={currentUser}
        onClose={() => setEditandoManual(undefined)}
        onGuardado={reloadManuales}
      />

      <Confirm
        open={!!aPagar}
        onCancel={() => setAPagar(null)}
        onConfirm={confirmarPago}
        title={aPagar ? `¿Marcar como pagada la cuenta de ${aPagar.clienteNombre}?` : ''}
        description="Saldrá de la cartera. Puedes volver a cargarla si fue un error."
        confirmLabel="Marcar pagada"
        tone="success"
      />
      <Confirm
        open={!!aEliminar}
        onCancel={() => setAEliminar(null)}
        onConfirm={confirmarEliminar}
        title={aEliminar ? `¿Eliminar la cuenta de ${aEliminar.clienteNombre}?` : ''}
        description="Esta acción no se puede deshacer. Solo aplica a cuentas cargadas a mano."
        confirmLabel="Eliminar"
        tone="danger"
      />
    </div>
  );
}

function KpiCard({ label, valor, Icon, color = 'brand' }) {
  const colorClasses = {
    brand:   'from-[#E200CD]/15 to-[#E200CD]/5 text-[#E200CD]',
    indigo:  'from-[#4D23B8]/15 to-[#4D23B8]/5 text-[#4D23B8] dark:text-purple-300',
    warning: 'from-amber-500/15 to-amber-500/5 text-amber-600 dark:text-amber-400',
    danger:  'from-red-500/15 to-red-500/5 text-red-600 dark:text-red-400'
  };
  return (
    <div className={`card p-4 bg-gradient-to-br ${colorClasses[color]}`}>
      <div className="flex items-start justify-between mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">{label}</span>
        <Icon className={`w-4 h-4 ${colorClasses[color].split(' ').filter((c) => c.startsWith('text-')).join(' ')}`} />
      </div>
      <div className="text-2xl font-bold tabular-nums tracking-tight">{valor}</div>
    </div>
  );
}

function FilaCuenta({ cuenta, puedeGestionar, onAbrir, onEditar, onPagar, onEliminar }) {
  const { saldo, total, semaforo: s, fechaPago, origen } = cuenta;
  const tel = (cuenta.telefono || '').replace(/\D/g, '');
  const whatsapp = tel
    ? `https://wa.me/57${tel}?text=${encodeURIComponent(`Hola ${cuenta.contactoNombre || cuenta.clienteNombre}, te escribo de Decolounge sobre tu saldo pendiente.`)}`
    : null;

  return (
    <div className="p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap">
      <div className={`w-2.5 h-2.5 rounded-full ${s.dot} flex-shrink-0`} />
      <button onClick={onAbrir} className="flex-1 min-w-0 text-left">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
            {cuenta.referencia}
          </span>
          {origen === 'manual' && (
            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20">
              Manual
            </span>
          )}
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${s.chip}`}>
            {s.label}
          </span>
        </div>
        <div className="text-[13px] font-semibold truncate mt-1">{cuenta.clienteNombre}</div>
        <div className="text-[11px] text-fg-muted truncate">
          {cuenta.subtitulo}{fechaPago ? ` · paga ${fmtFechaCorta(fechaPago)}` : ''}
        </div>
      </button>

      <div className="text-right flex-shrink-0">
        <div className="text-[10px] text-fg-subtle uppercase tracking-wider">Saldo</div>
        <div className="text-base font-bold tabular-nums text-amber-600 dark:text-amber-400">{money(saldo)}</div>
        {origen === 'auto' && <div className="text-[10px] text-fg-muted">de {money(total)}</div>}
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {whatsapp && (
          <a
            href={whatsapp} target="_blank" rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="btn-icon hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
            title="Contactar por WhatsApp"
          >
            <MessageCircle className="w-3.5 h-3.5" />
          </a>
        )}
        {origen === 'manual' && puedeGestionar ? (
          <>
            <button onClick={onPagar} className="btn-icon hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400" title="Marcar pagada">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={onEditar} className="btn-icon" title="Editar">
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button onClick={onEliminar} className="btn-icon hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400" title="Eliminar">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <button onClick={onAbrir} className="btn-icon" title="Ver detalle">
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
