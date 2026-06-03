import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, ChevronDown, Package, Plus, Search, ShoppingCart } from 'lucide-react';
import { EmptyState } from '../shared/EmptyState.jsx';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { money } from '../../utils/format.js';

export function CatalogoClienteView({ catalogoApi, carrito, addToCart, onGoToCart }) {
  const { catalogo, colecciones, hydrated } = catalogoApi;
  const [search, setSearch] = useState('');
  const [colFiltro, setColFiltro] = useState('TODAS');

  const enCarrito = useMemo(
    () => new Set(carrito.map((c) => c.producto.id)),
    [carrito]
  );

  const visibles = useMemo(
    () => catalogo.filter((p) => p.activo).filter((p) => {
      if (colFiltro !== 'TODAS' && p.coleccionId !== colFiltro) return false;
      if (search) return `${p.nombre} ${p.codigo}`.toLowerCase().includes(search.toLowerCase());
      return true;
    }),
    [catalogo, colFiltro, search]
  );

  // Agrupar por colección para vista tipo marketplace
  const grupos = useMemo(() => {
    const map = new Map();
    visibles.forEach((p) => {
      const key = p.coleccionNombre || 'Otros';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(p);
    });
    return [...map.entries()];
  }, [visibles]);

  const totalCarrito = carrito.reduce((s, c) => s + c.cantidad, 0);

  return (
    <div className="pb-24">
      <div className="mb-5">
        <h1 className="text-xl font-bold text-fg">Catálogo Decolounge</h1>
        <p className="text-sm text-fg-muted mt-0.5">
          Explora, arma tu pedido y envíalo a tu comercial para confirmar disponibilidad y transporte.
        </p>
      </div>

      <div className="card p-3 mb-5 flex flex-wrap gap-2 items-center sticky top-2 z-10">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className="input pl-8" />
        </div>
        <select value={colFiltro} onChange={(e) => setColFiltro(e.target.value)} className="input w-auto">
          <option value="TODAS">Todas las colecciones</option>
          {colecciones.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </div>

      {!hydrated ? (
        <EmptyState icon={Package} title="Cargando catálogo..." description="" />
      ) : visibles.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Aún no hay productos"
          description="Tu comercial está preparando el catálogo. Vuelve pronto."
        />
      ) : (
        <div className="space-y-8">
          {grupos.map(([coleccion, prods]) => (
            <section key={coleccion}>
              <h2 className="text-sm font-bold text-fg mb-3 flex items-center gap-2">
                {coleccion}
                <span className="text-[10px] text-fg-muted font-mono font-normal">{prods.length}</span>
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {prods.map((p, idx) => (
                  <ProductoCard
                    key={p.id}
                    producto={p}
                    idx={idx}
                    enCarrito={enCarrito.has(p.id)}
                    onAdd={() => addToCart(p)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Botón flotante: ir al pedido */}
      {totalCarrito > 0 && (
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={onGoToCart}
          className="fixed bottom-24 md:bottom-8 right-4 md:right-8 z-30 btn-primary shadow-lg shadow-brand/30 rounded-full pl-4 pr-5 py-3"
        >
          <ShoppingCart className="w-4 h-4" />
          Ver mi pedido
          <span className="ml-1 bg-white/25 rounded-full px-2 py-0.5 text-[11px] font-bold">{totalCarrito}</span>
        </motion.button>
      )}
    </div>
  );
}

function ProductoCard({ producto: p, idx, enCarrito, onAdd }) {
  const [verIncluye, setVerIncluye] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(idx * 0.02, 0.3), duration: 0.2 }}
      className="card overflow-hidden group flex flex-col"
    >
      <div className="aspect-square relative overflow-hidden">
        <FotoProducto foto={p.foto} nombre={p.nombre} className="group-hover:scale-[1.02] transition-transform duration-300" />
        {p.esPaquete && (
          <div className="absolute top-2 left-2">
            <span className="chip bg-brand/90 text-white border-transparent inline-flex items-center gap-1">
              <Package className="w-2.5 h-2.5" /> Paquete
            </span>
          </div>
        )}
      </div>
      <div className="p-3 flex flex-col flex-1">
        <h4 className="text-xs font-semibold line-clamp-2 min-h-[2rem] text-fg">{p.nombre}</h4>
        {p.descripcion && (
          <p className="text-[10px] text-fg-muted line-clamp-2 mt-0.5">{p.descripcion}</p>
        )}

        {/* Paquete: ver qué incluye (sin precios) */}
        {p.esPaquete && p.incluye && (
          <div className="mt-1.5">
            <button
              onClick={() => setVerIncluye((v) => !v)}
              className="text-[10px] text-brand font-semibold inline-flex items-center gap-0.5"
            >
              ¿Qué incluye?
              <ChevronDown className={`w-3 h-3 transition-transform ${verIncluye ? 'rotate-180' : ''}`} />
            </button>
            {verIncluye && (
              <div className="mt-1 text-[10px] text-fg-muted bg-surface-sunken rounded-lg p-2 whitespace-pre-line leading-relaxed">
                {p.incluye}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between mt-auto pt-2">
          <span className="text-sm font-bold font-mono text-fg">{money(p.precio)}</span>
          {enCarrito ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" /> Agregado
            </span>
          ) : (
            <button onClick={onAdd} className="btn-primary text-[11px] px-2.5 py-1.5">
              <Plus className="w-3.5 h-3.5" /> Agregar
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
