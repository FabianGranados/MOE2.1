import { useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { money } from '../../utils/format.js';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
               'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/**
 * Confirmación de cierre de mes.
 * Después de cerrar, los rows en comisiones_mes_liquidado son inmutables:
 * cambios posteriores a cotizaciones, pagos o tramos NO afectan ese mes.
 */
export function ModalCerrarMes({ open, anio, mes, resumenes, rangos, onClose, onConfirm }) {
  const [confirmando, setConfirmando] = useState(false);
  const totalV = resumenes.reduce((s, r) => s + r.V, 0);
  const totalComision = resumenes.reduce((s, r) => s + r.comision, 0);
  const conComision = resumenes.filter((r) => r.comision > 0);

  const submit = async () => {
    setConfirmando(true);
    await onConfirm();
    setConfirmando(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Cerrar ${MESES[mes - 1]} ${anio}`}
      subtitle="Esta acción es irreversible. Después del cierre el mes queda bloqueado."
      wide
    >
      <div className="space-y-4">
        <div className="bg-amber-50 dark:bg-amber-500/10 border-2 border-amber-300 dark:border-amber-500/40 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900 dark:text-amber-200">
            <strong>Atención:</strong> Una vez cerrado, los valores de comisión de este mes quedan
            congelados. Pagos atrasados, descuentos posteriores o cambios de tramos NO afectarán
            este mes. Si llega un pago tarde, se contabiliza al mes corriente.
          </div>
        </div>

        <div className="card p-3 bg-surface-sunken/40">
          <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-2">
            Resumen a liquidar
          </div>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <div className="text-[10px] text-fg-muted">V Total</div>
              <div className="font-mono font-bold text-lg">{money(totalV)}</div>
            </div>
            <div>
              <div className="text-[10px] text-fg-muted">Comisiones a pagar</div>
              <div className="font-mono font-bold text-lg text-brand">{money(totalComision)}</div>
            </div>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-fg-muted">
                <th className="py-1 text-left">Comercial</th>
                <th className="py-1 text-right">V</th>
                <th className="py-1 text-right">Comisión</th>
              </tr>
            </thead>
            <tbody>
              {resumenes.length === 0 && (
                <tr><td colSpan={3} className="text-center py-3 text-fg-muted">Sin comerciales activos este mes</td></tr>
              )}
              {resumenes.map((r) => (
                <tr key={r.comercial.id} className="border-t border-border">
                  <td className="py-1.5">{r.comercial.nombre}</td>
                  <td className="py-1.5 text-right font-mono">{money(r.V)}</td>
                  <td className="py-1.5 text-right font-mono font-semibold">
                    {r.comision > 0 ? money(r.comision) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[10px] text-fg-subtle mt-2">
            Tramos aplicados: umbral {money(rangos.umbral_minimo)}, tramo 1 {rangos.tramo1_porcentaje}% hasta {money(rangos.tramo1_hasta)}, tramo 2 {rangos.tramo2_porcentaje}%
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost" disabled={confirmando}>Cancelar</button>
          <button onClick={submit} className="btn-dark" disabled={confirmando || resumenes.length === 0}>
            <Lock className="w-3.5 h-3.5" /> {confirmando ? 'Cerrando...' : `Cerrar ${MESES[mes - 1]} ${anio}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
