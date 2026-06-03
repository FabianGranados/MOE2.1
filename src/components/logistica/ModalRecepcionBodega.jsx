import { useState } from 'react';
import { toast } from 'sonner';
import { PackageCheck, AlertTriangle, Warehouse } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { fmtFechaLarga } from '../../utils/format.js';
import { recibirEnBodega } from '../../data/logistica.js';

const SERVICIOS = new Set(['transporte', 'montaje', 'desmontaje', 'servicio', 'servicios', 'logistica']);

function itemsMobiliario(ev) {
  return (ev?.items || []).filter((it) => it.nombre && !SERVICIOS.has((it.categoria || '').toLowerCase()));
}

// Confirmación de bodega: la mercancía del desmontaje llegó (completo o con novedad).
export function ModalRecepcionBodega({ open, onClose, parada, ev, fechaProgramada, currentUser, onConfirmada }) {
  const [completo, setCompleto] = useState(null); // true | false | null
  const [obs, setObs] = useState('');
  const [guardando, setGuardando] = useState(false);

  const items = itemsMobiliario(ev);
  const conNovedad = completo === false;
  const puedeConfirmar = completo !== null && (!conNovedad || obs.trim().length > 0) && !guardando;

  const confirmar = async () => {
    if (!puedeConfirmar) return;
    setGuardando(true);
    const res = await recibirEnBodega(
      parada.id,
      { completo, obs, cliente: ev?.razonSocial },
      currentUser
    );
    setGuardando(false);
    if (!res.ok) { toast.error('No se pudo registrar la recepción', { description: res.error }); return; }
    toast.success(completo ? 'Recepción confirmada — completo' : 'Recepción con novedad registrada');
    onConfirmada?.();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      tone="brand"
      title={<span className="flex items-center gap-2"><Warehouse className="w-5 h-5 text-brand" /> Recepción en bodega</span>}
      subtitle="Confirma que el material del desmontaje llegó a bodega"
      footer={
        <>
          <button onClick={onClose} className="btn-ghost" disabled={guardando}>Cancelar</button>
          <button onClick={confirmar} className="btn-primary" disabled={!puedeConfirmar}>
            <PackageCheck className="w-4 h-4" /> {guardando ? 'Guardando…' : 'Confirmar recepción'}
          </button>
        </>
      }
    >
      <div className="p-5 space-y-4 text-[13px]">
        {/* Cliente + contexto */}
        <div className="card p-3 bg-surface-sunken/40">
          <div className="font-semibold text-[14px]">{ev?.razonSocial || 'Sin cliente'}</div>
          <div className="text-[11px] text-fg-muted mt-0.5">
            Desmontaje · {fechaProgramada ? fmtFechaLarga(fechaProgramada) : 'fecha no registrada'}
          </div>
        </div>

        {/* Items que deberían volver */}
        <div>
          <div className="text-[11px] uppercase font-bold text-fg-muted mb-1">
            Material que debe volver ({items.length})
          </div>
          {items.length === 0 ? (
            <div className="text-fg-subtle text-[12px]">Sin mobiliario listado en la remisión.</div>
          ) : (
            <div className="card divide-y divide-border max-h-48 overflow-y-auto">
              {items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span className="truncate">{it.nombre}</span>
                  <span className="font-bold tabular-nums flex-shrink-0">×{it.cantidad}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ¿Cómo llegó? */}
        <div>
          <div className="text-[11px] uppercase font-bold text-fg-muted mb-1.5">¿Cómo llegó el material?</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCompleto(true)}
              className={`flex items-center gap-2 p-3 rounded-xl border text-left transition ${
                completo === true
                  ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 ring-1 ring-emerald-400/40'
                  : 'border-border hover:border-emerald-300'
              }`}
            >
              <PackageCheck className={`w-5 h-5 flex-shrink-0 ${completo === true ? 'text-emerald-600 dark:text-emerald-400' : 'text-fg-muted'}`} />
              <div>
                <div className="font-semibold text-[13px]">Llegó completo</div>
                <div className="text-[10px] text-fg-muted">Todo el material volvió sin novedad</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setCompleto(false)}
              className={`flex items-center gap-2 p-3 rounded-xl border text-left transition ${
                completo === false
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/10 ring-1 ring-amber-400/40'
                  : 'border-border hover:border-amber-300'
              }`}
            >
              <AlertTriangle className={`w-5 h-5 flex-shrink-0 ${completo === false ? 'text-amber-600 dark:text-amber-400' : 'text-fg-muted'}`} />
              <div>
                <div className="font-semibold text-[13px]">Llegó con novedad</div>
                <div className="text-[10px] text-fg-muted">Faltantes, daños o material sin recoger</div>
              </div>
            </button>
          </div>
        </div>

        {/* Detalle de la novedad (obligatorio si hay novedad) */}
        {conNovedad && (
          <div>
            <label className="text-[11px] uppercase font-bold text-fg-muted mb-1 block">
              Detalle de la novedad <span className="text-red-500">*</span>
            </label>
            <textarea
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              rows={3}
              autoFocus
              placeholder="Ej: faltaron 10 sillas Tiffany, llegó 1 mesa con la pata rota…"
              className="input text-[13px] w-full resize-y"
            />
            <div className="text-[10px] text-fg-subtle mt-1">
              Queda registrado en auditoría. Si hay daños, regístralos también en la pestaña de Daños.
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
