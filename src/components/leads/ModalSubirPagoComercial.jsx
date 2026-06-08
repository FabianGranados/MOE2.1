import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, DollarSign, Upload, XCircle } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { BANCOS, METODOS_PAGO } from '../../constants.js';
import { money, hoy } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { registrarPago } from '../../data/pagos.js';

const TIPOS = [
  { key: 'ABONO',  label: 'Abono' },
  { key: 'SALDO',  label: 'Saldo' },
  { key: 'TOTAL',  label: 'Pago total' },
  { key: 'OTRO',   label: 'Otro' }
];

function pagadoValidado(ev) {
  return (ev?.pagos || [])
    .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

/**
 * El comercial sube un pago sobre la cotización (abono/saldo/total). Queda
 * PENDIENTE → contabilidad lo valida en "Validación de pagos" y baja el saldo.
 * Todo trazado al número de cotización.
 */
export function ModalSubirPagoComercial({ open, evento, currentUser, onClose, onSubido }) {
  const total = useMemo(() => (evento ? calcTotal(evento) : 0), [evento]);
  const pagado = useMemo(() => pagadoValidado(evento), [evento]);
  const saldo = Math.max(0, total - pagado);

  const [tipo, setTipo] = useState('ABONO');
  const [monto, setMonto] = useState(0);
  const [fecha, setFecha] = useState(hoy());
  const [metodo, setMetodo] = useState('Transferencia');
  const [banco, setBanco] = useState('BANCOLOMBIA');
  const [referencia, setReferencia] = useState('');
  const [notas, setNotas] = useState('');
  const [archivo, setArchivo] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef(null);
  const { isOver, dropProps } = useFileDrop((f) => handleFile(f));

  useEffect(() => {
    if (!open) return;
    setTipo('ABONO'); setMonto(saldo); setFecha(hoy());
    setMetodo('Transferencia'); setBanco('BANCOLOMBIA');
    setReferencia(''); setNotas(''); setArchivo(null); setPreview(''); setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, evento?.id]);

  if (!evento) return null;

  const handleFile = (f) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return setErr('El archivo es muy grande (máx 5MB).');
    setArchivo(f); setErr('');
    if (f.type?.startsWith('image/')) {
      const r = new FileReader();
      r.onload = (e) => setPreview(e.target.result);
      r.readAsDataURL(f);
    } else setPreview('');
  };

  const submit = async () => {
    setErr('');
    if (!(Number(monto) > 0)) return setErr('Indica el monto del pago.');
    if (!archivo) return setErr('Adjunta el soporte del pago.');
    setBusy(true);
    const res = await registrarPago(
      { cotizacionId: evento.id, tipoPago: tipo, monto, fecha, metodo, banco, referencia, notas },
      archivo, currentUser
    );
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'No se pudo registrar el pago');
    toast.success('Pago enviado a validación de contabilidad', {
      description: `${evento.numeroEvento}-${evento.version} · ${money(Number(monto))}`
    });
    onSubido?.();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <DollarSign className="w-5 h-5 text-brand" /> Subir pago · {evento.numeroEvento}-{evento.version}
        </span>
      }
      subtitle={`${evento.razonSocial || 'Cliente'} · saldo ${money(saldo)} de ${money(total)}`}
      footer={
        <>
          <button onClick={onClose} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={busy}>
            {busy ? 'Enviando…' : 'Enviar a validación'}
          </button>
        </>
      }
    >
      <div className="p-1 space-y-3">
        <div className="bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 rounded-lg p-2.5 text-[11px] text-sky-900 dark:text-sky-300">
          El pago queda <strong>pendiente</strong> hasta que contabilidad lo verifique contra el banco. Ahí baja el saldo de la cotización.
        </div>

        <Fld label="Tipo de pago">
          <div className="grid grid-cols-4 gap-2">
            {TIPOS.map((t) => (
              <button key={t.key} type="button" onClick={() => setTipo(t.key)}
                className={`py-2 rounded-lg text-[11px] font-semibold border-2 transition ${
                  tipo === t.key ? 'bg-brand text-white border-brand' : 'bg-surface text-fg-muted border-border hover:border-border-strong'}`}>
                {t.label}
              </button>
            ))}
          </div>
        </Fld>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Monto" required hint={total > 0 ? `${Math.round((monto / total) * 100)}% del total` : undefined}>
            <InputMoney value={monto} onChange={setMonto} />
          </Fld>
          <Fld label="Fecha del pago" required>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="input" />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Método">
            <select value={metodo} onChange={(e) => setMetodo(e.target.value)} className="input">
              {METODOS_PAGO.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Fld>
          <Fld label="Banco">
            <select value={banco} onChange={(e) => setBanco(e.target.value)} className="input">
              {BANCOS.map((b) => <option key={b}>{b}</option>)}
            </select>
          </Fld>
        </div>

        <Fld label="Referencia">
          <input value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="N° de transferencia / recibo" className="input font-mono" />
        </Fld>

        <Fld label="Soporte del pago" required>
          {archivo ? (
            <div className="relative rounded-xl overflow-hidden bg-surface-sunken border border-border p-2 flex items-center gap-2">
              {preview ? <img src={preview} alt="" className="w-16 h-16 object-cover rounded" /> : <Upload className="w-6 h-6 text-fg-muted" />}
              <span className="text-[12px] flex-1 truncate">{archivo.name}</span>
              <button onClick={() => { setArchivo(null); setPreview(''); }} className="p-1.5 text-fg-muted hover:text-red-600"><XCircle className="w-4 h-4" /></button>
            </div>
          ) : (
            <button {...dropProps} onClick={() => fileRef.current?.click()}
              className={`w-full py-5 border-2 border-dashed rounded-xl text-xs font-medium transition ${isOver ? 'border-brand bg-brand/5 text-brand' : 'border-border text-fg-muted hover:bg-surface-sunken'}`}>
              📷 {isOver ? 'Suelta el comprobante' : 'Subir o arrastrar comprobante (foto o PDF)'}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*,application/pdf" onChange={(e) => handleFile(e.target.files?.[0])} className="hidden" />
        </Fld>

        <Fld label="Notas">
          <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Algo que contabilidad deba saber…" className="input" />
        </Fld>

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
