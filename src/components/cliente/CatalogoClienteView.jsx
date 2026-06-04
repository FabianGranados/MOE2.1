import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, ChevronDown, Package, Plus, Search, ShoppingCart } from 'lucide-react';
import { money } from '../../utils/format.js';

// Acento magenta luminoso de marca, fijo para la vitrina oscura.
const MAGENTA = '#FF6FE6';

// Atajos por tipo de pieza (como la web). Orden y etiqueta visible.
const TIPOS = [
  { key: 'sofas', label: 'Sofás' }, { key: 'poltronas', label: 'Poltronas' },
  { key: 'puffs', label: 'Puffs' }, { key: 'sillas', label: 'Sillas' },
  { key: 'mesas', label: 'Mesas' }, { key: 'barras', label: 'Barras' },
  { key: 'espejos', label: 'Espejos' }, { key: 'tablones', label: 'Tablones' },
  { key: 'sets', label: 'Sets' }, { key: 'otros', label: 'Otros' }
];

export function CatalogoClienteView({ catalogoApi, carrito, addToCart, onGoToCart }) {
  const { catalogo, colecciones, hydrated } = catalogoApi;
  const [search, setSearch] = useState('');
  const [colFiltro, setColFiltro] = useState('TODAS');
  const [tipoFiltro, setTipoFiltro] = useState('TODOS');

  const enCarrito = useMemo(() => new Set(carrito.map((c) => c.producto.id)), [carrito]);
  // El cliente solo ve lo activo en inventario Y publicado (con precio puesto).
  const activos = useMemo(
    () => catalogo.filter((p) => p.activo && p.publicado !== false),
    [catalogo]
  );

  // Tipos disponibles (atajos), respetando el orden de TIPOS.
  const tiposDisponibles = useMemo(() => {
    const presentes = new Set(activos.map((p) => p.tipo).filter(Boolean));
    return TIPOS.filter((t) => presentes.has(t.key));
  }, [activos]);

  // Foto representativa de una colección: su portada o la 1ra foto de producto.
  const fotoColeccion = (colId) => {
    const col = colecciones.find((c) => c.id === colId);
    if (col?.fotoUrl) return col.fotoUrl;
    return activos.find((p) => p.coleccionId === colId && p.foto)?.foto || '';
  };

  // Colecciones con al menos un producto, para las tarjetas grandes + atajos.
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
    () => activos.filter((p) => {
      if (colFiltro !== 'TODAS' && p.coleccionId !== colFiltro) return false;
      if (tipoFiltro !== 'TODOS' && p.tipo !== tipoFiltro) return false;
      if (search) return `${p.nombre} ${p.codigo}`.toLowerCase().includes(search.toLowerCase());
      return true;
    }),
    [activos, colFiltro, tipoFiltro, search]
  );

  const tituloSeccion = colFiltro === 'TODAS'
    ? 'Todo el mobiliario'
    : (colecciones.find((c) => c.id === colFiltro)?.nombre || 'Productos');

  const totalCarrito = carrito.reduce((s, c) => s + c.cantidad, 0);

  return (
    <div className="pb-24 -mx-4 md:-mx-8 -mt-4 md:-mt-8">
      {/* Vitrina oscura inmersiva */}
      <div className="relative min-h-screen bg-[#0c0b12] text-white px-4 md:px-8 pt-6 md:pt-8 overflow-hidden">
        {/* Glow magenta de fondo */}
        <div
          className="pointer-events-none absolute -top-24 right-0 w-[480px] h-[480px] rounded-full blur-[120px] opacity-30"
          style={{ background: `radial-gradient(circle, ${MAGENTA}, transparent 70%)` }}
        />

        <div className="relative">
          {/* Encabezado */}
          <div className="mb-6">
            <div className="text-[10px] uppercase tracking-[0.25em] text-white/40 font-semibold mb-1.5">Catálogo virtual</div>
            <h1 className="font-serif text-3xl md:text-4xl font-medium tracking-tight">Decolounge</h1>
            <p className="text-sm text-white/55 mt-1.5 max-w-lg">
              Explora mobiliario y servicios, añade lo que te enamore y envíalo a tu comercial para cotizar.
            </p>
          </div>

          {!hydrated ? (
            <div className="text-white/50 text-sm py-20 text-center">Cargando catálogo…</div>
          ) : activos.length === 0 ? (
            <div className="text-white/50 text-sm py-20 text-center">
              <Package className="w-8 h-8 mx-auto mb-3 opacity-40" />
              Tu comercial está preparando el catálogo. Vuelve pronto.
            </div>
          ) : (
            <>
              {/* Tarjetas de colección (scroll horizontal) */}
              <div className="flex gap-3 overflow-x-auto pb-3 -mx-1 px-1 snap-x scrollbar-thin">
                {tarjetas.map((t) => {
                  const activa = colFiltro === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => { setColFiltro(t.id); setTipoFiltro('TODOS'); }}
                      className={`group relative flex-shrink-0 w-[190px] h-[125px] rounded-2xl overflow-hidden snap-start ring-1 transition ${
                        activa ? 'ring-2' : 'ring-white/10 hover:ring-white/25'
                      }`}
                      style={activa ? { '--tw-ring-color': MAGENTA } : undefined}
                    >
                      {t.foto ? (
                        <img src={t.foto} alt={t.nombre} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                      <div className="absolute bottom-0 left-0 right-0 p-3 text-left">
                        <div className="font-serif text-base leading-tight">{t.nombre}</div>
                        <div className="text-[10px] text-white/55 mt-0.5">{t.total} pieza{t.total !== 1 ? 's' : ''}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Atajos por tipo (chips) */}
              {tiposDisponibles.length > 0 && (
                <div className="flex items-center gap-2 mt-3 overflow-x-auto pb-1 scrollbar-thin">
                  <span className="text-[10px] uppercase tracking-[0.2em] text-white/35 font-semibold flex-shrink-0">Atajos</span>
                  {[{ key: 'TODOS', label: 'Todo' }, ...tiposDisponibles].map((t) => {
                    const activa = tipoFiltro === t.key;
                    return (
                      <button
                        key={t.key}
                        onClick={() => setTipoFiltro(t.key)}
                        className={`flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
                          activa ? 'text-black' : 'text-white/70 border-white/15 hover:border-white/35'
                        }`}
                        style={activa ? { background: MAGENTA, borderColor: MAGENTA } : undefined}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Título de sección + búsqueda */}
              <div className="flex items-end justify-between gap-4 flex-wrap mt-8 mb-4">
                <h2 className="font-serif text-2xl md:text-3xl">{tituloSeccion}</h2>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar una pieza…"
                    className="w-full bg-white/5 border border-white/10 rounded-full pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/30 focus:bg-white/[0.07]"
                  />
                </div>
              </div>

              {/* Grilla de productos */}
              {visibles.length === 0 ? (
                <div className="text-white/45 text-sm py-16 text-center">Sin piezas que coincidan con tu búsqueda.</div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
                  {visibles.map((p, idx) => (
                    <ProductoCard
                      key={p.id}
                      producto={p}
                      idx={idx}
                      enCarrito={enCarrito.has(p.id)}
                      onAdd={() => addToCart(p)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Botón flotante: ir al pedido */}
      {totalCarrito > 0 && (
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={onGoToCart}
          className="fixed bottom-24 md:bottom-8 right-4 md:right-8 z-30 inline-flex items-center gap-2 rounded-full pl-4 pr-5 py-3 font-semibold text-black shadow-lg"
          style={{ background: MAGENTA, boxShadow: `0 10px 30px -8px ${MAGENTA}` }}
        >
          <ShoppingCart className="w-4 h-4" />
          Ver mi pedido
          <span className="ml-1 bg-black/20 rounded-full px-2 py-0.5 text-[11px] font-bold">{totalCarrito}</span>
        </motion.button>
      )}
    </div>
  );
}

function ProductoCard({ producto: p, idx, enCarrito, onAdd }) {
  const [verIncluye, setVerIncluye] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(idx * 0.02, 0.3), duration: 0.2 }}
      className="group relative rounded-2xl overflow-hidden bg-white/[0.03] ring-1 ring-white/10 hover:ring-white/20 transition flex flex-col"
    >
      <div className="aspect-[4/3] relative overflow-hidden bg-white/5">
        {p.foto ? (
          <img src={p.foto} alt={p.nombre} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-white/25">
            <Package className="w-8 h-8" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition" />

        {p.esPaquete && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/55 backdrop-blur text-white border border-white/15">
            <Package className="w-2.5 h-2.5" /> Set
          </span>
        )}

        {/* Botón + (agregar) */}
        <button
          onClick={onAdd}
          disabled={enCarrito}
          title={enCarrito ? 'Ya está en tu pedido' : 'Agregar al pedido'}
          className="absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center text-black transition active:scale-90 disabled:cursor-default"
          style={{ background: enCarrito ? '#34d399' : MAGENTA }}
        >
          {enCarrito ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
        </button>
      </div>

      <div className="p-3 flex flex-col flex-1">
        <div className="text-[9px] uppercase tracking-[0.18em] font-semibold mb-1" style={{ color: MAGENTA }}>
          {p.coleccionNombre || 'Mobiliario'}
        </div>
        <h4 className="font-serif text-[15px] leading-tight line-clamp-2 min-h-[2.4rem]">{p.nombre}</h4>

        {p.esPaquete && p.incluye && (
          <div className="mt-1.5">
            <button
              onClick={() => setVerIncluye((v) => !v)}
              className="text-[10px] font-semibold inline-flex items-center gap-0.5"
              style={{ color: MAGENTA }}
            >
              ¿Qué incluye?
              <ChevronDown className={`w-3 h-3 transition-transform ${verIncluye ? 'rotate-180' : ''}`} />
            </button>
            {verIncluye && (
              <div className="mt-1 text-[10px] text-white/60 bg-white/5 rounded-lg p-2 whitespace-pre-line leading-relaxed">
                {p.incluye}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between mt-auto pt-2.5">
          <span className="text-sm font-semibold">{p.precio > 0 ? money(p.precio) : <span className="text-white/50 text-xs font-normal">A cotizar</span>}</span>
          {enCarrito ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
              <Check className="w-3.5 h-3.5" /> Agregado
            </span>
          ) : (
            <button
              onClick={onAdd}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/80 hover:text-white"
            >
              Agregar <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
