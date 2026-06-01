import { useState } from 'react';
import { toast } from 'sonner';
import { Car, Loader2 } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { crearVehiculo, actualizarVehiculo } from '../../data/logistica.js';

const TIPOS = [
  { value: 'camion', label: 'Camión' },
  { value: 'furgon', label: 'Furgón' },
  { value: 'van', label: 'Van' },
  { value: 'camioneta', label: 'Camioneta' },
  { value: 'otro', label: 'Otro' }
];

const ESTADOS = ['disponible', 'en_ruta', 'mantenimiento', 'inactivo'];

export function ModalVehiculos({ open, onClose, vehiculo, onGuardado }) {
  const esEdicion = !!vehiculo;
  const [datos, setDatos] = useState({
    placa: vehiculo?.placa || '',
    marca: vehiculo?.marca || '',
    modelo: vehiculo?.modelo || '',
    ano: vehiculo?.ano || '',
    tipo: vehiculo?.tipo || 'furgon',
    capacidadKg: vehiculo?.capacidadKg || '',
    capacidadM3: vehiculo?.capacidadM3 || '',
    estado: vehiculo?.estado || 'disponible',
    notas: vehiculo?.notas || ''
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const set = (patch) => setDatos((p) => ({ ...p, ...patch }));

  const handleSubmit = async () => {
    setErr('');
    if (!datos.placa.trim()) { setErr('La placa es obligatoria'); return; }
    setBusy(true);
    const res = esEdicion
      ? await actualizarVehiculo(vehiculo.id, datos)
      : await crearVehiculo(datos);
    setBusy(false);
    if (!res?.ok) {
      const msg = { PLACA_DUPLICADA: 'Ya hay un vehículo con esa placa' };
      setErr(msg[res?.error] || res?.error || 'No se pudo guardar');
      return;
    }
    toast.success(esEdicion ? 'Vehículo actualizado' : 'Vehículo registrado');
    if (onGuardado) await onGuardado();
  };

  const handleDesactivar = async () => {
    if (!confirm(`¿Desactivar ${vehiculo.placa}? Ya no aparecerá en las opciones de programación.`)) return;
    setBusy(true);
    const res = await actualizarVehiculo(vehiculo.id, { activo: false });
    setBusy(false);
    if (!res?.ok) { toast.error('No se pudo desactivar'); return; }
    toast.success('Vehículo desactivado');
    if (onGuardado) await onGuardado();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <Car className="w-5 h-5 text-brand" />
          {esEdicion ? 'Editar vehículo' : 'Nuevo vehículo'}
        </span>
      }
    >
      <div className="space-y-3 p-1">
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Placa">
            <input
              type="text"
              value={datos.placa}
              onChange={(e) => set({ placa: e.target.value.toUpperCase() })}
              className="input font-mono uppercase"
              placeholder="ABC123"
              maxLength={10}
            />
          </Fld>
          <Fld label="Tipo">
            <select value={datos.tipo} onChange={(e) => set({ tipo: e.target.value })} className="input">
              {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </Fld>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Marca">
            <input type="text" value={datos.marca} onChange={(e) => set({ marca: e.target.value })} className="input" />
          </Fld>
          <Fld label="Modelo">
            <input type="text" value={datos.modelo} onChange={(e) => set({ modelo: e.target.value })} className="input" />
          </Fld>
          <Fld label="Año">
            <input type="number" value={datos.ano} onChange={(e) => set({ ano: e.target.value })} className="input" min="1990" max="2030" />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Capacidad (kg)">
            <input type="number" value={datos.capacidadKg} onChange={(e) => set({ capacidadKg: e.target.value })} className="input" min="0" />
          </Fld>
          <Fld label="Capacidad (m³)">
            <input type="number" step="0.1" value={datos.capacidadM3} onChange={(e) => set({ capacidadM3: e.target.value })} className="input" min="0" />
          </Fld>
        </div>

        <Fld label="Estado">
          <select value={datos.estado} onChange={(e) => set({ estado: e.target.value })} className="input">
            {ESTADOS.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </Fld>

        <Fld label="Notas (opcional)">
          <textarea value={datos.notas} onChange={(e) => set({ notas: e.target.value })} rows={2} className="input resize-none" />
        </Fld>

        {err && (
          <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">
            {err}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          {esEdicion && (
            <button onClick={handleDesactivar} className="btn-ghost text-red-600 dark:text-red-400 text-[11px]" disabled={busy}>
              Desactivar
            </button>
          )}
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleSubmit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Car className="w-4 h-4" />}
            {esEdicion ? 'Guardar cambios' : 'Crear'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
