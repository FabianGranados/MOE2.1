import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Banknote } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { crearCarteraManual, actualizarCarteraManual } from '../../data/carteraManual.js';

const VACIO = {
  clienteNombre: '', numeroDoc: '', contactoNombre: '', telefono: '', email: '',
  numeroFactura: '', numeroCotizacion: '', concepto: '',
  monto: 0, fechaFactura: '', fechaVencimiento: '', comercial: '', notas: ''
};

/**
 * Formulario para cargar/editar una cuenta por cobrar manual.
 * Si recibe `cuenta`, edita; si no, crea.
 */
export function ModalCarteraManual({ open, cuenta, currentUser, onClose, onGuardado }) {
  const [form, setForm] = useState(VACIO);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const editando = !!cuenta?.id;

  useEffect(() => {
    if (!open) return;
    setErr('');
    setBusy(false);
    setForm(cuenta ? {
      clienteNombre: cuenta.clienteNombre || '',
      numeroDoc: cuenta.numeroDoc || '',
      contactoNombre: cuenta.contactoNombre || '',
      telefono: cuenta.telefono || '',
      email: cuenta.email || '',
      numeroFactura: cuenta.numeroFactura || '',
      numeroCotizacion: cuenta.numeroCotizacion || '',
      concepto: cuenta.concepto || '',
      monto: cuenta.monto || 0,
      fechaFactura: cuenta.fechaFactura || '',
      fechaVencimiento: cuenta.fechaVencimiento || '',
      comercial: cuenta.comercial || '',
      notas: cuenta.notas || ''
    } : VACIO);
  }, [open, cuenta]);

  const set = (patch) => setForm((p) => ({ ...p, ...patch }));

  const submit = async () => {
    setErr('');
    if (!form.clienteNombre.trim()) return setErr('El nombre del cliente es obligatorio.');
    if (!(Number(form.monto) > 0)) return setErr('El monto que debe es obligatorio.');
    if (!form.fechaVencimiento) return setErr('La fecha de pago es obligatoria.');
    setBusy(true);
    const res = editando
      ? await actualizarCarteraManual(cuenta.id, form)
      : await crearCarteraManual(form, currentUser);
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'No se pudo guardar');
    toast.success(editando ? 'Cuenta actualizada' : 'Cuenta por cobrar agregada');
    onGuardado?.();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Banknote className="w-5 h-5 text-brand" />
          {editando ? 'Editar cuenta por cobrar' : 'Agregar cuenta por cobrar'}
        </span>
      }
      subtitle="Cartera cargada a mano mientras el sistema se llena con datos reales"
      footer={
        <>
          <button onClick={onClose} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : editando ? 'Guardar cambios' : 'Agregar cuenta'}
          </button>
        </>
      }
    >
      <div className="p-1 space-y-3">
        <Fld label="Cliente" required>
          <input
            value={form.clienteNombre}
            onChange={(e) => set({ clienteNombre: e.target.value })}
            placeholder="Razón social o nombre"
            className="input"
            autoFocus
          />
        </Fld>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="N° de factura">
            <input
              value={form.numeroFactura}
              onChange={(e) => set({ numeroFactura: e.target.value })}
              placeholder="Ej: FV-2-4932"
              className="input font-mono"
            />
          </Fld>
          <Fld label="N° de cotización">
            <input
              value={form.numeroCotizacion}
              onChange={(e) => set({ numeroCotizacion: e.target.value })}
              placeholder="Ej: 255861-3"
              className="input font-mono"
            />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Monto que debe" required>
            <InputMoney value={form.monto} onChange={(v) => set({ monto: v })} />
          </Fld>
          <Fld label="Fecha de factura">
            <input
              type="date"
              value={form.fechaFactura}
              onChange={(e) => set({ fechaFactura: e.target.value })}
              className="input"
            />
          </Fld>
          <Fld label="Fecha de pago (vence)" required>
            <input
              type="date"
              value={form.fechaVencimiento}
              onChange={(e) => set({ fechaVencimiento: e.target.value })}
              className="input"
            />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="NIT / Documento">
            <input
              value={form.numeroDoc}
              onChange={(e) => set({ numeroDoc: e.target.value })}
              placeholder="Opcional"
              className="input font-mono"
            />
          </Fld>
          <Fld label="Comercial">
            <input
              value={form.comercial}
              onChange={(e) => set({ comercial: e.target.value })}
              placeholder="Opcional"
              className="input"
            />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Contacto de cartera">
            <input
              value={form.contactoNombre}
              onChange={(e) => set({ contactoNombre: e.target.value })}
              placeholder="Nombre"
              className="input"
            />
          </Fld>
          <Fld label="Teléfono">
            <input
              value={form.telefono}
              onChange={(e) => set({ telefono: e.target.value })}
              placeholder="Para WhatsApp"
              className="input"
            />
          </Fld>
          <Fld label="E-mail">
            <input
              value={form.email}
              onChange={(e) => set({ email: e.target.value })}
              placeholder="correo@cliente.com"
              className="input"
            />
          </Fld>
        </div>

        <Fld label="Concepto / referencia">
          <input
            value={form.concepto}
            onChange={(e) => set({ concepto: e.target.value })}
            placeholder="Ej: 50% restante, evento marzo"
            className="input"
          />
        </Fld>

        <Fld label="Comentarios de gestión">
          <textarea
            value={form.notas}
            onChange={(e) => set({ notas: e.target.value })}
            rows={3}
            className="input resize-none"
            placeholder="Ej: 'Llamé el martes, dijeron que pagan el viernes', acuerdos, excusas…"
          />
        </Fld>

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
