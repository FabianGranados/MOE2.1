import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, Check, CheckCircle2, ClipboardList, Download, ExternalLink, FileText,
  Loader2, Search, ShieldCheck, Truck, Upload, XCircle
} from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { money, fmtFechaLarga } from '../../utils/format.js';
import { ESTADOS_OT, MARGEN_MINIMO, fetchOTs, aprobarOT, rechazarOT } from '../../data/ordenesTrabajo.js';
import { fetchProveedores, verificarProveedor, subirDocProveedor, docsProveedor } from '../../data/proveedores.js';
import { saldoPendientePorNit } from '../../data/carteraManual.js';
import { descargarOTProveedorPDF } from './pdfOTProveedor.js';

const ES_CAC = ['coord_admin_control', 'gerencia_general'];
const ES_CONTA = ['asistente_contable', 'contador_externo', 'coord_admin_financiero', 'coord_admin_control', 'gerencia_general'];
const ES_COMERCIAL = ['direccion_comercial', 'asesor_comercial'];

// Quién debe actuar ahora según el estado de la OT.
function actorDe(estado) {
  if (estado === 'pendiente_proveedor') return 'contabilidad';
  if (estado === 'pendiente_cac') return 'cac';
  if (estado === 'aprobada' || estado === 'rechazada') return 'comercial';
  return null;
}

const FILTROS = [
  { key: 'mi_accion', label: 'Mi acción' },
  { key: 'en_curso', label: 'En curso' },
  { key: 'listas', label: 'Listas' },
  { key: 'todas', label: 'Todas' }
];

