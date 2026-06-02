import { useState } from 'react';
import { toast } from 'sonner';
import { Edit3, FolderPlus, Loader2, Plus, Save, X } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { crearCategoria, actualizarCategoria } from '../../data/inventario.js';

export function ModalGestionCategorias({ open, onClose, categorias, onCambio }) {
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoIcono, setNuevoIcono] = useState('📦');
  const [editandoId, setEditandoId] = useState(null);
  const [editNombre, setEditNombre] = useState('');
  const [editIcono, setEditIcono] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleCrear = async () => {
    setErr('');
    if (!nuevoNombre.trim()) { setErr('Indica el nombre'); return; }
    setBusy(true);
    const res = await crearCategoria({
      nombre: nuevoNombre,
      icono: nuevoIcono,
      orden: (categorias[categorias.length - 1]?.orden || 0) + 10
    });
    setBusy(false);
    if (!res.ok) {
      setErr(res.error === 'NOMBRE_DUPLICADO' ? 'Ya existe una categoría con ese nombre' : res.error);
      return;
    }
    toast.success('Categoría creada');
    setNuevoNombre('');
    setNuevoIcono('📦');
    await onCambio();
  };

  const empezarEditar = (cat) => {
    setEditandoId(cat.id);
    setEditNombre(cat.nombre);
    setEditIcono(cat.icono);
  };

  const handleGuardar = async () => {
    setBusy(true);
    const res = await actualizarCategoria(editandoId, { nombre: editNombre, icono: editIcono });
    setBusy(false);
    if (!res.ok) { toast.error('No se pudo guardar'); return; }
    toast.success('Categoría actualizada');
    setEditandoId(null);
    await onCambio();
  };

  const handleDesactivar = async (cat) => {
    if (!confirm(`¿Desactivar "${cat.nombre}"? Los productos asignados a ella seguirán existiendo pero no se podrá usar para nuevos.`)) return;
    const res = await actualizarCategoria(cat.id, { activo: false });
    if (!res.ok) { toast.error('No se pudo desactivar'); return; }
    toast.success('Categoría desactivada');
    await onCambio();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={<span className="flex items-center gap-2"><FolderPlus className="w-5 h-5 text-brand" />Gestionar categorías</span>}
    >
      <div className="space-y-3 p-1">
        {/* Crear nueva */}
        <div className="card p-3 border-brand/30">
          <div className="text-[10px] uppercase tracking-wider font-bold text-brand mb-2">Nueva categoría</div>
          <div className="flex gap-2">
            <input
              type="text"
              value={nuevoIcono}
              onChange={(e) => setNuevoIcono(e.target.value.slice(0, 2))}
              placeholder="📦"
              className="input w-16 text-center text-lg"
              maxLength={2}
            />
            <input
              type="text"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              placeholder="Nombre (ej. Lámparas decorativas)"
              className="input flex-1"
              onKeyDown={(e) => e.key === 'Enter' && handleCrear()}
            />
            <button onClick={handleCrear} disabled={busy} className="btn-primary">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Crear
            </button>
          </div>
          {err && <div className="text-[11px] text-red-600 dark:text-red-400 mt-2">{err}</div>}
        </div>

        {/* Lista de categorías existentes */}
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">
            {categorias.length} categorías activas
          </div>
          <ul className="space-y-1.5">
            {categorias.map((cat) => (
              <li key={cat.id} className="card p-2.5 flex items-center gap-2">
                {editandoId === cat.id ? (
                  <>
                    <input value={editIcono} onChange={(e) => setEditIcono(e.target.value.slice(0, 2))} className="input w-12 text-center" />
                    <input value={editNombre} onChange={(e) => setEditNombre(e.target.value)} className="input flex-1" autoFocus />
                    <button onClick={handleGuardar} className="btn-primary text-[11px]" disabled={busy}>
                      <Save className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setEditandoId(null)} className="btn-ghost text-[11px]">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-lg w-8 text-center">{cat.icono}</span>
                    <span className="flex-1 text-[13px] font-semibold">{cat.nombre}</span>
                    <button onClick={() => empezarEditar(cat)} className="btn-icon" title="Editar">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDesactivar(cat)} className="btn-icon text-fg-muted hover:text-red-600" title="Desactivar">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>

        <button onClick={onClose} className="btn-ghost w-full mt-2">Cerrar</button>
      </div>
    </Modal>
  );
}
