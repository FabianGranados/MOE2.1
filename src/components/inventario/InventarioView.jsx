import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, Box, Boxes, ChevronLeft, ChevronRight, Download, Edit, Filter,
  FolderPlus, ImageDown, Loader2, Package, Plus, Search, ShieldAlert, Trash2, Upload, Wrench, X
} from 'lucide-react';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { Confirm } from '../shared/Confirm.jsx';
import { CategoryIcon } from './CategoryIcon.jsx';
import { fmtFechaCorta, money } from '../../utils/format.js';
import {
  fetchCategorias, fetchProductosResumen, buscarItemsGlobal,
  exportarInventarioCSV, optimizarFotosExistentes
} from '../../data/inventario.js';
import { ModalCrearProducto } from './ModalCrearProducto.jsx';
import { ModalProductoDetalle } from './ModalProductoDetalle.jsx';
import { ModalGestionCategorias } from './ModalGestionCategorias.jsx';
import { ModalImportarInventario } from './ModalImportarInventario.jsx';
import { EditorSet } from '../catalogo/SetsPanel.jsx';
import { fetchSets } from '../../data/sets.js';

const ROLES_PUEDEN_GESTIONAR = new Set([
  'gerencia_general', 'jefe_bodega', 'coord_logistica', 'coord_admin_control'
]);
// Los sets llevan precio → solo comercial/gerencia (logística/bodega NO).
const ROLES_PUEDEN_SETS = new Set(['gerencia_general', 'direccion_comercial']);
// Eliminar/dar de baja en inventario → solo gerencia + CAC (anti-fraude).
const ROLES_ELIMINAR = new Set(['gerencia_general', 'coord_admin_control']);

