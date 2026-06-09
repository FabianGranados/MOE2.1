import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Banknote, Bell, Check, Search } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { crearCarteraManual, actualizarCarteraManual } from '../../data/carteraManual.js';

const VACIO = {
  clienteId: null, comercialId: null,
  clienteNombre: '', numeroDoc: '', contactoNombre: '', telefono: '', email: '',
  numeroFactura: '', numeroCotizacion: '', concepto: '',
  monto: 0, fechaFactura: '', fechaVencimiento: '', comercial: '', notas: '',
  recordatorioFecha: '', recordatorioNota: ''
};

/**
 * Formulario de una cuenta por cobrar (Hoja 2). El cliente se ELIGE del
 * listado de clientes con crédito (no se escribe a mano): al elegirlo se
 * autocompletan NIT, contacto, teléfono, email y comercial. El comercial es
 * un desplegable de los comerciales del sistema (clave para comisiones).
 */
export function ModalCarteraManual({ open, cuenta, currentUser, clientesCredito = [], comerciales = [], onClose, onGuardado }) {
  const [form, setForm] = useState(VACIO);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // Buscador de cliente
  const [cliQuery, setCliQuery] = useState('');
  const [cliOpen, setCliOpen] = useState(false);
  const cliRef = useRef(null);
  const editando = !!cuenta?.id;

  useEffect(() => {
    if (!open) return;
    setErr(''); setBusy(false); setCliOpen(false);
    if (cuenta) {
      setForm({
        clienteId: cuenta.clienteId || null,
        comercialId: cuenta.comercialId || null,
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
        recordatorioFecha: cuenta.recordatorioFecha || '',
        recordatorioNota: cuenta.recordatorioNota || '',
        comercial: cuenta.comercial || '',
        notas: cuenta.notas || ''
      });
      setCliQuery(cuenta.clienteNombre || '');
    } else {
      setForm(VACIO);
      setCliQuery('');
    }
  }, [open, cuenta]);

  // Cerrar el desplegable al hacer clic fuera
  useEffect(() => {
    const fn = (e) => { if (cliRef.current && !cliRef.current.contains(e.target)) setCliOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  const set = (patch) => setForm((p) => ({ ...p, ...patch }));

  const matches = useMemo(() => {
    const q = cliQuery.trim().toLowerCase();
    const base = q
      ? clientesCredito.filter((c) => `${c.razonSocial} ${c.numeroDoc}`.toLowerCase().includes(q))
      : clientesCredito;
    return base.slice(0, 40);
  }, [clientesCredito, cliQuery]);

  const elegirCliente = (c) => {
    // Si el comercial a cargo del cliente está en la lista, lo prellenamos.
    const asesor = comerciales.find((m) => m.id === c.asesorId);
    set({
      clienteId: c.id,
      clienteNombre: c.razonSocial || '',
      numeroDoc: c.numeroDoc || '',
      contactoNombre: c.contactoCarteraNombre || c.contactoPrincipalNombre || '',
      telefono: c.contactoCarteraTelefono || c.contactoPrincipalTelefono || '',
      email: c.contactoCarteraEmail || c.contactoPrincipalEmail || '',
      ...(asesor ? { comercialId: asesor.id, comercial: asesor.nombre } : {})
    });
    setCliQuery(c.razonSocial || '');
    setCliOpen(false);
  };

  const submit = async () => {
    setErr('');
    if (!form.clienteId) return setErr('Elige el cliente de la lista (solo clientes con crédito).');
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
        {/* Cliente: buscador entre los que tienen crédito */}
        <Fld label="Cliente (con crédito)" required>
          <div className="relative" ref={cliRef}>
            <Search className="w-4 h-4 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={cliQuery}
              onChange={(e) => { setCliQuery(e.target.value); setCliOpen(true); if (form.clienteId) set({ clienteId: null }); }}
              onFocus={() => setCliOpen(true)}
              placeholder="Busca por nombre o NIT…"
              className="input pl-9"
              autoFocus={!editando}
            />
            {form.clienteId && (
              <Check className="w-4 h-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />
            )}
            {cliOpen && (
              <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-surface border border-border rounded-xl shadow-xl">
                {matches.length === 0 ? (
                  <div className="p-3 text-[11px] text-fg-muted">
                    Ningún cliente con crédito coincide. Agrégalo primero en la pestaña “Clientes con crédito”.
                  </div>
                ) : matches.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => elegirCliente(c)}
                    className="w-full text-left px-3 py-2 hover:bg-surface-sunken/70 border-b border-border last:border-0"
                  >
                    <div className="text-[13px] font-semibold truncate">{c.razonSocial}</div>
                    <div className="text-[11px] text-fg-muted">
                      {c.tipoDoc} {c.numeroDoc} · crédito {c.estadoCredito}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          {form.clienteId && form.numeroDoc && (
            <div className="text-[10px] text-fg-muted mt-1">NIT/Doc: <span className="font-mono">{form.numeroDoc}</span></div>
          )}
        </Fld>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="N° de factura">
            <input value={form.numeroFactura} onChange={(e) => set({ numeroFactura: e.target.value })} placeholder="Ej: FV-2-4932" className="input font-mono" />
          </Fld>
          <Fld label="N° de cotización">
            <input value={form.numeroCotizacion} onChange={(e) => set({ numeroCotizacion: e.target.value })} placeholder="Ej: 255861-3" className="input font-mono" />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Monto que debe" required>
            <InputMoney value={form.monto} onChange={(v) => set({ monto: v })} />
          </Fld>
          <Fld label="Fecha de factura">
            <input type="date" value={form.fechaFactura} onChange={(e) => set({ fechaFactura: e.target.value })} className="input" />
          </Fld>
          <Fld label="Fecha de pago (vence)" required>
            <input type="date" value={form.fechaVencimiento} onChange={(e) => set({ fechaVencimiento: e.target.value })} className="input" />
          </Fld>
        </div>

        <Fld label="Comercial">
          <select
            value={form.comercialId || ''}
            onChange={(e) => {
              const m = comerciales.find((x) => x.id === e.target.value);
              set({ comercialId: m?.id || null, comercial: m?.nombre || '' });
            }}
            className="input"
          >
            <option value="">— Selecciona el comercial —</option>
            {comerciales.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </Fld>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Contacto de cartera">
            <input value={form.contactoNombre} onChange={(e) => set({ contactoNombre: e.target.value })} placeholder="Nombre" className="input" />
          </Fld>
          <Fld label="Teléfono">
            <input value={form.telefono} onChange={(e) => set({ telefono: e.target.value })} placeholder="Para WhatsApp" className="input" />
          </Fld>
          <Fld label="E-mail">
            <input value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="correo@cliente.com" className="input" />
          </Fld>
        </div>

        <Fld label="Concepto / referencia">
          <input value={form.concepto} onChange={(e) => set({ concepto: e.target.value })} placeholder="Ej: 50% restante, evento marzo" className="input" />
        </Fld>

        <Fld label="Comentarios de gestión">
          <textarea value={form.notas} onChange={(e) => set({ notas: e.target.value })} rows={3} className="input resize-none"
            placeholder="Ej: 'Llamé el martes, dijeron que pagan el viernes', acuerdos, excusas…" />
        </Fld>

        {/* Recordatorio de cobro */}
        <div className="rounded-xl border border-border p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-fg-muted mb-2">
            <Bell className="w-3.5 h-3.5 text-brand" /> Recordatorio de cobro (próximo contacto)
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Fld label="¿Cuándo volver a contactar?">
              <input type="date" value={form.recordatorioFecha || ''} onChange={(e) => set({ recordatorioFecha: e.target.value })} className="input" />
            </Fld>
            <Fld label="Nota del recordatorio">
              <input value={form.recordatorioNota} onChange={(e) => set({ recordatorioNota: e.target.value })} placeholder="Ej: llamar a tesorería" className="input" />
            </Fld>
          </div>
        </div>

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
