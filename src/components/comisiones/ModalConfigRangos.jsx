import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { money } from '../../utils/format.js';
import { aplicarTramos } from '../../utils/comisiones.js';

/**
 * Modal para editar los tramos de comisión.
 * Sólo gerencia general y dirección comercial pueden cambiarlos.
 * Cada cambio crea una NUEVA fila en rangos_comision (las viejas se
 * marcan vigente_hasta=ayer) para mantener historial de auditoría.
 */
export function ModalConfigRangos({ open, rangosActuales, onClose, onSave }) {
  const [umbral, setUmbral] = useState(rangosActuales?.umbral_minimo || 40000000);
  const [tramo1Hasta, setTramo1Hasta] = useState(rangosActuales?.tramo1_hasta || 70000000);
  const [tramo1Pct, setTramo1Pct] = useState(rangosActuales?.tramo1_porcentaje || 1.5);
  const [tramo2Pct, setTramo2Pct] = useState(rangosActuales?.tramo2_porcentaje || 2.0);
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (open && rangosActuales) {
      setUmbral(rangosActuales.umbral_minimo);
      setTramo1Hasta(rangosActuales.tramo1_hasta);
      setTramo1Pct(rangosActuales.tramo1_porcentaje);
      setTramo2Pct(rangosActuales.tramo2_porcentaje);
      setMotivo('');
    }
  }, [open, rangosActuales]);

  // Tabla de simulación con los valores que el usuario está editando
  const tramosSim = {
    umbral_minimo: umbral,
    tramo1_hasta: tramo1Hasta,
    tramo1_porcentaje: tramo1Pct,
    tramo2_porcentaje: tramo2Pct
  };
  const ejemplos = [
    Math.max(umbral - 500000, 0),
    umbral,
    Math.round((umbral + tramo1Hasta) / 2),
    tramo1Hasta,
    Math.round(tramo1Hasta * 1.3),
    Math.round(tramo1Hasta * 2)
  ];

  const submit = async () => {
    setGuardando(true);
    await onSave(tramosSim, motivo);
    setGuardando(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Configurar tramos de comisión"
      subtitle="Cada cambio queda registrado en historial · sólo afecta los meses futuros"
    >
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Umbral mínimo (V debe superarlo para comisionar)" required>
            <InputMoney value={umbral} onChange={setUmbral} />
          </Fld>
          <Fld label="Tramo 1 hasta" required>
            <InputMoney value={tramo1Hasta} onChange={setTramo1Hasta} />
          </Fld>
          <Fld label="Porcentaje tramo 1 (%)" required>
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={tramo1Pct}
              onChange={(e) => setTramo1Pct(Number(e.target.value) || 0)}
              className="input"
            />
          </Fld>
          <Fld label="Porcentaje tramo 2 (excedente) (%)" required>
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={tramo2Pct}
              onChange={(e) => setTramo2Pct(Number(e.target.value) || 0)}
              className="input"
            />
          </Fld>
        </div>

        <Fld label="Motivo del cambio" hint="Queda en historial — para que después se sepa por qué se cambió">
          <input
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="ej: ajuste por inflación 2026"
            className="input"
          />
        </Fld>

        <div className="card p-3 bg-surface-sunken/40">
          <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-2">
            Simulación con estos valores
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-fg-muted">
                <th className="py-1 text-left">Si V =</th>
                <th className="py-1 text-right">Comisión</th>
              </tr>
            </thead>
            <tbody>
              {ejemplos.map((v) => (
                <tr key={v} className="border-t border-border">
                  <td className="py-1.5 font-mono">{money(v)}</td>
                  <td className="py-1.5 text-right font-mono font-bold">{money(aplicarTramos(v, tramosSim))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost" disabled={guardando}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={guardando}>
            <Settings className="w-3.5 h-3.5" /> {guardando ? 'Guardando...' : 'Guardar nuevos tramos'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
