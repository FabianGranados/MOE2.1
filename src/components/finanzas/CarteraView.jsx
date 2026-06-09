import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, Banknote, Bell, CheckCircle2, Clock, Download, FileText, MessageCircle,
  Pencil, Plus, Search, ShieldCheck, Trash2, TrendingDown, Users, Wallet, XCircle
} from 'lucide-react';
import { toast } from 'sonner';
import { money, fmtFechaCorta, diasHasta } from '../../utils/format.js';
import {
  fetchCarteraManual, eliminarCarteraManual, fetchAbonosPorCuenta
} from '../../data/carteraManual.js';
import { fetchAll as fetchClientes, actualizarCliente } from '../../data/clientes.js';
import { fetchComercialesDisponibles } from '../../data/pedidos.js';
import { ModalCarteraManual } from './ModalCarteraManual.jsx';
import { ModalCreditoCliente } from './ModalCreditoCliente.jsx';
import { ModalAbonosCartera } from './ModalAbonosCartera.jsx';
import { ModalEstadoCuenta } from './ModalEstadoCuenta.jsx';
import { Confirm } from '../shared/Confirm.jsx';

// Roles que pueden gestionar (cargar/editar) cartera y crédito.
const ROLES_GESTIONA = new Set([
  'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
  'asistente_contable', 'contador_externo'
]);

