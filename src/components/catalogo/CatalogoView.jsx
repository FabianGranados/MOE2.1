import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Boxes, Check, Eye, EyeOff, Info, Package, Search, Sparkles, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { money } from '../../utils/format.js';
import { usePromociones } from '../../hooks/usePromociones.js';
import { PromocionesPanel } from './PromocionesPanel.jsx';
import { SetsPanel } from './SetsPanel.jsx';

// Sólo comercial/gerencia ponen precio. (RLS lo refuerza en la BD.)
const ROLES_GESTION = new Set(['gerencia_general', 'direccion_comercial']);

// El catálogo es un ESPEJO del inventario. Aquí sólo se pone el PRECIO y se
// decide si la pieza se muestra al cliente. Los productos y fotos se cargan
// en Inventario; si se da de baja allí, desaparece de aquí automáticamente.
export function CatalogoView({ catalogoApi, currentUser }) {
  const { catalogo, colecciones, guardarPrecio, hydrated } = catalogoApi;
  const promosApi = usePromociones();
  const [search, setSearch] = useState('');
  const [colFiltro, setColFiltro] = useState('TODAS');
  const [tab, setTab] = useState('precios');

  const puedeGestionar = ROLES_GESTION.has(currentUser.rol);

  const filtrados = useMemo(
    () => catalogo.filter((p) => {
      if (colFiltro !== 'TODAS' && p.coleccionId !== colFiltro) return false;
      if (search) return `${p.nombre} ${p.codigo}`.toLowerCase().includes(search.toLowerCase());
      return true;
    }),
    [catalogo, colFiltro, search]
  );

  const sinPrecio = useMemo(() => catalogo.filter((p) => !p.precioPuesto).length, [catalogo]);

  return (
    <div>
      <PageHeader
        title="Catálogo y precios"
        subtitle={
          <>
            {catalogo.length} piezas del inventario · {sinPrecio} sin precio
            {!puedeGestionar && (
              <span className="ml-2 inline-flex items-center gap-1 text-[10px] bg-surface-sunken text-fg-muted border border-border px-2 py-0.5 rounded-full font-semibold">
                <Eye className="w-2.5 h-2.5" /> Solo consulta
              </span>
            )}
          </>
        }
      />

      {puedeGestionar && (
        <div className="flex items-center gap-1 mb-4 border-b border-border">
          {[
            { key: 'precios', label: 'Precios', icon: Tag },
            { key: 'sets', label: 'Sets', icon: Boxes },
            { key: 'promociones', label: 'Promociones', icon: Sparkles }
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold border-b-2 -mb-px transition ${
                tab === t.key ? 'border-brand text-fg' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              <t.icon className="w-4 h-4" /> {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'promociones' && puedeGestionar ? (
        <PromocionesPanel promosApi={promosApi} colecciones={colecciones} currentUser={currentUser} />
      ) : tab === 'sets' && puedeGestionar ? (
        <SetsPanel catalogoApi={catalogoApi} currentUser={currentUser} />
      ) : (
      <>
      <div className="card p-3 mb-4 flex items-start gap-2 text-[11px] text-fg-muted bg-surface-sunken/40">
        <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-brand" />
        <span>
          El catálogo refleja el <strong>inventario</strong>: los productos y fotos se cargan en
          Inventario. Aquí defines el <strong>precio</strong> de cada pieza y si se muestra al
          cliente. (Logística no ve precios.)
        </span>
      </div>

      <div className="card p-3 mb-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar pieza..." className="input pl-8" />
        </div>
        <select value={colFiltro} onChange={(e) => setColFiltro(e.target.value)} className="input w-auto">
          <option value="TODAS">Todas las categorías</option>
          {colecciones.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <span className="text-[10px] text-fg-muted ml-auto font-mono">{filtrados.length} de {catalogo.length}</span>
      </div>

      {!hydrated ? (
        <EmptyState icon={Package} title="Cargando..." description="" />
      ) : catalogo.length === 0 ? (
        <EmptyState
          icon={Package}
          title="El inventario está vacío"
          description="Cuando bodega cargue productos en Inventario, aparecerán aquí para ponerles precio."
        />
      ) : filtrados.length === 0 ? (
        <EmptyState icon={Package} title="Sin resultados" description="Ajusta la búsqueda o el filtro." />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtrados.map((p, idx) => (
            <PrecioCard
              key={p.id}
              producto={p}
              idx={idx}
              puedeGestionar={puedeGestionar}
              guardarPrecio={guardarPrecio}
              currentUser={currentUser}
            />
          ))}
        </div>
      )}
      </>
      )}
    </div>
  );
}

function PrecioCard({ producto: p, idx, puedeGestionar, guardarPrecio, currentUser }) {
  const [precio, setPrecio] = useState(p.precio || 0);
  const [publicado, setPublicado] = useState(p.publicado !== false);
  const [busy, setBusy] = useState(false);

  const dirty = Number(precio) !== Number(p.precio) || publicado !== (p.publicado !== false);

  const guardar = async () => {
    setBusy(true);
    const res = await guardarPrecio(p.id, { precio: Number(precio) || 0, publicado }, currentUser);
    setBusy(false);
    if (res.ok) toast.success('Precio guardado');
    else toast.error('No se pudo guardar', { description: res.error });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(idx * 0.02, 0.3), duration: 0.2 }}
      className="card overflow-hidden group flex flex-col"
    >
      <div className="aspect-square relative overflow-hidden">
        <FotoProducto foto={p.foto} nombre={p.nombre} className="group-hover:scale-[1.02] transition-transform duration-300" />
        {!p.precioPuesto && (
          <span className="absolute top-2 left-2 chip bg-amber-500/90 text-white border-transparent">Sin precio</span>
        )}
        {!publicado && (
          <span className="absolute bottom-2 left-2 chip bg-stone-700/90 text-white border-transparent inline-flex items-center gap-1">
            <EyeOff className="w-2.5 h-2.5" /> Oculto
          </span>
        )}
      </div>

      <div className="p-3 flex flex-col flex-1">
        <div className="text-[9px] text-fg-muted uppercase font-semibold">{p.coleccionNombre || '—'}</div>
        <h4 className="text-xs font-semibold line-clamp-2 mt-0.5 min-h-[2rem] text-fg">{p.nombre}</h4>
        {p.codigo && <div className="text-[9px] text-fg-subtle font-mono mt-0.5">{p.codigo}</div>}

        {puedeGestionar ? (
          <div className="mt-2 space-y-2">
            <InputMoney value={precio} onChange={setPrecio} />
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-fg-muted cursor-pointer">
                <input type="checkbox" checked={publicado} onChange={(e) => setPublicado(e.target.checked)} />
                Mostrar al cliente
              </label>
              <button
                onClick={guardar}
                disabled={!dirty || busy}
                className="btn-primary text-[11px] px-2.5 py-1.5 disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" /> {busy ? '...' : 'Guardar'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-auto pt-2 text-sm font-bold font-mono text-fg">{money(p.precio)}</div>
        )}
      </div>
    </motion.div>
  );
}
