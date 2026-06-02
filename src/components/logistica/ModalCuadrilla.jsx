import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2, Users, X } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { crearCuadrilla, actualizarCuadrilla } from '../../data/cuadrillas.js';

const ROLES_MIEMBRO = [
  { value: 'jefe', label: 'Jefe de cuadrilla' },
  { value: 'conductor', label: 'Conductor' },
  { value: 'auxiliar', label: 'Auxiliar' }
];

const miembroVacio = (rol = 'auxiliar') => ({ nombre: '', documento: '', telefono: '', rol });

export function ModalCuadrilla({ open, onClose, cuadrilla, vehiculos, onGuardada }) {
  const edit = !!cuadrilla;
  const [nombre, setNombre] = useState(cuadrilla?.nombre || '');
  const [vehiculoId, setVehiculoId] = useState(cuadrilla?.vehiculoId || '');
  const [notas, setNotas] = useState(cuadrilla?.notas || '');
  const [miembros, setMiembros] = useState(
    cuadrilla?.miembros?.length ? cuadrilla.miembros.map((m) => ({ ...m })) : [miembroVacio('jefe')]
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const setMiembro = (i, campo, valor) => {
    setMiembros((arr) => arr.map((m, idx) => (idx === i ? { ...m, [campo]: valor } : m)));
  };
  const addMiembro = () => setMiembros((arr) => [...arr, miembroVacio()]);
  const removeMiembro = (i) => setMiembros((arr) => arr.filter((_, idx) => idx !== i));

  const handleSubmit = async () => {
    setErr('');
    if (!nombre.trim()) { setErr('Ponle un nombre a la cuadrilla (ej. Cuadrilla 1)'); return; }
    const conNombre = miembros.filter((m) => m.nombre.trim());
    if (conNombre.length === 0) { setErr('Agrega al menos un integrante'); return; }
    if (!conNombre.some((m) => m.rol === 'jefe')) {
      setErr('Marca quién es el jefe de cuadrilla');
      return;
    }
    setBusy(true);
    const payload = { nombre, vehiculoId: vehiculoId || null, notas, miembros: conNombre };
    const res = edit
      ? await actualizarCuadrilla(cuadrilla.id, payload)
      : await crearCuadrilla(payload);
    setBusy(false);
    if (!res?.ok) { setErr(res?.error || 'No se pudo guardar'); return; }
    toast.success(edit ? 'Cuadrilla actualizada' : `Cuadrilla "${nombre.trim()}" creada`);
    if (onGuardada) await onGuardada();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={<span className="flex items-center gap-2"><Users className="w-5 h-5 text-brand" /> {edit ? 'Editar cuadrilla' : 'Nueva cuadrilla'}</span>}
    >
      <div className="space-y-3 p-1">
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Nombre de la cuadrilla">
            <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Cuadrilla 1" className="input" />
          </Fld>
          <Fld label="Vehículo asignado (opcional)">
            <select value={vehiculoId} onChange={(e) => setVehiculoId(e.target.value)} className="input">
              <option value="">— Sin asignar —</option>
              {vehiculos.filter((v) => v.activo).map((v) => (
                <option key={v.id} value={v.id}>{v.placa} · {v.marca} {v.modelo}</option>
              ))}
            </select>
          </Fld>
        </div>

        <Fld label={`Integrantes (${miembros.filter((m) => m.nombre.trim()).length})`}>
          <div className="space-y-2">
            {miembros.map((m, i) => (
              <div key={i} className="flex items-start gap-2 p-2 rounded-lg border border-border bg-surface-sunken/40">
                <div className="flex-1 grid sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={m.nombre}
                    onChange={(e) => setMiembro(i, 'nombre', e.target.value)}
                    placeholder="Nombre"
                    className="input"
                  />
                  <select value={m.rol} onChange={(e) => setMiembro(i, 'rol', e.target.value)} className="input">
                    {ROLES_MIEMBRO.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  <input
                    type="tel"
                    value={m.telefono}
                    onChange={(e) => setMiembro(i, 'telefono', e.target.value)}
                    placeholder="Celular (opcional)"
                    className="input"
                  />
                  <input
                    type="text"
                    value={m.documento}
                    onChange={(e) => setMiembro(i, 'documento', e.target.value)}
                    placeholder="Cédula (opcional)"
                    className="input"
                  />
                </div>
                <button
                  onClick={() => removeMiembro(i)}
                  className="btn-icon text-red-600 dark:text-red-400 flex-shrink-0 mt-1"
                  title="Quitar integrante"
                  disabled={miembros.length === 1}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button onClick={addMiembro} className="btn-ghost text-[12px] w-full justify-center">
              <Plus className="w-3.5 h-3.5" /> Agregar integrante
            </button>
          </div>
        </Fld>

        <Fld label="Notas (opcional)">
          <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} placeholder="Ej. cuadrilla de eventos grandes" className="input resize-none" />
        </Fld>

        {err && (
          <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">
            {err}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleSubmit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
            {busy ? 'Guardando...' : edit ? 'Guardar cambios' : 'Crear cuadrilla'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