export function OrdenesTrabajoView({ currentUser }) {
  const [ots, setOts] = useState([]);
  const [provById, setProvById] = useState({});
  const [deudaPorNit, setDeudaPorNit] = useState({});
  const [cargando, setCargando] = useState(true);
  // El comercial arranca en "Todas" (ve sus OT en curso); CAC/contabilidad en "Mi acción".
  const [tab, setTab] = useState(() => (ES_COMERCIAL.includes(currentUser?.rol) && !ES_CAC.includes(currentUser?.rol) ? 'todas' : 'mi_accion'));
  const [busqueda, setBusqueda] = useState('');
  const [revisando, setRevisando] = useState(null);

  const rol = currentUser?.rol;
  const esCAC = ES_CAC.includes(rol);
  const esConta = ES_CONTA.includes(rol);
  const esComercial = ES_COMERCIAL.includes(rol) && !esCAC;

  const reload = async () => {
    setCargando(true);
    const [otsData, provData] = await Promise.all([fetchOTs(), fetchProveedores()]);
    setOts(otsData);
    const map = {};
    provData.forEach((p) => { map[p.id] = p; });
    setProvById(map);
    // Cruce de cartera por NIT (solo los que deben).
    const nits = [...new Set(otsData.map((o) => o.proveedorNit).filter(Boolean))];
    const entries = await Promise.all(nits.map(async (n) => [n, await saldoPendientePorNit(n)]));
    const dmap = {};
    entries.forEach(([n, s]) => { if (s > 0) dmap[n] = s; });
    setDeudaPorNit(dmap);
    setCargando(false);
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, []);

  // Base: el comercial solo ve sus OT; el resto, todas.
  const base = useMemo(() => (
    esComercial ? ots.filter((o) => o.creadoPor === currentUser?.id) : ots
  ), [ots, esComercial, currentUser?.id]);

  const miAccion = (o) => {
    const a = actorDe(o.estado);
    if (a === 'cac') return esCAC;
    if (a === 'contabilidad') return esConta;
    if (a === 'comercial') return esComercial || esCAC || esConta;
    return false;
  };

  const visibles = useMemo(() => {
    let lista = base;
    if (tab === 'mi_accion') lista = lista.filter(miAccion);
    else if (tab === 'en_curso') lista = lista.filter((o) => ['pendiente_proveedor', 'pendiente_cac'].includes(o.estado));
    else if (tab === 'listas') lista = lista.filter((o) => o.estado === 'aprobada');
    if (busqueda) {
      const q = busqueda.toLowerCase();
      lista = lista.filter((o) => `${o.numero} ${o.proveedorNombre} ${o.numeroEvento} ${o.concepto}`.toLowerCase().includes(q));
    }
    return lista;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, tab, busqueda, esCAC, esConta, esComercial]);

  const countMiAccion = base.filter(miAccion).length;

  return (
    <div className="space-y-4">
      {/* Filtros tipo segmentado */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex bg-surface-sunken/60 rounded-full p-0.5">
          {FILTROS.map((f) => {
            const act = tab === f.key;
            const n = f.key === 'mi_accion' ? countMiAccion : null;
            return (
              <button key={f.key} onClick={() => setTab(f.key)}
                className={`px-3.5 py-1.5 text-[12px] font-semibold rounded-full transition flex items-center gap-1.5 ${act ? 'bg-surface shadow-sm text-fg' : 'text-fg-muted hover:text-fg'}`}>
                {f.label}
                {n ? <span className={`text-[10px] px-1.5 rounded-full ${act ? 'bg-brand text-white' : 'bg-brand/15 text-brand'}`}>{n}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="relative flex-1 min-w-[180px] max-w-xs ml-auto">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="N° OT, proveedor, evento..."
            className="w-full pl-9 pr-3 py-1.5 rounded-full border border-border bg-surface text-[11px]" />
        </div>
      </div>

      {cargando ? (
        <div className="card p-12 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" /><div className="text-[12px] text-fg-muted">Cargando órdenes…</div></div>
      ) : visibles.length === 0 ? (
        <div className="card p-10 text-center">
          <ClipboardList className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">{tab === 'mi_accion' ? 'Nada espera tu acción 🎉' : 'Sin órdenes para mostrar'}</div>
          <div className="text-xs text-fg-muted">{esComercial ? 'Crea una con el botón “Nueva solicitud” → “Alquiler para un evento”.' : 'Cuando un comercial solicite una OT, aparecerá acá.'}</div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {visibles.map((o) => (
            <OTCard key={o.id} ot={o} prov={provById[o.proveedorId]} deuda={deudaPorNit[o.proveedorNit] || 0}
              currentUser={currentUser} esCAC={esCAC} esConta={esConta} esComercial={esComercial}
              onReload={reload} onRevisar={() => setRevisando(o)} />
          ))}
        </div>
      )}

      {revisando && (
        <ModalRevisarCAC ot={revisando} deuda={deudaPorNit[revisando.proveedorNit] || 0} currentUser={currentUser}
          onClose={() => setRevisando(null)} onAccion={async () => { await reload(); setRevisando(null); }} />
      )}
    </div>
  );
}

// ===================================================================
// Tracker estilo "viaje en vivo": Solicitada → Proveedor → CAC → Lista
// ===================================================================
function Tracker({ estado }) {
  const pasos = [
    { label: 'Solicitada' },
    { label: 'Proveedor' },
    { label: 'CAC' },
    { label: 'Lista' }
  ];
  // estado de cada paso: done | current | rej | pending
  const map = {
    aprobada:            ['done', 'done', 'done', 'done'],
    pendiente_cac:       ['done', 'done', 'current', 'pending'],
    pendiente_proveedor: ['done', 'current', 'pending', 'pending'],
    rechazada:           ['done', 'done', 'rej', 'pending'],
    borrador:            ['current', 'pending', 'pending', 'pending']
  };
  const st = map[estado] || map.pendiente_proveedor;
  return (
    <div className="flex items-center">
      {pasos.map((p, i) => {
        const s = st[i];
        const dot =
          s === 'done' ? 'bg-emerald-500 text-white' :
          s === 'current' ? 'bg-brand text-white ring-4 ring-brand/15' :
          s === 'rej' ? 'bg-red-500 text-white' :
          'bg-surface-sunken text-fg-subtle border border-border';
        return (
          <div key={i} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center gap-1">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition ${dot}`}>
                {s === 'done' ? <Check className="w-3.5 h-3.5" /> : s === 'rej' ? <XCircle className="w-3.5 h-3.5" /> : i + 1}
              </div>
              <span className={`text-[9px] font-semibold ${s === 'pending' ? 'text-fg-subtle' : 'text-fg-muted'}`}>{p.label}</span>
            </div>
            {i < pasos.length - 1 && (
              <div className={`flex-1 h-0.5 mx-1 -mt-4 rounded ${st[i + 1] === 'done' || (st[i] === 'done' && st[i + 1] === 'current') ? 'bg-emerald-400' : 'bg-border'}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ===================================================================
// Tarjeta de OT — una acción grande según el rol y el estado
// ===================================================================
function OTCard({ ot, prov, deuda, currentUser, esCAC, esConta, esComercial, onReload, onRevisar }) {
  const meta = ESTADOS_OT[ot.estado] || ESTADOS_OT.pendiente_cac;
  const margenOk = ot.margenPct >= MARGEN_MINIMO;
  const docs = docsProveedor(prov || {});
  const actor = actorDe(ot.estado);

  return (
    <div className="card p-4 space-y-3">
      {/* Encabezado */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">{ot.numero}</span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>{meta.label}</span>
          </div>
          <div className="text-[13px] font-semibold truncate flex items-center gap-1"><Truck className="w-3.5 h-3.5 text-fg-subtle" />{ot.proveedorNombre || 'Proveedor por definir'}</div>
          <div className="text-[10px] text-fg-muted">Cotización {ot.numeroEvento}-{ot.versionCotizacion}{ot.concepto ? ` · ${ot.concepto.slice(0, 40)}` : ''}</div>
        </div>
        <div className="text-right flex-shrink-0">
          <div className="text-[14px] font-bold tabular-nums">{money(ot.totalCompra)}</div>
          <div className={`text-[10px] font-semibold ${margenOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>Margen {ot.margenPct}%</div>
        </div>
      </div>

      <Tracker estado={ot.estado} />

      {/* Alertas */}
      {deuda > 0 && (
        <div className="text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <span>Este proveedor también es cliente y nos debe <strong>{money(deuda)}</strong> en cartera. Decisión de CAC.</span>
        </div>
      )}

      {/* Acción según rol/estado */}
      {ot.estado === 'rechazada' ? (
        <div className="text-[11px] text-red-700 dark:text-red-300 bg-red-50/60 dark:bg-red-500/5 border border-red-200 dark:border-red-500/30 rounded-lg p-2">
          Rechazada{ot.motivoRechazo ? `: ${ot.motivoRechazo}` : ''}.
        </div>
      ) : ot.estado === 'aprobada' ? (
        (esComercial || esCAC || esConta) ? (
          <BtnDescargar ot={ot} />
        ) : <EstadoTexto texto="Lista para descargar" />
      ) : ot.estado === 'pendiente_cac' ? (
        esCAC ? (
          <button onClick={onRevisar} className="btn-primary w-full justify-center"><ShieldCheck className="w-4 h-4" /> Revisar y aprobar</button>
        ) : <EstadoTexto texto="En revisión de CAC" />
      ) : ot.estado === 'pendiente_proveedor' ? (
        esConta ? (
          <AccionProveedor ot={ot} prov={prov} docs={docs} currentUser={currentUser} onReload={onReload} />
        ) : (
          <EstadoTexto texto={docs.completos ? 'Esperando aprobación del proveedor' : 'Esperando documentos del proveedor'} />
        )
      ) : null}

      {/* Adjunto de cotización del proveedor (siempre visible si existe) */}
      {ot.cotizacionProveedorUrl && (
        <a href={ot.cotizacionProveedorUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[11px] text-brand hover:underline">
          <ExternalLink className="w-3 h-3" /> Cotización del proveedor
        </a>
      )}
    </div>
  );
}

function EstadoTexto({ texto }) {
  return <div className="text-[12px] font-semibold text-fg-muted bg-surface-sunken/50 rounded-lg py-2 text-center">{texto}</div>;
}

function BtnDescargar({ ot }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => { setBusy(true); const r = await descargarOTProveedorPDF(ot); setBusy(false); if (!r.ok) toast.error('No se pudo generar el PDF', { description: r.error }); }}
      className="btn-primary w-full justify-center" disabled={busy}>
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Descargar OT (PDF)
    </button>
  );
}

// Contabilidad: aprobar proveedor (con docs) o subir los que falten — sin salir de aquí.
function AccionProveedor({ ot, prov, docs, currentUser, onReload }) {
  const [busy, setBusy] = useState(false);

  const aprobar = async () => {
    if (!prov?.id) { toast.error('El proveedor de esta OT no existe.'); return; }
    setBusy(true);
    const r = await verificarProveedor(prov, currentUser);
    setBusy(false);
    if (!r.ok) { toast.error('No se pudo aprobar', { description: r.error }); return; }
    toast.success('Proveedor aprobado · la OT pasa a CAC');
    await onReload();
  };

  return (
    <div className="space-y-2">
      {/* Estado de los 3 documentos */}
      <div className="grid grid-cols-3 gap-1.5">
        {docs.items.map((d) => (
          <DocSlot key={d.tipo} doc={d} provId={prov?.id} onReload={onReload} />
        ))}
      </div>
      {!docs.completos && (
        <div className="text-[10.5px] text-amber-700 dark:text-amber-300">Faltan documentos. Súbelos aquí o pídelos al comercial/proveedor.</div>
      )}
      <button onClick={aprobar} disabled={busy || !docs.completos}
        className="btn-primary w-full justify-center disabled:opacity-50">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Aprobar proveedor
      </button>
    </div>
  );
}

function DocSlot({ doc, provId, onReload }) {
  const [busy, setBusy] = useState(false);
  const subir = async (file) => {
    if (!file || !provId) return;
    setBusy(true);
    const r = await subirDocProveedor(provId, file, doc.tipo);
    setBusy(false);
    if (!r.ok) { toast.error(`No se subió ${doc.label}`, { description: r.error }); return; }
    toast.success(`${doc.label} subido`);
    await onReload();
  };
  if (doc.ok) {
    return (
      <a href={doc.url} target="_blank" rel="noopener noreferrer"
        className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-1.5 text-center">
        <CheckCircle2 className="w-3.5 h-3.5 mx-auto text-emerald-600 dark:text-emerald-400" />
        <div className="text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5 leading-tight">{doc.label}</div>
      </a>
    );
  }
  return (
    <label className="rounded-lg border-2 border-dashed border-border hover:border-brand/50 p-1.5 text-center cursor-pointer block">
      <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => subir(e.target.files?.[0])} />
      {busy ? <Loader2 className="w-3.5 h-3.5 mx-auto animate-spin text-fg-muted" /> : <Upload className="w-3.5 h-3.5 mx-auto text-fg-subtle" />}
      <div className="text-[9px] font-semibold text-fg-muted mt-0.5 leading-tight">{doc.label}</div>
    </label>
  );
}

// ===================================================================
// CAC: revisar margen + cotización → aprobar / rechazar
// ===================================================================
function ModalRevisarCAC({ ot, deuda, currentUser, onClose, onAccion }) {
  const margenOk = ot.margenPct >= MARGEN_MINIMO;
  const esSolicitante = ot.creadoPor && currentUser?.id && ot.creadoPor === currentUser.id;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [excepcion, setExcepcion] = useState('');

  const aprobar = async () => {
    setErr('');
    if (!margenOk && !excepcion.trim()) { setErr(`Margen ${ot.margenPct}% < ${MARGEN_MINIMO}%. Escribe la justificación.`); return; }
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
      subtitle={`${ot.proveedorNombre} · Cotización ${ot.numeroEvento}-${ot.versionCotizacion}`}>
      <div className="space-y-3 p-1">
        <Tracker estado={ot.estado} />

        {deuda > 0 && (
          <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2.5 flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>Este proveedor también es cliente y nos debe <strong>{money(deuda)}</strong> en cartera. Tú decides si apruebas igual.</span>
          </div>
        )}

        <div className={`card p-3 ${margenOk ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5' : 'border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5'}`}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><div className="text-[10px] text-fg-muted uppercase">Cliente paga</div><div className="text-[15px] font-bold tabular-nums">{money(ot.totalVenta)}</div></div>
            <div><div className="text-[10px] text-fg-muted uppercase">Proveedor cobra</div><div className="text-[15px] font-bold tabular-nums">{money(ot.totalCompra)}</div></div>
            <div><div className="text-[10px] text-fg-muted uppercase">Margen</div><div className={`text-[15px] font-bold tabular-nums ${margenOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{ot.margenPct}%</div></div>
          </div>
          {!margenOk && <div className="text-[11px] text-red-700 dark:text-red-300 mt-2 text-center">⚠️ Por debajo del {MARGEN_MINIMO}% exigido.</div>}
        </div>

        <div className="card overflow-hidden">
          <div className="px-3 py-2 border-b border-border text-[10px] uppercase tracking-wider font-bold text-fg-muted">Ítems tercerizados</div>
          <div className="divide-y divide-border">
            {ot.renglones.map((r, i) => (
              <div key={i} className="p-2.5 flex items-center gap-2 flex-wrap text-[12px]">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{r.nombre}</div>
                  <div className="text-[10px] text-fg-muted">{r.cantidadTercerizada} de {r.cantidadCotizacion} und · venta unit. {money(r.precioUnitarioVenta)}{r.costoUnitarioProveedor ? ` · compra unit. ${money(r.costoUnitarioProveedor)}` : ''}</div>
                  {r.precioUnitarioLista > r.precioUnitarioVenta && (
                    <div className="text-[10px] text-brand font-semibold">
                      Vendido con descuento · lista {money(r.precioUnitarioLista)} c/u · −{Math.round((1 - r.precioUnitarioVenta / r.precioUnitarioLista) * 100)}%
                    </div>
                  )}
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

        {!rechazando ? (
          <div className="card p-3 border-brand/40 bg-brand/5 space-y-2">
            {esSolicitante && <div className="text-[11px] text-fg-muted bg-surface-sunken/50 rounded-lg p-2">El visto bueno lo da otra persona del equipo.</div>}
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
        ) : (
          <div className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5">
            <Fld label="Motivo del rechazo"><textarea className="input resize-none" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Fld>
            {err && <div className="text-[12px] text-red-700 dark:text-red-300 mt-1">{err}</div>}
            <div className="flex gap-2 mt-2">
              <button onClick={() => { setRechazando(false); setErr(''); }} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
              <button onClick={rechazar} className="btn-primary flex-1 justify-center bg-red-600 hover:bg-red-700" disabled={busy}>Confirmar rechazo</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
