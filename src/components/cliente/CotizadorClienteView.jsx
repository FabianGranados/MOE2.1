import { useEffect, useState } from 'react';
import { usePersistedState } from '../../hooks/usePersistedState.js';
import { toast } from 'sonner';
import { CalendarDays, CheckCircle2, ChevronDown, Clock, Info, Loader2, Minus, Package, Plus, Send, ShoppingCart, Truck, Trash2, UserCheck } from 'lucide-react';
import { EmptyState } from '../shared/EmptyState.jsx';
import { Fld } from '../shared/Fld.jsx';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { money, fmtFechaCorta } from '../../utils/format.js';
import { crearPedido, fetchMisPedidos, fetchMiCabecera, fetchComercialesDisponibles, estimarLinea } from '../../data/pedidos.js';
import { PlanificadorEvento, TIPOS_EVENTO } from './PlanificadorEvento.jsx';

function Stepper({ label, value, onDec, onInc, onSet }) {
  return (
    <div>
      <div className="text-[9px] text-fg-muted uppercase font-bold mb-1">{label}</div>
      <div className="flex items-center gap-1.5">
        <button onClick={onDec} className="p-1.5 rounded-lg border border-border hover:bg-surface-sunken text-fg-muted">
          <Minus className="w-3 h-3" />
        </button>
        {onSet ? (
          <input
            type="number"
            min={1}
            inputMode="numeric"
            value={value}
            onChange={(e) => { const n = parseInt(e.target.value, 10); if (!Number.isNaN(n) && n >= 1) onSet(n); }}
            onFocus={(e) => e.target.select()}
            className="w-10 text-center text-sm font-mono font-semibold bg-transparent border border-border rounded-lg py-1 focus:outline-none focus:border-brand [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            aria-label={label}
          />
        ) : (
          <span className="w-7 text-center text-sm font-mono font-semibold">{value}</span>
        )}
        <button onClick={onInc} className="p-1.5 rounded-lg border border-border hover:bg-surface-sunken text-fg-muted">
          <Plus className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

const ESTADO_META = {
  enviado:     { label: 'Enviado · en espera de tu comercial', cls: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30' },
  en_revision: { label: 'En revisión',                          cls: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30' },
  convertido:  { label: 'Cotización lista',                      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30' },
  rechazado:   { label: 'No disponible',                         cls: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30' }
};

const FORM_VACIO = {
  fechaEvento: '', diasAlquiler: 1, tipoEvento: '', ciudad: '', direccion: '', notas: '',
  // opcion: '' | 'manana' | 'tarde' | 'cerrado'
  montajeFecha: '', montajeOpcion: '', montajeHora: '',
  desmontajeFecha: '', desmontajeOpcion: '', desmontajeHora: ''
};

export function CotizadorClienteView({ currentUser, carrito, updateQty, setDiasTodos, removeFromCart, clearCart, onSeguirComprando }) {
  // Borrador autoguardado en el navegador (sobrevive a salir a agregar
  // productos, recargas e internet lento). Por usuario, para no mezclar.
  const [form, setForm] = usePersistedState(`pedido-borrador-${currentUser?.email || 'anon'}`, FORM_VACIO);
  const [avisoAbierto, setAvisoAbierto] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [pedidos, setPedidos] = useState([]);
  const [cargandoPedidos, setCargandoPedidos] = useState(true);
  // Ruteo: si el cliente tiene un comercial a cargo (cabecera) va automático;
  // si no, elige a quién enviar de la lista (o lo deja al "pozo común").
  const [cabecera, setCabecera] = useState(null);
  const [comerciales, setComerciales] = useState([]);
  const [comercialElegido, setComercialElegido] = useState('');

  const set = (patch) => setForm({ ...form, ...patch });
  const subtotal = carrito.reduce((s, linea) => s + estimarLinea(linea), 0);

  // Días de alquiler: uno solo para todo el pedido. Cuando cambia (o se
  // agregan/quitan productos), todas las líneas quedan con los mismos días.
  useEffect(() => {
    if (carrito.length) setDiasTodos(form.diasAlquiler || 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.diasAlquiler, carrito.length]);

  const cargarPedidos = async () => {
    setCargandoPedidos(true);
    try { setPedidos(await fetchMisPedidos()); }
    finally { setCargandoPedidos(false); }
  };

  useEffect(() => { cargarPedidos(); }, []);

  // Cargar cabecera; si no hay, traer la lista de comerciales para elegir.
  useEffect(() => {
    let vivo = true;
    (async () => {
      const cab = await fetchMiCabecera();
      if (!vivo) return;
      setCabecera(cab);
      if (!cab) {
        const lista = await fetchComercialesDisponibles();
        if (vivo) setComerciales(lista);
      }
    })();
    return () => { vivo = false; };
  }, []);

  const enviar = async () => {
    if (!carrito.length) return;
    if (!form.fechaEvento) { toast.error('Indica la fecha tentativa del evento'); return; }
    if (!form.direccion.trim()) { toast.error('Indica la dirección del evento (la necesitamos para el transporte)'); return; }
    if (!form.ciudad.trim()) { toast.error('Indica la ciudad del evento'); return; }
    setEnviando(true);
    const armarHorario = (fecha, opcion, hora) => {
      if (!fecha && !opcion) return null;
      if (opcion === 'cerrado') return { fecha: fecha || null, tipo: 'cerrado', hora: hora || null, franja: null };
      if (opcion === 'manana' || opcion === 'tarde') return { fecha: fecha || null, tipo: 'abierto', franja: opcion, hora: null };
      return fecha ? { fecha, tipo: 'abierto', franja: null, hora: null } : null;
    };
    const res = await crearPedido(
      {
        clienteEmail: currentUser.email,
        clienteNombre: currentUser.nombre || currentUser.email,
        // Si tiene cabecera, el servidor la fuerza; si no, va su elección.
        comercialId: cabecera ? undefined : (comercialElegido || null),
        fechaEvento: form.fechaEvento,
        tipoEvento: form.tipoEvento,
        ciudad: form.ciudad,
        direccion: form.direccion,
        notas: form.notas,
        montaje: armarHorario(form.montajeFecha, form.montajeOpcion, form.montajeHora),
        desmontaje: armarHorario(form.desmontajeFecha, form.desmontajeOpcion, form.desmontajeHora)
      },
      carrito
    );
    setEnviando(false);
    if (!res.ok) {
      toast.error('No se pudo enviar el pedido', { description: res.error });
      return;
    }
    toast.success('¡Pedido enviado! Tu comercial lo revisará pronto.');
    clearCart();
    setForm(FORM_VACIO); // limpia el borrador guardado
    cargarPedidos();
  };

  return (
    <div className="pb-24 space-y-8">
      <div>
        <h1 className="text-xl font-bold text-fg">Mi pedido</h1>
        <p className="text-sm text-fg-muted mt-0.5">
          Revisa tu selección y envíala. Tu comercial confirma disponibilidad y el valor de transporte/montaje.
        </p>
      </div>

      {carrito.length > 0 && (
        <div className="card overflow-hidden border-brand/30">
          <button
            onClick={() => setAvisoAbierto((v) => !v)}
            className="w-full flex items-center justify-between gap-2 p-3 text-left"
          >
            <span className="flex items-center gap-2 text-[13px] font-semibold text-fg">
              <Info className="w-4 h-4 text-brand" /> Antes de enviar, ten en cuenta
            </span>
            <ChevronDown className={`w-4 h-4 text-fg-muted transition-transform ${avisoAbierto ? 'rotate-180' : ''}`} />
          </button>
          {avisoAbierto && (
            <div className="px-3 pb-3 space-y-3 text-[12px] text-fg-muted border-t border-border pt-3">
              <p>
                El valor que ves es <strong>referencial y solo de los productos</strong>. Tu cotización
                final puede incluir además:
              </p>

              <div className="flex gap-2.5">
                <Clock className="w-4 h-4 flex-shrink-0 mt-0.5 text-brand" />
                <div>
                  <strong className="text-fg">Horario de montaje</strong>
                  <ul className="mt-0.5 space-y-0.5">
                    <li><strong>Abierto</strong> (incluido): montamos dentro de una franja de horas (mañana o tarde), sin hora exacta.</li>
                    <li><strong>Cerrado</strong> (costo adicional): si necesitas una hora exacta de montaje o desmontaje —por ejemplo porque el lugar solo abre a cierta hora— tiene un recargo.</li>
                  </ul>
                </div>
              </div>

              <div className="flex gap-2.5">
                <Truck className="w-4 h-4 flex-shrink-0 mt-0.5 text-brand" />
                <div>
                  <strong className="text-fg">Transporte</strong><br />
                  No está incluido en este estimado. Depende de la ciudad y el lugar del evento; tu comercial lo calcula.
                </div>
              </div>

              <div className="flex gap-2.5">
                <Clock className="w-4 h-4 flex-shrink-0 mt-0.5 text-brand" />
                <div>
                  <strong className="text-fg">Horas extras</strong><br />
                  Si el evento se extiende más de lo previsto, las horas adicionales se cobran aparte.
                </div>
              </div>

              <p className="pt-1">
                Si ya sabes que necesitas <strong>horario cerrado</strong> o tienes alguna duda, déjalo en
                la nota para tu comercial más abajo.
              </p>
            </div>
          )}
        </div>
      )}

      {carrito.length > 0 && (
        <div className="card p-4 border-brand/40 space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-brand/15 text-brand flex items-center justify-center flex-shrink-0">
              <CalendarDays className="w-4 h-4" />
            </span>
            <span className="text-[15px] font-bold text-fg">¿Cuántos días necesitas el mobiliario?</span>
          </div>
          <p className="text-[12px] text-fg-muted">Aplica a todo tu pedido. El alquiler se cobra por día; si es solo para el evento, deja 1.</p>
          <div className="flex items-center gap-2 flex-wrap pt-1">
            {[1, 2, 3, 4, 5].map((n) => {
              const activo = (form.diasAlquiler || 1) === n;
              return (
                <button
                  key={n}
                  onClick={() => set({ diasAlquiler: n })}
                  className={`w-12 h-12 rounded-xl text-base font-bold border transition active:scale-95 ${activo ? 'border-brand bg-brand text-white shadow-sm' : 'border-border text-fg-muted hover:border-fg-subtle'}`}
                >
                  {n}
                </button>
              );
            })}
            <input
              type="number"
              min={1}
              inputMode="numeric"
              value={form.diasAlquiler || 1}
              onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v) && v >= 1) set({ diasAlquiler: Math.min(60, v) }); }}
              onFocus={(e) => e.target.select()}
              className="w-16 h-12 text-center text-base font-bold border border-border rounded-xl bg-transparent focus:outline-none focus:border-brand [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              aria-label="Días de alquiler"
            />
            <span className="text-[12px] text-fg-muted">día{(form.diasAlquiler || 1) !== 1 ? 's' : ''}</span>
          </div>
        </div>
      )}

      {carrito.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Tu pedido está vacío"
          description="Agrega productos desde el catálogo."
          action={<button onClick={onSeguirComprando} className="btn-primary"><Package className="w-3.5 h-3.5" /> Ir al catálogo</button>}
        />
      ) : (
        <div className="grid lg:grid-cols-3 gap-5 items-start">
          {/* Items */}
          <div className="lg:col-span-2 space-y-2">
            {carrito.map((linea) => {
              const { producto: p, cantidad, dias } = linea;
              return (
                <div key={p.id} className="card p-3">
                  <div className="flex gap-3 items-start">
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-surface-sunken flex-shrink-0">
                      <FotoProducto foto={p.foto} nombre={p.nombre} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-fg flex items-center gap-1.5">
                        <span className="truncate">{p.nombre}</span>
                        {p.esPaquete && <Package className="w-3 h-3 text-brand flex-shrink-0" />}
                      </div>
                      <div className="text-[10px] text-fg-muted">{p.coleccionNombre}</div>
                      <div className="text-[11px] font-mono text-fg-muted mt-0.5">{money(p.precio)} base/día</div>
                    </div>
                    <button onClick={() => removeFromCart(p.id)} className="p-1.5 text-fg-subtle hover:text-red-600 flex-shrink-0">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-end justify-between gap-3 mt-3 pt-3 border-t border-border flex-wrap">
                    <div className="flex gap-4 items-end">
                      <Stepper label="Unidades" value={cantidad} onDec={() => updateQty(p.id, cantidad - 1)} onInc={() => updateQty(p.id, cantidad + 1)} onSet={(n) => updateQty(p.id, n)} />
                      <div>
                        <div className="text-[9px] text-fg-muted uppercase font-bold mb-1">Días</div>
                        <div className="text-sm font-mono font-semibold text-fg-muted h-[30px] flex items-center">{dias}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] text-fg-muted uppercase font-bold">Subtotal</div>
                      <div className="text-sm font-bold font-mono text-fg">{money(estimarLinea(linea))}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Resumen + envío */}
          <div className="card p-4 space-y-3 lg:sticky lg:top-4">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider font-bold text-fg-muted">Estimado</span>
              <span className="text-lg font-bold font-mono text-fg">{money(subtotal)}</span>
            </div>
            <div className="text-[11px] text-fg-muted bg-surface-sunken rounded-lg p-2.5 flex gap-2">
              <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-brand" />
              <span>Valor referencial de productos. <strong>Transporte, montaje y disponibilidad</strong> los confirma tu comercial.</span>
            </div>

            {/* Ruteo del pedido */}
            {cabecera ? (
              <div className="text-[11px] bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-lg p-2.5 flex gap-2 items-center">
                <UserCheck className="w-4 h-4 flex-shrink-0 text-emerald-600" />
                <span className="text-emerald-800 dark:text-emerald-300">Te atiende <strong>{cabecera.nombre}</strong>. Tu pedido le llegará directo.</span>
              </div>
            ) : (
              <Fld label="¿Quién te atiende?" hint="Si no lo sabes, déjalo así y un asesor lo tomará.">
                <select value={comercialElegido} onChange={(e) => setComercialElegido(e.target.value)} className="input">
                  <option value="">Aún no tengo asesor asignado</option>
                  {comerciales.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
              </Fld>
            )}

            <div className="pt-1 space-y-2.5 border-t border-border">
              {/* Calendario + días + montaje/recogida */}
              <PlanificadorEvento
                form={form}
                set={set}
                dias={form.diasAlquiler || 1}
                onDias={(n) => set({ diasAlquiler: Math.min(60, Math.max(1, Number(n) || 1)) })}
                mostrarDias={false}
              />

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Fld label="Tipo de evento">
                  <select value={form.tipoEvento} onChange={(e) => set({ tipoEvento: e.target.value })} className="input">
                    <option value="">Selecciona…</option>
                    {TIPOS_EVENTO.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Fld>
                <Fld label="Ciudad" required>
                  <input value={form.ciudad} onChange={(e) => set({ ciudad: e.target.value })} placeholder="Bogotá" className="input" />
                </Fld>
              </div>
              <Fld label="Dirección / lugar" required hint="La necesitamos para el transporte">
                <input value={form.direccion} onChange={(e) => set({ direccion: e.target.value })} placeholder="Dónde sería el montaje" className="input" />
              </Fld>

              <Fld label="Nota para tu comercial (opcional)">
                <textarea value={form.notas} onChange={(e) => set({ notas: e.target.value })} rows={2} className="input resize-none" placeholder="Cualquier detalle que debamos saber" />
              </Fld>
            </div>

            <button onClick={enviar} disabled={enviando} className="btn-primary w-full justify-center">
              {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {enviando ? 'Enviando...' : 'Enviar a mi comercial'}
            </button>
            <button onClick={onSeguirComprando} className="btn-ghost w-full justify-center text-[11px]">Seguir agregando productos</button>
          </div>
        </div>
      )}

      {/* Mis pedidos enviados */}
      <div>
        <h2 className="text-sm font-bold text-fg mb-3">Mis pedidos enviados</h2>
        {cargandoPedidos ? (
          <div className="text-xs text-fg-muted flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando...</div>
        ) : pedidos.length === 0 ? (
          <p className="text-xs text-fg-muted">Todavía no has enviado pedidos.</p>
        ) : (
          <div className="space-y-2">
            {pedidos.map((ped) => {
              const meta = ESTADO_META[ped.estado] || ESTADO_META.enviado;
              return (
                <div key={ped.id} className="card p-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-fg-muted" />
                      <span className="font-semibold text-fg">{ped.items.length} producto{ped.items.length !== 1 ? 's' : ''}</span>
                      <span className="text-fg-muted">· evento {ped.fechaEvento ? fmtFechaCorta(ped.fechaEvento) : 'sin fecha'}</span>
                    </div>
                    <span className={`chip ${meta.cls}`}>{meta.label}</span>
                  </div>
                  <div className="text-[11px] text-fg-muted mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5">
                    {ped.items.map((it) => (
                      <span key={it.id}>{it.cantidad}× {it.nombre}{it.dias > 1 ? ` · ${it.dias} días` : ''}</span>
                    ))}
                  </div>
                  {ped.estado === 'rechazado' && ped.motivoRechazo && (
                    <div className="text-[11px] text-red-700 dark:text-red-300 mt-1.5">Motivo: {ped.motivoRechazo}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
