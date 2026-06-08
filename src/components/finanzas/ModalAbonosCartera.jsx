import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Plus, Trash2, Wallet } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { BANCOS, METODOS_PAGO } from '../../constants.js';
import { money, fmtFechaCorta, hoy } from '../../utils/format.js';
import { crearAbono, eliminarAbono } from '../../data/carteraManual.js';

/**
 * Abonos (pagos parciales) de una cuenta por cobrar. Muestra el saldo en vivo
 * (monto − abonos) y permite registrar/borrar abonos. Al saldar, la cuenta se
 * marca pagada automáticamente (lo resuelve la capa de datos).
 */
export function ModalAbonosCartera({ open, cuenta, abonos = [], currentUser, onClose, onCambio }) {
  const [monto, setMonto] = useState(0);
  const [fecha, setFecha] = useState(hoy());
  const [metodo, setMetodo] = useState('Transferencia');
  const [banco, setBanco] = useState('BANCOLOMBIA');
  const [referencia, setReferencia] = useState('');
  const [notas, setNotas] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // Solo los abonos APLICADOS bajan el saldo; los pendientes esperan validación.
  const abonado = useMemo(() => abonos.filter((x) => x.estado === 'aplicado').reduce((a, x) => a + x.monto, 0), [abonos]);
  const saldo = Math.max(0, (cuenta?.monto || 0) - abonado);

  useEffect(() => {
    if (!open) return;
    setErr(''); setBusy(false);
    setMonto(saldo);             // sugerimos saldar el total
    setFecha(hoy());
    setMetodo('Transferencia');
    setBanco('BANCOLOMBIA');
    setReferencia(''); setNotas('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cuenta?.id]);

  if (!cuenta) return null;

  const registrar = async () => {
    setErr('');
    if (!(Number(monto) > 0)) return setErr('Indica el monto del abono.');
    if (Number(monto) > saldo + 0.5) return setErr(`El abono no puede superar el saldo (${money(saldo)}).`);
    setBusy(true);
    const res = await crearAbono({ carteraId: cuenta.id, monto, fecha, metodo, banco, referencia, notas }, currentUser);
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'No se pudo registrar el abono');
    toast.success('Abono registrado');
    setReferencia(''); setNotas('');
    onCambio?.();
  };

  const borrar = async (abonoId) => {
    const res = await eliminarAbono(abonoId, cuenta.id);
    if (!res.ok) return toast.error('No se pudo borrar el abono', { description: res.error });
    toast.success('Abono eliminado');
    onCambio?.();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-brand" /> Abonos · {cuenta.clienteNombre}
        </span>
      }
      subtitle={cuenta.numeroFactura || cuenta.numeroCotizacion || cuenta.concepto || 'Cuenta por cobrar'}
      footer={<button onClick={onClose} className="btn-ghost">Cerrar</button>}
    >
      <div className="p-1 space-y-4">
        {/* Resumen de saldo */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="card p-3">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">Deuda</div>
            <div className="text-lg font-bold tabular-nums">{money(cuenta.monto)}</div>
          </div>
          <div className="card p-3">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">Abonado</div>
            <div className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{money(abonado)}</div>
          </div>
          <div className={`card p-3 ${saldo === 0 ? 'border-emerald-300 dark:border-emerald-500/40' : ''}`}>
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">Saldo</div>
            <div className={`text-lg font-bold tabular-nums ${saldo === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>{money(saldo)}</div>
          </div>
        </div>

        {/* Historial de abonos */}
        {abonos.length > 0 && (
          <div className="card divide-y divide-border overflow-hidden">
            {abonos.map((a) => (
              <div key={a.id} className="px-3 py-2 flex items-center gap-2 text-[12px]">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">{money(a.monto)}</span>
                    {a.estado === 'pendiente' && <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">Por validar</span>}
                    {a.estado === 'rechazado' && <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border border-red-200 dark:border-red-500/30">Rechazado</span>}
                  </div>
                  <div className="text-[10px] text-fg-muted truncate">
                    {fmtFechaCorta(a.fecha)}{a.metodo ? ` · ${a.metodo}` : ''}{a.banco ? ` · ${a.banco}` : ''}{a.referencia ? ` · ${a.referencia}` : ''}
                  </div>
                </div>
                <button onClick={() => borrar(a.id)} className="btn-icon hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400" title="Borrar abono">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Registrar nuevo abono */}
        {saldo > 0 ? (
          <div className="card p-3 space-y-3 border-brand/30">
            <div className="text-[11px] font-bold uppercase tracking-wider text-fg-muted">Registrar abono</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Fld label="Monto" required>
                <InputMoney value={monto} onChange={setMonto} />
              </Fld>
              <Fld label="Fecha" required>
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
            <Fld label="Notas">
              <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional" className="input" />
            </Fld>
            {err && (
              <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><span>{err}</span>
              </div>
            )}
            <button onClick={registrar} disabled={busy} className="btn-primary w-full justify-center">
              <Plus className="w-4 h-4" /> {busy ? 'Registrando…' : 'Registrar abono'}
            </button>
          </div>
        ) : (
          <div className="card p-3 text-center text-[12px] text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40">
            ✓ Cuenta saldada. Si necesitas reabrirla, borra un abono.
          </div>
        )}
      </div>
    </Modal>
  );
}
