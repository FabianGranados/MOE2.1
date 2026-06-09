import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, FileText, Loader2, Search, Send, Upload, X } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { money } from '../../utils/format.js';
import { calcItemTotal, calcItemAuto } from '../../utils/calculos.js';
import { fetchProveedoresAprobados, crearProveedor, subirDocProveedor } from '../../data/proveedores.js';
import { crearOT, calcularMargen, subirCotizacionProveedorOT, MARGEN_MINIMO } from '../../data/ordenesTrabajo.js';

const DOCS_NUEVO = [
  { tipo: 'rut', label: 'RUT' },
  { tipo: 'camara', label: 'Cámara de Comercio' },
  { tipo: 'certBancaria', label: 'Cert. bancaria' }
];

// Precio unitario de venta efectivo del renglón (respeta días y precio manual)
function precioUnitario(item) {
  const qty = Number(item.cantidad) || 0;
  if (qty <= 0) return 0;
  return Math.round(calcItemTotal(item) / qty);
}

export function ModalSolicitarOT({ open, evento, currentUser, onClose, onCreada }) {
  const [proveedores, setProveedores] = useState([]);
  const [proveedorId, setProveedorId] = useState('');
  const [provBusca, setProvBusca] = useState('');
  const [modoNuevo, setModoNuevo] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoNit, setNuevoNit] = useState('');
  const [nuevoDocs, setNuevoDocs] = useState({});  // { rut, camara, certBancaria }
  const [provQuote, setProvQuote] = useState('');
  const [condiciones, setCondiciones] = useState('CONTADO');
  const [concepto, setConcepto] = useState('');
  const [archivo, setArchivo] = useState(null);
  const [lineas, setLineas] = useState({});   // { [idx]: { incluido, cantidad, costo } }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) {
      fetchProveedoresAprobados().then(setProveedores);
      // Inicializar líneas desde los items de la cotización
      const init = {};
      (evento?.items || []).forEach((it, idx) => {
        init[idx] = { incluido: false, cantidad: Number(it.cantidad) || 0, costo: 0 };
      });
      setLineas(init);
      setProveedorId(''); setProvBusca(''); setProvQuote(''); setConcepto(''); setArchivo(null); setErr('');
      setModoNuevo(false); setNuevoNombre(''); setNuevoNit(''); setNuevoDocs({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, evento?.id]);

  const items = evento?.items || [];
  const proveedor = proveedores.find((p) => p.id === proveedorId);
  const provFiltrados = useMemo(() => {
    const q = provBusca.trim().toLowerCase();
    const lista = q ? proveedores.filter((p) => `${p.nombre} ${p.nit}`.toLowerCase().includes(q)) : proveedores;
    return lista.slice(0, 12);
  }, [proveedores, provBusca]);

  const handleArchivo = (f) => {
    if (!f) return setArchivo(null);
    if (f.size > 10 * 1024 * 1024) { setErr('Máx 10 MB'); return; }
    setErr(''); setArchivo(f);
  };
  const { isOver, dropProps } = useFileDrop((f) => handleArchivo(f), { accept: '' });

  // Renglones tercerizados (incluidos) → para margen
  const renglones = useMemo(() => {
    return items.map((it, idx) => {
      const l = lineas[idx] || {};
      if (!l.incluido) return null;
      const pu = precioUnitario(it);
      const qty = Number(l.cantidad) || 0;
      const costoUnit = Number(l.costo) || 0;   // costo del proveedor POR UNIDAD
      const cantCot = Number(it.cantidad) || 1;
      const puLista = Math.round(calcItemAuto(it) / cantCot);  // precio de lista por unidad (sin descuento)
      return {
        codigo: it.codigo || '', nombre: it.nombre || 'Ítem',
        cantidadCotizacion: Number(it.cantidad) || 0,
        cantidadTercerizada: qty,
        precioUnitarioVenta: pu,
        precioUnitarioLista: puLista,
        totalVenta: pu * qty,
        costoUnitarioProveedor: costoUnit,
        costoProveedor: costoUnit * qty
      };
    }).filter(Boolean);
  }, [items, lineas]);

  const { totalVenta, totalCompra, margenPct } = useMemo(() => calcularMargen(renglones), [renglones]);
  const margenOk = margenPct >= MARGEN_MINIMO;

  const setLinea = (idx, patch) => setLineas((p) => ({ ...p, [idx]: { ...p[idx], ...patch } }));

  const submit = async () => {
    setErr('');
    if (modoNuevo) { if (!nuevoNombre.trim()) { setErr('Escribe el nombre del proveedor nuevo'); return; } }
    else if (!proveedorId) { setErr('Elige un proveedor o propón uno nuevo'); return; }
    if (!renglones.length) { setErr('Marca al menos un ítem a tercerizar'); return; }
    if (renglones.some((r) => r.cantidadTercerizada <= 0)) { setErr('Las cantidades a tercerizar deben ser mayores a 0'); return; }
    if (renglones.some((r) => r.costoProveedor <= 0)) { setErr('Ingresa el costo del proveedor de cada ítem'); return; }

    setBusy(true);

    // Proveedor: existente aprobado, o uno nuevo que contabilidad verificará.
    let provId = proveedorId;
    let provNombre = proveedor?.nombre || '';
    let provNit = proveedor?.nit || '';
    if (modoNuevo) {
      const cr = await crearProveedor({ nombre: nuevoNombre, nit: nuevoNit }, currentUser);
      if (!cr.ok) { setBusy(false); setErr(`No se pudo crear el proveedor: ${cr.error}`); return; }
      provId = cr.data.id; provNombre = cr.data.nombre; provNit = cr.data.nit;
      // Subir los documentos que haya adjuntado (los demás los pedirá contabilidad).
      for (const d of DOCS_NUEVO) {
        const f = nuevoDocs[d.tipo];
        if (f) { const up = await subirDocProveedor(provId, f, d.tipo); if (!up.ok) toast.warning(`No se subió ${d.label}`); }
      }
    }

    const datos = {
      cotizacionId: evento.id,
      numeroEvento: evento.numeroEvento,
      versionCotizacion: evento.version,
      proveedorId: provId, proveedorNombre: provNombre, proveedorNit: provNit,
      proveedorCotizacionNum: provQuote, concepto, condicionesPago: condiciones,
      renglones,
      // Logística tomada del evento (editable luego por CAC en el PDF)
      fechaRecogida: evento.montaje?.fecha || null,
      fechaDevolucion: evento.desmontaje?.fecha || null,
      direccion: evento.direccion || '',
      contactoSitio: evento.contactoNombre || '',
      contactoSitioCargo: 'Comercial',
      contactoSitioCel: evento.contactoTelefono || ''
    };
    const res = await crearOT(datos, currentUser);
    if (!res.ok) { setBusy(false); setErr(res.error); return; }

    if (archivo) {
      const up = await subirCotizacionProveedorOT(res.data.id, archivo);
      if (!up.ok) toast.warning('OT creada, pero la cotización del proveedor no se subió', { description: up.error });
    }
    setBusy(false);
    toast.success(`OT ${res.data.numero} solicitada`, {
      description: modoNuevo ? 'Contabilidad verificará el proveedor y luego CAC aprobará.' : 'Queda pendiente de aprobación de CAC.'
    });
    onCreada?.();
  };

  return (
    <Modal open={open} onClose={onClose} size="xl"
      title={<span className="flex items-center gap-2"><Send className="w-5 h-5 text-brand" /> Solicitar OT a proveedor externo</span>}
      subtitle={`Cotización ${evento?.numeroEvento}-${evento?.version} · ${evento?.razonSocial || ''}`}
    >
      <div className="space-y-3 p-1">
        <div className="card p-3 bg-surface-sunken/40 text-[11px] text-fg-muted">
          Marca los ítems que cubre este proveedor y ajusta la <strong>cantidad a tercerizar</strong> (lo que
          no cubres con stock). El sistema calcula el margen con el <strong>precio de venta de la cotización</strong> —
          tú solo pones lo que cobra el proveedor. CAC verá el margen real automáticamente.
        </div>

        <div className="space-y-3">
          <Fld label="Proveedor">
            {!modoNuevo ? (
              <>
                {proveedor ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2">
                    <span className="text-[13px] font-semibold truncate">{proveedor.nombre}{proveedor.nit ? ` · ${proveedor.nit}` : ''}</span>
                    <button type="button" onClick={() => { setProveedorId(''); setProvBusca(''); }} className="text-fg-muted hover:text-red-600 flex-shrink-0"><X className="w-4 h-4" /></button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
                      <input className="input pl-8" value={provBusca} onChange={(e) => setProvBusca(e.target.value)} placeholder="Busca por nombre o NIT…" autoFocus />
                    </div>
                    <div className="mt-1 max-h-52 overflow-y-auto rounded-xl border border-border divide-y divide-border">
                      {provFiltrados.length === 0 ? (
                        <div className="p-3 text-[11px] text-fg-muted text-center">Sin resultados para “{provBusca}”. Usa “Proponer proveedor nuevo”.</div>
                      ) : provFiltrados.map((p) => (
                        <button key={p.id} type="button" onClick={() => { setProveedorId(p.id); setProvBusca(''); }}
                          className="w-full text-left px-3 py-2 hover:bg-surface-sunken/60 transition flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium truncate">{p.nombre}</span>
                          <span className="text-[10px] text-fg-subtle flex-shrink-0">{p.categoria || p.nit || ''}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <button type="button" onClick={() => { setModoNuevo(true); setProveedorId(''); setProvBusca(''); }}
                  className="text-[11px] text-brand font-semibold mt-1 hover:underline">
                  ¿No está en la lista? Proponer proveedor nuevo →
                </button>
              </>
            ) : (
              <div className="rounded-xl border border-brand/30 bg-brand/5 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-brand">Proveedor nuevo</span>
                  <button type="button" onClick={() => setModoNuevo(false)} className="text-[11px] text-fg-muted hover:text-fg">← Elegir de la lista</button>
                </div>
                <input className="input" value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder="Nombre / razón social *" />
                <input className="input" value={nuevoNit} onChange={(e) => setNuevoNit(e.target.value)} placeholder="NIT / CC (opcional)" />
                <div className="grid grid-cols-3 gap-1.5">
                  {DOCS_NUEVO.map((d) => {
                    const f = nuevoDocs[d.tipo];
                    return (
                      <label key={d.tipo} className={`rounded-lg border-2 border-dashed p-1.5 text-center cursor-pointer block ${f ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10' : 'border-border hover:border-brand/50'}`}>
                        <input type="file" accept="image/*,application/pdf" className="hidden"
                          onChange={(e) => setNuevoDocs((p) => ({ ...p, [d.tipo]: e.target.files?.[0] || null }))} />
                        {f ? <CheckCircle2 className="w-3.5 h-3.5 mx-auto text-emerald-600 dark:text-emerald-400" /> : <Upload className="w-3.5 h-3.5 mx-auto text-fg-subtle" />}
                        <div className="text-[9px] font-semibold mt-0.5 leading-tight text-fg-muted">{d.label}</div>
                      </label>
                    );
                  })}
                </div>
                <div className="text-[10px] text-fg-muted">Adjunta lo que tengas. Lo que falte, contabilidad lo pedirá.</div>
              </div>
            )}
          </Fld>
          <Fld label="N° cotización del proveedor (Q####)" hint="El folio que te dio el proveedor">
            <input className="input" value={provQuote} onChange={(e) => setProvQuote(e.target.value)} placeholder="Q8134" />
          </Fld>
        </div>

        {/* Ítems de la cotización */}
        <div className="card overflow-hidden">
          <div className="px-3 py-2 border-b border-border text-[10px] uppercase tracking-wider font-bold text-fg-muted">
            Ítems de la cotización
          </div>
          <div className="divide-y divide-border">
            {items.length === 0 && <div className="p-4 text-center text-[12px] text-fg-muted">Esta cotización no tiene ítems.</div>}
            {items.map((it, idx) => {
              const l = lineas[idx] || {};
              const pu = precioUnitario(it);
              const ventaTramo = pu * (Number(l.cantidad) || 0);
              return (
                <div key={idx} className={`p-2.5 ${l.incluido ? 'bg-brand/5' : ''}`}>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" className="mt-1" checked={!!l.incluido} onChange={(e) => setLinea(idx, { incluido: e.target.checked })} />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold">{it.nombre || 'Ítem'}</div>
                      <div className="text-[10px] text-fg-muted">
                        Cotización: {it.cantidad} und · venta unit. {money(pu)}
                      </div>
                    </div>
                  </label>
                  {l.incluido && (
                    <div className="mt-2 pl-6 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <Fld label="Cant. a tercerizar">
                          <input type="number" min="1" max={it.cantidad} className="input" value={l.cantidad}
                            onChange={(e) => setLinea(idx, { cantidad: Number(e.target.value) })} />
                        </Fld>
                        <Fld label="Costo proveedor (c/u)" hint="Lo que cobra el proveedor por unidad">
                          <InputMoney value={l.costo} onChange={(v) => setLinea(idx, { costo: v })} placeholder="$0" />
                        </Fld>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-fg-muted bg-surface-sunken/40 rounded-lg px-2.5 py-1.5 tabular-nums">
                        <span>Venta tramo: <strong className="text-fg">{money(ventaTramo)}</strong></span>
                        <span>Compra tramo: <strong className="text-fg">{money((Number(l.costo) || 0) * (Number(l.cantidad) || 0))}</strong></span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Margen en vivo */}
        {renglones.length > 0 && (
          <div className={`card p-3 ${margenOk ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5' : 'border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5'}`}>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div><div className="text-[10px] text-fg-muted uppercase">Venta</div><div className="text-[14px] font-bold tabular-nums">{money(totalVenta)}</div></div>
              <div><div className="text-[10px] text-fg-muted uppercase">Compra</div><div className="text-[14px] font-bold tabular-nums">{money(totalCompra)}</div></div>
              <div>
                <div className="text-[10px] text-fg-muted uppercase">Margen</div>
                <div className={`text-[14px] font-bold tabular-nums ${margenOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{margenPct}%</div>
              </div>
            </div>
            {!margenOk && (
              <div className="text-[11px] text-red-700 dark:text-red-300 mt-2 text-center">
                ⚠️ Por debajo del {MARGEN_MINIMO}% exigido. CAC tendrá que aprobar con excepción justificada.
              </div>
            )}
          </div>
        )}

        <Fld label="Concepto / observación para la OT" hint="Cómo describe el proveedor lo que entrega">
          <textarea className="input resize-none" rows={2} value={concepto} onChange={(e) => setConcepto(e.target.value)}
            placeholder="Ej. Alquiler de 6 silla Acapulco altas, 21 butaco Tolix negro..." />
        </Fld>

        <Fld label="Cotización del proveedor (PDF/foto)" hint="Recomendado — la Q#### que te pasó">
          {!archivo ? (
            <label className="block" {...dropProps}>
              <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => handleArchivo(e.target.files?.[0])} />
              <div className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition ${isOver ? 'border-brand bg-brand/5' : 'border-border hover:border-brand/50'}`}>
                <Upload className="w-5 h-5 mx-auto text-fg-subtle mb-1" />
                <div className="text-[11px] font-semibold">Subir o arrastrar</div>
              </div>
            </label>
          ) : (
            <div className="flex items-center justify-between p-2 rounded-lg border border-border bg-surface-sunken/40">
              <div className="flex items-center gap-2 text-[12px] min-w-0"><FileText className="w-3.5 h-3.5 flex-shrink-0" /><span className="truncate">{archivo.name}</span></div>
              <button onClick={() => setArchivo(null)} className="text-fg-muted hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </Fld>

        {err && <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">{err}</div>}

        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Solicitar OT
          </button>
        </div>
      </div>
    </Modal>
  );
}
