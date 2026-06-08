import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { crearCliente, actualizarCliente, fetchByNumeroDoc } from '../../data/clientes.js';

const ESTADOS = [
  { key: 'sin_credito', label: 'Sin crédito (contado)' },
  { key: 'en_proceso',  label: 'En proceso de aprobación' },
  { key: 'al_dia',      label: 'Al día (aprobado)' },
  { key: 'suspendido',  label: 'Suspendido' }
];
const RIESGOS = [{ key: '', label: '—' }, { key: 'bajo', label: 'Bajo' }, { key: 'medio', label: 'Medio' }, { key: 'alto', label: 'Alto' }];
const APRUEBAN = [{ key: '', label: '—' }, { key: 'Soyempresa', label: 'Soyempresa' }, { key: 'Gerencia', label: 'Gerencia' }, { key: 'Admin Financiera', label: 'Administración Financiera' }];
const TIPOS_DOC = ['NIT', 'CC', 'CE', 'Pasaporte', 'Otro'];

const VACIO = {
  tipoDoc: 'NIT', numeroDoc: '', razonSocial: '',
  contactoCarteraNombre: '', contactoCarteraTelefono: '', contactoCarteraEmail: '',
  representanteLegal: '',
  estadoCredito: 'al_dia', montoAprobado: '', nivelRiesgo: '', quienAprueba: '',
  documentosAlDia: false, fechaCreacionCredito: '', fechaVencimientoCredito: '', comentarios: ''
};

/**
 * Agrega o edita un cliente con crédito (Hoja 1 del Excel de cartera).
 * Si `cliente` trae id, edita; si no, busca por NIT: si existe lo actualiza,
 * si no lo crea. Así no se duplican clientes.
 */
