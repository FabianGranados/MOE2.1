import { useState } from 'react';
import { Ban, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { fmtFechaCorta } from '../../utils/format.js';

/**
 * Modal para gestionar NITs (o CC) bloqueados para comisión.
 * Cualquier cotización cuyo `numeroDocId` esté en esta lista no
 * generará comisión a ningún comercial.
 */
export function ModalNitsBloqueados({ open, nits, onClose, onAgregar, onQuitar, readonly }) {
  const [nuevoNit, setNuevoNit] = useState('');
  const [razon, setRazon] = useState('');
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!nuevoNit.trim()) return;
    setBusy(true);
    await onAgregar(nuevoNit.trim(), razon.trim() || null, motivo.trim() || null);
    setBusy(false);
    setNuevoNit('');
    setRazon('');
    setMotivo('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="NITs / clientes no comisionables"
      subtitle="Las cotizaciones con estos números no generan comisión a ningún comercial"
    >
      <div className="space-y-4">
        {!readonly && (
          <div className="card p-3 bg-surface-sunken/40 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">
              Agregar nuevo
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <Fld label="NIT / Doc" required>
                <input
                  value={nuevoNit}
                  onChange={(e) => setNuevoNit(e.target.value)}
                  placeholder="900.123.456-7"
                  className="input"
                />
              </Fld>
              <Fld label="Razón social">
                <input
                  value={razon}
                  onChange={(e) => setRazon(e.target.value)}
                  placeholder="ej. EVENTOS ZZZ SAS"
                  className="input"
                />
              </Fld>
              <Fld label="Motivo">
                <input
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="ej. cliente fijo con tarifa especial"
                  className="input"
                />
              </Fld>
            </div>
            <div className="flex justify-end">
              <button onClick={submit} disabled={!nuevoNit.trim() || busy} className="btn-primary">
                <Plus className="w-3.5 h-3.5" /> {busy ? 'Agregando...' : 'Bloquear'}
              </button>
            </div>
          </div>
        )}

        {nits.length === 0 ? (
          <EmptyState
            icon={Ban}
            title="Sin NITs bloqueados"
            description="Cuando agregues uno acá, ninguna cotización de ese cliente generará comisión."
          />
        ) : (
          <ul className="space-y-2">
            {nits.map((n) => (
              <li key={n.id} className="flex items-center gap-3 p-3 rounded-lg bg-surface-sunken/40 border border-border">
                <Ban className="w-4 h-4 text-red-600 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-mono font-semibold text-sm">{n.numero_doc}</div>
                  {n.razon_social && <div className="text-xs text-fg-muted truncate">{n.razon_social}</div>}
                  {n.motivo && <div className="text-[11px] text-fg-subtle">📝 {n.motivo}</div>}
                  {n.creado_en && (
                    <div className="text-[10px] text-fg-subtle mt-0.5">Bloqueado el {fmtFechaCorta(n.creado_en)}</div>
                  )}
                </div>
                {!readonly && (
                  <button
                    onClick={() => onQuitar(n.id)}
                    className="btn-icon hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600"
                    title="Desbloquear"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
