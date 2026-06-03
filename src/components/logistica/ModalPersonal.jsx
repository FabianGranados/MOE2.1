import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, UserPlus } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { crearPersona, actualizarPersona } from '../../data/personal.js';

export function ModalPersonal({ open, onClose, persona, onGuardada }) {
  const edit = !!persona;
  const [nombre, setNombre] = useState(persona?.nombre || '');
  const [cargo, setCargo] = useState(persona?.cargo || '');
  const [telefono, setTelefono] = useState(persona?.telefono || '');
  const [documento, setDocumento] = useState(persona?.documento || '');
  const [seQuedaBodega, setSeQuedaBodega] = useState(!!persona?.seQuedaBodega);
  const [notas, setNotas] = useState(persona?.notas || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async () => {
    setErr('');
    if (!nombre.trim()) { setErr('Escribe el nombre'); return; }
    setBusy(true);
    const payload = { nombre, cargo, telefono, documento, seQuedaBodega, notas };
    const res = edit ? await actualizarPersona(persona.id, payload) : await crearPersona(payload);
    setBusy(false);
    if (!res?.ok) { setErr(res?.error || 'No se pudo guardar'); return; }
    toast.success(edit ? 'Persona actualizada' : `${nombre.trim()} agregado`);
    if (onGuardada) await onGuardada();
  };

  return (
    <Modal open={open} onClose={onClose} size="md"
      title={<span className="flex items-center gap-2"><UserPlus className="w-5 h-5 text-brand" /> {edit ? 'Editar persona' : 'Nueva persona'}</span>}>
      <div className="space-y-3 p-1">
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Nombre"><input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre completo" className="input" /></Fld>
          <Fld label="Cargo (opcional)"><input type="text" value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ej. Montajista" className="input" /></Fld>
          <Fld label="Celular (opcional)"><input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} className="input" /></Fld>
          <Fld label="Cédula (opcional)"><input type="text" value={documento} onChange={(e) => setDocumento(e.target.value)} className="input" /></Fld>
        </div>
        <label className="flex items-center gap-2 text-[12px] cursor-pointer">
          <input type="checkbox" checked={seQuedaBodega} onChange={(e) => setSeQuedaBodega(e.target.checked)} className="w-4 h-4" />
          Normalmente se queda en bodega
        </label>
        <Fld label="Notas (opcional)">
          <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} className="input resize-none" />
        </Fld>
        {err && <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">{err}</div>}
        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleSubmit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            {busy ? 'Guardando...' : edit ? 'Guardar' : 'Agregar'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