export function ModalCreditoCliente({ open, cliente, currentUser, onClose, onGuardado }) {
  const [form, setForm] = useState(VACIO);
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const editando = !!cliente?.id;

  useEffect(() => {
    if (!open) return;
    setErr(''); setBusy(false); setMotivo('');
    setForm(cliente ? {
      tipoDoc: cliente.tipoDoc || 'NIT',
      numeroDoc: cliente.numeroDoc || '',
      razonSocial: cliente.razonSocial || '',
      contactoCarteraNombre: cliente.contactoCarteraNombre || '',
      contactoCarteraTelefono: cliente.contactoCarteraTelefono || '',
      contactoCarteraEmail: cliente.contactoCarteraEmail || '',
      representanteLegal: cliente.representanteLegal || '',
      estadoCredito: cliente.estadoCredito || 'al_dia',
      montoAprobado: cliente.montoAprobado ?? '',
      nivelRiesgo: cliente.nivelRiesgo || '',
      quienAprueba: cliente.quienAprueba || '',
      documentosAlDia: !!cliente.documentosAlDia,
      fechaCreacionCredito: cliente.fechaCreacionCredito || '',
      fechaVencimientoCredito: cliente.fechaVencimientoCredito || '',
      comentarios: cliente.comentarios || ''
    } : VACIO);
  }, [open, cliente]);

  const set = (patch) => setForm((p) => ({ ...p, ...patch }));

  const submit = async () => {
    setErr('');
    if (!form.razonSocial.trim()) return setErr('El nombre / razón social es obligatorio.');
    if (!String(form.numeroDoc).replace(/\D/g, '')) return setErr('El número de documento es obligatorio.');
    if (form.estadoCredito === 'al_dia' && !(Number(form.montoAprobado) > 0)) {
      return setErr('Si el crédito está al día, indica el monto (cupo) aprobado.');
    }
    setBusy(true);
    let res;
    if (editando) {
      res = await actualizarCliente(cliente.id, form, currentUser, motivo || 'Gestión de cartera');
    } else {
      // ¿ya existe por NIT? entonces actualizamos en vez de duplicar.
      const existente = await fetchByNumeroDoc(form.numeroDoc);
      res = existente
        ? await actualizarCliente(existente.id, form, currentUser, motivo || 'Gestión de cartera')
        : await crearCliente(form, currentUser);
    }
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'No se pudo guardar');
    toast.success(editando ? 'Crédito del cliente actualizado' : 'Cliente con crédito guardado');
    onGuardado?.();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-brand" />
          {editando ? 'Gestionar crédito del cliente' : 'Agregar cliente con crédito'}
        </span>
      }
      subtitle="Comportamiento de crédito: estado, cupo, riesgo y vigencia"
      footer={
        <>
          <button onClick={onClose} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar cliente'}
          </button>
        </>
      }
    >
      <div className="p-1 space-y-3">
        <div className="grid sm:grid-cols-4 gap-3">
          <Fld label="Tipo doc">
            <select value={form.tipoDoc} onChange={(e) => set({ tipoDoc: e.target.value })} className="input" disabled={editando}>
              {TIPOS_DOC.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Fld>
          <Fld label="N° documento" required>
            <input value={form.numeroDoc} onChange={(e) => set({ numeroDoc: e.target.value })} className="input font-mono" disabled={editando} />
          </Fld>
          <Fld label="Nombre / razón social" required className="sm:col-span-2">
            <input value={form.razonSocial} onChange={(e) => set({ razonSocial: e.target.value })} className="input" />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Estado del crédito" required>
            <select value={form.estadoCredito} onChange={(e) => set({ estadoCredito: e.target.value })} className="input">
              {ESTADOS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </Fld>
          <Fld label="Cupo / monto aprobado">
            <InputMoney value={form.montoAprobado || 0} onChange={(v) => set({ montoAprobado: v })} />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Nivel de riesgo">
            <select value={form.nivelRiesgo} onChange={(e) => set({ nivelRiesgo: e.target.value })} className="input">
              {RIESGOS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </Fld>
          <Fld label="Quién aprueba">
            <select value={form.quienAprueba} onChange={(e) => set({ quienAprueba: e.target.value })} className="input">
              {APRUEBAN.map((q) => <option key={q.key} value={q.key}>{q.label}</option>)}
            </select>
          </Fld>
          <Fld label="Documentos al día">
            <label className="flex items-center gap-2 input cursor-pointer">
              <input type="checkbox" checked={form.documentosAlDia} onChange={(e) => set({ documentosAlDia: e.target.checked })} />
              <span className="text-[13px]">{form.documentosAlDia ? 'Sí' : 'No'}</span>
            </label>
          </Fld>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Crédito desde">
            <input type="date" value={form.fechaCreacionCredito} onChange={(e) => set({ fechaCreacionCredito: e.target.value })} className="input" />
          </Fld>
          <Fld label="Crédito vence">
            <input type="date" value={form.fechaVencimientoCredito} onChange={(e) => set({ fechaVencimientoCredito: e.target.value })} className="input" />
          </Fld>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Contacto de cartera">
            <input value={form.contactoCarteraNombre} onChange={(e) => set({ contactoCarteraNombre: e.target.value })} placeholder="Nombre" className="input" />
          </Fld>
          <Fld label="Teléfono cartera">
            <input value={form.contactoCarteraTelefono} onChange={(e) => set({ contactoCarteraTelefono: e.target.value })} className="input" />
          </Fld>
          <Fld label="E-mail cartera">
            <input value={form.contactoCarteraEmail} onChange={(e) => set({ contactoCarteraEmail: e.target.value })} className="input" />
          </Fld>
        </div>

        <Fld label="Representante legal">
          <input value={form.representanteLegal} onChange={(e) => set({ representanteLegal: e.target.value })} className="input" />
        </Fld>

        <Fld label="Comentarios">
          <textarea value={form.comentarios} onChange={(e) => set({ comentarios: e.target.value })} rows={2} className="input resize-none" placeholder="Comportamiento, acuerdos, observaciones…" />
        </Fld>

        {editando && (
          <Fld label="Motivo del cambio (queda en el historial)">
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: cliente pagó, se reactiva crédito" className="input" />
          </Fld>
        )}

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
