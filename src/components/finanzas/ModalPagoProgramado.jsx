import { useState } from 'react';
import { toast } from 'sonner';
import { CalendarClock, Loader2, Repeat } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { crearPagoProgramado } from '../../data/pagosProgramados.js';

const CATEGORIAS = ['Arriendo', 'Servicios públicos', 'Nómina', 'Impuestos / DIAN', 'Seguridad social', 'Créditos / leasing', 'Software / suscripciones', 'Otros'];

// Financiero programa un pago propio (no pasa por el CAC). Recurrente (se crea
// para los próximos 12 meses el mismo día) o esporádico.
export function ModalPagoProgramado({ open, fechaInicial, currentUser, onClose, onCreado }) {
  const [datos, setDatos] = useState({
    concepto: '', monto: 0, categoria: '', banco: '', cuenta: '',
    fecha: fechaInicial || '', recurrente: false, descripcion: ''
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (patch) => setDatos((p) => ({ ...p, ...patch }));

  const submit = async () => {
    setErr('');
    if (!datos.concepto.trim()) { setErr('Escribe el concepto (ej. Arriendo bodega)'); return; }
    if (!(Number(datos.monto) > 0)) { setErr('El monto debe ser mayor a 0'); return; }
    if (!datos.fecha) { setErr('Indica la fecha del pago'); return; }
    setBusy(true);
    const res = await crearPagoProgramado(datos, currentUser);
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    toast.success(datos.recurrente ? `Pago recurrente creado (${res.cantidad} meses)` : 'Pago programado', {
      description: 'Aparece en tu calendario para pagarlo cuando corresponda.'
    });
    onCreado?.();
  };

  const diaMes = datos.fecha ? Number(datos.fecha.split('-')[2]) : null;

  return (
    <Modal open={open} onClose={onClose} size="md"
      title={<span className="flex items-center gap-2"><CalendarClock className="w-5 h-5 text-brand" /> Programar pago</span>}
      subtitle="Pagos que gestionas tú (arriendo, servicios, nómina…) — no pasan por aprobación">
      <div className="space-y-3 p-1">
        <Fld label="Concepto">
          <input className="input" value={datos.concepto} onChange={(e) => set({ concepto: e.target.value })} placeholder="Ej. Arriendo bodega" autoFocus />
        </Fld>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Monto">
            <InputMoney value={datos.monto} onChange={(v) => set({ monto: v })} placeholder="$0" />
          </Fld>
          <Fld label="Categoría">
            <select className="input" value={datos.categoria} onChange={(e) => set({ categoria: e.target.value })}>
              <option value="">— Selecciona —</option>
              {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Fld>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Banco / cuenta a pagar">
            <input className="input" value={datos.cuenta} onChange={(e) => set({ cuenta: e.target.value })} placeholder="Cuenta destino" />
          </Fld>
          <Fld label="Banco (origen)">
            <input className="input" value={datos.banco} onChange={(e) => set({ banco: e.target.value })} placeholder="De dónde sale" />
          </Fld>
        </div>

        <Fld label="Fecha del pago">
          <input type="date" className="input" value={datos.fecha} onChange={(e) => set({ fecha: e.target.value })} />
        </Fld>

        <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${datos.recurrente ? 'border-brand bg-brand/5' : 'border-border'}`}>
          <input type="checkbox" className="mt-0.5" checked={datos.recurrente} onChange={(e) => set({ recurrente: e.target.checked })} />
          <div>
            <div className="text-[12px] font-semibold flex items-center gap-1.5"><Repeat className="w-3.5 h-3.5 text-brand" /> Se repite cada mes</div>
            <div className="text-[11px] text-fg-muted">
              {datos.recurrente && diaMes
                ? `Se crearán las próximas 12 cuotas, el día ${diaMes} de cada mes.`
                : 'Para arriendo, nómina, servicios… Lo defines una vez y aparece cada mes.'}
            </div>
          </div>
        </label>

        <Fld label="Observación (opcional)">
          <textarea className="input resize-none" rows={2} value={datos.descripcion} onChange={(e) => set({ descripcion: e.target.value })} placeholder="Notas internas" />
        </Fld>

        {err && <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">{err}</div>}

        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarClock className="w-4 h-4" />} Programar
          </button>
        </div>
      </div>
    </Modal>
  );
}
