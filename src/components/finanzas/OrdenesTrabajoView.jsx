import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2, ChevronRight, ClipboardList, Download, ExternalLink, Loader2, Search, XCircle
} from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { money, fmtFechaLarga } from '../../utils/format.js';
import {
  ESTADOS_OT, MARGEN_MINIMO, fetchOTs, aprobarOT, rechazarOT
} from '../../data/ordenesTrabajo.js';
import { descargarOTProveedorPDF } from './pdfOTProveedor.js';

const ROLES_APRUEBA = ['coord_admin_control', 'gerencia_general'];

const TABS = [
  { key: 'pendiente_cac', label: 'Por aprobar' },
  { key: 'aprobada', label: 'Aprobadas' },
  { key: 'rechazada', label: 'Rechazadas' },
  { key: 'todas', label: 'Todas' }
];

export function OrdenesTrabajoView({ currentUser }) {
  const [ots, setOts] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState('pendiente_cac');
  const [busqueda, setBusqueda] = useState('');
  const [activa, setActiva] = useState(null);

  const puedeAprobar = ROLES_APRUEBA.includes(currentUser?.rol);

  const reload = async () => { setCargando(true); setOts(await fetchOTs()); setCargando(false); };
  useEffect(() => { reload(); }, []);

  const pendientes = ots.filter((o) => o.estado === 'pendiente_cac').length;

  const visibles = useMemo(() => {
    let lista = tab === 'todas' ? ots : ots.filter((o) => o.estado === tab);
    if (busqueda) {
      const q = busqueda.toLowerCase();
      lista = lista.filter((o) => `${o.numero} ${o.proveedorNombre} ${o.numeroEvento} ${o.concepto}`.toLowerCase().includes(q));
    }
    return lista;
  }, [ots, tab, busqueda]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-serif font-semibold tracking-tight">Órdenes de trabajo</h1>
        <p className="text-xs text-fg-muted mt-0.5">
          OT a proveedores externos · el comercial solicita, CAC aprueba viendo el margen real
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1.5">Por aprobar</div>
          <div className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">{pendientes}</div>
        </div>
      </div>

      <div className="flex items-center flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => {
          const count = t.key === 'pendiente_cac' ? pendientes : null;
          const act = tab === t.key;
          return (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-2 text-[12px] font-semibold transition border-b-2 -mb-px flex items-center gap-1.5 ${act ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'}`}>
              {t.label}
              {count !== null && count > 0 && <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${act ? 'bg-brand/15 text-brand' : 'bg-surface-sunken text-fg-muted'}`}>{count}</span>}
            </button>
          );
        })}
      </div>

      <div className="relative max-w-md">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
        <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="N° OT, proveedor, evento..."
          className="w-full pl-9 pr-3 py-1.5 rounded-full border border-border bg-surface text-[11px]" />
      </div>

      {cargando ? (
        <div className="card p-12 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" /><div className="text-[12px] text-fg-muted">Cargando OTs...</div></div>
      ) : visibles.length === 0 ? (
        <div className="card p-10 text-center">
          <ClipboardList className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Sin órdenes de trabajo para mostrar</div>
          <div className="text-xs text-fg-muted">Cuando un comercial solicite una OT, aparecerá acá.</div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {visibles.map((o) => <FilaOT key={o.id} o={o} onAbrir={() => setActiva(o)} />)}
        </div>
      )}

      {activa && (
        <ModalRevisarOT
          ot={activa}
          currentUser={currentUser}
          puedeAprobar={puedeAprobar}
          onClose={() => setActiva(null)}
          onAccion={async () => { await reload(); setActiva(null); }}
        />
      )}
    </div>
  );
}

function FilaOT({ o, onAbrir }) {
  const meta = ESTADOS_OT[o.estado] || ESTADOS_OT.pendiente_cac;
  const margenOk = o.margenPct >= MARGEN_MINIMO;
  return (
    <button onClick={onAbrir} className="w-full text-left p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap">
      <div className={`w-2.5 h-2.5 rounded-full ${meta.dot} flex-shrink-0`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-0.5">
          <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">{o.numero}</span>
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>{meta.label}</span>
        </div>
        <div className="text-[12px] font-semibold truncate">{o.proveedorNombre}</div>
        <div className="text-[10px] text-fg-muted">Cotización {o.numeroEvento}-{o.versionCotizacion}{o.concepto ? ` · ${o.concepto.slice(0, 50)}` : ''}</div>
      </div>
      <div className="text-right flex-shrink-0">
        <div className="text-[13px] font-bold tabular-nums">{money(o.totalCompra)}</div>
        <div className={`text-[10px] font-semibold ${margenOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>Margen {o.margenPct}%</div>
      </div>
      <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
    </button>
  );
}

function ModalRevisarOT({ ot, currentUser, puedeAprobar, onClose, onAccion }) {
  const meta = ESTADOS_OT[ot.estado] || ESTADOS_OT.pendiente_cac;
  const margenOk = ot.margenPct >= MARGEN_MINIMO;
  const esSolicitante = ot.creadoPor && currentUser?.id && ot.creadoPor === currentUser.id;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [excepcion, setExcepcion] = useState('');

  const aprobar = async () => {
    setErr('');
    if (!margenOk && !excepcion.trim()) { setErr(`Margen ${ot.margenPct}% < ${MARGEN_MINIMO}%. Escribe la justificación de la excepción.`); return; }
    setBusy(true);
    const res = await aprobarOT(ot, currentUser, { excepcion: !margenOk, motivo: excepcion });
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    toast.success(`OT ${ot.numero} aprobada`);
    onAccion?.();
  };

  const rechazar = async () => {
    setErr('');
    if (!motivo.trim()) { setErr('Indica el motivo'); return; }
    setBusy(true);
    const res = await rechazarOT(ot, motivo, currentUser);
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    toast.success('OT rechazada');
    onAccion?.();
  };

  return (
    <Modal open onClose={onClose} size="lg"
      title={<span className="flex items-center gap-2"><ClipboardList className="w-5 h-5 text-brand" /> OT {ot.numero}</span>}
      subtitle={`${ot.proveedorNombre} · Cotización ${ot.numeroEvento}-${ot.versionCotizacion}`}
    >
      <div className="space-y-3 p-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>{meta.label}</span>
          {ot.proveedorCotizacionNum && <span className="text-[11px] text-fg-muted">Cot. proveedor: <strong>{ot.proveedorCotizacionNum}</strong></span>}
        </div>

        {ot.estado === 'aprobada' && (
          <div className="card p-3 border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-between gap-2 flex-wrap">
            <div className="text-[12px]">
              <strong className="text-emerald-700 dark:text-emerald-300">OT aprobada</strong>
              <span className="text-fg-muted"> · descárgala para enviar al proveedor</span>
            </div>
            <button
              onClick={async () => { const r = await descargarOTProveedorPDF(ot); if (!r.ok) toast.error('No se pudo generar el PDF', { description: r.error }); }}
              className="btn-primary text-[11px]"
            >
              <Download className="w-3.5 h-3.5" /> Descargar OT (PDF)
            </button>
          </div>
        )}

        {/* Margen */}
        <div className={`card p-3 ${margenOk ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5' : 'border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5'}`}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><div className="text-[10px] text-fg-muted uppercase">Cliente paga</div><div className="text-[15px] font-bold tabular-nums">{money(ot.totalVenta)}</div></div>
            <div><div className="text-[10px] text-fg-muted uppercase">Proveedor cobra</div><div className="text-[15px] font-bold tabular-nums">{money(ot.totalCompra)}</div></div>
            <div><div className="text-[10px] text-fg-muted uppercase">Margen</div><div className={`text-[15px] font-bold tabular-nums ${margenOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{ot.margenPct}%</div></div>
          </div>
          {!margenOk && <div className="text-[11px] text-red-700 dark:text-red-300 mt-2 text-center">⚠️ Por debajo del {MARGEN_MINIMO}% exigido.</div>}
        </div>

        {/* Renglones */}
        <div className="card overflow-hidden">
          <div className="px-3 py-2 border-b border-border text-[10px] uppercase tracking-wider font-bold text-fg-muted">Ítems tercerizados</div>
          <div className="divide-y divide-border">
            {ot.renglones.map((r, i) => (
              <div key={i} className="p-2.5 flex items-center gap-2 flex-wrap text-[12px]">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{r.nombre}</div>
                  <div className="text-[10px] text-fg-muted">
                    {r.cantidadTercerizada} de {r.cantidadCotizacion} und · venta unit. {money(r.precioUnitarioVenta)}
                    {r.costoUnitarioProveedor ? ` · compra unit. ${money(r.costoUnitarioProveedor)}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-fg-muted">Venta {money(r.totalVenta)}</div>
                  <div className="text-[12px] font-bold tabular-nums">Compra {money(r.costoProveedor)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {ot.cotizacionProveedorUrl && (
          <a href={ot.cotizacionProveedorUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-[12px] text-brand hover:underline">
            <ExternalLink className="w-3.5 h-3.5" /> Ver cotización del proveedor adjunta
          </a>
        )}

        <div className="card p-3 space-y-1 text-[12px]">
          <Linea label="Solicitada por" valor={ot.creadoPorNombre} />
          {ot.fechaRecogida && <Linea label="Recogida" valor={fmtFechaLarga(ot.fechaRecogida)} />}
          {ot.fechaDevolucion && <Linea label="Devolución" valor={fmtFechaLarga(ot.fechaDevolucion)} />}
          {ot.contactoSitio && <Linea label="Contacto en sitio" valor={`${ot.contactoSitio}${ot.contactoSitioCel ? ` · ${ot.contactoSitioCel}` : ''}`} />}
          {ot.estado === 'aprobada' && ot.aprobadoPorNombre && <Linea label="Aprobada por" valor={ot.aprobadoPorNombre} />}
          {ot.excepcionMargen && ot.excepcionMotivo && <Linea label="Excepción de margen" valor={ot.excepcionMotivo} />}
          {ot.estado === 'rechazada' && ot.motivoRechazo && <Linea label="Motivo rechazo" valor={ot.motivoRechazo} />}
        </div>

        {/* Acciones CAC */}
        {puedeAprobar && ot.estado === 'pendiente_cac' && !rechazando && (
          <div className="card p-3 border-brand/40 bg-brand/5 space-y-2">
            {esSolicitante && <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg p-2">🔒 Tú solicitaste esta OT; debe aprobarla otra persona.</div>}
            {!margenOk && (
              <Fld label={`Justificación de excepción (margen < ${MARGEN_MINIMO}%)`}>
                <textarea className="input resize-none" rows={2} value={excepcion} onChange={(e) => setExcepcion(e.target.value)} placeholder="Por qué se aprueba pese al margen bajo" />
              </Fld>
            )}
            {err && <div className="text-[12px] text-red-700 dark:text-red-300">{err}</div>}
            <div className="flex gap-2">
              <button onClick={() => setRechazando(true)} className="btn-ghost flex-1 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30" disabled={busy}><XCircle className="w-4 h-4" /> Rechazar</button>
              <button onClick={aprobar} className="btn-primary flex-1 justify-center" disabled={busy || esSolicitante}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Aprobar OT</button>
            </div>
          </div>
        )}

        {rechazando && (
          <div className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5">
            <Fld label="Motivo del rechazo"><textarea className="input resize-none" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Fld>
            {err && <div className="text-[12px] text-red-700 dark:text-red-300 mt-1">{err}</div>}
            <div className="flex gap-2 mt-2">
              <button onClick={() => { setRechazando(false); setErr(''); }} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
              <button onClick={rechazar} className="btn-primary flex-1 justify-center bg-red-600 hover:bg-red-700" disabled={busy}>Confirmar rechazo</button>
            </div>
          </div>
        )}

        {!(puedeAprobar && ot.estado === 'pendiente_cac') && !rechazando && (
          <button onClick={onClose} className="btn-ghost w-full">Cerrar</button>
        )}
      </div>
    </Modal>
  );
}

function Linea({ label, valor }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-0.5">
      <div className="text-fg-muted">{label}</div>
      <div className="col-span-2">{valor || '—'}</div>
    </div>
  );
}
