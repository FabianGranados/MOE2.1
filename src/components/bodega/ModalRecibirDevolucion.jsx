import { useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Camera, CheckCircle2, Loader2, Plus, ShieldAlert, Trash2, Truck, X } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { InputMoney } from '../shared/InputMoney.jsx';
import { money } from '../../utils/format.js';
import {
  marcarEnUso, marcarPorRevisar, marcarFinalizada, reportarDano
} from '../../data/bodega.js';

/**
 * Modal multi-uso para los pasos post-armado:
 *   · "armada"     → marcar salida al evento (en_uso)
 *   · "en_uso"     → recibir devolución (por_revisar)
 *   · "por_revisar"→ revisar y registrar daños, luego finalizar
 */
export function ModalRecibirDevolucion({ open, onClose, remision, evento, currentUser, onRecibida }) {
  const [notas, setNotas] = useState('');
  const [danos, setDanos] = useState([]);  // [{ productoNombre, cantidad, descripcion, montoReposicion, archivo, previewUrl }]
  const [busy, setBusy] = useState(false);

  if (!remision || !evento) return null;

  const estado = remision.estadoBodega || 'pendiente_armado';
  const items = evento.items || [];

  const titulo = {
    armada:      'Marcar salida al evento',
    en_uso:      'Recibir devolución',
    por_revisar: 'Cerrar revisión'
  }[estado] || 'Operación';

  const addDano = () => {
    setDanos((p) => [...p, {
      productoNombre: '',
      cantidad: 1,
      descripcion: '',
      montoReposicion: 0,
      archivo: null,
      previewUrl: ''
    }]);
  };

  const updateDano = (idx, patch) => {
    setDanos((p) => p.map((d, i) => i === idx ? { ...d, ...patch } : d));
  };

  const removeDano = (idx) => {
    setDanos((p) => p.filter((_, i) => i !== idx));
  };

  const handleFoto = (idx, file) => {
    if (!file) return updateDano(idx, { archivo: null, previewUrl: '' });
    const reader = new FileReader();
    reader.onload = (e) => updateDano(idx, { archivo: file, previewUrl: e.target?.result || '' });
    reader.readAsDataURL(file);
  };

  const handleAccion = async () => {
    setBusy(true);

    if (estado === 'armada') {
      const res = await marcarEnUso(remision.id);
      setBusy(false);
      if (!res?.ok) { toast.error('No se pudo marcar salida', { description: res?.error }); return; }
      toast.success('Carga marcada como "en evento"');
      if (onRecibida) await onRecibida();
      return;
    }

    if (estado === 'en_uso') {
      const res = await marcarPorRevisar(remision.id, notas, currentUser);
      setBusy(false);
      if (!res?.ok) { toast.error('No se pudo recibir devolución', { description: res?.error }); return; }
      toast.success('Recibida. Ahora regístrale los daños si los hay y finaliza.');
      if (onRecibida) await onRecibida();
      return;
    }

    if (estado === 'por_revisar') {
      // Registrar daños primero
      const danosValidos = danos.filter((d) => d.productoNombre.trim() && Number(d.cantidad) > 0);
      let errores = 0;
      for (const d of danosValidos) {
        const res = await reportarDano({
          remisionId: remision.id,
          productoNombre: d.productoNombre,
          cantidad: d.cantidad,
          descripcion: d.descripcion,
          montoReposicion: d.montoReposicion
        }, d.archivo, currentUser);
        if (!res?.ok) errores++;
      }

      // Marcar como finalizada
      const finRes = await marcarFinalizada(remision.id);
      setBusy(false);
      if (!finRes?.ok) {
        toast.error('No se pudo finalizar', { description: finRes?.error });
        return;
      }
      const msg = danosValidos.length === 0
        ? 'Devolución cerrada sin daños 🎉'
        : `Devolución cerrada · ${danosValidos.length - errores} de ${danosValidos.length} daños registrados`;
      toast.success(msg);
      if (onRecibida) await onRecibida();
      return;
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          {estado === 'armada' && <Truck className="w-5 h-5 text-brand" />}
          {estado === 'en_uso' && <CheckCircle2 className="w-5 h-5 text-brand" />}
          {estado === 'por_revisar' && <ShieldAlert className="w-5 h-5 text-brand" />}
          {titulo}
        </span>
      }
      subtitle={`${remision.numero || ''} · ${evento.razonSocial || ''}`}
    >
      <div className="space-y-3 p-1">
        {/* Datos resumen */}
        <div className="card p-3 bg-surface-sunken/40 text-[12px] space-y-1">
          <div className="font-semibold">{evento.tipoEvento}</div>
          {evento.direccion && (
            <div className="text-fg-muted text-[11px]">📍 {evento.direccion}</div>
          )}
          {items.length > 0 && (
            <div className="text-fg-muted text-[11px]">
              {items.length} productos: {items.slice(0, 3).map((it) => `${it.cantidad}× ${it.nombre}`).join(', ')}
              {items.length > 3 && ` y ${items.length - 3} más...`}
            </div>
          )}
        </div>

        {/* Texto contextual según estado */}
        {estado === 'armada' && (
          <div className="card p-3 text-[12px] text-fg-muted">
            Marca esta carga como "En evento" cuando salga del galpón al sitio del cliente.
            Volverá a tu bandeja cuando regrese para revisión.
          </div>
        )}

        {estado === 'en_uso' && (
          <>
            <div className="card p-3 text-[12px] text-fg-muted">
              Confirma la recepción del material. Después puedes registrar los daños tranquilo.
            </div>
            <Fld label="Notas iniciales de la devolución (opcional)">
              <textarea
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                rows={2}
                placeholder="Ej. llegó con 30 min de retraso, todo aparentemente OK."
                className="input resize-none"
              />
            </Fld>
          </>
        )}

        {estado === 'por_revisar' && (
          <>
            {/* Daños */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Daños detectados ({danos.length})
                </div>
                <button onClick={addDano} className="text-[11px] text-brand hover:underline flex items-center gap-1">
                  <Plus className="w-3 h-3" /> Agregar daño
                </button>
              </div>

              {danos.length === 0 ? (
                <div className="card p-4 text-center text-[11px] text-fg-muted">
                  Sin daños. Si todo está OK, dale "Finalizar revisión" abajo y queda cerrado.
                </div>
              ) : (
                <div className="space-y-3">
                  {danos.map((d, idx) => (
                    <DanoForm
                      key={idx}
                      dano={d}
                      productosSugeridos={items.map((it) => it.nombre)}
                      onUpdate={(patch) => updateDano(idx, patch)}
                      onRemove={() => removeDano(idx)}
                      onFoto={(f) => handleFoto(idx, f)}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleAccion} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            {busy ? 'Guardando...' :
              estado === 'armada' ? 'Marcar salida' :
              estado === 'en_uso' ? 'Recibir devolución' :
              'Finalizar revisión'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function DanoForm({ dano, productosSugeridos, onUpdate, onRemove, onFoto }) {
  const { isOver, dropProps } = useFileDrop((f) => onFoto(f));
  return (
    <div className="card p-3 border-amber-200 dark:border-amber-500/30 bg-amber-50/30 dark:bg-amber-500/5 relative">
      <button
        onClick={onRemove}
        className="absolute top-2 right-2 text-fg-muted hover:text-red-600"
        title="Quitar daño"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
      <div className="space-y-2 text-[12px]">
        <Fld label="Producto dañado">
          <input
            type="text"
            value={dano.productoNombre}
            onChange={(e) => onUpdate({ productoNombre: e.target.value })}
            placeholder="Ej. Silla Tiffany cristal"
            className="input"
            list={`prod-sugeridos-${Math.random()}`}
          />
          <datalist id={`prod-sugeridos-${Math.random()}`}>
            {productosSugeridos.map((p) => <option key={p} value={p} />)}
          </datalist>
        </Fld>
        <div className="grid grid-cols-2 gap-2">
          <Fld label="Cantidad">
            <input
              type="number"
              min={1}
              value={dano.cantidad}
              onChange={(e) => onUpdate({ cantidad: Number(e.target.value) })}
              className="input"
            />
          </Fld>
          <Fld label="Reposición ($)" hint="A cobrar al cliente">
            <InputMoney
              value={dano.montoReposicion}
              onChange={(v) => onUpdate({ montoReposicion: v })}
            />
          </Fld>
        </div>
        <Fld label="Qué pasó">
          <textarea
            value={dano.descripcion}
            onChange={(e) => onUpdate({ descripcion: e.target.value })}
            rows={2}
            placeholder="Ej. tapizado quemado por colilla de cigarro"
            className="input resize-none"
          />
        </Fld>
        <Fld label="Foto del daño (recomendado)">
          {!dano.archivo ? (
            <label className="block" {...dropProps}>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => onFoto(e.target.files?.[0] || null)}
                className="hidden"
              />
              <div className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition ${
                isOver ? 'border-brand bg-brand/5 ring-2 ring-brand/30' : 'border-border hover:border-brand/50'
              }`}>
                <Camera className="w-5 h-5 mx-auto text-fg-subtle mb-1" />
                <div className="text-[11px] font-semibold">{isOver ? 'Suelta la imagen' : 'Tomar o arrastrar foto'}</div>
              </div>
            </label>
          ) : (
            <div className="relative">
              {dano.previewUrl && (
                <img src={dano.previewUrl} alt="Daño" className="w-full max-h-40 object-contain rounded-xl border border-border bg-surface" />
              )}
              <button
                onClick={() => onFoto(null)}
                className="absolute top-1 right-1 bg-stone-900/80 text-white p-1 rounded-full"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </Fld>
      </div>
    </div>
  );
}
