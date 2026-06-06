import { useState } from 'react';
import { Building2, CheckCircle2, Copy, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { CamposDocumento } from '../shared/CamposDocumento.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { InputTel, InputEmail } from '../shared/Inputs.jsx';
import { TIPOS_CLIENTE } from '../../constants.js';
import { invitarClienteAlPortal } from '../../data/clienteAcciones.js';

const ESTADOS_CREDITO = [
  { key: 'sin_credito', label: 'Sin crédito (contado)' },
  { key: 'en_proceso',  label: 'En proceso de aprobación' },
  { key: 'al_dia',      label: 'Al día (aprobado)' },
  { key: 'suspendido',  label: 'Suspendido' }
];

const NIVELES_RIESGO = [
  { key: '',      label: '—' },
  { key: 'bajo',  label: 'Bajo' },
  { key: 'medio', label: 'Medio' },
  { key: 'alto',  label: 'Alto' }
];

const QUIENES_APRUEBAN = [
  { key: '',                  label: '—' },
  { key: 'Soyempresa',        label: 'Soyempresa' },
  { key: 'Gerencia',          label: 'Gerencia' },
  { key: 'Admin Financiera',  label: 'Administración Financiera' }
];

export function ModalCrearCliente({ onCancel, onCrear, puedeInvitar = false }) {
  const [datos, setDatos] = useState({
    tipoDoc: 'NIT',
    numeroDoc: '',
    dv: '',
    razonSocial: '',
    nombreComercial: '',
    tipoCliente: '',
    contactoPrincipalNombre: '',
    contactoPrincipalTelefono: '',
    contactoPrincipalEmail: '',
    contactoCarteraNombre: '',
    contactoCarteraTelefono: '',
    contactoCarteraEmail: '',
    representanteLegal: '',
    representanteLegalDoc: '',
    estadoCredito: 'sin_credito',
    montoAprobado: '',
    nivelRiesgo: '',
    quienAprueba: '',
    documentosAlDia: false,
    fechaCreacionCredito: '',
    fechaVencimientoCredito: '',
    comentarios: ''
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Acceso al portal (opcional, solo comercial/dir/gerencia)
  const [darAcceso, setDarAcceso] = useState(false);
  const [portalEmail, setPortalEmail] = useState('');
  const [credenciales, setCredenciales] = useState(null); // {email, password, url}

  const set = (patch) => setDatos((p) => ({ ...p, ...patch }));

  const submit = async () => {
    setErr('');
    if (!datos.tipoDoc) return setErr('Elige el tipo de documento');
    if (!String(datos.numeroDoc).replace(/\D/g, '')) return setErr('Falta el número de documento');
    if (!datos.razonSocial.trim()) return setErr('Falta la razón social');
    if (datos.estadoCredito === 'al_dia' && !datos.montoAprobado) {
      return setErr('Si el crédito está al día, debes indicar el monto aprobado');
    }
    const email = portalEmail.trim().toLowerCase();
    if (darAcceso && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setErr('Para dar acceso al portal, indica un correo válido');
    }
    setBusy(true);
    const res = await onCrear(datos);
    if (!res.ok) {
      setBusy(false);
      if ((res.error || '').includes('duplicate')) setErr('Ya existe un cliente con ese número de documento');
      else setErr(res.error || 'No se pudo crear el cliente');
      return;
    }
    // Cliente creado. ¿Además le damos acceso al portal?
    if (darAcceso) {
      const inv = await invitarClienteAlPortal({
        email,
        nombre: datos.contactoPrincipalNombre?.trim() || datos.razonSocial.trim(),
        clienteId: res.data.id
      });
      setBusy(false);
      if (!inv.ok) {
        setErr(`El cliente se creó, pero no se pudo crear el acceso al portal: ${inv.error || ''}`);
        return;
      }
      setCredenciales({ email: inv.email, password: inv.password, url: inv.url });
      return; // mostramos las credenciales; el usuario cierra al terminar
    }
    setBusy(false);
    onCancel(); // sin acceso → solo ficha, cerramos
  };

  const copiar = (txt) => {
    navigator.clipboard?.writeText(txt).then(
      () => toast.success('Copiado'),
      () => toast.error('No se pudo copiar')
    );
  };

  if (credenciales) {
    return (
      <Modal open onClose={onCancel} title="Cliente creado con acceso al portal" wide>
        <div className="space-y-3 p-1">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5" />
            <strong className="text-sm">Listo. Comparte estos datos con el cliente:</strong>
          </div>
          <p className="text-[12px] text-fg-muted">
            Estas credenciales solo se muestran ahora. Envíaselas por WhatsApp o correo.
          </p>
          {[
            { label: 'Enlace', val: credenciales.url },
            { label: 'Usuario (correo)', val: credenciales.email },
            { label: 'Contraseña', val: credenciales.password }
          ].map((c) => (
            <div key={c.label} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-fg-muted">{c.label}</div>
                <div className="text-[13px] font-mono truncate">{c.val}</div>
              </div>
              <button onClick={() => copiar(c.val)} className="btn-ghost text-[11px]" title="Copiar">
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          <button onClick={onCancel} className="btn-primary w-full mt-2">Listo</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onCancel} title="Nuevo cliente" subtitle="Registra al cliente y sus condiciones de crédito" wide>
      <div className="space-y-5">
        {/* Identidad */}
        <Section title="Identidad">
          <CamposDocumento
            tipoDoc={datos.tipoDoc}
            numeroDoc={datos.numeroDoc}
            onChange={set}
          />
          <div className="grid sm:grid-cols-3 gap-3 mt-3">
            <Fld label="Razón social" required hint={datos.tipoDoc === 'NIT' ? 'Tal cual el RUT/Cámara' : 'Nombre completo'}>
              <input value={datos.razonSocial} onChange={(e) => set({ razonSocial: e.target.value })} className="input" />
            </Fld>
            <Fld label="Nombre comercial" hint="Opcional">
              <input value={datos.nombreComercial} onChange={(e) => set({ nombreComercial: e.target.value })} className="input" />
            </Fld>
            <Fld label="Tipo de cliente">
              <select value={datos.tipoCliente} onChange={(e) => set({ tipoCliente: e.target.value })} className="input">
                <option value="">—</option>
                {TIPOS_CLIENTE.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Fld>
          </div>
        </Section>

        {/* Contactos */}
        <Section title="Contactos">
          <div className="grid sm:grid-cols-3 gap-3 mb-3">
            <Fld label="Contacto comercial — nombre">
              <input value={datos.contactoPrincipalNombre} onChange={(e) => set({ contactoPrincipalNombre: e.target.value })} className="input" />
            </Fld>
            <Fld label="Teléfono">
              <InputTel value={datos.contactoPrincipalTelefono} onChange={(v) => set({ contactoPrincipalTelefono: v })} />
            </Fld>
            <Fld label="Email">
              <InputEmail value={datos.contactoPrincipalEmail} onChange={(v) => set({ contactoPrincipalEmail: v })} />
            </Fld>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 mb-3">
            <Fld label="Contacto cartera — nombre" hint="A quien se le cobra">
              <input value={datos.contactoCarteraNombre} onChange={(e) => set({ contactoCarteraNombre: e.target.value })} className="input" />
            </Fld>
            <Fld label="Teléfono cartera">
              <InputTel value={datos.contactoCarteraTelefono} onChange={(v) => set({ contactoCarteraTelefono: v })} />
            </Fld>
            <Fld label="Email cartera">
              <InputEmail value={datos.contactoCarteraEmail} onChange={(v) => set({ contactoCarteraEmail: v })} />
            </Fld>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Fld label="Representante legal">
              <input value={datos.representanteLegal} onChange={(e) => set({ representanteLegal: e.target.value })} className="input" />
            </Fld>
            <Fld label="Documento del rep. legal">
              <input value={datos.representanteLegalDoc} onChange={(e) => set({ representanteLegalDoc: e.target.value })} className="input" />
            </Fld>
          </div>
        </Section>

        {/* Crédito */}
        <Section title="Condiciones de crédito" hint="Si trabaja sólo contado, déjalo en 'Sin crédito'">
          <div className="grid sm:grid-cols-3 gap-3 mb-3">
            <Fld label="Estado del crédito" required>
              <select value={datos.estadoCredito} onChange={(e) => set({ estadoCredito: e.target.value })} className="input">
                {ESTADOS_CREDITO.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
              </select>
            </Fld>
            <Fld label="Monto aprobado" hint="Cupo total">
              <InputMoney value={datos.montoAprobado || 0} onChange={(v) => set({ montoAprobado: v })} />
            </Fld>
            <Fld label="Nivel de riesgo">
              <select value={datos.nivelRiesgo} onChange={(e) => set({ nivelRiesgo: e.target.value })} className="input">
                {NIVELES_RIESGO.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </Fld>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 mb-3">
            <Fld label="Quién aprueba">
              <select value={datos.quienAprueba} onChange={(e) => set({ quienAprueba: e.target.value })} className="input">
                {QUIENES_APRUEBAN.map((q) => <option key={q.key} value={q.key}>{q.label}</option>)}
              </select>
            </Fld>
            <Fld label="Aprobado desde">
              <input type="date" value={datos.fechaCreacionCredito} onChange={(e) => set({ fechaCreacionCredito: e.target.value })} className="input" />
            </Fld>
            <Fld label="Vigente hasta">
              <input type="date" value={datos.fechaVencimientoCredito} onChange={(e) => set({ fechaVencimientoCredito: e.target.value })} className="input" />
            </Fld>
          </div>
          <Fld label="Documentos al día" hint="RUT, cámara, certificación bancaria">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={datos.documentosAlDia}
                onChange={(e) => set({ documentosAlDia: e.target.checked })}
              />
              <span>Sí, los documentos están al día</span>
            </label>
          </Fld>
        </Section>

        <Fld label="Comentarios">
          <textarea value={datos.comentarios} onChange={(e) => set({ comentarios: e.target.value })} rows={2} className="input resize-none" />
        </Fld>

        {/* Acceso al portal (opcional) */}
        {puedeInvitar && (
          <Section title="Acceso al portal" hint="Opcional · para que el cliente vea catálogo y cotizaciones">
            <label className="flex items-center gap-2 text-sm cursor-pointer mb-2">
              <input
                type="checkbox"
                checked={darAcceso}
                onChange={(e) => {
                  setDarAcceso(e.target.checked);
                  if (e.target.checked && !portalEmail) setPortalEmail(datos.contactoPrincipalEmail || '');
                }}
              />
              <span className="flex items-center gap-1.5"><KeyRound className="w-3.5 h-3.5 text-brand" /> Crear acceso al portal para este cliente</span>
            </label>
            {darAcceso && (
              <Fld label="Correo para el acceso" hint="A este correo se asocia el usuario">
                <InputEmail value={portalEmail} onChange={setPortalEmail} />
              </Fld>
            )}
          </Section>
        )}

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-xs text-red-800 dark:text-red-300">
            {err}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <button onClick={onCancel} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={busy}>
            <Building2 className="w-3.5 h-3.5" /> {busy ? 'Creando...' : 'Crear cliente'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Section({ title, hint, children }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <h3 className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{title}</h3>
        {hint && <span className="text-[10px] text-fg-subtle">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
