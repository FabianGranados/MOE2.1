import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, Box, ChevronLeft, ChevronRight, Edit, Filter, Loader2,
  Package, Plus, Search, ShieldAlert, Wrench
} from 'lucide-react';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { fetchCategorias, fetchProductosResumen } from '../../data/inventario.js';
import { ModalCrearProducto } from './ModalCrearProducto.jsx';
import { ModalProductoDetalle } from './ModalProductoDetalle.jsx';

const ROLES_PUEDEN_GESTIONAR = new Set([
  'gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control'
]);

export function InventarioView({ currentUser }) {
  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [categoriaFiltro, setCategoriaFiltro] = useState('todas');
  const [busqueda, setBusqueda] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const [mostrandoCrear, setMostrandoCrear] = useState(false);
  const [productoActivo, setProductoActivo] = useState(null);

  const puedeGestionar = ROLES_PUEDEN_GESTIONAR.has(currentUser?.rol);

  const reload = async () => {
    setCargando(true);
    const [cats, prods] = await Promise.all([fetchCategorias(), fetchProductosResumen()]);
    setCategorias(cats);
    setProductos(prods);
    setCargando(false);
  };

  useEffect(() => { reload(); }, []);

  // Stats globales
  const stats = useMemo(() => {
    return productos.reduce((acc, p) => {
      acc.disponibles += p.cantDisponible;
      acc.enEvento += p.cantEnEvento;
      acc.reparacion += p.cantReparacion;
      acc.danados += p.cantDanado;
      acc.total += p.cantActivo;
      return acc;
    }, { disponibles: 0, enEvento: 0, reparacion: 0, danados: 0, total: 0 });
  }, [productos]);

  const productosVisibles = useMemo(() => {
    let lista = productos;
    if (categoriaFiltro !== 'todas') {
      lista = lista.filter((p) => p.categoriaId === categoriaFiltro);
    }
    if (estadoFiltro === 'con_disponible') lista = lista.filter((p) => p.cantDisponible > 0);
    else if (estadoFiltro === 'sin_disponible') lista = lista.filter((p) => p.cantDisponible === 0);
    else if (estadoFiltro === 'con_danados') lista = lista.filter((p) => p.cantDanado > 0);
    if (busqueda) {
      const q = busqueda.toLowerCase();
      lista = lista.filter((p) =>
        `${p.nombre} ${p.codigoBase} ${p.color} ${p.material} ${p.categoriaNombre}`.toLowerCase().includes(q)
      );
    }
    return lista;
  }, [productos, categoriaFiltro, estadoFiltro, busqueda]);

  // Agrupado por categoría para mostrar headers
  const agrupado = useMemo(() => {
    const groups = {};
    productosVisibles.forEach((p) => {
      const key = p.categoriaNombre || 'Sin categoría';
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    });
    return groups;
  }, [productosVisibles]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">Inventario</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            {productos.length} {productos.length === 1 ? 'producto' : 'productos'} en {categorias.length} categorías ·{' '}
            {stats.total} unidades activas
          </p>
        </div>
        {puedeGestionar && (
          <button onClick={() => setMostrandoCrear(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            Nuevo producto
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiBox label="Disponibles"   valor={stats.disponibles} color="success" Icon={Package} />
        <KpiBox label="En evento"     valor={stats.enEvento}    color="indigo"  Icon={Box} />
        <KpiBox label="En reparación" valor={stats.reparacion}  color="amber"   Icon={Wrench} />
        <KpiBox label="Dañados"       valor={stats.danados}     color="danger"  Icon={ShieldAlert} alerta={stats.danados > 0} />
        <KpiBox label="Activos total" valor={stats.total}       color="brand"   Icon={Package} />
      </div>

      {/* Filtros */}
      <div className="card p-3 flex items-center flex-wrap gap-2">
        <button
          onClick={() => setCategoriaFiltro('todas')}
          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
            categoriaFiltro === 'todas' ? 'bg-brand text-white border-brand' : 'bg-surface border-border hover:border-border-strong'
          }`}
        >
          Todas
        </button>
        {categorias.map((c) => (
          <button
            key={c.id}
            onClick={() => setCategoriaFiltro(c.id)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
              categoriaFiltro === c.id ? 'bg-brand text-white border-brand' : 'bg-surface border-border hover:border-border-strong'
            }`}
          >
            {c.icono} {c.nombre}
          </button>
        ))}
        <div className="w-px h-5 bg-border mx-1 hidden sm:block" />
        <select
          value={estadoFiltro}
          onChange={(e) => setEstadoFiltro(e.target.value)}
          className="text-[11px] px-2.5 py-1.5 rounded-full border border-border bg-surface"
        >
          <option value="todos">Todos los estados</option>
          <option value="con_disponible">Con disponible</option>
          <option value="sin_disponible">Sin disponible</option>
          <option value="con_danados">Con dañados</option>
        </select>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Nombre, código, color..."
            className="w-full pl-7 pr-2.5 py-1.5 rounded-full border border-border bg-surface text-[11px]"
          />
        </div>
      </div>

      {/* Grid de productos por categoría */}
      {cargando ? (
        <div className="card p-12 text-center">
          <Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" />
        </div>
      ) : productosVisibles.length === 0 ? (
        <div className="card p-10 text-center">
          <Package className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">
            {productos.length === 0 ? 'Sin productos en inventario' : 'Sin resultados'}
          </div>
          <div className="text-xs text-fg-muted">
            {productos.length === 0
              ? 'Crea el primer producto con el botón arriba a la derecha.'
              : 'Cambia los filtros o la búsqueda.'}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {Object.entries(agrupado).map(([cat, prods]) => (
            <div key={cat}>
              <h2 className="text-xs font-bold uppercase tracking-wider text-fg-muted mb-2">
                {cat} <span className="text-fg-subtle">· {prods.length}</span>
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                {prods.map((p) => (
                  <CardProducto
                    key={p.id}
                    producto={p}
                    onAbrir={() => setProductoActivo(p)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {mostrandoCrear && (
        <ModalCrearProducto
          open={mostrandoCrear}
          onClose={() => setMostrandoCrear(false)}
          categorias={categorias}
          currentUser={currentUser}
          onCreado={async () => {
            setMostrandoCrear(false);
            await reload();
          }}
        />
      )}

      {productoActivo && (
        <ModalProductoDetalle
          open={!!productoActivo}
          onClose={() => setProductoActivo(null)}
          producto={productoActivo}
          categorias={categorias}
          currentUser={currentUser}
          puedeGestionar={puedeGestionar}
          onCambio={async () => { await reload(); }}
        />
      )}
    </div>
  );
}

function KpiBox({ label, valor, color, Icon, alerta }) {
  const colorMap = {
    brand:   'text-brand',
    success: 'text-emerald-600 dark:text-emerald-400',
    amber:   'text-amber-600 dark:text-amber-400',
    indigo:  'text-[#4D23B8] dark:text-purple-300',
    danger:  'text-red-600 dark:text-red-400'
  };
  return (
    <div className={`card p-4 ${alerta ? 'ring-2 ring-red-400/40' : ''}`}>
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${colorMap[color]}`} />}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
    </div>
  );
}

function CardProducto({ producto, onAbrir }) {
  const semaforo = producto.cantDisponible === 0 ? 'agotado'
    : producto.cantDisponible <= 2 ? 'bajo'
    : 'ok';
  return (
    <button
      onClick={onAbrir}
      className="card overflow-hidden hover:border-brand/40 transition text-left"
    >
      <div className="aspect-square bg-surface-sunken overflow-hidden">
        <FotoProducto foto={producto.fotoUrl} nombre={producto.nombre} />
      </div>
      <div className="p-2.5">
        <div className="text-[12px] font-semibold line-clamp-2 leading-tight mb-1">
          {producto.nombre}
        </div>
        {producto.codigoBase && (
          <div className="text-[10px] font-mono text-fg-subtle mb-1.5">{producto.codigoBase}</div>
        )}
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-1">
            <span className={`text-base font-bold tabular-nums ${
              semaforo === 'agotado' ? 'text-red-600 dark:text-red-400'
              : semaforo === 'bajo' ? 'text-amber-600 dark:text-amber-400'
              : 'text-emerald-600 dark:text-emerald-400'
            }`}>
              {producto.cantDisponible}
            </span>
            <span className="text-[10px] text-fg-muted">/ {producto.cantActivo}</span>
          </div>
          <div className="text-[10px] text-fg-muted">disponible</div>
        </div>
        {producto.cantDanado > 0 && (
          <div className="text-[10px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-0.5">
            <ShieldAlert className="w-3 h-3" />
            {producto.cantDanado} dañado{producto.cantDanado > 1 ? 's' : ''}
          </div>
        )}
      </div>
    </button>
  );
}
