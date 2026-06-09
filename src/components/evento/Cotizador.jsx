import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Package, Plus, Search, Trash2, Wrench } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { ModalManual } from './ModalManual.jsx';
import { money } from '../../utils/format.js';
import { calcItemAuto, calcItemTotal, esNoComisionable, multiplicadorDias, TOPE_DESCUENTO_PCT } from '../../utils/calculos.js';
import { unidadesReservadas, verificarDisponibilidad } from '../../utils/eventos.js';
import { HORARIO_OFICINA, COSTO_HORA_EXTRA_SUGERIDO } from '../../constants.js';

// El comercial puede fijar el precio CON DESCUENTO escribiendo el precio por
// unidad (para todo el alquiler) o el total de la línea. El sistema convierte a
// la base/día interna (precioBaseDesc) y respeta el tope del 35%.
function aplicarUnitAllDays(updateItem, it, unitStr) {
  const base = Number(it.precioBase) || 0;
  const m = multiplicadorDias(it.dias);
  if (base <= 0 || m <= 0) return;
  const listaUnit = base * m;                         // precio por unidad a precio de lista (todo el alquiler)
  const u = Math.round(Number(unitStr));
  if (!Number.isFinite(u) || u <= 0 || u >= Math.round(listaUnit)) {
    updateItem(it.id, { precioBaseDesc: null });       // sin descuento
    return;
  }
  const minUnit = listaUnit * (1 - TOPE_DESCUENTO_PCT / 100);  // piso del 35%
  const finalUnit = Math.max(u, minUnit);
  updateItem(it.id, { precioBaseDesc: finalUnit / m });
}
function aplicarTotal(updateItem, it, totalStr) {
  const qty = Number(it.cantidad) || 0;
  if (qty <= 0) return;
  const t = Number(totalStr);
  aplicarUnitAllDays(updateItem, it, Number.isFinite(t) ? t / qty : '');
}

// Input de precio que deja escribir libre y solo aplica el cálculo/tope al
// SALIR del campo (o Enter). Evita que se "enrede" tecleando.
function PrecioInput({ value, onCommit, className = '', title }) {
  const [local, setLocal] = useState(null);   // null = no se está editando
  const display = local != null ? local : (value ? String(Math.round(value)) : '');
  return (
    <input
      type="number" min="0" inputMode="numeric"
      value={display}
      title={title}
      onFocus={() => setLocal(value ? String(Math.round(value)) : '')}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => { const v = local; setLocal(null); onCommit(v); }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      className={className}
    />
  );
}

// Códigos de las líneas de costo estructuradas (transporte / horas extras).
// Se manejan en su propio panel, no en la tabla de productos.
const SERVICIOS = {
  TRANSP_MONTAJE:    'Transporte montaje',
  TRANSP_DESMONTAJE: 'Transporte desmontaje',
  HE_MONTAJE:        'Horas extras montaje',
  HE_DESMONTAJE:     'Horas extras desmontaje'
};
const CODIGOS_SERVICIO = Object.keys(SERVICIOS);

// ¿Este horario (montaje/desmontaje) amerita horas extras?
//   · Horario cerrado (hora exacta) → siempre se sugiere.
//   · Fuera del horario de oficina  → además se marca como "fuera de oficina".
function evaluaExtras(h) {
  if (!h || h.tipo !== 'cerrado') return { sugiere: false, fuera: false };
  const fuera = !!h.hora && (h.hora < HORARIO_OFICINA.inicio || h.hora >= HORARIO_OFICINA.fin);
  return { sugiere: true, fuera };
}

