import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowDownUp, CheckCircle2, ChevronRight, Clock, FileText,
  Landmark, Pause, Search, ShieldCheck, Wallet, X, XCircle
} from 'lucide-react';
import { ConciliacionBancaria } from './ConciliacionBancaria.jsx';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { fmtFechaCorta, fmtFechaLarga, money } from '../../utils/format.js';
import { resolverPago } from '../../data/pagos.js';
import { fetchAbonosPendientes, aplicarAbono, rechazarAbono } from '../../data/carteraManual.js';
import { audit } from '../../data/audit.js';

const FILTROS = [
  { key: 'pendiente', label: 'Pendientes',     color: 'amber' },
  { key: 'rechazado', label: 'Rechazados',     color: 'red' },
  { key: 'validado',  label: 'Validados',      color: 'emerald' }
];

export function ValidacionPagosView({ events, currentUser, reloadEvents }) {
  const [modo, setModo] = useState('eventos'); // 'eventos' | 'cartera'
  const [filtro, setFiltro] = useState('pendiente');
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState('desc'); // 'desc' = más nuevos primero, 'asc' = más antiguos primero
  const [pagoEnAccion, setPagoEnAccion] = useState(null); // { pago, ev, accion }

  // Aplanar todos los pagos de todos los events
  const pagosAplanados = useMemo(() => {
    const out = [];
    (events || []).forEach((ev) => {
      (ev.pagos || []).forEach((p) => {
        out.push({ pago: p, ev });
      });
    });
    return out;
  }, [events]);

  const conteos = useMemo(() => {
    const c = { pendiente: 0, validado: 0, rechazado: 0 };
    pagosAplanados.forEach(({ pago }) => {
      let estado = pago.estado || (pago.validado ? 'validado' : 'pendiente');
      // Legacy: pagos que estaban en_espera ahora vuelven a pendiente
      if (estado === 'en_espera') estado = 'pendiente';
      if (c[estado] !== undefined) c[estado]++;
    });
    return c;
  }, [pagosAplanados]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return pagosAplanados
      .filter(({ pago }) => {
        const estado = pago.estado || (pago.validado ? 'validado' : 'pendiente');
        return estado === filtro;
      })
      .filter(({ ev }) => {
        if (!q) return true;
        return `${ev.numeroEvento}-${ev.version || 1} ${ev.razonSocial || ''} ${ev.contactoNombre || ''}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const cmp = a.pago.fecha < b.pago.fecha ? -1 : a.pago.fecha > b.pago.fecha ? 1 : 0;
        return orden === 'asc' ? cmp : -cmp;
      });
  }, [pagosAplanados, filtro, busqueda, orden]);

  const ejecutarAccion = async (estado, motivo) => {
    if (!pagoEnAccion) return { ok: false, error: 'No hay pago seleccionado' };
    const { pago, ev } = pagoEnAccion;
    const res = await resolverPago(pago.id, estado, motivo, currentUser);
    if (res.ok) {
      audit({
        modulo: 'pagos',
        accion: estado === 'validado' ? 'validar' : 'rechazar',
        entidadTipo: 'pago',
        entidadId: pago.id,
        antes: { estado: pago.estado || 'pendiente' },
        despues: { estado, motivo, monto: pago.monto, cotizacion: `${ev.numeroEvento}-${ev.version || 1}` }
      }, currentUser);
      await reloadEvents();
      setPagoEnAccion(null);
      return { ok: true };
    }
    // Error: lo devolvemos para que el modal lo muestre
    console.error('[ValidacionPagos] resolverPago falló:', res);
    return res;
  };

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader
        title="Validación de pagos"
        subtitle="Revisa los soportes contra el banco y aprueba, rechaza o deja en espera"
        eyebrow={<><ShieldCheck className="w-3.5 h-3.5" /> Contabilidad</>}
      />

      {/* Origen del pago: eventos (portal) o abonos de cartera (comercial) */}
      <div className="flex gap-2 border-b border-border mb-5">
        <button onClick={() => setModo('eventos')}
          className={`px-4 py-2 text-sm font-semibold flex items-center gap-2 border-b-2 -mb-px transition ${modo === 'eventos' ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'}`}>
          <ShieldCheck className="w-4 h-4" /> Pagos de eventos
        </button>
        <button onClick={() => setModo('cartera')}
          className={`px-4 py-2 text-sm font-semibold flex items-center gap-2 border-b-2 -mb-px transition ${modo === 'cartera' ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'}`}>
          <Wallet className="w-4 h-4" /> Abonos de cartera
        </button>
        <button onClick={() => setModo('conciliacion')}
          className={`px-4 py-2 text-sm font-semibold flex items-center gap-2 border-b-2 -mb-px transition ${modo === 'conciliacion' ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'}`}>
          <Landmark className="w-4 h-4" /> Conciliación bancaria
        </button>
      </div>

      {modo === 'cartera' && <AbonosCarteraInbox currentUser={currentUser} />}
      {modo === 'conciliacion' && <ConciliacionBancaria />}

      {modo === 'eventos' && (<>
      {/* Filtros con contadores */}
      <div className="card p-3 mb-5 flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFiltro(f.key)}
            className={`px-3 py-2 rounded-full text-xs font-semibold border transition flex items-center gap-2 ${
              filtro === f.key
                ? `bg-${f.color}-100 dark:bg-${f.color}-500/20 text-${f.color}-800 dark:text-${f.color}-300 border-${f.color}-300 dark:border-${f.color}-500/40`
                : 'bg-surface-sunken text-fg-muted border-border hover:border-brand/30'
            }`}
          >
            {f.label}
            <span className="bg-surface px-1.5 py-0.5 rounded-full font-mono text-[10px]">
              {conteos[f.key] || 0}
            </span>
          </button>
        ))}
      </div>

      {/* Buscador + orden */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por cotización, cliente o contacto…"
            className="input pl-9 w-full"
          />
          {busqueda && (
            <button
              onClick={() => setBusqueda('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-fg-subtle hover:text-fg"
              title="Limpiar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          onClick={() => setOrden((o) => (o === 'asc' ? 'desc' : 'asc'))}
          className="px-3 py-2 rounded-xl text-xs font-semibold border border-border bg-surface-sunken text-fg-muted hover:border-brand/30 flex items-center gap-2 justify-center flex-shrink-0"
          title="Cambiar orden por fecha de pago"
        >
          <ArrowDownUp className="w-3.5 h-3.5" />
          {orden === 'desc' ? 'Más nuevos primero' : 'Más antiguos primero'}
        </button>
      </div>

      {/* Lista de pagos */}
      {filtrados.length === 0 ? (
        <EmptyState
          icon={busqueda ? Search : CheckCircle2}
          title={busqueda
            ? 'Sin resultados'
            : filtro === 'pendiente' ? '¡Todo al día!' : 'Sin pagos en este estado'}
          description={busqueda
            ? 'Ningún pago coincide con tu búsqueda en este estado.'
            : filtro === 'pendiente'
            ? 'No hay pagos pendientes de validación.'
            : 'Cuando un pago pase a este estado, aparecerá acá.'}
        />
      ) : (
        <ul className="space-y-3">
          {filtrados.map(({ pago, ev }) => (
            <PagoRow
              key={pago.id}
              pago={pago}
              ev={ev}
              onAccion={(accion) => setPagoEnAccion({ pago, ev, accion })}
            />
          ))}
        </ul>
      )}

      {pagoEnAccion && (
        <ModalAccionPago
          accion={pagoEnAccion.accion}
          pago={pagoEnAccion.pago}
          ev={pagoEnAccion.ev}
          onCancel={() => setPagoEnAccion(null)}
          onConfirm={ejecutarAccion}
        />
      )}
      </>)}
    </div>
  );
}

// =====================================================================
// Bandeja de abonos de cartera por validar (los sube el comercial)
// =====================================================================
function AbonosCarteraInbox({ currentUser }) {
  const [pendientes, setPendientes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [rechazando, setRechazando] = useState(null); // abono a rechazar
  const [motivo, setMotivo] = useState('');

  const reload = async () => {
    setCargando(true);
    setPendientes(await fetchAbonosPendientes());
    setCargando(false);
  };
  useEffect(() => { reload(); }, []);

  const aprobar = async (a) => {
    const res = await aplicarAbono(a.id, a.carteraId, currentUser);
    if (!res.ok) return toast.error('No se pudo aplicar', { description: res.error });
    toast.success('Abono aplicado · baja el saldo del cliente');
    reload();
  };
  const confirmarRechazo = async () => {
    const a = rechazando;
    const res = await rechazarAbono(a.id, a.carteraId, motivo.trim() || null, currentUser);
    setRechazando(null); setMotivo('');
    if (!res.ok) return toast.error('No se pudo rechazar', { description: res.error });
    toast.success('Abono rechazado'); reload();
  };

  if (cargando) return <div className="card p-8 text-center text-[12px] text-fg-muted">Cargando…</div>;
  if (pendientes.length === 0) {
    return (
      <EmptyState icon={CheckCircle2} title="Sin abonos por validar"
        description="Cuando el comercial suba un pago de un cliente, aparecerá aquí para que lo revises contra el banco." />
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {pendientes.map((a) => (
          <li key={a.id} className="card p-4">
            <div className="flex items-start gap-4">
              {a.soporte ? (
                <a href={a.soporte} target="_blank" rel="noopener noreferrer"
                  className="w-20 h-20 rounded-lg overflow-hidden bg-surface-sunken flex-shrink-0 border border-border hover:border-brand/40">
                  <img src={a.soporte} alt="" className="w-full h-full object-cover" />
                </a>
              ) : (
                <div className="w-20 h-20 rounded-lg bg-surface-sunken flex items-center justify-center flex-shrink-0 border border-dashed border-border">
                  <FileText className="w-6 h-6 text-fg-subtle" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap mb-1">
                  <span className="text-2xl font-bold font-mono">{money(a.monto)}</span>
                  {a.metodo && <span className="chip bg-surface-sunken text-fg-muted border-border">{a.metodo}</span>}
                </div>
                <div className="text-xs text-fg-muted space-y-0.5">
                  <div><strong>{a.cuenta?.clienteNombre || 'Cliente'}</strong>
                    {a.cuenta?.numeroFactura ? ` · FAC ${a.cuenta.numeroFactura}` : a.cuenta?.numeroCotizacion ? ` · ${a.cuenta.numeroCotizacion}` : ''}
                  </div>
                  <div className="flex flex-wrap gap-x-3">
                    <span>📅 {fmtFechaCorta(a.fecha)}</span>
                    {a.banco && <span>🏦 {a.banco}</span>}
                    {a.referencia && <span>Ref: <span className="font-mono">{a.referencia}</span></span>}
                  </div>
                  {a.cuenta && <div className="text-[11px]">Deuda de la cuenta: <strong>{money(a.cuenta.monto)}</strong></div>}
                  {a.notas && <div className="text-[11px] text-fg-subtle italic">📝 {a.notas}</div>}
                </div>
              </div>
              <div className="flex flex-col gap-1.5 flex-shrink-0">
                <button onClick={() => aprobar(a)} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-full flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Aplicar
                </button>
                <button onClick={() => { setRechazando(a); setMotivo(''); }} className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-full flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5" /> Rechazar
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {rechazando && (
        <Modal open onClose={() => setRechazando(null)} title="Rechazar abono"
          subtitle={`${rechazando.cuenta?.clienteNombre || ''} · ${money(rechazando.monto)}`}>
          <div className="space-y-4">
            <Fld label="Motivo (obligatorio)" required>
              <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3}
                placeholder="ej. La plata no entró al banco" className="input resize-none" />
            </Fld>
            <div className="flex justify-end gap-2">
              <button onClick={() => setRechazando(null)} className="btn-ghost">Cancelar</button>
              <button onClick={confirmarRechazo} disabled={!motivo.trim()}
                className="px-4 py-2 rounded-full text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50">
                Rechazar
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function PagoRow({ pago, ev, onAccion }) {
  const estado = pago.estado || (pago.validado ? 'validado' : 'pendiente');

  return (
    <li className="card p-4">
      <div className="flex items-start gap-4">
        {/* Foto soporte */}
        {pago.foto ? (
          <a
            href={pago.foto}
            target="_blank"
            rel="noopener noreferrer"
            className="w-20 h-20 rounded-lg overflow-hidden bg-surface-sunken flex-shrink-0 border border-border hover:border-brand/40 transition"
            title="Ver soporte completo"
          >
            <img src={pago.foto} alt="" className="w-full h-full object-cover" />
          </a>
        ) : (
          <div className="w-20 h-20 rounded-lg bg-surface-sunken flex items-center justify-center flex-shrink-0 border border-dashed border-border">
            <FileText className="w-6 h-6 text-fg-subtle" />
          </div>
        )}

        {/* Datos */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap mb-1">
            <span className="text-2xl font-bold font-mono">{money(pago.monto)}</span>
            <span className="chip bg-surface-sunken text-fg-muted border-border">{pago.metodo}</span>
            <EstadoChip estado={estado} />
          </div>
          <div className="text-xs text-fg-muted space-y-0.5">
            <div className="flex flex-wrap gap-x-3">
              <span><strong>Cotización:</strong> <span className="font-mono">{ev.numeroEvento}-{ev.version || 1}</span> · {ev.razonSocial || 'Sin nombre'}</span>
            </div>
            <div className="flex flex-wrap gap-x-3">
              <span>📅 Fecha del pago: <strong>{fmtFechaCorta(pago.fecha)}</strong></span>
              {pago.banco && <span>🏦 {pago.banco}</span>}
              {pago.referencia && <span>Ref: <span className="font-mono">{pago.referencia}</span></span>}
            </div>
            {pago.notas && (
              <div className="text-[11px] text-fg-subtle italic">📝 {pago.notas}</div>
            )}
            {estado === 'validado' && pago.fechaValidacion && (
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                ✓ Validado · {fmtFechaLarga(pago.fechaValidacion)}
              </div>
            )}
            {pago.motivoResolucion && (
              <div className="text-[11px] text-fg-subtle">📌 {pago.motivoResolucion}</div>
            )}
          </div>
        </div>

        {/* Acciones — sólo aprobar o rechazar */}
        {(estado === 'pendiente' || estado === 'en_espera') && (
          <div className="flex flex-col gap-1.5 flex-shrink-0">
            <button onClick={() => onAccion('validado')} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-full flex items-center gap-1 transition">
              <ShieldCheck className="w-3.5 h-3.5" /> Aprobar
            </button>
            <button onClick={() => onAccion('rechazado')} className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-full flex items-center gap-1 transition">
              <XCircle className="w-3.5 h-3.5" /> Rechazar
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

function EstadoChip({ estado }) {
  const map = {
    pendiente: { label: 'Pendiente',  icon: Clock,         className: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40' },
    validado:  { label: 'Validado',   icon: ShieldCheck,   className: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40' },
    rechazado: { label: 'Rechazado',  icon: XCircle,       className: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40' },
    en_espera: { label: 'En espera',  icon: Pause,         className: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/40' }
  }[estado] || { label: estado, icon: AlertTriangle, className: '' };
  const Icon = map.icon;
  return (
    <span className={`chip ${map.className}`}>
      <Icon className="w-3 h-3" /> {map.label}
    </span>
  );
}

function ModalAccionPago({ accion, pago, ev, onCancel, onConfirm }) {
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const config = {
    validado: { title: 'Aprobar pago',  subtitle: 'Confirma que viste la plata en el banco', cta: 'Aprobar pago', color: 'emerald', requiereMotivo: false },
    rechazado: { title: 'Rechazar pago', subtitle: 'El soporte no es válido o no entró al banco', cta: 'Rechazar', color: 'red', requiereMotivo: true }
  }[accion];

  const submit = async () => {
    setErr('');
    if (config.requiereMotivo && !motivo.trim()) return;
    setBusy(true);
    const res = await onConfirm(accion, motivo.trim() || null);
    setBusy(false);
    if (res && !res.ok) {
      setErr(res.error || 'No se pudo procesar el pago');
    }
  };

  return (
    <Modal open onClose={onCancel} title={config.title} subtitle={config.subtitle}>
      <div className="space-y-4">
        <div className="card p-3 bg-surface-sunken/40">
          <div className="text-xs text-fg-muted mb-1">Cotización</div>
          <div className="text-sm font-bold">{ev.numeroEvento}-{ev.version || 1} · {ev.razonSocial}</div>
          <div className="mt-2 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-fg-muted">Monto</div>
              <div className="font-mono font-bold">{money(pago.monto)}</div>
            </div>
            <div>
              <div className="text-fg-muted">Banco · Ref</div>
              <div className="font-mono">{pago.banco || '—'} · {pago.referencia || '—'}</div>
            </div>
          </div>
        </div>

        <Fld
          label={config.requiereMotivo ? 'Motivo (obligatorio)' : 'Notas (opcional)'}
          required={config.requiereMotivo}
        >
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={3}
            placeholder={
              accion === 'rechazado'
                ? 'ej. La plata no entró al banco — soporte falso'
                : ''
            }
            className="input resize-none"
          />
        </Fld>

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-300 dark:border-red-500/40 rounded-lg p-3 text-xs text-red-800 dark:text-red-300">
            <strong>No se pudo guardar:</strong> {err}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onCancel} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button
            onClick={submit}
            disabled={busy || (config.requiereMotivo && !motivo.trim())}
            className={`px-4 py-2 rounded-full text-xs font-bold text-white transition ${
              accion === 'validado' ? 'bg-emerald-600 hover:bg-emerald-700' :
              'bg-red-600 hover:bg-red-700'
            } disabled:opacity-50`}
          >
            {busy ? 'Guardando...' : config.cta}
          </button>
        </div>
      </div>
    </Modal>
  );
}
