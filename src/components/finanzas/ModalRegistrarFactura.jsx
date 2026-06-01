import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, FileText, Loader2, Receipt, XCircle } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { money, fmtFechaLarga } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { registrarFactura, anularFactura } from '../../data/facturas.js';

const HOY = new Date().toISOString().slice(0, 10);

export function ModalRegistrarFactura({ open, onClose, evento, currentUser, onRegistrada }) {
  const total = evento ? calcTotal(evento) : 0;
  const yaFacturada = evento?.numeroFactura && !evento?.facturaAnulada;
  const fueAnulada = evento?.facturaAnulada;

  const [numero, setNumero] = useState('');
  const [fecha, setFecha] = useState(HOY);
  const [monto, setMonto] = useState(total);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirmAnular, setConfirmAnular] = useState(false);
  const [motivoAnular, setMotivoAnular] = useState('');

  if (!evento) return null;

  const handleRegistrar = async () => {
    setErr('');
    if (!numero.trim()) { setErr('Indica el número de factura Sigo'); return; }
    if (!fecha) { setErr('Indica la fecha de emisión'); return; }
    if (!Number(monto) || Number(monto) <= 0) { setErr('El monto debe ser mayor a cero'); return; }
    setBusy(true);
    const res = await registrarFactura({
      cotizacionId: evento.id,
      numeroFactura: numero.trim(),
      fechaFactura: fecha,
      montoFacturado: Number(monto)
    }, currentUser);
    setBusy(false);
    if (!res?.ok) {
      const mensajes = {
        NUMERO_FACTURA_DUPLICADO: 'Ya existe otra cotización con ese número de factura.',
        COTIZACION_YA_FACTURADA: res?.detalle || 'Esta cotización ya está facturada.',
        COTIZACION_NO_ENCONTRADA: 'No se encontró la cotización.'
      };
      setErr(mensajes[res?.error] || res?.error || 'No se pudo registrar la factura');
      return;
    }
    toast.success(`Factura ${numero} registrada`, {
      description: `${evento.razonSocial} · ${money(Number(monto))}`
    });
    if (onRegistrada) await onRegistrada();
  };

  const handleAnular = async () => {
    if (!motivoAnular.trim()) { setErr('Indica el motivo de la anulación'); return; }
    setBusy(true);
    const res = await anularFactura({
      cotizacionId: evento.id,
      motivo: motivoAnular.trim()
    }, currentUser);
    setBusy(false);
    if (!res?.ok) {
      setErr(res?.error || 'No se pudo anular');
      return;
    }
    toast.success('Factura anulada');
    if (onRegistrada) await onRegistrada();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <Receipt className="w-5 h-5 text-brand" />
          {yaFacturada ? 'Detalle de factura' : 'Registrar factura Sigo'}
        </span>
      }
      subtitle={`${evento.numeroEvento}-${evento.version} · ${evento.razonSocial}`}
    >
      <div className="space-y-3 p-1">
        {/* Resumen del evento */}
        <div className="card p-3 bg-surface-sunken/40">
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">
            Resumen
          </div>
          <div className="space-y-1 text-[12px]">
            <Linea label="Cliente" valor={evento.razonSocial} />
            <Linea label={evento.tipoDocId || 'NIT'} valor={evento.numeroDocId || '—'} />
            <Linea label="Tipo evento" valor={evento.tipoEvento || '—'} />
            <Linea label="Fecha evento" valor={evento.fechaEvento ? fmtFechaLarga(evento.fechaEvento) : '—'} />
            <Linea label="Total cotizado" valor={money(total)} bold />
          </div>
        </div>

        {/* Estado actual de factura */}
        {yaFacturada && (
          <div className="card p-3 border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 mb-1">
              <CheckCircle2 className="w-4 h-4" />
              <strong className="text-[13px]">Factura registrada</strong>
            </div>
            <div className="text-[12px] space-y-0.5">
              <div><strong className="font-mono">FAC {evento.numeroFactura}</strong></div>
              <div className="text-fg-muted">Emitida {fmtFechaLarga(evento.fechaFactura)}</div>
              <div className="text-fg-muted">Monto: <strong>{money(Number(evento.montoFacturado) || total)}</strong></div>
            </div>
          </div>
        )}

        {fueAnulada && (
          <div className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-300 mb-1">
              <XCircle className="w-4 h-4" />
              <strong className="text-[13px]">Factura anulada</strong>
            </div>
            <div className="text-[12px] text-fg-muted">
              FAC {evento.numeroFactura} anulada el{' '}
              {evento.facturaAnuladaEn ? new Date(evento.facturaAnuladaEn).toLocaleDateString('es-CO') : '—'}
            </div>
            {evento.facturaAnuladaMotivo && (
              <div className="text-[11px] mt-1">Motivo: {evento.facturaAnuladaMotivo}</div>
            )}
            <p className="text-[11px] text-fg-muted mt-2">
              Puedes registrar una nueva factura abajo (Sigo debió haber emitido otra).
            </p>
          </div>
        )}

        {/* Form: sólo se muestra si NO está facturada (o lo está pero anulada) */}
        {(!yaFacturada || fueAnulada) && !confirmAnular && (
          <>
            <Fld
              label="Número de factura Sigo"
              hint="Tal como aparece en Sigo (ej. FAC-2026-0123)"
            >
              <input
                type="text"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                placeholder="Ej. A-1234 o FAC-2026-0123"
                className="input font-mono"
                autoFocus
              />
            </Fld>

            <div className="grid sm:grid-cols-2 gap-3">
              <Fld label="Fecha de emisión">
                <input
                  type="date"
                  value={fecha}
                  max={HOY}
                  onChange={(e) => setFecha(e.target.value)}
                  className="input"
                />
              </Fld>
              <Fld label="Monto facturado" hint="Lo que dice Sigo (puede diferir del total)">
                <InputMoney
                  value={monto}
                  onChange={(v) => setMonto(v)}
                  placeholder="$0"
                />
              </Fld>
            </div>

            {err && (
              <div className="text-[12px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">
                {err}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>
                Cancelar
              </button>
              <button onClick={handleRegistrar} className="btn-primary flex-1 justify-center" disabled={busy}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
                {busy ? 'Registrando...' : 'Registrar factura'}
              </button>
            </div>
          </>
        )}

        {/* Sección de anulación si ya está facturada y vigente */}
        {yaFacturada && !confirmAnular && (
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="btn-ghost flex-1">Cerrar</button>
            <button
              onClick={() => setConfirmAnular(true)}
              className="btn-ghost text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10"
            >
              <XCircle className="w-3.5 h-3.5" />
              Anular factura
            </button>
          </div>
        )}

        {confirmAnular && (
          <div className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5">
            <strong className="text-[12px] text-red-700 dark:text-red-300">
              Anular factura {evento.numeroFactura}
            </strong>
            <p className="text-[11px] text-fg-muted mt-1 mb-2">
              Sólo marca como anulada en MOE. Asegúrate de que Sigo también la anuló.
            </p>
            <Fld label="Motivo de la anulación">
              <textarea
                value={motivoAnular}
                onChange={(e) => setMotivoAnular(e.target.value)}
                rows={2}
                placeholder="Ej. Datos del cliente equivocados, se vuelve a emitir."
                className="input resize-none"
              />
            </Fld>
            {err && (
              <div className="text-[12px] text-red-600 dark:text-red-400 mt-1">{err}</div>
            )}
            <div className="flex gap-2 mt-2">
              <button onClick={() => { setConfirmAnular(false); setErr(''); }} className="btn-ghost flex-1" disabled={busy}>
                Cancelar
              </button>
              <button onClick={handleAnular} className="btn-primary flex-1 justify-center bg-red-600 hover:bg-red-700" disabled={busy}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                Confirmar anulación
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Linea({ label, valor, bold }) {
  return (
    <div className="grid grid-cols-2 gap-2 py-0.5">
      <div className="text-fg-muted">{label}</div>
      <div className={`${bold ? 'font-bold' : ''}`}>{valor || '—'}</div>
    </div>
  );
}