export function Cotizador({ items, catalogo, addItem, updateItem, removeItem, events = [], fechaEvento, evId, montaje, desmontaje }) {
  const [showSel, setShowSel] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('TODAS');

  // --- Costos adicionales estructurados (transporte / horas extras) -----
  const itemServicio = (codigo) => items.find((i) => i.codigo === codigo);
  const valorServicio = (codigo) => { const it = itemServicio(codigo); return it ? calcItemTotal(it) : 0; };
  const setServicio = (codigo, valor) => {
    const it = itemServicio(codigo);
    const v = Math.max(0, Math.round(Number(valor) || 0));
    if (v > 0) {
      if (it) updateItem(it.id, { precioBase: v, precioManual: null });
      else addItem({ codigo, nombre: SERVICIOS[codigo], categoria: 'Servicios', precio: v, foto: '' });
    } else if (it) {
      removeItem(it.id);
    }
  };

  const extrasMontaje = evaluaExtras(montaje);
  const extrasDesmontaje = evaluaExtras(desmontaje);

  // El sistema "trae" la sugerencia: si el horario amerita horas extras y aún
  // no hay línea, la crea una vez con el valor sugerido (editable/eliminable).
  const yaSugerido = useRef(new Set());
  useEffect(() => {
    const revisar = (codigo, ev) => {
      const existe = !!itemServicio(codigo);
      if (ev.sugiere && !existe && !yaSugerido.current.has(codigo)) {
        yaSugerido.current.add(codigo);
        addItem({ codigo, nombre: SERVICIOS[codigo], categoria: 'Servicios', precio: COSTO_HORA_EXTRA_SUGERIDO, foto: '' });
      }
      if (!ev.sugiere) yaSugerido.current.delete(codigo);
    };
    revisar('HE_MONTAJE', extrasMontaje);
    revisar('HE_DESMONTAJE', extrasDesmontaje);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [montaje?.tipo, montaje?.hora, desmontaje?.tipo, desmontaje?.hora]);

  // La tabla de productos no muestra las líneas estructuradas (van en su panel).
  const itemsProductos = items.filter((i) => !CODIGOS_SERVICIO.includes(i.codigo));

  // Colecciones reales presentes en el catálogo (para el filtro del selector)
  const categorias = useMemo(
    () => [...new Set(catalogo.map((p) => p.categoria).filter(Boolean))].sort(),
    [catalogo]
  );

  const prods = catalogo.filter((p) => p.activo);
  const filt = prods.filter((p) => {
    if (cat !== 'TODAS' && p.categoria !== cat) return false;
    if (search) return `${p.nombre} ${p.codigo}`.toLowerCase().includes(search.toLowerCase());
    return true;
  });

  const subtotal = itemsProductos.reduce((s, it) => s + calcItemTotal(it), 0);

  const getDisponibilidad = (it) => {
    const prod = catalogo.find((p) => p.codigo === it.codigo);
    if (!prod || prod.stock == null) return { sinLimite: true };
    return verificarDisponibilidad(prod, it.cantidad, fechaEvento, events, evId);
  };

  const alertasStock = useMemo(
    () => items.map((it) => ({ it, disp: getDisponibilidad(it) })).filter((a) => !a.disp.sinLimite && !a.disp.disponible),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, fechaEvento]
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Package className="w-4 h-4 text-brand" /> Productos cotizados
          </h3>
          <p className="text-[11px] text-fg-muted">
            {itemsProductos.length} producto{itemsProductos.length !== 1 ? 's' : ''} · Precios fijos del catálogo
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => setShowManual(true)} className="btn-ghost">
            <Plus className="w-3.5 h-3.5" /> Manual
          </button>
          <button onClick={() => setShowSel(true)} className="btn-primary">
            <Plus className="w-3.5 h-3.5" /> Del catálogo
          </button>
        </div>
      </div>

      {alertasStock.length > 0 && (
        <div className="mb-3 bg-red-50 dark:bg-red-500/10 border-2 border-red-200 dark:border-red-500/30 rounded-xl p-3">
          <div className="flex items-center gap-2 mb-1">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
            <strong className="text-xs text-red-900 dark:text-red-300">
              Sobrecupo de inventario · {alertasStock.length} producto{alertasStock.length !== 1 ? 's' : ''}
            </strong>
          </div>
          <div className="text-[11px] text-red-800 dark:text-red-300 space-y-0.5 ml-6">
            {alertasStock.map(({ it, disp }) => (
              <div key={it.id}>
                • <strong>{it.nombre}</strong>: pides {disp.solicitadas}, hay {disp.disponiblesAhora} disponibles ({disp.reservadas} reservadas)
              </div>
            ))}
          </div>
          <div className="text-[10px] text-red-700 dark:text-red-400/80 mt-2 ml-6">
            💡 Reduce cantidades, cambia fecha, o avisa a Gerencia.
          </div>
        </div>
      )}

      {!fechaEvento && items.length > 0 && (
        <div className="mb-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-2.5 text-[11px] text-amber-900 dark:text-amber-300 flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          <span><strong>Sin fecha del evento</strong> — asigna una fecha en Comercial para validar stock.</span>
        </div>
      )}

      {itemsProductos.length === 0 ? (
        <div className="bg-surface-sunken border border-dashed border-border rounded-xl p-8 text-center">
          <Package className="w-10 h-10 text-fg-subtle mx-auto mb-2" />
          <p className="text-xs text-fg-muted font-medium">Sin productos agregados</p>
        </div>
      ) : (
        <>
          <ListaItemsMobile items={itemsProductos} catalogo={catalogo} updateItem={updateItem} removeItem={removeItem} />
          <TablaItemsDesktop items={itemsProductos} catalogo={catalogo} updateItem={updateItem} removeItem={removeItem} />
          <div className="hidden md:flex mt-3 bg-fg text-surface rounded-xl p-3 items-center justify-between">
            <span className="text-xs uppercase tracking-wider font-bold">Subtotal productos (sin IVA)</span>
            <span className="text-base font-bold font-mono">{money(subtotal)}</span>
          </div>
        </>
      )}

      <CostosAdicionales
        valorServicio={valorServicio}
        setServicio={setServicio}
        extrasMontaje={extrasMontaje}
        extrasDesmontaje={extrasDesmontaje}
        montaje={montaje}
        desmontaje={desmontaje}
      />

      <SelectorProductos
        open={showSel}
        onClose={() => setShowSel(false)}
        prods={filt}
        catalogo={catalogo}
        search={search}
        setSearch={setSearch}
        cat={cat}
        setCat={setCat}
        categorias={categorias}
        onPick={(p) => { addItem(p); setShowSel(false); }}
        fechaEvento={fechaEvento}
        events={events}
        evId={evId}
      />

      <ModalManual
        open={showManual}
        onCancel={() => setShowManual(false)}
        onSave={(p, opts) => {
          addItem(p);
          if (!opts?.keepOpen) setShowManual(false);
        }}
      />
    </div>
  );
}

