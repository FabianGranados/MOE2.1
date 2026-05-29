import { useState } from 'react';
import { Tag } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { money } from '../../utils/format.js';

/**
 * Modal para aplicar/modificar descuento especial a una cotización.
 * Sólo visible para gerencia y dirección comercial.
 * Cada cambio queda en audit_log a través del adapter.
 */
export function ModalDescuento({ open, ev, totalCotizacion, onClose, onSave }) {
  const [monto, setMonto] = useState(ev?.descuentoAplicado || 0);
  const [motivo, setMotivo] = useState(ev?.descuentoMotivo || '');
  const [guardando, setGuardando] = useState(false);

  const totalConDescuento = Math.max(0, totalCotizacion - monto);

  const submit = async () => {
    setGuardando(true);
    await onSave(monto, motivo);
    setGuardando(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Aplicar descuento especial"
      subtitle="El descuento reduce el monto a cobrar y baja la base de comisión del comercial"
    >
      <div className="space-y-4">
        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/40 rounded-xl p-3 text-xs text-amber-900 dark:text-amber-200">
          Esta acción queda en el audit log con tu nombre y fecha. La base de comisión del comercial
          se reduce en el monto del descuento.
        </div>

        <Fld label="Total original de la cotización">
          <div className="font-mono text-lg font-bold">{money(totalCotizacion)}</div>
        </Fld>

        <Fld label="Monto del descuento" required hint="Cuánto se le rebaja al cliente">
          <InputMoney value={monto} onChange={setMonto} />
        </Fld>

        <Fld label="Motivo del descuento" required hint="Queda en historial">
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={2}
            className="input resize-none"
            placeholder="ej. cliente referido por hotel asociado · negociación con dirección"
          />
        </Fld>

        <div className="card p-3 bg-surface-sunken/40">
          <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-2">
            Resultado
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[10px] text-fg-muted">Cliente debe pagar</div>
              <div className="font-mono text-lg font-bold text-emerald-600">{money(totalConDescuento)}</div>
            </div>
            <div>
              <div className="text-[10px] text-fg-muted">Descuento</div>
              <div className="font-mono text-lg font-bold text-amber-600">−{money(monto)}</div>
            </div>
          </div>
          {monto > totalCotizacion && (
            <div className="mt-2 text-[11px] text-red-600">
              ⚠️ El descuento es mayor al total. Se ajustará a {money(totalCotizacion)}.
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost" disabled={guardando}>Cancelar</button>
          <button
            onClick={submit}
            className="btn-primary"
            disabled={guardando || !motivo.trim()}
          >
            <Tag className="w-3.5 h-3.5" /> {guardando ? 'Aplicando...' : 'Aplicar descuento'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