// Semáforo mirando la FECHA DE PAGO (hacia adelante). dias>0 = faltan; <0 = vencida.
function semaforoPago(dias) {
  if (dias === null || dias === undefined)
    return { label: 'Sin fecha', dot: 'bg-stone-400', chip: 'bg-stone-100 text-stone-700 dark:bg-stone-700/40 dark:text-stone-300 border-stone-300 dark:border-stone-600' };
  if (dias < 0)
    return { label: `Vencida hace ${-dias}d`, critica: dias < -30, dot: dias < -30 ? 'bg-red-600' : 'bg-red-500', chip: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border-red-200 dark:border-red-500/30' };
  if (dias === 0) return { label: 'Vence hoy', dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300 border-orange-200 dark:border-orange-500/30' };
  if (dias <= 3) return { label: `Faltan ${dias}d`, dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300 border-orange-200 dark:border-orange-500/30' };
  if (dias <= 15) return { label: `Faltan ${dias}d`, dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30' };
  return { label: `Faltan ${dias}d`, dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' };
}

const ESTADO_CREDITO = {
  al_dia:      { label: 'Al día',      className: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40' },
  en_proceso:  { label: 'En proceso',  className: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40' },
  suspendido:  { label: 'Suspendido',  className: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40' },
  sin_credito: { label: 'Sin crédito', className: 'bg-stone-200 text-stone-800 border-stone-300 dark:bg-stone-700 dark:text-stone-300 dark:border-stone-600' }
};

export function CarteraView({ currentUser }) {
  const [tab, setTab] = useState('cobrar'); // 'cobrar' | 'clientes'
  const puedeGestionar = ROLES_GESTIONA.has(currentUser?.rol);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-serif font-semibold tracking-tight">Cartera</h1>
        <p className="text-xs text-fg-muted mt-0.5">Gestión de crédito y cobranza</p>
      </div>

      {/* Pestañas */}
      <div className="flex gap-2 border-b border-border">
        <TabBtn activo={tab === 'cobrar'} onClick={() => setTab('cobrar')} icon={Banknote} label="Cuentas por cobrar" />
        <TabBtn activo={tab === 'clientes'} onClick={() => setTab('clientes')} icon={ShieldCheck} label="Clientes con crédito" />
      </div>

      {tab === 'cobrar'
        ? <TabCuentasPorCobrar currentUser={currentUser} puedeGestionar={puedeGestionar} />
        : <TabClientesCredito currentUser={currentUser} puedeGestionar={puedeGestionar} />}
    </div>
  );
}

function TabBtn({ activo, onClick, icon: Icon, label }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-semibold flex items-center gap-2 border-b-2 -mb-px transition ${
        activo ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'
      }`}
    >
      <Icon className="w-4 h-4" /> {label}
    </button>
  );
}

function KpiCard({ label, valor, Icon, color = 'brand' }) {
  const cc = {
    brand:   'from-[#E200CD]/15 to-[#E200CD]/5 text-[#E200CD]',
    indigo:  'from-[#4D23B8]/15 to-[#4D23B8]/5 text-[#4D23B8] dark:text-purple-300',
    success: 'from-emerald-500/15 to-emerald-500/5 text-emerald-600 dark:text-emerald-400',
    warning: 'from-amber-500/15 to-amber-500/5 text-amber-600 dark:text-amber-400',
    danger:  'from-red-500/15 to-red-500/5 text-red-600 dark:text-red-400'
  };
  return (
    <div className={`card p-4 bg-gradient-to-br ${cc[color]}`}>
      <div className="flex items-start justify-between mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">{label}</span>
        <Icon className={`w-4 h-4 ${cc[color].split(' ').filter((c) => c.startsWith('text-')).join(' ')}`} />
      </div>
      <div className="text-2xl font-bold tabular-nums tracking-tight">{valor}</div>
    </div>
  );
}

// =====================================================================
// PESTAÑA 1 · Cuentas por cobrar (Hoja 2 del Excel)
// =====================================================================
const FILTROS_COBRAR = [
  { key: 'pendientes', label: 'Pendientes' },
  { key: 'vencidas',   label: 'Vencidas' },
  { key: 'criticas',   label: 'Críticas (+30d)' },
  { key: 'porvencer',  label: 'Por vencer' },
  { key: 'saldadas',   label: 'Saldadas' }
];

function TabCuentasPorCobrar({ currentUser, puedeGestionar }) {
  const [manuales, setManuales] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('pendientes');
  const [editando, setEditando] = useState(undefined); // undefined=cerrado, null=nuevo, obj=editar
  const [abonosDe, setAbonosDe] = useState(null); // cuenta cuyos abonos se ven
  const [estadoDe, setEstadoDe] = useState(null); // cuenta para el estado de cuenta
  const [aEliminar, setAEliminar] = useState(null);
  const [clientesCredito, setClientesCredito] = useState([]);
  const [comerciales, setComerciales] = useState([]);
  const [abonosMap, setAbonosMap] = useState({}); // carteraId → [abonos]

  const reload = async () => {
    const [cs, ab] = await Promise.all([fetchCarteraManual(), fetchAbonosPorCuenta()]);
    setManuales(cs);
    setAbonosMap(ab);
  };
  useEffect(() => {
    reload();
    // Para el formulario: clientes CON crédito (estricto) + comerciales.
    fetchClientes().then((cs) => setClientesCredito(cs.filter((c) => c.estadoCredito && c.estadoCredito !== 'sin_credito')));
    fetchComercialesDisponibles().then(setComerciales);
  }, []);

  // saldo = monto − suma(abonos APLICADOS); saldada si estado pagada o saldo<=0.
  const cuentas = useMemo(() => manuales.map((m) => {
    const dias = m.fechaVencimiento ? diasHasta(m.fechaVencimiento) : null;
    const lista = abonosMap[m.id] || [];
    const abonado = lista.filter((x) => x.estado === 'aplicado').reduce((a, x) => a + x.monto, 0);
    const porValidar = lista.filter((x) => x.estado === 'pendiente').length;
    const saldo = Math.max(0, m.monto - abonado);
    const saldada = m.estado === 'pagada' || saldo <= 0;
    return { ...m, dias, semaforo: semaforoPago(dias), abonado, porValidar, saldo, saldada };
  }), [manuales, abonosMap]);

  const pendientes = useMemo(() => cuentas.filter((c) => !c.saldada), [cuentas]);

  const kpis = useMemo(() => {
    const sum = (arr) => arr.reduce((a, c) => a + c.saldo, 0);
    return {
      total: sum(pendientes),
      porVencer: sum(pendientes.filter((c) => c.dias === null || c.dias >= 0)),
      vencida: sum(pendientes.filter((c) => c.dias !== null && c.dias < 0)),
      criticas: sum(pendientes.filter((c) => c.dias !== null && c.dias < -30))
    };
  }, [pendientes]);

  const visibles = useMemo(() => {
    const base = filtro === 'saldadas'
      ? cuentas.filter((c) => c.saldada)
      : pendientes.filter((c) => {
          if (filtro === 'vencidas') return c.dias !== null && c.dias < 0;
          if (filtro === 'criticas') return c.dias !== null && c.dias < -30;
          if (filtro === 'porvencer') return c.dias === null || c.dias >= 0;
          return true;
        });
    const q = busqueda.trim().toLowerCase();
    return base
      .filter((c) => !q || `${c.clienteNombre} ${c.numeroDoc} ${c.numeroFactura} ${c.numeroCotizacion}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const da = a.dias === null ? 99999 : a.dias;
        const db = b.dias === null ? 99999 : b.dias;
        return da === db ? b.saldo - a.saldo : da - db;
      });
  }, [cuentas, pendientes, filtro, busqueda]);

  // La cuenta abierta en el modal de abonos, recalculada en vivo tras cambios.
  const cuentaAbonos = useMemo(
    () => (abonosDe ? cuentas.find((c) => c.id === abonosDe.id) || abonosDe : null),
    [abonosDe, cuentas]
  );

  const confirmarEliminar = async () => {
    const res = await eliminarCarteraManual(aEliminar.id);
    setAEliminar(null);
    if (!res.ok) return toast.error('No se pudo eliminar', { description: res.error });
    toast.success('Cuenta eliminada'); reload();
  };

  const exportar = () => {
    const cols = ['Factura', 'Cotizacion', 'Cliente', 'Doc', 'Deuda', 'Abonado', 'Saldo', 'Fecha factura', 'Vence', 'Dias', 'Estado', 'Saldada', 'Comentarios'];
    const rows = visibles.map((c) => [
      c.numeroFactura, c.numeroCotizacion, c.clienteNombre, c.numeroDoc, c.monto, c.abonado, c.saldo,
      c.fechaFactura || '', c.fechaVencimiento || '', c.dias ?? '', c.semaforo.label,
      c.saldada ? 'SI' : 'NO', c.notas
    ]);
    const csv = [cols, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `cartera_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-xs text-fg-muted">
          {pendientes.length} {pendientes.length === 1 ? 'cuenta pendiente' : 'cuentas pendientes'}
        </p>
        <div className="flex items-center gap-2">
          {puedeGestionar && (
            <button onClick={() => setEditando(null)} className="btn-primary text-[11px]">
              <Plus className="w-3.5 h-3.5" /> Agregar cuenta por cobrar
            </button>
          )}
          <button onClick={exportar} className="btn-ghost text-[11px]" disabled={visibles.length === 0}>
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total por cobrar" valor={money(kpis.total)} Icon={Banknote} color="brand" />
        <KpiCard label="Por vencer" valor={money(kpis.porVencer)} Icon={Clock} color="indigo" />
        <KpiCard label="Vencida" valor={money(kpis.vencida)} Icon={TrendingDown} color="warning" />
        <KpiCard label="Crítica (+30d)" valor={money(kpis.criticas)} Icon={AlertCircle} color="danger" />
      </div>

      <div className="card p-3 flex items-center flex-wrap gap-2">
        <div className="flex gap-1.5 flex-wrap">
          {FILTROS_COBRAR.map((f) => (
            <button key={f.key} onClick={() => setFiltro(f.key)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition border ${
                filtro === f.key ? 'bg-brand text-white border-brand' : 'bg-surface border-border hover:border-border-strong'}`}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Cliente, NIT, factura o cotización..."
            className="w-full pl-7 pr-2.5 py-1.5 rounded-full border border-border bg-surface text-[11px]" />
        </div>
      </div>

      {visibles.length === 0 ? (
        <div className="card p-10 text-center">
          <Users className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">
            {manuales.length === 0 ? 'Aún no hay cuentas por cobrar' : 'Sin resultados para este filtro'}
          </div>
          <div className="text-xs text-fg-muted">
            {manuales.length === 0 && puedeGestionar
              ? 'Carga las deudas actuales con “Agregar cuenta por cobrar”.'
              : 'Cambia el filtro o la búsqueda.'}
          </div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {visibles.map((c) => (
            <FilaCobrar key={c.id} cuenta={c} puedeGestionar={puedeGestionar}
              onAbonos={() => setAbonosDe(c)} onEditar={() => setEditando(c)} onEliminar={() => setAEliminar(c)}
              onEstadoCuenta={() => setEstadoDe(c)} />
          ))}
        </div>
      )}

      <ModalCarteraManual
        open={editando !== undefined}
        cuenta={editando || null}
        currentUser={currentUser}
        clientesCredito={clientesCredito}
        comerciales={comerciales}
        onClose={() => setEditando(undefined)}
        onGuardado={reload}
      />
      <ModalAbonosCartera
        open={!!abonosDe}
        cuenta={cuentaAbonos}
        abonos={abonosDe ? (abonosMap[abonosDe.id] || []) : []}
        currentUser={currentUser}
        onClose={() => setAbonosDe(null)}
        onCambio={reload}
      />
      <ModalEstadoCuenta
        open={!!estadoDe}
        cuenta={estadoDe}
        onClose={() => setEstadoDe(null)}
      />
      <Confirm open={!!aEliminar} onCancel={() => setAEliminar(null)} onConfirm={confirmarEliminar}
        title={aEliminar ? `¿Eliminar la cuenta de ${aEliminar.clienteNombre}?` : ''}
        description="Esta acción no se puede deshacer (borra también sus abonos)." confirmLabel="Eliminar" tone="danger" />
    </div>
  );
}

function FilaCobrar({ cuenta, puedeGestionar, onAbonos, onEditar, onEliminar, onEstadoCuenta }) {
  const { semaforo: s, monto, abonado, saldo, saldada, fechaVencimiento } = cuenta;
  const tel = (cuenta.telefono || '').replace(/\D/g, '');
  const whatsapp = tel ? `https://wa.me/57${tel}?text=${encodeURIComponent(`Hola ${cuenta.contactoNombre || cuenta.clienteNombre}, te escribo de Decolounge sobre tu saldo pendiente.`)}` : null;
  const ref = cuenta.numeroFactura || cuenta.numeroCotizacion || cuenta.concepto || 'Cuenta';

  return (
    <div className="p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap">
      <div className={`w-2.5 h-2.5 rounded-full ${s.dot} flex-shrink-0`} />
      <button onClick={onAbonos} className="flex-1 min-w-0 text-left">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">{ref}</span>
          {saldada
            ? <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30">Saldada</span>
            : <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${s.chip}`}>{s.label}</span>}
          {cuenta.porValidar > 0 && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300 border-sky-200 dark:border-sky-500/30">
              {cuenta.porValidar} por validar
            </span>
          )}
          {cuenta.recordatorioFecha && (() => {
            const dr = diasHasta(cuenta.recordatorioFecha);
            const due = dr !== null && dr <= 0;
            if (dr !== null && dr > 7) return null; // solo mostramos si es pronto/hoy/vencido
            return (
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${
                due ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                    : 'bg-stone-100 text-stone-700 dark:bg-stone-700/40 dark:text-stone-300 border-stone-300 dark:border-stone-600'}`}
                title={cuenta.recordatorioNota || 'Recordatorio de cobro'}>
                <Bell className="w-3 h-3" /> {dr === 0 ? 'Recordar hoy' : due ? `Recordar (${-dr}d)` : `Recordar en ${dr}d`}
              </span>
            );
          })()}
        </div>
        <div className="text-[13px] font-semibold truncate mt-1">{cuenta.clienteNombre}</div>
        <div className="text-[11px] text-fg-muted truncate">
          {cuenta.contactoNombre || cuenta.numeroDoc || '—'}{fechaVencimiento ? ` · paga ${fmtFechaCorta(fechaVencimiento)}` : ''}
          {cuenta.notas ? ` · ${cuenta.notas}` : ''}
        </div>
      </button>

      <div className="text-right flex-shrink-0">
        <div className="text-[10px] text-fg-subtle uppercase tracking-wider">Saldo</div>
        <div className={`text-base font-bold tabular-nums ${saldada ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>{money(saldo)}</div>
        {abonado > 0 && !saldada && <div className="text-[10px] text-fg-muted">de {money(monto)}</div>}
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {whatsapp && !saldada && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
            className="btn-icon hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400" title="Cobrar por WhatsApp">
            <MessageCircle className="w-3.5 h-3.5" />
          </a>
        )}
        <button onClick={onEstadoCuenta} className="btn-icon" title="Estado de cuenta del cliente">
          <FileText className="w-3.5 h-3.5" />
        </button>
        {puedeGestionar && (
          <>
            <button onClick={onAbonos} className="btn-icon hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400" title="Abonos / registrar pago">
              <Wallet className="w-3.5 h-3.5" />
            </button>
            <button onClick={onEditar} className="btn-icon" title="Editar / gestión"><Pencil className="w-3.5 h-3.5" /></button>
            <button onClick={onEliminar} className="btn-icon hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400" title="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
          </>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// PESTAÑA 2 · Clientes con crédito (Hoja 1 del Excel)
// =====================================================================
const FILTROS_CRED = [
  { key: 'todos',      label: 'Todos' },
  { key: 'al_dia',     label: 'Al día' },
  { key: 'en_proceso', label: 'En proceso' },
  { key: 'suspendido', label: 'Suspendidos' }
];

function TabClientesCredito({ currentUser, puedeGestionar }) {
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [editando, setEditando] = useState(undefined);
  const [aQuitar, setAQuitar] = useState(null);

  const reload = async () => setClientes(await fetchClientes());
  useEffect(() => { reload(); }, []);

  // "Quitar de cartera" = marcar sin_credito (sale de este listado). NO borra
  // el cliente del maestro; sigue existiendo para cotizaciones, etc.
  const confirmarQuitar = async () => {
    // Enviamos el cliente completo y solo cambiamos el estado: actualizarCliente
    // arma la fila entera, así que un objeto parcial nulearía razon_social, etc.
    const res = await actualizarCliente(aQuitar.id, { ...aQuitar, estadoCredito: 'sin_credito' }, currentUser, 'Quitado del listado de cartera');
    setAQuitar(null);
    if (!res.ok) return toast.error('No se pudo quitar', { description: res.error });
    toast.success('Cliente quitado de cartera'); reload();
  };

  // Solo los que tienen crédito (entran automáticamente desde el maestro).
  const conCredito = useMemo(
    () => clientes.filter((c) => c.estadoCredito && c.estadoCredito !== 'sin_credito'),
    [clientes]
  );

  const kpis = useMemo(() => ({
    total: conCredito.length,
    alDia: conCredito.filter((c) => c.estadoCredito === 'al_dia').length,
    suspendidos: conCredito.filter((c) => c.estadoCredito === 'suspendido').length,
    cupo: conCredito.filter((c) => c.estadoCredito === 'al_dia').reduce((a, c) => a + (Number(c.montoAprobado) || 0), 0)
  }), [conCredito]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return conCredito
      .filter((c) => filtro === 'todos' || c.estadoCredito === filtro)
      .filter((c) => !q || `${c.razonSocial} ${c.numeroDoc}`.toLowerCase().includes(q))
      .sort((a, b) => (a.razonSocial || '').localeCompare(b.razonSocial || ''));
  }, [conCredito, filtro, busqueda]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-xs text-fg-muted">
          {conCredito.length} {conCredito.length === 1 ? 'cliente con crédito' : 'clientes con crédito'} · entran solos al crearse con crédito
        </p>
        {puedeGestionar && (
          <button onClick={() => setEditando(null)} className="btn-primary text-[11px]">
            <Plus className="w-3.5 h-3.5" /> Agregar cliente con crédito
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Con crédito" valor={kpis.total} Icon={ShieldCheck} color="brand" />
        <KpiCard label="Al día" valor={kpis.alDia} Icon={CheckCircle2} color="success" />
        <KpiCard label="Suspendidos" valor={kpis.suspendidos} Icon={XCircle} color="danger" />
        <KpiCard label="Cupo aprobado" valor={money(kpis.cupo)} Icon={Banknote} color="indigo" />
      </div>

      <div className="card p-3 flex items-center flex-wrap gap-2">
        <div className="flex gap-1.5 flex-wrap">
          {FILTROS_CRED.map((f) => (
            <button key={f.key} onClick={() => setFiltro(f.key)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition border ${
                filtro === f.key ? 'bg-brand text-white border-brand' : 'bg-surface border-border hover:border-border-strong'}`}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Cliente o NIT..." className="w-full pl-7 pr-2.5 py-1.5 rounded-full border border-border bg-surface text-[11px]" />
        </div>
      </div>

      {visibles.length === 0 ? (
        <div className="card p-10 text-center">
          <ShieldCheck className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">
            {conCredito.length === 0 ? 'Aún no hay clientes con crédito' : 'Sin resultados para este filtro'}
          </div>
          <div className="text-xs text-fg-muted">
            {conCredito.length === 0 && puedeGestionar
              ? 'Agrégalos con “Agregar cliente con crédito”, o aparecerán solos al crearse con crédito.'
              : 'Cambia el filtro o la búsqueda.'}
          </div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {visibles.map((c) => (
            <FilaCredito key={c.id} cliente={c} puedeGestionar={puedeGestionar}
              onEditar={() => puedeGestionar && setEditando(c)} onQuitar={() => setAQuitar(c)} />
          ))}
        </div>
      )}

      <ModalCreditoCliente
        open={editando !== undefined}
        cliente={editando || null}
        currentUser={currentUser}
        onClose={() => setEditando(undefined)}
        onGuardado={reload}
      />
      <Confirm
        open={!!aQuitar}
        onCancel={() => setAQuitar(null)}
        onConfirm={confirmarQuitar}
        title={aQuitar ? `¿Quitar a ${aQuitar.razonSocial} de cartera?` : ''}
        description="Saldrá del listado de clientes con crédito (queda como “sin crédito”). El cliente NO se borra del maestro; podrás volver a darle crédito cuando quieras."
        confirmLabel="Quitar de cartera"
        tone="danger"
      />
    </div>
  );
}