function ListaItemsMobile({ items, catalogo = [], updateItem, removeItem }) {
  return (
    <div className="md:hidden space-y-2">
      {items.map((it) => {
        const auto = calcItemAuto(it);
        const total = calcItemTotal(it);
        const noCom = esNoComisionable(it);
        // El precio solo se edita en líneas que NO vienen del catálogo
        // (transporte, horas extras, montaje cerrado, manuales).
        const deCatalogo = catalogo.some((p) => p.codigo === it.codigo);
        const esManual = it.precioManual != null;
        return (
          <div key={it.id} className="card p-3">
            <div className="flex items-start gap-2 mb-3">
              <div className="flex-1 min-w-0">
                {deCatalogo ? (
                  <div className="text-xs font-bold leading-tight">{it.nombre}</div>
                ) : (
                  <input
                    value={it.nombre}
                    onChange={(e) => updateItem(it.id, { nombre: e.target.value })}
                    className="input text-xs font-bold py-1"
                    placeholder="Ej: Transporte entrega"
                  />
                )}
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] text-fg-muted">{deCatalogo ? `${it.codigo} · ${it.categoria}` : 'Adicional'}</span>
                  {noCom && <span className="chip bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30 flex-shrink-0">sin comisión</span>}
                </div>
                {deCatalogo && <div className="text-[10px] text-fg-muted">Base {money(it.precioBase)}/día</div>}
              </div>
              <button
                onClick={() => removeItem(it.id)}
                className="p-1.5 hover:bg-red-50 dark:hover:bg-red-500/10 text-fg-subtle hover:text-red-600 rounded flex-shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-2">
              {deCatalogo ? (
                <>
                  <LabelInput label="Cantidad">
                    <input
                      type="number"
                      min="1"
                      value={it.cantidad}
                      onChange={(e) => updateItem(it.id, { cantidad: Number(e.target.value) || 0 })}
                      className="input text-center font-mono"
                    />
                  </LabelInput>
                  <LabelInput label="Días">
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={it.dias}
                      onChange={(e) => updateItem(it.id, { dias: Math.min(30, Math.max(1, Number(e.target.value) || 1)) })}
                      className="input text-center font-mono"
                    />
                  </LabelInput>
                  <LabelInput label="Precio c/u">
                    <PrecioInput
                      value={(Number(it.cantidad) || 1) > 0 ? total / (Number(it.cantidad) || 1) : total}
                      onCommit={(v) => aplicarUnitAllDays(updateItem, it, v)}
                      title={`Precio por unidad para todo el alquiler. Tope ${TOPE_DESCUENTO_PCT}%`}
                      className={`input text-right font-mono ${it.precioBaseDesc != null ? 'border-brand text-brand font-bold' : ''}`}
                    />
                  </LabelInput>
                </>
              ) : (
                <LabelInput label="Valor" className="col-span-3">
                  <input
                    type="number"
                    value={esManual ? it.precioManual : Math.round(auto)}
                    onChange={(e) => updateItem(it.id, { precioManual: Number(e.target.value) || 0 })}
                    className="input text-right font-mono"
                  />
                </LabelInput>
              )}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="text-[10px] text-fg-muted uppercase font-bold">Subtotal {deCatalogo && '(editable)'}</span>
              <span className="text-right">
                {total < auto && <span className="text-[10px] text-fg-subtle line-through font-mono mr-1.5">{money(Math.round(auto))}</span>}
                {deCatalogo ? (
                  <PrecioInput
                    value={total}
                    onCommit={(v) => aplicarTotal(updateItem, it, v)}
                    title="Total de la línea (todos los días). El sistema saca el precio por unidad."
                    className={`input text-right font-mono w-32 inline-block ${total < auto ? 'border-brand text-brand font-bold' : ''}`}
                  />
                ) : (
                  <span className="text-sm font-bold font-mono text-fg">{money(total)}</span>
                )}
                {total < auto && <div className="text-[9px] font-bold text-brand">−{Math.round((1 - total / auto) * 100)}% descuento</div>}
              </span>
            </div>
          </div>
        );
      })}
      <div className="bg-fg text-surface rounded-xl p-3 flex items-center justify-between">
        <span className="text-xs uppercase tracking-wider font-bold">Subtotal (sin IVA)</span>
        <span className="text-base font-bold font-mono">{money(items.reduce((s, it) => s + calcItemTotal(it), 0))}</span>
      </div>
    </div>
  );
}

