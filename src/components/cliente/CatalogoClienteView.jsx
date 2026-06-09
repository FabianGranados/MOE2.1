import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, ChevronDown, Minus, Package, Plus, Ruler, Search, ShoppingCart, Sparkles, X, ZoomIn } from 'lucide-react';
import { money } from '../../utils/format.js';
import { formatMedidas } from '../inventario/MedidasSelector.jsx';
import { usePromociones } from '../../hooks/usePromociones.js';
import { promoVigente } from '../../data/promociones.js';
import { PromoBanner } from '../shared/PromoBanner.jsx';
import { ScrollRow } from '../shared/ScrollRow.jsx';

// Acento magenta de marca (legible sobre fondo claro).
const ACENTO = '#d61f9d';

// Atajos por tipo de pieza. Orden y etiqueta visible.
const TIPOS = [
  { key: 'sofas', label: 'Sofás' }, { key: 'poltronas', label: 'Poltronas' },
  { key: 'puffs', label: 'Puffs' }, { key: 'sillas', label: 'Sillas' },
  { key: 'mesas', label: 'Mesas' }, { key: 'barras', label: 'Barras' },
  { key: 'espejos', label: 'Espejos' }, { key: 'tablones', label: 'Tablones' },
  { key: 'sets', label: 'Sets' }, { key: 'otros', label: 'Otros' }
];

