import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Camera, CheckCircle2, Loader2, Upload, X } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { InputMoney } from '../shared/InputMoney.jsx';
import { money } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { METODOS_PAGO, BANCOS } from '../../constants.js';
import { registrarPagoComoCliente } from '../../data/clienteAcciones.js';

const TIPOS_PAGO = [
  { value: 'ANTICIPO',     label: 'Anticipo (50% inicial)' },
  { value: 'SALDO',        label: 'Saldo restante' },
  { value: 'TOTAL',        label: 'Pago total' },
  { value: 'OTRO',         label: 'Otro' }
];

const HOY = new Date().toISOString().slice(0, 10);

export function ModalSubirPago({ open, onClose, evento, onPagoRegistrado }) {
  const total = useMemo(() => (evento ? calcTotal(evento) : 0), [evento]);
  const pagadoValidado = useMemo(
    () => (evento?.pagos || [])
      .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'validado')
      .reduce((a, p) => a + (Number(p.monto) || 0), 0),
    [evento]
  );
  const saldo = Math.max(0, total - pagadoValidado);

  const [datos, setDatos] = useState({
    tipoPago: 'ANTICIPO',
    monto: Math.round(total * 0.5),
    fecha: HOY,
    metodo: 'Transferencia',
    banco: '',
    referencia: '',
    notas: ''
  });
  const [archivo, setArchivo] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const set = (patch) => setDatos((p) => ({ ...p, ...patch }));

  const handleArchivo = (file) => {
    if (!file) { setArchivo(null); setPreview(''); return; }
    if (file.size > 10 * 1024 * 1024) {
      setErr('La foto no puede pesar más de 10 MB');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setErr('Sólo se aceptan imágenes');
      return;
    }
    setErr('');
    setArchivo(file);
    const reader = new FileReader();
    reader.onload = (ev) => setPreview(ev.target?.result || '');
    reader.readAsDataURL(file);
  };
  const { isOver, dropProps } = useFileDrop((f) => handleArchivo(f));

  const onTipoChange = (tipo) => {
    let monto = datos.monto;
    if (tipo === 'ANTICIPO') monto = Math.round(total * 0.5);
    else if (tipo === 'SALDO') monto = saldo;
    else if (tipo === 'TOTAL') monto = total;
    set({ tipoPago: tipo, monto });
  };

  const handleSubmit = async () => {
    setErr('');
    if (!archivo) { setErr('Sube la foto del comprobante'); return; }
    if (!Number(datos.monto) || Number(datos.monto) <= 0) { setErr('Indica un monto válido'); return; }
    if (datos.metodo === 'Transferencia' && !datos.banco) {
      setErr('Selecciona el banco al que transferiste'); return;
    }

    setBusy(true);
    const res = await registrarPagoComoCliente(
      { ...datos, cotizacionId: evento.id },
      archivo
    );
    setBusy(false);

    if (!res?.ok) {
      const mensajes = {
        ERROR_SUBIENDO_COMPROBANTE: 'No se pudo subir la foto. Intenta con otra.',
        ERROR_REGISTRANDO_PAGO: 'No se pudo registrar el pago.',
        SUPABASE_NO_ACTIVO: 'Sin conexión, intenta más tarde.'
      };
      setErr(`${mensajes[res?.error] || res?.error || 'Algo salió mal'}${res?.detalle ? ' · ' + res.detalle : ''}`);
      return;
    }

    toast.success('¡Comprobante enviado!', {
      description: 'Contabilidad lo validará pronto y verás el estado actualizado.'
    });
    if (onPagoRegistrado) await onPagoRegistrado();
    handleClose();
  };

  const handleClose = () => {
    setArchivo(null);
    setPreview('');
    setErr('');
    setDatos({
      tipoPago: 'ANTICIPO',
      monto: Math.round(total * 0.5),
      fecha: HOY,
      metodo: 'Transferencia',
      banco: '',
      referencia: '',
      notas: ''
    });
    onClose();
  };

  if (!evento) return null;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <Upload className="w-5 h-5 text-brand" /> Subir comprobante de pago
        </span>
      }
      subtitle={`${evento.numeroEvento}-${evento.version} · ${evento.tipoEvento || ''}`}
    >
      <div className="space-y-3 p-1">
        {/* Resumen del saldo */}
        <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-surface-sunken border border-border">
          <KpiMini label="Total" valor={money(total)} />
          <KpiMini label="Pagado" valor={money(pagadoValidado)} acento="emerald" />
          <KpiMini label="Saldo" valor={money(saldo)} acento={saldo > 0 ? 'amber' : 'emerald'} />
        </div>

        {/* Tipo de pago */}
        <Fld label="Tipo de pago">
          <div className="grid grid-cols-2 gap-2">
            {TIPOS_PAGO.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => onTipoChange(t.value)}
                className={`p-2 rounded-lg border text-[12px] font-medium transition ${
                  datos.tipoPago === t.value
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-border hover:border-border-strong'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </Fld>

        {/* Monto */}
        <Fld label="Monto del pago" hint="En pesos colombianos">
          <InputMoney
            value={datos.monto}
            onChange={(v) => set({ monto: v, tipoPago: 'OTRO' })}
            placeholder="$0"
          />
        </Fld>

        {/* Fecha */}
        <Fld label="Fecha del pago">
          <input
            type="date"
            value={datos.fecha}
            max={HOY}
            onChange={(e) => set({ fecha: e.target.value })}
            className="input"
          />
        </Fld>

        {/* Método */}
        <Fld label="Método de pago">
          <select
            value={datos.metodo}
            onChange={(e) => set({ metodo: e.target.value, banco: '' })}
            className="input"
          >
            {METODOS_PAGO.map((m) => <option key={m} value={m}>{m}</option>)}
            <option value="Nequi">Nequi</option>
            <option value="Daviplata">Daviplata</option>
          </select>
        </Fld>

        {/* Banco / cuenta destino */}
        {(datos.metodo === 'Transferencia' || datos.metodo === 'Nequi' || datos.metodo === 'Daviplata') && (
          <Fld label="Banco / cuenta destino" hint="¿A cuál de las cuentas de Decolounge transferiste?">
            <select
              value={datos.banco}
              onChange={(e) => set({ banco: e.target.value })}
              className="input"
            >
              <option value="">— Selecciona —</option>
              {BANCOS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </Fld>
        )}

        {/* Referencia */}
        <Fld label="Referencia / número de operación" hint="Opcional">
          <input
            type="text"
            value={datos.referencia}
            onChange={(e) => set({ referencia: e.target.value })}
            placeholder="Ej. 1234567890"
            className="input"
          />
        </Fld>

        {/* Foto del comprobante */}
        <Fld label="Foto del comprobante" hint="Pantallazo, foto del recibo, etc. Máx 10 MB.">
          {!archivo ? (
            <label className="block" {...dropProps}>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleArchivo(e.target.files?.[0])}
                className="hidden"
              />
              <div className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                isOver ? 'border-brand bg-brand/5 ring-2 ring-brand/30' : 'border-border hover:border-brand/50'
              }`}>
                <Camera className="w-8 h-8 mx-auto text-fg-subtle mb-2" />
                <div className="text-[12px] font-semibold text-fg">{isOver ? 'Suelta la imagen aquí' : 'Toca, arrastra o toma foto'}</div>
                <div className="text-[10px] text-fg-subtle mt-1">JPG, PNG o WebP</div>
              </div>
            </label>
          ) : (
            <div className="relative">
              {preview && (
                <img
                  src={preview}
                  alt="Comprobante"
                  className="w-full max-h-60 object-contain rounded-xl border border-border bg-surface-sunken"
                />
              )}
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {archivo.name} ({(archivo.size / 1024).toFixed(0)} KB)
                </div>
                <button
                  type="button"
                  onClick={() => { setArchivo(null); setPreview(''); }}
                  className="text-[11px] text-fg-muted hover:text-red-600 flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Cambiar
                </button>
              </div>
            </div>
          )}
        </Fld>

        {/* Notas */}
        <Fld label="Notas (opcional)">
          <textarea
            value={datos.notas}
            onChange={(e) => set({ notas: e.target.value })}
            rows={2}
            placeholder="Ej. pago de mi tía, viene desde Bancolombia..."
            className="input resize-none"
          />
        </Fld>

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-[12px] text-red-800 dark:text-red-300">
            {err}
          </div>
        )}

        <div className="card p-3 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 text-[11px] text-blue-900 dark:text-blue-200">
          <strong>📌 ¿Qué pasa después?</strong>
          <p className="mt-1 text-blue-800/80 dark:text-blue-200/80">
            Tu pago queda en estado <strong>"En revisión"</strong>. Contabilidad verifica el
            ingreso en el extracto bancario y lo marca como Validado, normalmente en
            24-48 horas hábiles.
          </p>
        </div>

        <div className="flex gap-2 pt-2">
          <button onClick={handleClose} className="btn-ghost flex-1" disabled={busy}>
            Cancelar
          </button>
          <button onClick={handleSubmit} className="btn-primary flex-1" disabled={busy || !archivo}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {busy ? 'Enviando...' : 'Enviar comprobante'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function KpiMini({ label, valor, acento }) {
  const color =
    acento === 'emerald' ? 'text-emerald-600 dark:text-emerald-400'
    : acento === 'amber' ? 'text-amber-600 dark:text-amber-400'
    : '';
  return (
    <div className="text-center">
      <div className="text-[9px] uppercase tracking-wider text-fg-subtle">{label}</div>
      <div className={`text-[12px] font-bold tabular-nums ${color}`}>{valor}</div>
    </div>
  );
}