export function InventarioView({ currentUser, catalogoApi }) {
  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [categoriaFiltro, setCategoriaFiltro] = useState('todas');
  const [busqueda, setBusqueda] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const [busquedaSerial, setBusquedaSerial] = useState('');
  const [resultadosSerial, setResultadosSerial] = useState([]);
  const [buscandoSerial, setBuscandoSerial] = useState(false);
  const [mostrandoCrear, setMostrandoCrear] = useState(false);
  const [productoActivo, setProductoActivo] = useState(null);
  const [gestionandoCategorias, setGestionandoCategorias] = useState(false);
  const [importando, setImportando] = useState(false);
  const [optimizando, setOptimizando] = useState(null);  // {hechos,total} | null
  const [nuevoSet, setNuevoSet] = useState(null);        // {} (nuevo) | set | null
  const [sets, setSets] = useState([]);
  const [borrarSet, setBorrarSet] = useState(null);      // set a eliminar | null

  const puedeGestionar = ROLES_PUEDEN_GESTIONAR.has(currentUser?.rol);
  const puedeSets = ROLES_PUEDEN_SETS.has(currentUser?.rol) && !!catalogoApi;
  const puedeEliminar = ROLES_ELIMINAR.has(currentUser?.rol);

  const verSets = puedeSets || puedeEliminar;
  const reloadSets = async () => { if (verSets) setSets(await fetchSets().catch(() => [])); };

  const optimizarFotos = async () => {
    if (optimizando) return;
    setOptimizando({ hechos: 0, total: 0 });
    const res = await optimizarFotosExistentes((p) => setOptimizando(p));
    setOptimizando(null);
    if (!res.ok) { toast.error('No se pudo optimizar', { description: res.error }); return; }
    if (res.total === 0) toast.success('Las fotos ya están optimizadas (WebP)');
    else toast.success(`${res.optimizados} foto(s) optimizadas${res.fallidos ? ` · ${res.fallidos} sin cambiar` : ''}`);
    reload();
  };

  const reload = async () => {
    setCargando(true);
    const [cats, prods] = await Promise.all([fetchCategorias(), fetchProductosResumen()]);
    setCategorias(cats);
    setProductos(prods);
    setCargando(false);
    reloadSets();
  };

  useEffect(() => { reload(); }, []);

  // Búsqueda global por serial (debounced)
  useEffect(() => {
    if (!busquedaSerial.trim()) { setResultadosSerial([]); return; }
    setBuscandoSerial(true);
    const t = setTimeout(async () => {
      const res = await buscarItemsGlobal(busquedaSerial.trim());
      setResultadosSerial(res);
      setBuscandoSerial(false);
    }, 300);
    return () => clearTimeout(t);
  }, [busquedaSerial]);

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
    if (categoriaFiltro !== 'todas') lista = lista.filter((p) => p.categoriaId === categoriaFiltro);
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

  // Sets visibles según la categoría/búsqueda (solo comercial/gerencia).
  const setsVisibles = useMemo(() => {
    if (!verSets) return [];
    return sets.filter((s) => {
      if (categoriaFiltro !== 'todas' && s.coleccionId !== categoriaFiltro) return false;
      if (busqueda.trim()) return s.nombre.toLowerCase().includes(busqueda.toLowerCase());
      return true;
    });
  }, [sets, verSets, categoriaFiltro, busqueda]);

  const agrupado = useMemo(() => {
    const groups = {};
    productosVisibles.forEach((p) => {
      const key = p.categoriaNombre || 'Sin categoría';
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    });
    return groups;
  }, [productosVisibles]);

  const abrirProductoDesdeItem = (productoId) => {
    const prod = productos.find((p) => p.id === productoId);
    if (prod) {
      setProductoActivo(prod);
      setBusquedaSerial('');
      setResultadosSerial([]);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">Inventario</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            {productos.length} {productos.length === 1 ? 'producto' : 'productos'} en {categorias.length} categorías ·{' '}
            {stats.total} unidades activas
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => exportarInventarioCSV(productos)}
            className="btn-ghost text-[11px]"
            disabled={productos.length === 0}
          >
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </button>
          {puedeGestionar && (
            <>
              <button onClick={() => setImportando(true)} className="btn-ghost text-[11px]">
                <Upload className="w-3.5 h-3.5" /> Importar
              </button>
              <button onClick={optimizarFotos} className="btn-ghost text-[11px]" disabled={!!optimizando} title="Recomprime las fotos viejas a WebP">
                {optimizando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageDown className="w-3.5 h-3.5" />}
                {optimizando
                  ? `Optimizando ${optimizando.hechos}/${optimizando.total || '…'}`
                  : 'Optimizar fotos'}
              </button>
              <button onClick={() => setGestionandoCategorias(true)} className="btn-ghost text-[11px]">
                <FolderPlus className="w-3.5 h-3.5" /> Categorías
              </button>
              <button onClick={() => setMostrandoCrear(true)} className="btn-primary">
                <Plus className="w-4 h-4" /> Nuevo producto
              </button>
            </>
          )}
        </div>
      </div>

      {/* Búsqueda global por serial */}
      <div className="card p-3 bg-surface-sunken/30">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1.5">
          🔍 Búsqueda rápida por código de serial
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input
            type="text"
            value={busquedaSerial}
            onChange={(e) => setBusquedaSerial(e.target.value.toUpperCase())}
            placeholder="Ej. POL-CAL-001"
            className="input pl-9 font-mono"
          />
          {busquedaSerial && (
            <button
              onClick={() => setBusquedaSerial('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {busquedaSerial && (
          <div className="mt-2">
            {buscandoSerial ? (
              <div className="text-[11px] text-fg-muted flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Buscando...
              </div>
            ) : resultadosSerial.length === 0 ? (
              <div className="text-[11px] text-fg-muted">No se encontraron items con ese código.</div>
            ) : (
              <ul className="space-y-1 max-h-60 overflow-y-auto">
                {resultadosSerial.map((it) => (
                  <li key={it.id}>
                    <button
                      onClick={() => abrirProductoDesdeItem(it.producto?.id)}
                      className="w-full text-left p-2 rounded-lg border border-border hover:border-brand/50 hover:bg-brand/5 transition flex items-center gap-2"
                    >
                      <div className="w-10 h-10 rounded overflow-hidden flex-shrink-0 bg-surface-sunken border border-border">
                        <FotoProducto foto={it.producto?.fotoUrl} nombre={it.producto?.nombre} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-mono font-bold text-[12px]">{it.codigo}</div>
                        <div className="text-[10px] text-fg-muted truncate">
                          {it.producto?.nombre || 'Producto desconocido'}
                          {it.ubicacion && ` · ${it.ubicacion}`}
                        </div>
                      </div>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${ESTADO_COLOR[it.estado]}`}>
                        {it.estado}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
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

      {/* Filtro de categorías · cards grandes */}
      <div>
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">Categorías</div>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-10 gap-2">
          <CategoriaCard
            label="Todas"
            count={stats.total}
            active={categoriaFiltro === 'todas'}
            onClick={() => setCategoriaFiltro('todas')}
          />
          {categorias.map((c) => {
            const countCat = productos
              .filter((p) => p.categoriaId === c.id)
              .reduce((sum, p) => sum + p.cantActivo, 0);
            return (
              <CategoriaCard
                key={c.id}
                label={c.nombre}
                count={countCat}
                active={categoriaFiltro === c.id}
                onClick={() => setCategoriaFiltro(c.id)}
              />
            );
          })}
        </div>
      </div>

      {/* Búsqueda + filtro de estado */}
      <div className="card p-3 flex items-center flex-wrap gap-2">
        <select
          value={estadoFiltro}
          onChange={(e) => setEstadoFiltro(e.target.value)}
          className="text-[12px] px-3 py-2 rounded-lg border border-border bg-surface font-medium"
        >
          <option value="todos">Todos los estados</option>
          <option value="con_disponible">Con disponible</option>
          <option value="sin_disponible">Sin disponible</option>
          <option value="con_danados">Con dañados</option>
        </select>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, código base, color, material..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-border bg-surface text-[12px]"
          />
        </div>
      </div>

      {/* Sets (combos) — comercial/gerencia/CAC; llevan precio */}
      {verSets && setsVisibles.length > 0 && (
        <div className="mb-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-fg-muted mb-2 flex items-center gap-1">
            <Boxes className="w-3.5 h-3.5" /> Sets <span className="text-fg-subtle">· {setsVisibles.length}</span>
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {setsVisibles.map((s) => (
              <CardSet
                key={s.id}
                set={s}
                onAbrir={puedeSets ? () => setNuevoSet(s) : undefined}
                onEliminar={puedeEliminar ? () => setBorrarSet(s) : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {/* Productos */}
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
              ? 'Crea el primer producto o importa desde Excel arriba.'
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
                  <CardProducto key={p.id} producto={p} onAbrir={() => setProductoActivo(p)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modales */}
      {mostrandoCrear && (
        <ModalCrearProducto
          open={mostrandoCrear}
          onClose={() => setMostrandoCrear(false)}
          categorias={categorias}
          currentUser={currentUser}
          puedeSets={puedeSets}
          productos={productos.map((p) => ({ id: p.id, nombre: p.nombre, foto: p.fotoUrl, codigo: p.codigoBase, categoriaId: p.categoriaId }))}
          onGuardarSet={async (set, piezas, user) => {
            const res = await catalogoApi.guardarSet(set, piezas, user);
            if (res.ok) await reloadSets();
            return res;
          }}
          onCreado={async () => { setMostrandoCrear(false); await reload(); }}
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

      {gestionandoCategorias && (
        <ModalGestionCategorias
          open={gestionandoCategorias}
          onClose={() => setGestionandoCategorias(false)}
          categorias={categorias}
          onCambio={async () => { await reload(); catalogoApi?.reload?.(); }}
        />
      )}

      {importando && (
        <ModalImportarInventario
          open={importando}
          onClose={() => setImportando(false)}
          categorias={categorias}
          currentUser={currentUser}
          onImportado={async () => { setImportando(false); await reload(); }}
        />
      )}

      {puedeSets && (
        <EditorSet
          set={nuevoSet}
          productos={productos.map((p) => ({ id: p.id, nombre: p.nombre, foto: p.fotoUrl, codigo: p.codigoBase, categoriaId: p.categoriaId }))}
          categorias={categorias}
          onClose={() => setNuevoSet(null)}
          onSave={async (set, piezas, user) => {
            const res = await catalogoApi.guardarSet(set, piezas, user);
            if (res.ok) await reloadSets();
            return res;
          }}
          currentUser={currentUser}
        />
      )}

      <Confirm
        open={!!borrarSet}
        title="¿Eliminar set?"
        description={borrarSet ? `"${borrarSet.nombre}" se quitará del catálogo. Las piezas del inventario NO se tocan.` : ''}
        confirmLabel="Eliminar"
        onCancel={() => setBorrarSet(null)}
        onConfirm={async () => {
          const res = await catalogoApi.eliminarSet(borrarSet.id, currentUser);
          setBorrarSet(null);
          if (res.ok) { toast.success('Set eliminado'); await reloadSets(); }
          else toast.error('No se pudo eliminar', { description: res.error });
        }}
      />
    </div>
  );
}

const ESTADO_COLOR = {
  disponible: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  en_evento:  'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  reservado:  'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30',
  reparacion: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  danado:     'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border-red-200 dark:border-red-500/30',
  baja:       'bg-stone-100 text-stone-600 dark:bg-stone-500/10 dark:text-stone-400 border-stone-300 dark:border-stone-500/30'
};

function CategoriaCard({ label, count, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`card p-4 text-center transition group ${
        active
          ? 'border-brand bg-brand/5 shadow-sm'
          : 'hover:border-border-strong hover:bg-surface-sunken/40'
      }`}
    >
      <div className={`flex justify-center mb-2 ${active ? 'text-brand' : 'text-fg-muted group-hover:text-fg'}`}>
        <CategoryIcon nombre={label} size={28} strokeWidth={1.6} />
      </div>
      <div className={`text-[12px] font-semibold leading-tight mb-1 line-clamp-2 ${
        active ? 'text-brand' : ''
      }`}>
        {label}
      </div>
      <div className={`text-[11px] font-mono tabular-nums ${
        active ? 'text-brand font-bold' : 'text-fg-muted'
      }`}>
        {count}
      </div>
    </button>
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
  const inactivo = producto.activo === false;
  return (
    <button onClick={onAbrir} className={`card overflow-hidden hover:border-brand/40 transition text-left ${inactivo ? 'opacity-60' : ''}`}>
      <div className="aspect-square bg-surface-sunken overflow-hidden relative">
        <FotoProducto foto={producto.fotoUrl} nombre={producto.nombre} />
        {inactivo && (
          <span className="absolute top-2 left-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-800/85 text-white">Dado de baja</span>
        )}
      </div>
      <div className="p-2.5">
        <div className="text-[12px] font-semibold line-clamp-2 leading-tight mb-1">{producto.nombre}</div>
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

function CardSet({ set, onAbrir, onEliminar }) {
  return (
    <div className="card overflow-hidden ring-1 ring-brand/15 relative group">
      <button onClick={onAbrir} disabled={!onAbrir} className="block w-full text-left disabled:cursor-default">
        <div className="aspect-square bg-surface-sunken overflow-hidden relative">
          {set.foto
            ? <img src={set.foto} alt={set.nombre} className="w-full h-full object-cover" />
            : <div className="w-full h-full flex items-center justify-center text-fg-subtle"><Boxes className="w-8 h-8" /></div>}
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand text-white">
            <Boxes className="w-2.5 h-2.5" /> Set
          </span>
          {!set.publicado && (
            <span className="absolute bottom-2 right-2 chip bg-stone-700/90 text-white border-transparent">Oculto</span>
          )}
        </div>
        <div className="p-2.5">
          <div className="text-[12px] font-semibold line-clamp-2 leading-tight mb-1">{set.nombre}</div>
          <div className="text-[10px] text-fg-subtle mb-1.5">{set.piezas.length} pieza{set.piezas.length !== 1 ? 's' : ''}</div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold tabular-nums text-fg">{set.precio > 0 ? money(set.precio) : 'Sin precio'}</span>
            <span className={`text-[10px] font-semibold ${set.disponible > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
              {set.disponible > 0 ? `${set.disponible} armables` : 'Sin stock'}
            </span>
          </div>
        </div>
      </button>
      {onEliminar && (
        <button
          onClick={(e) => { e.stopPropagation(); onEliminar(); }}
          title="Eliminar set"
          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-stone-900/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-600 transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export { ESTADO_COLOR };
