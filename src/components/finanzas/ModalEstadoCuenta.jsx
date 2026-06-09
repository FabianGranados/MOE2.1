import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Download, FileText, Loader2, MessageCircle } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { money, fmtFechaCorta } from '../../utils/format.js';
import { fetchEstadoCuenta } from '../../data/carteraManual.js';
import { generarEstadoCuentaPDF } from './pdfEstadoCuenta.js';

/**
 * Estado de cuenta del cliente: sus cuentas con deuda, abonos y saldo, más
 * totales. Se arma a partir de una cuenta (para identificar al cliente).
 */
export function ModalEstadoCuenta({ open, cuenta, onClose }) {
  const [data, setData] = useState({ cuentas: [], totales: { deuda: 0, abonado: 0, saldo: 0 } });
  const [cargando, setCargando] = useState(true);

  const cliente = {
    nombre: cuenta?.clienteNombre || 'Cliente',
    numeroDoc: cuenta?.numeroDoc || '',
    contacto: cuenta?.contactoNombre || '',
    telefono: cuenta?.telefono || '',
    email: cuenta?.email || ''
  };

  useEffect(() => {
    if (!open || !cuenta) return;
    setCargando(true);
    fetchEstadoCuenta({
      clienteId: cuenta.clienteId || null,
      numeroDoc: cuenta.numeroDoc || null,
      clienteNombre: cuenta.clienteNombre || null
    }).then((d) => { setData(d); setCargando(false); });
  }, [open, cuenta]);

  const descargarPDF = () => generarEstadoCuentaPDF(cliente, data);

  const enviarWhatsApp = () => {
    const tel = (cuenta?.telefono || '').replace(/\D/g, '');
    if (!tel) return toast.error('El cliente no tiene teléfono registrado');
    const lineas = [
      `Hola ${cliente.contacto || cliente.nombre}, te compartimos tu estado de cuenta con Decolounge:`,
      '',
      ...data.cuentas.filter((c) => c.saldo > 0).map((c) =>
        `• ${c.numeroFactura || c.numeroCotizacion || 'Cuenta'} — saldo ${money(c.saldo)}${c.fechaVencimiento ? ` (vence ${fmtFechaCorta(c.fechaVencimiento)})` : ''}`
      ),
      '',
      `*Saldo total pendiente: ${money(data.totales.saldo)}*`
    ];
    window.open(`https://wa.me/57${tel}?text=${encodeURIComponent(lineas.join('\n'))}`, '_blank');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={<span className="flex items-center gap-2"><FileText className="w-5 h-5 text-brand" /> Estado de cuenta</span>}
      subtitle={`${cliente.nombre}${cliente.numeroDoc ? ` · ${cliente.numeroDoc}` : ''}`}
      footer={
        <>
          <button onClick={onClose} className="btn-ghost">Cerrar</button>
          {cuenta?.telefono && (
            <button onClick={enviarWhatsApp} className="btn-ghost text-emerald-600 dark:text-emerald-400">
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </button>
          )}
          <button onClick={descargarPDF} className="btn-primary" disabled={cargando || data.cuentas.length === 0}>
            <Download className="w-4 h-4" /> Descargar PDF
          </button>
        </>
      }
    >
      <div className="p-1 space-y-4">
        {/* Totales */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="card p-3">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">Deuda</div>
            <div className="text-lg font-bold tabular-nums">{money(data.totales.deuda)}</div>
          </div>
          <div className="card p-3">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">Abonado</div>
            <div className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{money(data.totales.abonado)}</div>
          </div>
          <div className="card p-3 border-brand/30">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">Saldo</div>
            <div className="text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">{money(data.totales.saldo)}</div>
          </div>
        </div>

        {cargando ? (
          <div className="text-center py-8 text-[12px] text-fg-muted flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
          </div>
        ) : data.cuentas.length === 0 ? (
          <div className="text-center py-8 text-[12px] text-fg-muted">Este cliente no tiene cuentas en cartera.</div>
        ) : (
          <div className="card overflow-hidden">
            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 px-3 py-2 bg-surface-sunken/60 text-[10px] uppercase tracking-wider font-bold text-fg-muted">
              <span>Factura / Concepto</span>
              <span className="text-right w-20">Deuda</span>
              <span className="text-right w-20">Abonado</span>
              <span className="text-right w-20">Saldo</span>
            </div>
            <div className="divide-y divide-border">
              {data.cuentas.map((c) => {
                const saldada = c.saldo <= 0;
                return (
                  <div key={c.id} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 px-3 py-2 text-[12px] items-center">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{c.numeroFactura || c.numeroCotizacion || c.concepto || 'Cuenta'}</div>
                      <div className="text-[10px] text-fg-muted">{c.fechaVencimiento ? `vence ${fmtFechaCorta(c.fechaVencimiento)}` : 'sin vencimiento'}</div>
                    </div>
                    <span className="text-right w-20 tabular-nums">{money(c.monto)}</span>
                    <span className="text-right w-20 tabular-nums text-emerald-600 dark:text-emerald-400">{c.abonado ? money(c.abonado) : '—'}</span>
                    <span className={`text-right w-20 tabular-nums font-semibold ${saldada ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {saldada ? 'Saldada' : money(c.saldo)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