function FilaCredito({ cliente: c, onEditar, onQuitar, puedeGestionar }) {
  const est = ESTADO_CREDITO[c.estadoCredito] || ESTADO_CREDITO.sin_credito;
  const diasVence = c.fechaVencimientoCredito ? diasHasta(c.fechaVencimientoCredito) : null;
  const tel = (c.contactoCarteraTelefono || c.contactoPrincipalTelefono || '').replace(/\D/g, '');
  const whatsapp = tel ? `https://wa.me/57${tel}` : null;

  return (
    <div className="p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap">
      <button onClick={onEditar} className="flex-1 min-w-0 text-left">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${est.className}`}>{est.label}</span>
          {!c.documentosAlDia && (
            <span className="text-[10px] px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30">Docs pendientes</span>
          )}
          {diasVence !== null && diasVence < 30 && (
            <span className={`text-[10px] ${diasVence < 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {diasVence < 0 ? `crédito vencido hace ${-diasVence}d` : `crédito vence en ${diasVence}d`}
            </span>
          )}
        </div>
        <div className="text-[13px] font-semibold truncate mt-1">{c.razonSocial || 'Sin nombre'}</div>
        <div className="text-[11px] text-fg-muted truncate">
          {c.tipoDoc} {c.numeroDoc}
          {c.contactoCarteraNombre ? ` · ${c.contactoCarteraNombre}` : ''}
          {c.nivelRiesgo ? ` · riesgo ${c.nivelRiesgo}` : ''}
          {c.comentarios ? ` · ${c.comentarios}` : ''}
        </div>
      </button>

      <div className="text-right flex-shrink-0">
        <div className="text-[10px] text-fg-subtle uppercase tracking-wider">Cupo</div>
        <div className="text-base font-bold tabular-nums text-[#4D23B8] dark:text-purple-300">
          {c.montoAprobado ? money(c.montoAprobado) : '—'}
        </div>
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
            className="btn-icon hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400" title="WhatsApp">
            <MessageCircle className="w-3.5 h-3.5" />
          </a>
        )}
        {puedeGestionar && (
          <>
            <button onClick={onEditar} className="btn-icon" title="Gestionar crédito"><Pencil className="w-3.5 h-3.5" /></button>
            <button onClick={(e) => { e.stopPropagation(); onQuitar(); }} className="btn-icon hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400" title="Quitar de cartera (no borra el cliente)">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
