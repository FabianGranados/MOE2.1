import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Loader2, Package, PackageCheck } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { fmtFechaLarga, diasHasta } from '../../utils/format.js';
import { marcarArmada } from '../../data/bodega.js';

export function ModalArmarCarga({ open, onClose, remision, evento, currentUser, onArmada }) {
  const [checks, setChecks] = useState({});
  const [notas, setNotas] = useState('');
  const [busy, setBusy] = useState(false);

  if (!remision || !evento) return null;
  const items = evento.items || [];
  const todosOk = items.every((it) => checks[it.id]);
  const cantidadOk = items.filter((it) => checks[it.id]).length;
  const dias = evento.fechaEvento ? diasHasta(evento.fechaEvento) : null;

  const toggleItem = (itemId) => {
    setChecks((p) => ({ ...p, [itemId]: !p[itemId] }));
  };

  const marcarTodos = () => {
    const next = {};
    items.forEach((it) => { next[it.id] = true; });
    setChecks(next);
  };

  const handleArmar = async () => {
    if (!todosOk) {
      const continuar = confirm(`Faltan ${items.length - cantidadOk} productos sin marcar. ¿Estás seguro de armar la carga?`);
      if (!continuar) return;
    }
    setBusy(true);
    const res = await marcarArmada(remision.id, notas, currentUser);
    setBusy(false);
    if (!res?.ok) {
      toast.error('No se pudo marcar como armada', { description: res?.error });
      return;
    }
    toast.success('Carga armada', { description: `${cantidadOk}/${items.length} productos confirmados` });
    if (onArmada) await onArmada();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2 truncate">
          <PackageCheck className="w-5 h-5 text-brand flex-shrink-0" />
          Armar carga
        </span>
      }
      subtitle={`${remision.numero || 'Sin número'} · ${evento.razonSocial}`}
    >
      <div className="space-y-3 p-1">
        {/* Datos del evento */}
        <div className="card p-3 bg-surface-sunken/40 space-y-1.5 text-[12px]">
          <div className="font-semibold">{evento.tipoEvento}</div>
          <div className="text-fg-muted">📅 {fmtFechaLarga(evento.fechaEvento)}</div>
          {evento.direccion && (
            <div className="text-fg-muted">📍 {evento.direccion}{evento.ciudad ? `, ${evento.ciudad}` : ''}</div>
          )}
          {evento.montaje?.fecha && (
            <div className="text-fg-muted">
              🚚 Montaje {fmtFechaLarga(evento.montaje.fecha)} ·{' '}
              {evento.montaje.tipo === 'cerrado' ? `hora ${evento.montaje.hora}` : `franja ${evento.montaje.franja}`}
            </div>
          )}
          {dias !== null && dias <= 3 && (
            <div className="text-red-600 dark:text-red-400 font-bold text-[11px] pt-1">
              ⚡ {dias === 0 ? 'Evento HOY' : dias === 1 ? 'Evento MAÑANA' : `Evento en ${dias} días`}
            </div>
          )}
        </div>

        {/* Checklist de productos */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted flex items-center gap-1">
              <Package className="w-3.5 h-3.5" />
              Checklist de productos ({cantidadOk}/{items.length})
            </div>
            <button onClick={marcarTodos} className="text-[11px] text-brand hover:underline">
              Marcar todos
            </button>
          </div>
          <div className="card divide-y divide-border overflow-hidden">
            {items.map((it) => {
              const checked = !!checks[it.id];
              return (
                <label
                  key={it.id}
                  className={`flex items-center gap-3 p-2.5 cursor-pointer transition ${
                    checked ? 'bg-emerald-50/50 dark:bg-emerald-500/5' : 'hover:bg-surface-sunken/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleItem(it.id)}
                    className="w-4 h-4 flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className={`text-[13px] font-semibold ${checked ? 'line-through text-fg-muted' : ''}`}>
                        {it.nombre}
                      </span>
                      <span className="font-mono text-[11px] text-fg-muted">×{it.cantidad}</span>
                      {(Number(it.dias) || 1) > 1 && (
                        <span className="text-[10px] text-fg-subtle">{it.dias} días</span>
                      )}
                    </div>
                    {it.categoria && (
                      <div className="text-[10px] text-fg-subtle">{it.categoria}</div>
                    )}
                  </div>
                  {checked && <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />}
                </label>
              );
            })}
          </div>
        </div>

        {/* Notas */}
        <Fld label="Notas operativas del armado (opcional)" hint="Algo a tener en cuenta cuando se cargue al vehículo">
          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            rows={2}
            placeholder="Ej. faltan 5 cojines de los tiffany — usar de la tercera fila."
            className="input resize-none"
          />
        </Fld>

        {/* Personas que reciben en sitio (info de la remisión) */}
        {(remision.personasMontaje || []).filter((p) => p?.nombre).length > 0 && (
          <div className="card p-3 bg-surface-sunken/40 text-[11px]">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1">
              Reciben en sitio
            </div>
            {(remision.personasMontaje || []).filter((p) => p?.nombre).map((p, i) => (
              <div key={i}>· {p.nombre}{p.celular ? ` · ${p.celular}` : ''}</div>
            ))}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleArmar} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageCheck className="w-4 h-4" />}
            {busy ? 'Guardando...' : `Armar carga (${cantidadOk}/${items.length})`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
