import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, FolderPlus, Layers, Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { Confirm } from '../shared/Confirm.jsx';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { FormProducto } from './FormProducto.jsx';
import { money } from '../../utils/format.js';

const ROLES_GESTION = new Set(['gerencia_general', 'direccion_comercial']);

export function CatalogoView({ catalogoApi, currentUser }) {
  const {
    catalogo, colecciones,
    guardarProducto, eliminarProducto,
    guardarColeccion, eliminarColeccion,
    subirFoto
  } = catalogoApi;

  const [showForm, setShowForm] = useState(false);
  const [edit, setEdit] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [showColecciones, setShowColecciones] = useState(false);
  const [search, setSearch] = useState('');
  const [colFiltro, setColFiltro] = useState('TODAS');

  const puedeGestionar = ROLES_GESTION.has(currentUser.rol);

  const guardar = async (data) => {
    const res = await guardarProducto(edit ? { ...data, id: edit.id } : data, currentUser);
    if (res.ok) {
      toast.success(edit ? 'Producto actualizado' : 'Producto agregado');
      setShowForm(false);
      setEdit(null);
    } else {
      toast.error('No se pudo guardar', { description: res.error });
    }
    return res;
  };

  const eliminar = async (p) => {
    const res = await eliminarProducto(p.id);
    if (res.ok) toast.success('Producto eliminado');
    else toast.error('No se pudo eliminar', { description: res.error });
    setConfirmDel(null);
  };

  const filtrados = useMemo(
    () =>
      catalogo.filter((p) => {
        if (colFiltro !== 'TODAS' && p.coleccionId !== colFiltro) return false;
        if (search) return `${p.nombre} ${p.codigo}`.toLowerCase().includes(search.toLowerCase());
        return true;
      }),
    [catalogo, colFiltro, search]
  );

  return (
    <div>
      <PageHeader
        title="Catálogo"
        subtitle={
          <>
            {catalogo.length} productos · {colecciones.length} colecciones
            {!puedeGestionar && (
              <span className="ml-2 inline-flex items-center gap-1 text-[10px] bg-surface-sunken text-fg-muted border border-border px-2 py-0.5 rounded-full font-semibold">
                <Eye className="w-2.5 h-2.5" /> Solo consulta
              </span>
            )}
          </>
        }
        action={
          puedeGestionar && (
            <div className="flex gap-2">
              <button onClick={() => setShowColecciones(true)} className="btn-ghost">
                <Layers className="w-3.5 h-3.5" /> Colecciones
              </button>
              <button
                onClick={() => { setEdit(null); setShowForm(true); }}
                className="btn-dark"
                disabled={colecciones.length === 0}
                title={colecciones.length === 0 ? 'Crea una colección primero' : ''}
              >
                <Plus className="w-3.5 h-3.5" /> Agregar producto
              </button>
            </div>
          )
        }
      />

      <div className="card p-3 mb-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className="input pl-8" />
        </div>
        <select value={colFiltro} onChange={(e) => setColFiltro(e.target.value)} className="input w-auto">
          <option value="TODAS">Todas las colecciones</option>
          {colecciones.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <span className="text-[10px] text-fg-muted ml-auto font-mono">{filtrados.length} de {catalogo.length}</span>
      </div>

      {colecciones.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Aún no hay colecciones"
          description={puedeGestionar ? 'Crea tu primera colección para empezar a cargar productos.' : 'El área comercial aún no ha configurado el catálogo.'}
        />
      ) : filtrados.length === 0 ? (
        <EmptyState icon={Package} title="Sin resultados" description="Ajusta los filtros o agrega un producto nuevo." />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtrados.map((p, idx) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.02, 0.3), duration: 0.2 }}
              className="card overflow-hidden group"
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
                {!p.activo && (
                  <div className="absolute bottom-2 left-2">
                    <span className="chip bg-stone-700/90 text-white border-transparent">Inactivo</span>
                  </div>
                )}
              </div>
              <div className="p-3">
                <div className="text-[9px] text-fg-muted uppercase font-semibold">{p.coleccionNombre || '—'}</div>
                <h4 className="text-xs font-semibold line-clamp-2 mt-0.5 min-h-[2rem] text-fg">{p.nombre}</h4>
                {p.codigo && (
                  <div className="text-[9px] text-fg-subtle font-mono mt-0.5">{p.codigo}</div>
                )}
                <div className="flex items-center justify-between mt-2">
                  <span className="text-sm font-bold font-mono text-fg">{money(p.precio)}</span>
                  {puedeGestionar && (
                    <div className="flex gap-1">
                      <button
                        onClick={() => { setEdit(p); setShowForm(true); }}
                        className="p-1.5 hover:bg-surface-sunken rounded text-fg-muted hover:text-fg transition"
                        title="Editar"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => setConfirmDel(p)}
                        className="p-1.5 hover:bg-red-50 dark:hover:bg-red-500/10 rounded text-fg-muted hover:text-red-600 transition"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <FormProducto
        open={showForm && puedeGestionar}
        editando={edit}
        colecciones={colecciones}
        onCancel={() => { setShowForm(false); setEdit(null); }}
        onSave={guardar}
        subirFoto={subirFoto}
      />

      <ModalColecciones
        open={showColecciones}
        colecciones={colecciones}
        catalogo={catalogo}
        currentUser={currentUser}
        guardarColeccion={guardarColeccion}
        eliminarColeccion={eliminarColeccion}
        onClose={() => setShowColecciones(false)}
      />

      <Confirm
        open={!!confirmDel}
        onCancel={() => setConfirmDel(null)}
        onConfirm={() => eliminar(confirmDel)}
        title={`¿Eliminar "${confirmDel?.nombre}"?`}
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
      />
    </div>
  );
}

// ---------------------------------------------------------------------
// Modal · gestión de colecciones
// ---------------------------------------------------------------------
function ModalColecciones({ open, colecciones, catalogo, currentUser, guardarColeccion, eliminarColeccion, onClose }) {
  const [nueva, setNueva] = useState('');
  const [editId, setEditId] = useState(null);
  const [editNombre, setEditNombre] = useState('');
  const [confirmDel, setConfirmDel] = useState(null);
  const [busy, setBusy] = useState(false);

  const conteo = (colId) => catalogo.filter((p) => p.coleccionId === colId).length;

  const agregar = async () => {
    const nombre = nueva.trim();
    if (!nombre) return;
    setBusy(true);
    const res = await guardarColeccion({ nombre, orden: (colecciones.length + 1) * 10 }, currentUser);
    setBusy(false);
    if (res.ok) { setNueva(''); toast.success('Colección creada'); }
    else toast.error('No se pudo crear', { description: res.error });
  };

  const renombrar = async (col) => {
    const nombre = editNombre.trim();
    if (!nombre) return;
    setBusy(true);
    const res = await guardarColeccion({ id: col.id, nombre, descripcion: col.descripcion, fotoUrl: col.fotoUrl, orden: col.orden, activo: col.activo }, currentUser);
    setBusy(false);
    if (res.ok) { setEditId(null); toast.success('Colección actualizada'); }
    else toast.error('No se pudo actualizar', { description: res.error });
  };

  const borrar = async (col) => {
    setBusy(true);
    const res = await eliminarColeccion(col.id);
    setBusy(false);
    setConfirmDel(null);
    if (res.ok) toast.success('Colección eliminada');
    else toast.error('No se pudo eliminar', { description: res.error });
  };

  return (
    <Modal open={open} onClose={onClose} size="md" title="Colecciones del catálogo">
      <div className="p-5 space-y-4">
        <Fld label="Nueva colección">
          <div className="flex gap-2">
            <input
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && agregar()}
              placeholder="Ej. Carpas y estructuras"
              className="input flex-1"
            />
            <button onClick={agregar} disabled={busy || !nueva.trim()} className="btn-dark">
              <FolderPlus className="w-3.5 h-3.5" /> Crear
            </button>
          </div>
        </Fld>

        <div className="space-y-1.5">
          {colecciones.map((c) => (
            <div key={c.id} className="flex items-center gap-2 p-2 rounded-lg border border-border bg-surface-sunken/30">
              {editId === c.id ? (
                <>
                  <input
                    autoFocus
                    value={editNombre}
                    onChange={(e) => setEditNombre(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && renombrar(c)}
                    className="input flex-1"
                  />
                  <button onClick={() => renombrar(c)} disabled={busy} className="btn-dark text-[11px]">Guardar</button>
                  <button onClick={() => setEditId(null)} className="btn-ghost text-[11px]">Cancelar</button>
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5 text-fg-muted flex-shrink-0" />
                  <span className="flex-1 text-sm font-medium truncate">{c.nombre}</span>
                  <span className="text-[10px] text-fg-muted font-mono">{conteo(c.id)} prod.</span>
                  <button
                    onClick={() => { setEditId(c.id); setEditNombre(c.nombre); }}
                    className="p-1.5 hover:bg-surface-sunken rounded text-fg-muted hover:text-fg"
                    title="Renombrar"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => setConfirmDel(c)}
                    className="p-1.5 hover:bg-red-50 dark:hover:bg-red-500/10 rounded text-fg-muted hover:text-red-600"
                    title="Eliminar"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          ))}
          {colecciones.length === 0 && (
            <p className="text-xs text-fg-muted text-center py-4">Aún no hay colecciones.</p>
          )}
        </div>
      </div>

      <Confirm
        open={!!confirmDel}
        onCancel={() => setConfirmDel(null)}
        onConfirm={() => borrar(confirmDel)}
        title={`¿Eliminar la colección "${confirmDel?.nombre}"?`}
        description={
          conteo(confirmDel?.id) > 0
            ? `Tiene ${conteo(confirmDel?.id)} producto(s). No se borran, pero quedarán sin colección.`
            : 'Esta acción no se puede deshacer.'
        }
        confirmLabel="Eliminar"
      />
    </Modal>
  );
}