export function CatalogoClienteView({ catalogoApi, carrito, addToCart, updateQty, removeFromCart, onGoToCart }) {
  const { catalogo, colecciones, sets, hydrated } = catalogoApi;
  const { promos } = usePromociones();
  const [search, setSearch] = useState('');
  const [colFiltro, setColFiltro] = useState('TODAS');
  const [tipoFiltro, setTipoFiltro] = useState('TODOS');
  const [promosOpen, setPromosOpen] = useState(false);

  // Cantidad por producto en el carrito (0 si no está).
  const cartMap = useMemo(() => new Map(carrito.map((c) => [c.producto.id, c.cantidad])), [carrito]);
  // El cliente ve lo publicado: SETS (combos) primero + piezas sueltas con precio.
  const activos = useMemo(() => {
    const prods = catalogo.filter((p) => p.activo && p.publicado !== false);
    const nombreCol = (id) => colecciones.find((c) => c.id === id)?.nombre || 'Sets';
    const setProds = (sets || []).filter((s) => s.publicado).map((s) => ({
      id: s.id,
      coleccionId: s.coleccionId || null,
      coleccionNombre: s.coleccionId ? nombreCol(s.coleccionId) : 'Sets',
      categoria: s.coleccionId ? nombreCol(s.coleccionId) : 'Sets',
      codigo: '',
      nombre: s.nombre,
      tipo: 'sets',
      precio: s.precio,
      foto: s.foto,
      fotoUrl: s.foto,
      esPaquete: true,
      incluye: s.incluye,
      esSet: true,
      disponible: s.disponible,
      activo: true,
      publicado: true
    }));
    return [...setProds, ...prods];
  }, [catalogo, sets, colecciones]);

  // Promos vigentes, segmentadas por la categoría que el cliente está viendo.
  // Sin categorías asignadas = en todo el catálogo. Con categorías = solo ahí
  // (y no aparecen en la vista "Todo el mobiliario").
  const promosVigentes = useMemo(() => {
    return promos.filter((p) => {
      if (!promoVigente(p)) return false;
      const targets = p.coleccionIds || [];
      if (targets.length === 0) return true;
      if (colFiltro === 'TODAS') return false;
      return targets.includes(colFiltro);
    });
  }, [promos, colFiltro]);

  const tiposDisponibles = useMemo(() => {
    const presentes = new Set(activos.map((p) => p.tipo).filter(Boolean));
    return TIPOS.filter((t) => presentes.has(t.key));
  }, [activos]);

  const fotoColeccion = (colId) => {
    const col = colecciones.find((c) => c.id === colId);
    if (col?.fotoUrl) return col.fotoUrl;
    return activos.find((p) => p.coleccionId === colId && p.foto)?.foto || '';
  };

  const coleccionesConProductos = useMemo(() => {
    return colecciones
      .map((c) => ({ ...c, total: activos.filter((p) => p.coleccionId === c.id).length, foto: fotoColeccion(c.id) }))
      .filter((c) => c.total > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colecciones, activos]);

  const tarjetas = useMemo(() => [
    { id: 'TODAS', nombre: 'Todo el mobiliario', foto: activos.find((p) => p.foto)?.foto || '', total: activos.length },
    ...coleccionesConProductos
  ], [coleccionesConProductos, activos]);

  const visibles = useMemo(
    () => {
      const q = search.trim().toLowerCase();
      return activos.filter((p) => {
        // La búsqueda es GLOBAL: si el cliente escribe algo, busca en todo el
        // catálogo sin importar la categoría o el tipo que tenga seleccionado.
        if (q) return `${p.nombre} ${p.codigo}`.toLowerCase().includes(q);
        if (colFiltro !== 'TODAS' && p.coleccionId !== colFiltro) return false;
        if (tipoFiltro !== 'TODOS' && p.tipo !== tipoFiltro) return false;
        return true;
      });
    },
    [activos, colFiltro, tipoFiltro, search]
  );

  const tituloSeccion = search.trim()
    ? `Resultados para “${search.trim()}”`
    : colFiltro === 'TODAS'
      ? 'Todo el mobiliario'
      : (colecciones.find((c) => c.id === colFiltro)?.nombre || 'Productos');

  const totalCarrito = carrito.reduce((s, c) => s + c.cantidad, 0);
  // Valor aproximado de lo que llevan (solo piezas con precio; el cotizador
  // calcula el total real con días e IVA).
  const totalValor = carrito.reduce((s, c) => s + (c.producto.precio > 0 ? c.producto.precio * c.cantidad : 0), 0);

  return (
    <div className="pb-24 -mx-4 md:-mx-8 -mt-4 md:-mt-8 bg-stone-100 min-h-screen">
      {/* Cabecera de marca (franja clara) */}
      <div className="bg-white border-b border-stone-200">
        <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <div className="text-[10px] uppercase tracking-[0.25em] text-stone-400 font-semibold mb-0.5">Catálogo virtual</div>
              <h1 className="font-serif text-2xl md:text-3xl font-semibold tracking-tight text-stone-900">Decolounge</h1>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar una pieza…"
                className="w-full bg-stone-100 border border-stone-200 rounded-full pl-10 pr-4 py-2.5 text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 focus:bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-4 md:px-8 pt-5">
        {!hydrated ? (
          <div className="text-stone-400 text-sm py-20 text-center">Cargando catálogo…</div>
        ) : activos.length === 0 ? (
          <div className="text-stone-400 text-sm py-20 text-center">
            <Package className="w-8 h-8 mx-auto mb-3 opacity-40" />
            Tu comercial está preparando el catálogo. Vuelve pronto.
          </div>
        ) : (
          <>
            {/* Atajos de colección (chips con miniatura) */}
            <ScrollRow className="pb-2">
              <div className="flex gap-3">
              {tarjetas.map((t) => {
                const activa = colFiltro === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => { setColFiltro(t.id); setTipoFiltro('TODOS'); }}
                    className={`group flex items-center gap-3 flex-shrink-0 pl-2 pr-5 py-2 rounded-full border transition ${
                      activa ? 'bg-white shadow-sm' : 'bg-white/60 border-stone-200 hover:bg-white hover:border-stone-300'
                    }`}
                    style={activa ? { borderColor: ACENTO } : undefined}
                  >
                    <span className="w-14 h-14 rounded-full overflow-hidden bg-stone-100 flex-shrink-0 ring-1 ring-stone-200">
                      {t.foto
                        ? <img src={t.foto} alt="" className="w-full h-full object-cover" />
                        : <span className="w-full h-full flex items-center justify-center text-stone-300"><Package className="w-6 h-6" /></span>}
                    </span>
                    <span className="text-left">
                      <span className="block text-[15px] font-semibold leading-tight text-stone-800">{t.nombre}</span>
                      <span className="block text-[12px] text-stone-400 leading-tight mt-0.5">{t.total} pieza{t.total !== 1 ? 's' : ''}</span>
                    </span>
                  </button>
                );
              })}
              </div>
            </ScrollRow>

            {/* Cuerpo: grilla + panel de promos */}
            <div className="flex gap-6 mt-5 items-start">
              {/* Columna principal */}
              <div className="flex-1 min-w-0">
                {/* Título + atajos por tipo */}
                <div className="flex items-end justify-between gap-4 flex-wrap mb-4">
                  <h2 className="font-serif text-xl md:text-2xl text-stone-900">{tituloSeccion}</h2>
                  {tiposDisponibles.length > 0 && (
                    <ScrollRow className="pb-1 w-full sm:w-auto sm:max-w-[60%] min-w-0" step={180}>
                      <div className="flex items-center gap-1.5">
                      {[{ key: 'TODOS', label: 'Todo' }, ...tiposDisponibles].map((t) => {
                        const activa = tipoFiltro === t.key;
                        return (
                          <button
                            key={t.key}
                            onClick={() => setTipoFiltro(t.key)}
                            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
                              activa ? 'text-white border-transparent' : 'text-stone-500 bg-white border-stone-200 hover:border-stone-300'
                            }`}
                            style={activa ? { background: ACENTO } : undefined}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                      </div>
                    </ScrollRow>
                  )}
                </div>

                {/* Promos en móvil/tablet: barra delgada y desplegable para que
                    los productos no pierdan protagonismo. */}
                {promosVigentes.length > 0 && (
                  <div className="lg:hidden mb-4">
                    <button
                      onClick={() => setPromosOpen((o) => !o)}
                      className="w-full flex items-center justify-between gap-2 rounded-full bg-white border border-stone-200 px-4 py-2 text-[12px] font-semibold text-stone-700"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" style={{ color: ACENTO }} />
                        {promosVigentes.length} promoci{promosVigentes.length !== 1 ? 'ones' : 'ón'} para ti
                      </span>
                      <ChevronDown className={`w-4 h-4 transition-transform ${promosOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {promosOpen && (
                      <div className="mt-2 space-y-2">
                        {promosVigentes.map((promo) => (
                          <PromoBanner key={promo.id} promo={{ ...promo, tamano: 'normal' }} compact />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {visibles.length === 0 ? (
                  <div className="text-stone-400 text-sm py-16 text-center bg-white rounded-2xl border border-stone-200">
                    Sin piezas que coincidan con tu búsqueda.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
                    {visibles.map((p, idx) => (
                      <ProductoCard
                        key={p.id}
                        producto={p}
                        idx={idx}
                        cantidad={cartMap.get(p.id) || 0}
                        onAdd={() => addToCart(p)}
                        onQty={(n) => updateQty(p.id, n)}
                        onRemove={() => removeFromCart(p.id)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Panel derecho de promociones (desktop) */}
              {promosVigentes.length > 0 && (
                <aside className="hidden lg:block w-72 flex-shrink-0 sticky top-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-400">
                    <Sparkles className="w-3.5 h-3.5" style={{ color: ACENTO }} /> Promociones
                  </div>
                  {promosVigentes.map((promo) => (
                    <PromoBanner key={promo.id} promo={promo} />
                  ))}
                </aside>
              )}
            </div>
          </>
        )}
      </div>

      {/* Botón flotante: ir al pedido */}
      {totalCarrito > 0 && (
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={onGoToCart}
          className="fixed bottom-24 md:bottom-8 right-4 md:right-8 z-30 inline-flex items-center gap-2 rounded-full pl-4 pr-5 py-3 font-semibold text-white shadow-lg"
          style={{ background: ACENTO, boxShadow: `0 10px 30px -8px ${ACENTO}` }}
        >
          <ShoppingCart className="w-4 h-4" />
          <span className="flex flex-col items-start leading-tight">
            <span>Ver mi pedido</span>
            {totalValor > 0 && <span className="text-[10px] font-normal opacity-90">{money(totalValor)}</span>}
          </span>
          <span className="ml-1 bg-black/20 rounded-full px-2 py-0.5 text-[11px] font-bold">{totalCarrito}</span>
        </motion.button>
      )}
    </div>
  );
}

function ProductoCard({ producto: p, idx, cantidad, onAdd, onQty, onRemove }) {
  const [verIncluye, setVerIncluye] = useState(false);
  const [verDetalle, setVerDetalle] = useState(false);
  const enCarrito = cantidad > 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(idx * 0.02, 0.3), duration: 0.2 }}
      className="group relative rounded-2xl overflow-hidden bg-white ring-1 ring-stone-200 hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col"
    >
      <button
        type="button"
        onClick={() => setVerDetalle(true)}
        title="Ver más grande"
        className="aspect-square relative overflow-hidden bg-stone-100 cursor-zoom-in block w-full"
      >
        {p.foto ? (
          <img src={p.foto} alt={p.nombre} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-stone-300">
            <Package className="w-8 h-8" />
          </div>
        )}

        {p.esPaquete && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/65 backdrop-blur text-white">
            <Package className="w-2.5 h-2.5" /> Set
          </span>
        )}
        {p.esSet && p.disponible === 0 && (
          <span className="absolute bottom-2 left-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-600/90 text-white">
            Sin stock hoy
          </span>
        )}

        {/* Hint de ampliar (aparece al pasar el mouse) */}
        <span className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/55 backdrop-blur text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
          <ZoomIn className="w-3.5 h-3.5" />
        </span>
      </button>

      {/* Botón superior: agregar si no está; si ya está, tócalo para quitar.
          Muestra chulo verde y al pasar/tocar revela la X (afordancia de quitar). */}
      <button
        onClick={enCarrito ? onRemove : onAdd}
        title={enCarrito ? 'Quitar del pedido' : 'Agregar al pedido'}
        className="group/btn absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center text-white shadow-md transition active:scale-90 z-10"
        style={{ background: enCarrito ? '#10b981' : ACENTO }}
      >
        {enCarrito ? (
          <>
            <Check className="w-4 h-4 group-hover/btn:hidden" />
            <X className="w-4 h-4 hidden group-hover/btn:block" />
          </>
        ) : (
          <Plus className="w-4 h-4" />
        )}
      </button>

      <div className="p-3 flex flex-col flex-1">
        <div className="text-[9px] uppercase tracking-[0.18em] font-semibold mb-1" style={{ color: ACENTO }}>
          {p.coleccionNombre || 'Mobiliario'}
        </div>
        <h4 className="font-serif text-[15px] leading-tight line-clamp-2 min-h-[2.4rem] text-stone-800">{p.nombre}</h4>

        {p.esPaquete && p.incluye && (
          <div className="mt-1.5">
            <button
              onClick={() => setVerIncluye((v) => !v)}
              className="text-[10px] font-semibold inline-flex items-center gap-0.5 text-stone-500 hover:text-stone-700"
            >
              ¿Qué incluye?
              <ChevronDown className={`w-3 h-3 transition-transform ${verIncluye ? 'rotate-180' : ''}`} />
            </button>
            {verIncluye && (
              <div className="mt-1 text-[10px] text-stone-600 bg-stone-50 rounded-lg p-2 whitespace-pre-line leading-relaxed">
                {p.incluye}
              </div>
            )}
          </div>
        )}

        <div className="mt-auto pt-2.5 border-t border-stone-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-stone-900">{p.precio > 0 ? money(p.precio) : <span className="text-stone-400 text-xs font-normal">A cotizar</span>}</span>
            {enCarrito && p.precio > 0 && (
              <span className="text-[11px] font-semibold text-stone-400">{money(p.precio * cantidad)}</span>
            )}
          </div>

          {!enCarrito ? (
            <button
              onClick={onAdd}
              className="w-full inline-flex items-center justify-center gap-1 rounded-full py-1.5 text-[12px] font-bold text-white transition active:scale-95"
              style={{ background: ACENTO }}
            >
              <Plus className="w-3.5 h-3.5" /> Agregar
            </button>
          ) : (
            <div className="flex items-center rounded-full border border-stone-200 overflow-hidden w-fit">
              <button
                onClick={() => onQty(cantidad - 1)}
                className="w-8 h-7 flex items-center justify-center text-stone-600 hover:bg-stone-100 transition"
                title={cantidad === 1 ? 'Quitar' : 'Restar'}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={cantidad}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10);
                  if (!Number.isNaN(n) && n >= 1) onQty(n);
                }}
                onFocus={(e) => e.target.select()}
                className="w-10 text-center text-[13px] font-bold text-stone-800 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                aria-label="Cantidad"
              />
              <button
                onClick={() => onQty(cantidad + 1)}
                className="w-8 h-7 flex items-center justify-center text-white transition active:scale-90"
                style={{ background: ACENTO }}
                title="Sumar"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Detalle ampliado · en la misma página (sin navegar) */}
      {verDetalle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setVerDetalle(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl overflow-hidden max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            <div className="relative bg-stone-100">
              <div className="aspect-square">
                {p.foto ? (
                  <img src={p.foto} alt={p.nombre} className="w-full h-full object-contain" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-stone-300"><Package className="w-12 h-12" /></div>
                )}
              </div>
              <button
                onClick={() => setVerDetalle(false)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75 transition"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4">
              <div className="text-[10px] uppercase tracking-[0.18em] font-semibold" style={{ color: ACENTO }}>
                {p.coleccionNombre || 'Mobiliario'}
              </div>
              <h3 className="font-serif text-xl leading-tight text-stone-800 mt-1">{p.nombre}</h3>
              {formatMedidas(p) && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-stone-600 bg-stone-50 border border-stone-200 rounded-full px-3 py-1">
                  <Ruler className="w-3.5 h-3.5" style={{ color: ACENTO }} /> {formatMedidas(p)}
                </div>
              )}
              {p.incluye && (
                <div className="mt-3">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-stone-400 mb-1">Incluye</div>
                  <div className="text-[12px] text-stone-600 bg-stone-50 rounded-lg p-3 whitespace-pre-line leading-relaxed">{p.incluye}</div>
                </div>
              )}
              <div className="flex items-center justify-between mt-4">
                <span className="text-lg font-bold text-stone-900">
                  {p.precio > 0 ? money(p.precio) : <span className="text-stone-400 text-sm font-normal">A cotizar</span>}
                </span>
                <button
                  onClick={() => { if (!enCarrito) onAdd(); setVerDetalle(false); }}
                  disabled={enCarrito}
                  className="px-4 py-2 rounded-full text-white font-semibold text-sm transition active:scale-95 disabled:opacity-90"
                  style={{ background: enCarrito ? '#10b981' : ACENTO }}
                >
                  {enCarrito ? 'Ya está en tu pedido ✓' : 'Agregar al pedido'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
