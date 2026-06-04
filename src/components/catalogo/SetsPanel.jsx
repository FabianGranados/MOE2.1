import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Boxes, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Confirm } from '../shared/Confirm.jsx';
import { money } from '../../utils/format.js';
import { fetchDisponibilidad } from '../../data/sets.js';
import { SetFields, dispDeSet } from './SetFields.jsx';

// Solo Gerencia + CAC pueden eliminar (anti-fraude).
const ROLES_ELIMINAR = new Set(['gerencia_general', 'coord_admin_control']);

export function SetsPanel({ catalogoApi, currentUser }) {
  const { sets, catalogo, colecciones, guardarSet, eliminarSet, hydrated } = catalogoApi;
  const [editando, setEditando] = useState(null);   // set | {} (nuevo) | null
  const [borrar, setBorrar] = useState(null);
  const puedeEliminar = ROLES_ELIMINAR.has(currentUser?.rol);

  return (
    <div>
      <div className="card p-3 mb-4 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[11px] text-fg-muted flex-1 min-w-[240px]">
          Un <strong>set</strong> (ej. "Set Bilbao") se vende como un solo ítem con un precio.
          El cliente lo ve completo; en remisión/bodega se abre en sus piezas. Las piezas
          se jalan del <strong>inventario</strong>.
        </p>
        <button onClick={() => setEditando({})} className="btn-primary">
          <Plus className="w-4 h-4" /> Nuevo set
        </button>
      </div>

      {!hydrated ? (
        <div className="text-fg-muted text-sm py-12 text-center">Cargando…</div>
      ) : sets.length === 0 ? (
        <div className="card p-10 text-center text-fg-muted text-sm">
          <Boxes className="w-8 h-8 mx-auto mb-3 opacity-40" />
          Aún no hay sets. Crea el primero combinando piezas del inventario.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sets.map((s) => (
            <div key={s.id} className="card overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-surface-sunken relative overflow-hidden">
                {s.foto
                  ? <img src={s.foto} alt={s.nombre} className="w-full h-full object-cover" />
                  : <div className="w-full h-full flex items-center justify-center text-fg-subtle"><Boxes className="w-8 h-8" /></div>}
                {!s.publicado && (
                  <span className="absolute top-2 left-2 chip bg-stone-700/90 text-white border-transparent">Oculto</span>
                )}
                <span className={`absolute bottom-2 left-2 chip border-transparent text-white ${s.disponible > 0 ? 'bg-emerald-600/90' : 'bg-red-600/90'}`}>
                  {s.disponible > 0 ? `${s.disponible} disponibles` : 'Agotado'}
                </span>
              </div>
              <div className="p-3 flex flex-col flex-1">
                <h4 className="text-sm font-semibold text-fg leading-tight">{s.nombre}</h4>
                <div className="text-[11px] text-fg-muted mt-0.5">{s.piezas.length} pieza{s.piezas.length !== 1 ? 's' : ''}</div>
                <div className="text-base font-bold font-mono text-fg mt-1">{s.precio > 0 ? money(s.precio) : 'Sin precio'}</div>
                <div className="flex items-center gap-1.5 mt-3">
                  <button onClick={() => setEditando(s)} className="btn-ghost text-[11px] flex-1">
                    <Pencil className="w-3.5 h-3.5" /> Editar
                  </button>
                  {puedeEliminar && (
                    <button onClick={() => setBorrar(s)} className="btn-ghost text-[11px] text-red-500 hover:text-red-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <EditorSet
        set={editando}
        productos={catalogo.map((p) => ({ id: p.id, nombre: p.nombre, foto: p.foto, codigo: p.codigo, categoriaId: p.coleccionId }))}
        categorias={colecciones}
        onClose={() => setEditando(null)}
        onSave={guardarSet}
        onDelete={eliminarSet}
        canDelete={puedeEliminar}
        currentUser={currentUser}
      />

      <Confirm
        open={!!borrar}
        title="¿Eliminar set?"
        description={borrar ? `"${borrar.nombre}" dejará de mostrarse en el catálogo.` : ''}
        confirmLabel="Eliminar"
        onCancel={() => setBorrar(null)}
        onConfirm={async () => {
          const res = await eliminarSet(borrar.id, currentUser);
          setBorrar(null);
          if (res.ok) toast.success('Set eliminado');
          else toast.error('No se pudo eliminar', { description: res.error });
        }}
      />
    </div>
  );
}

const VACIO = { nombre: '', precio: 0, descripcion: '', coleccionId: '', publicado: true, fotoUrl: '' };

export function EditorSet({ set, productos, categorias, onClose, onSave, onDelete, canDelete, currentUser }) {
  const abierto = !!set;
  const [form, setForm] = useState(VACIO);
  const [piezas, setPiezas] = useState([]);   // [{ productoId, nombre, foto, cantidad }]
  const [busy, setBusy] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [disp, setDisp] = useState({});       // productoId → disponibles

  // Carga el set al abrir + trae disponibilidad de inventario.
  useEffect(() => {
    if (!set) return;
    setForm({
      id: set.id,
      nombre: set.nombre || '',
      precio: set.precio || 0,
      descripcion: set.descripcion || '',
      coleccionId: set.coleccionId || '',
      publicado: set.publicado !== false,
      fotoUrl: set.fotoUrl || set.foto || ''
    });
    setPiezas((set.piezas || []).map((p) => ({
      productoId: p.productoId, nombre: p.nombre, foto: p.foto, cantidad: p.cantidad
    })));
    fetchDisponibilidad().then(setDisp);
  }, [set]);

  const dispSet = useMemo(() => dispDeSet(piezas, disp), [piezas, disp]);

  const guardar = async () => {
    if (!form.nombre.trim()) { toast.error('Ponle nombre al set'); return; }
    if (piezas.length === 0) { toast.error('Agrega al menos una pieza'); return; }
    setBusy(true);
    const res = await onSave(form, piezas.map((p) => ({ productoId: p.productoId, cantidad: p.cantidad })), currentUser);
    setBusy(false);
    if (res.ok) { toast.success('Set guardado'); onClose(); }
    else toast.error('No se pudo guardar', { description: res.error });
  };

  return (
    <Modal
      open={abierto}
      onClose={onClose}
      title={form.id ? 'Editar set' : 'Nuevo set'}
      subtitle="Combo de piezas del inventario con un precio"
      size="2xl"
      footer={
        <div className="flex items-center justify-between gap-2">
          {form.id && canDelete && onDelete ? (
            <button onClick={() => setConfirmando(true)} className="btn-ghost text-red-500 hover:text-red-600 text-[12px]">
              <Trash2 className="w-3.5 h-3.5" /> Eliminar
            </button>
          ) : (
            <span className={`text-[11px] font-semibold ${dispSet > 0 ? 'text-emerald-600' : 'text-red-500'}`}>
              {piezas.length === 0 ? 'Sin piezas' : dispSet > 0 ? `Se pueden armar ${dispSet} set(s) hoy` : 'Sin stock para armar (igual se guarda)'}
            </span>
          )}
          <div className="flex gap-2">
            <button onClick={onClose} className="btn-ghost">Cancelar</button>
            <button onClick={guardar} disabled={busy} className="btn-primary">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Guardar
            </button>
          </div>
        </div>
      }
    >
      <SetFields
        form={form} setForm={setForm}
        piezas={piezas} setPiezas={setPiezas}
        productos={productos} categorias={categorias} disp={disp}
      />
      <Confirm
        open={confirmando}
        title="¿Eliminar set?"
        description={`"${form.nombre}" se quitará del catálogo. Las piezas del inventario NO se tocan.`}
        confirmLabel="Eliminar"
        onCancel={() => setConfirmando(false)}
        onConfirm={async () => {
          const res = await onDelete(form.id, currentUser);
          setConfirmando(false);
          if (res?.ok) { toast.success('Set eliminado'); onClose(); }
          else toast.error('No se pudo eliminar', { description: res?.error });
        }}
      />
    </Modal>
  );
}
