import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Warehouse } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { crearBodega, actualizarBodega } from '../../data/bodegas.js';

export function ModalBodega({ open, onClose, bodega, onGuardada }) {
  const edit = !!bodega;
  const [nombre, setNombre] = useState(bodega?.nombre || '');
  const [direccion, setDireccion] = useState(bodega?.direccion || '');
  const [notas, setNotas] = useState(bodega?.notas || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async () => {
    setErr('');
    if (!nombre.trim()) { setErr('Ponle un nombre a la bodega'); return; }
    setBusy(true);
    const payload = { nombre, direccion, notas };
    const res = edit ? await actualizarBodega(bodega.id, payload) : await crearBodega(payload);
    setBusy(false);
    if (!res?.ok) { setErr(res?.error || 'No se pudo guardar'); return; }
    toast.success(edit ? 'Bodega actualizada' : `Bodega "${nombre.trim()}" creada`);
    if (onGuardada) await onGuardada();
  };

  return (
    <Modal open={open} onClose={onClose} size="md"
      title={<span className="flex items-center gap-2"><Warehouse className="w-5 h-5 text-brand" /> {edit ? 'Editar bodega' : 'Nueva bodega'}</span>}>
      <div className="space-y-3 p-1">
        <Fld label="Nombre">
          <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Bodega Principal" className="input" />
        </Fld>
        <Fld label="Dirección (opcional)">
          <input type="text" value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Ej. Calle 80 #..." className="input" />
        </Fld>
        <Fld label="Notas (opcional)">
          <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} className="input resize-none" />
        </Fld>
        {err && <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">{err}</div>}
        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleSubmit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Warehouse className="w-4 h-4" />}
            {busy ? 'Guardando...' : edit ? 'Guardar' : 'Crear bodega'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
