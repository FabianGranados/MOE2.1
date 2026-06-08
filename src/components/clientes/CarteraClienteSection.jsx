import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Banknote, Upload, Wallet, XCircle } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { BANCOS, METODOS_PAGO } from '../../constants.js';
import { money, fmtFechaCorta, hoy } from '../../utils/format.js';
import { fetchCarteraDeCliente, fetchAbonosPorCuenta, crearAbono } from '../../data/carteraManual.js';

// Comercial/contabilidad ven las cuentas por cobrar del cliente y suben el
// pago (con soporte). Si lo sube el comercial queda PENDIENTE de validación;
// si lo sube contabilidad/gerencia, se aplica de una.
const ROLES_APLICA_DIRECTO = new Set([
  'gerencia_general', 'coord_admin_control', 'coord_admin_financiero',
  'asistente_contable', 'contador_externo'
]);

export function CarteraClienteSection({ cliente, currentUser }) {
  const [cuentas, setCuentas] = useState([]);
  const [abonosMap, setAbonosMap] = useState({});
  const [cargando, setCargando] = useState(true);
  const [pagarDe, setPagarDe] = useState(null);

  const reload = async () => {
    if (!cliente?.id) { setCargando(false); return; }
    setCargando(true);
    const [cs, ab] = await Promise.all([fetchCarteraDeCliente(cliente.id), fetchAbonosPorCuenta()]);
    setCuentas(cs);
    setAbonosMap(ab);
    setCargando(false);
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [cliente?.id]);

  if (cargando) return null;
  if (cuentas.length === 0) return null; // sin cartera → no mostramos la sección

  const aplicaDirecto = ROLES_APLICA_DIRECTO.has(currentUser?.rol);

  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-3">
        <Banknote className="w-4 h-4 text-brand" />
        <h3 className="text-sm font-bold">Cartera del cliente</h3>
        <span className="text-[11px] text-fg-muted">· {cuentas.length} cuenta(s) por cobrar</span>
      </div>
      <div className="space-y-2">
        {cuentas.map((c) => {
          const lista = abonosMap[c.id] || [];
          const aplicado = lista.filter((a) => a.estado === 'aplicado').reduce((s, a) => s + a.monto, 0);
          const porValidar = lista.filter((a) => a.estado === 'pendiente').length;
          const saldo = Math.max(0, c.monto - aplicado);
          return (
            <div key={c.id} className="flex items-center gap-3 p-2.5 rounded-lg border border-border">
              <div className="flex-1 min-w-0">
                <div className="text-[12px] font-semibold truncate">
                  {c.numeroFactura || c.numeroCotizacion || c.concepto || 'Cuenta'}
                  {c.fechaVencimiento ? ` · vence ${fmtFechaCorta(c.fechaVencimiento)}` : ''}
                </div>
                <div className="text-[11px] text-fg-muted">
                  Saldo <strong className="text-amber-600 dark:text-amber-400">{money(saldo)}</strong> de {money(c.monto)}
                  {porValidar > 0 && <span className="text-sky-600 dark:text-sky-400"> · {porValidar} por validar</span>}
                </div>
              </div>
              <button onClick={() => setPagarDe({ ...c, saldo })} className="btn-primary text-[11px]">
                <Upload className="w-3.5 h-3.5" /> Registrar pago
              </button>
            </div>
          );
        })}
      </div>

      {pagarDe && (
        <ModalRegistrarPago
          cuenta={pagarDe}
          currentUser={currentUser}
          aplicaDirecto={aplicaDirecto}
          onClose={() => setPagarDe(null)}
          onGuardado={() => { setPagarDe(null); reload(); }}
        />
      )}
    </div>
  );
}

function ModalRegistrarPago({ cuenta, currentUser, aplicaDirecto, onClose, onGuardado }) {
  const [monto, setMonto] = useState(cuenta.saldo || 0);
  const [fecha, setFecha] = useState(hoy());
  const [metodo, setMetodo] = useState('Transferencia');
  const [banco, setBanco] = useState('BANCOLOMBIA');
  const [referencia, setReferencia] = useState('');
  const [soporte, setSoporte] = useState('');
  const [notas, setNotas] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef(null);
  const { isOver, dropProps } = useFileDrop((f) => handleFile(f));

  const handleFile = (f) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return setErr('Foto muy grande (máx 2MB)');
    const r = new FileReader();
    r.onload = (e) => { setSoporte(e.target.result); setErr(''); };
    r.readAsDataURL(f);
  };

  const submit = async () => {
    setErr('');
    if (!(Number(monto) > 0)) return setErr('Indica el monto del pago.');
    if (Number(monto) > cuenta.saldo + 0.5) return setErr(`No puede superar el saldo (${money(cuenta.saldo)}).`);
    if (!aplicaDirecto && !soporte) return setErr('Adjunta el soporte del pago.');
    setBusy(true);
    const res = await crearAbono({
      carteraId: cuenta.id, monto, fecha, metodo, banco, referencia, notas, soporte,
      estado: aplicaDirecto ? 'aplicado' : 'pendiente'
    }, currentUser);
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'No se pudo registrar');
    toast.success(aplicaDirecto ? 'Pago aplicado' : 'Pago enviado a validación de contabilidad');
    onGuardado();
  };

  return (
    <Modal open onClose={onClose}
      title={<span className="flex items-center gap-2"><Wallet className="w-5 h-5 text-brand" /> Registrar pago</span>}
      subtitle={`${cuenta.clienteNombre} · saldo ${money(cuenta.saldo)}`}
      footer={
        <>
          <button onClick={onClose} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : aplicaDirecto ? 'Aplicar pago' : 'Enviar a validación'}
          </button>
        </>
      }>
      <div className="p-1 space-y-3">
        {!aplicaDirecto && (
          <div className="bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 rounded-lg p-2.5 text-[11px] text-sky-900 dark:text-sky-300">
            Este pago quedará <strong>pendiente</strong> hasta que contabilidad lo verifique contra el banco.
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Monto" required><InputMoney value={monto} onChange={setMonto} /></Fld>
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
        <Fld label={`Soporte del pago${aplicaDirecto ? '' : ' *'}`}>
          {soporte ? (
            <div className="relative aspect-video rounded-xl overflow-hidden bg-surface-sunken">
              <img src={soporte} alt="" className="w-full h-full object-contain" />
              <button onClick={() => setSoporte('')} className="absolute top-2 right-2 p-1.5 bg-surface rounded-full shadow text-fg-muted"><XCircle className="w-3.5 h-3.5" /></button>
            </div>
          ) : (
            <button {...dropProps} onClick={() => fileRef.current?.click()}
              className={`w-full py-5 border-2 border-dashed rounded-xl text-xs font-medium transition ${isOver ? 'border-brand bg-brand/5 text-brand' : 'border-border text-fg-muted hover:bg-surface-sunken'}`}>
              📷 {isOver ? 'Suelta la imagen' : 'Subir o arrastrar comprobante'}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" onChange={(e) => handleFile(e.target.files?.[0])} className="hidden" />
        </Fld>
        <Fld label="Notas"><input value={notas} onChange={(e) => setNotas(e.target.value)} className="input" placeholder="Opcional" /></Fld>
        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