function TablaItemsDesktop({ items, catalogo = [], updateItem, removeItem }) {
  return (
    <div className="hidden md:block border border-border rounded-xl overflow-x-auto bg-surface">
      <table className="min-w-full text-xs">
        <thead className="bg-surface-sunken border-b border-border text-fg-muted">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Producto</th>
            <th className="px-2 py-2 text-center font-semibold w-20">Cant.</th>
            <th className="px-2 py-2 text-center font-semibold w-20">Días</th>
            <th className="px-2 py-2 text-center font-semibold w-32">Precio</th>
            <th className="px-2 py-2 text-right font-semibold w-28">Subtotal</th>
            <th className="w-10"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((it) => {
            const auto = calcItemAuto(it);
            const total = calcItemTotal(it);
            const noCom = esNoComisionable(it);
            const deCatalogo = catalogo.some((p) => p.codigo === it.codigo);
            const esManual = it.precioManual != null;
            return (
              <tr key={it.id} className="hover:bg-surface-sunken/50 transition">
                <td className="px-3 py-2">
                  {deCatalogo ? (
                    <>
                      <div className="font-semibold flex items-center gap-1.5">{it.nombre}</div>
                      <div className="text-[10px] text-fg-muted mt-0.5">{it.codigo} · {it.categoria} · Base {money(it.precioBase)}/día</div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5">
                        <input
                          value={it.nombre}
                          onChange={(e) => updateItem(it.id, { nombre: e.target.value })}
                          className="input font-semibold py-1"
                          placeholder="Ej: Transporte entrega"
                        />
                        {noCom && <span className="chip bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30 flex-shrink-0">sin comisión</span>}
                      </div>
                      <div className="text-[10px] text-fg-muted mt-0.5">Adicional · valor manual</div>
                    </>
                  )}
                </td>
                <td className="px-2 py-2">
                  {deCatalogo ? (
                    <input
                      type="number"
                      min="1"
                      value={it.cantidad}
                      onChange={(e) => updateItem(it.id, { cantidad: Number(e.target.value) || 0 })}
                      className="input text-center font-mono"
                    />
                  ) : (
                    <div className="text-center text-fg-subtle">—</div>
                  )}
                </td>
                <td className="px-2 py-2">
                  {deCatalogo ? (
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={it.dias}
                      onChange={(e) => updateItem(it.id, { dias: Math.min(30, Math.max(1, Number(e.target.value) || 1)) })}
                      className="input text-center font-mono"
                    />
                  ) : (
                    <div className="text-center text-fg-subtle">—</div>
                  )}
                </td>
                <td className="px-2 py-2">
                  {deCatalogo ? (
                    <PrecioInput
                      value={(Number(it.cantidad) || 1) > 0 ? total / (Number(it.cantidad) || 1) : total}
                      onCommit={(v) => aplicarUnitAllDays(updateItem, it, v)}
                      title={`Precio por unidad para todo el alquiler. Tope ${TOPE_DESCUENTO_PCT}%`}
                      className={`input text-right font-mono ${it.precioBaseDesc != null ? 'border-brand text-brand font-bold' : ''}`}
                    />
                  ) : (
                    <input
                      type="number"
                      value={esManual ? it.precioManual : Math.round(auto)}
                      onChange={(e) => updateItem(it.id, { precioManual: Number(e.target.value) || 0 })}
                      className="input text-right font-mono"
                    />
                  )}
                </td>
                <td className="px-2 py-2 text-right font-mono font-semibold">
                  {total < auto && <div className="text-[9px] text-fg-subtle line-through">{money(Math.round(auto))}</div>}
                  {deCatalogo ? (
                    <PrecioInput
                      value={total}
                      onCommit={(v) => aplicarTotal(updateItem, it, v)}
                      title="Total de la línea (todos los días). El sistema saca el precio por unidad."
                      className={`input text-right font-mono w-28 ${total < auto ? 'border-brand text-brand font-bold' : ''}`}
                    />
                  ) : (
                    <span>{money(total)}</span>
                  )}
                  {total < auto && <div className="text-[9px] font-bold text-brand">−{Math.round((1 - total / auto) * 100)}%</div>}
                </td>
                <td className="px-2 py-2 text-center">
                  <button
                    onClick={() => removeItem(it.id)}
                    className="p-1 hover:bg-red-50 dark:hover:bg-red-500/10 text-fg-subtle hover:text-red-600 rounded"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LabelInput({ label, children, className = '' }) {
  return (
    <div className={className}>
      <label className="block text-[9px] text-fg-muted uppercase font-bold mb-1">{label}</label>
      {children}
    </div>
  );
}

function CajaValor({ titulo, sub, valor, onChange, resaltado = false, nota }) {
  return (
    <div className={`rounded-xl border p-3 ${resaltado ? 'border-amber-300 bg-amber-50/60 dark:bg-amber-500/10 dark:border-amber-500/40' : 'border-border bg-surface'}`}>
      <div className="text-[11px] font-bold text-fg">{titulo}</div>
      {sub && <div className="text-[10px] text-fg-muted">{sub}</div>}
      <div className="flex items-center gap-1.5 mt-2">
        <span className="text-fg-muted text-xs font-mono">$</span>
        <input
          type="number"
          min="0"
          inputMode="numeric"
          value={valor || ''}
          placeholder="0"
          onChange={(e) => onChange(e.target.value)}
          className="input text-right font-mono"
        />
      </div>
      {nota && (
        <div className="text-[10px] text-amber-700 dark:text-amber-400 mt-1.5 flex gap-1">
          <AlertCircle className="w-3 h-3 flex-shrink-0 mt-0.5" /><span>{nota}</span>
        </div>
      )}
    </div>
  );
}

function CostosAdicionales({ valorServicio, setServicio, extrasMontaje, extrasDesmontaje }) {
  const nota = (ev) =>
    !ev.sugiere ? null
      : ev.fuera ? 'Fuera del horario de oficina (9am–4pm): aplica horas extras.'
        : 'Horario cerrado (hora exacta): aplica horas extras.';
  return (
    <div className="mt-4">
      <div className="flex items-center gap-2 mb-2">
        <Wrench className="w-4 h-4 text-brand" />
        <h4 className="text-sm font-bold text-fg">Costos adicionales</h4>
        <span className="chip bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">no comisionan</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <CajaValor titulo="Transporte montaje" sub="Trayecto de entrega / montaje" valor={valorServicio('TRANSP_MONTAJE')} onChange={(v) => setServicio('TRANSP_MONTAJE', v)} />
        <CajaValor titulo="Transporte desmontaje" sub="Trayecto de recogida / desmontaje" valor={valorServicio('TRANSP_DESMONTAJE')} onChange={(v) => setServicio('TRANSP_DESMONTAJE', v)} />
        {extrasMontaje.sugiere && (
          <CajaValor titulo="Horas extras montaje" sub="Valor sugerido (ajústalo)" resaltado nota={nota(extrasMontaje)} valor={valorServicio('HE_MONTAJE')} onChange={(v) => setServicio('HE_MONTAJE', v)} />
        )}
        {extrasDesmontaje.sugiere && (
          <CajaValor titulo="Horas extras desmontaje" sub="Valor sugerido (ajústalo)" resaltado nota={nota(extrasDesmontaje)} valor={valorServicio('HE_DESMONTAJE')} onChange={(v) => setServicio('HE_DESMONTAJE', v)} />
        )}
      </div>
      <p className="text-[10px] text-fg-muted mt-2">
        El transporte se cobra <strong>por trayecto</strong> (montaje y desmontaje por separado). Las horas extras
        aparecen automáticamente cuando el montaje o el desmontaje quedan en horario cerrado o fuera de oficina.
      </p>
    </div>
  );
}

function SelectorProductos({ open, onClose, prods, search, setSearch, cat, setCat, categorias = [], onPick, fechaEvento, events, evId }) {
  return (
    <Modal open={open} onClose={onClose} size="4xl" title="Seleccionar producto">
      <div className="p-4 border-b border-border flex gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
          <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className="input pl-8" />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="input w-auto">
          <option value="TODAS">Todas</option>
          {categorias.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="p-5">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {prods.map((p) => {
            const reservadas = fechaEvento ? unidadesReservadas(p.codigo, fechaEvento, events, evId) : 0;
            const disponibles = p.stock != null ? Math.max(0, p.stock - reservadas) : null;
            return (
              <button
                key={p.id}
                onClick={() => onPick(p)}
                className="text-left card-hover overflow-hidden transition"
              >
                <div className="aspect-square relative overflow-hidden">
                  <FotoProducto foto={p.foto} nombre={p.nombre} />
                  {p.stock != null && (
                    <div className="absolute bottom-1.5 left-1.5">
                      {disponibles === 0 ? (
                        <span className="text-[8px] px-1.5 py-0.5 bg-red-600 text-white rounded-full font-bold">Agotado</span>
                      ) : disponibles <= 5 ? (
                        <span className="text-[8px] px-1.5 py-0.5 bg-amber-500 text-white rounded-full font-bold">Solo {disponibles}</span>
                      ) : (
                        <span className="text-[8px] px-1.5 py-0.5 bg-emerald-500 text-white rounded-full font-bold">{disponibles} disp.</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <div className="text-[9px] text-fg-muted uppercase font-semibold">{p.categoria}</div>
                  <h4 className="text-xs font-semibold line-clamp-2 mt-0.5 text-fg">{p.nombre}</h4>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-sm font-bold font-mono text-fg">{money(p.precio)}</span>
                    <Plus className="w-4 h-4 text-brand" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
