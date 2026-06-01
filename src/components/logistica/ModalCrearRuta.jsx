import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Calendar, Car, Loader2, MapPin, Package, Plus, User } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { fmtFechaCorta } from '../../utils/format.js';
import { crearRuta } from '../../data/logistica.js';

const HOY = new Date().toISOString().slice(0, 10);

export function ModalCrearRuta({ open, onClose, remisionesDisponibles, eventosMap, vehiculos, currentUser, onCreada }) {
  const [fecha, setFecha] = useState(HOY);
  const [vehiculoId, setVehiculoId] = useState('');
  const [conductorNombre, setConductorNombre] = useState('');
  const [horaSalida, setHoraSalida] = useState('07:00');
  const [horaRetorno, setHoraRetorno] = useState('16:00');
  const [seleccionadas, setSeleccionadas] = useState(new Set());
  const [notas, setNotas] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // Filtrar remisiones por proximidad a la fecha de la ruta
  const remisionesFiltradas = useMemo(() => {
    return remisionesDisponibles
      .map((r) => ({ rem: r, ev: eventosMap[r.cotizacionId] }))
      .filter((x) => x.ev)
      .sort((a, b) => (a.ev.fechaEvento || '') < (b.ev.fechaEvento || '') ? -1 : 1);
  }, [remisionesDisponibles, eventosMap]);

  const toggle = (id) => {
    setSeleccionadas((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const handleSubmit = async () => {
    setErr('');
    if (!fecha) { setErr('Indica la fecha de la ruta'); return; }
    if (seleccionadas.size === 0) { setErr('Selecciona al menos una remisión para esta ruta'); return; }
    setBusy(true);
    const res = await crearRuta({
      fecha,
      vehiculoId: vehiculoId || null,
      conductorNombre: conductorNombre || null,
      horaSalidaEstimada: horaSalida || null,
      horaRetornoEstimada: horaRetorno || null,
      notas,
      remisionIds: Array.from(seleccionadas)
    }, currentUser);
    setBusy(false);
    if (!res?.ok) {
      setErr(res?.error || 'No se pudo crear la ruta');
      return;
    }
    toast.success(`Ruta ${res.data.numero} programada`, {
      description: `${seleccionadas.size} ${seleccionadas.size === 1 ? 'parada' : 'paradas'}`
    });
    if (onCreada) await onCreada();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={<span className="flex items-center gap-2"><Plus className="w-5 h-5 text-brand" /> Programar nueva ruta</span>}
    >
      <div className="space-y-3 p-1">
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Fecha de la ruta">
            <input type="date" value={fecha} min={HOY} onChange={(e) => setFecha(e.target.value)} className="input" />
          </Fld>
          <Fld label="Vehículo">
            <select value={vehiculoId} onChange={(e) => setVehiculoId(e.target.value)} className="input">
              <option value="">— Sin asignar —</option>
              {vehiculos.filter((v) => v.activo).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.placa} · {v.marca} {v.modelo} · {v.tipo}
                </option>
              ))}
            </select>
          </Fld>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Conductor (nombre)">
            <input
              type="text"
              value={conductorNombre}
              onChange={(e) => setConductorNombre(e.target.value)}
              placeholder="Ej. Juan Pérez"
              className="input"
            />
          </Fld>
          <Fld label="Hora salida estimada">
            <input type="time" value={horaSalida} onChange={(e) => setHoraSalida(e.target.value)} className="input" />
          </Fld>
          <Fld label="Hora retorno estimada">
            <input type="time" value={horaRetorno} onChange={(e) => setHoraRetorno(e.target.value)} className="input" />
          </Fld>
        </div>

        <Fld label={`Remisiones a entregar (${seleccionadas.size} seleccionadas de ${remisionesFiltradas.length})`}>
          {remisionesFiltradas.length === 0 ? (
            <div className="card p-6 text-center text-[12px] text-fg-muted">
              No hay remisiones disponibles para programar. Las remisiones deben estar
              <strong> armadas por bodega </strong> y sin parada activa para asignarse a una ruta.
            </div>
          ) : (
            <div className="card divide-y divide-border max-h-72 overflow-y-auto">
              {remisionesFiltradas.map(({ rem, ev }) => {
                const seleccionada = seleccionadas.has(rem.id);
                return (
                  <label
                    key={rem.id}
                    className={`flex items-center gap-3 p-2.5 cursor-pointer transition ${
                      seleccionada ? 'bg-emerald-50/50 dark:bg-emerald-500/5' : 'hover:bg-surface-sunken/30'
                    }`}
                  >
                    <input type="checkbox" checked={seleccionada} onChange={() => toggle(rem.id)} className="w-4 h-4" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {rem.numero && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
                            {rem.numero}
                          </span>
                        )}
                        <span className="text-[12px] font-semibold truncate">{ev.razonSocial}</span>
                      </div>
                      <div className="text-[10px] text-fg-muted truncate">
                        {ev.tipoEvento} · {fmtFechaCorta(ev.fechaEvento)}
                        {ev.direccion && ` · ${ev.direccion}`}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </Fld>

        <Fld label="Notas (opcional)">
          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            rows={2}
            placeholder="Ej. recoger material de evento Hotel A al final"
            className="input resize-none"
          />
        </Fld>

        {err && (
          <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">
            {err}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleSubmit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {busy ? 'Creando...' : 'Crear ruta'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
