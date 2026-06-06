import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Loader2, MailCheck, UserPlus } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { calcularDV } from '../../utils/nit.js';
import { registrarClienteSelfService } from '../../data/clienteAcciones.js';

const TIPOS_DOC = [
  'NIT',
  'Cédula de ciudadanía',
  'Cédula de extranjería',
  'Pasaporte',
  'PPT'
];

const VACIO = {
  tipoDoc: '',
  numeroDoc: '',
  razonSocial: '',  // empresa (solo NIT)
  nombre: '',       // contacto (NIT) o nombres y apellidos (natural)
  email: '',
  telefono: '',
  password: '',
  politicaAceptada: false
};

export function RegistroCliente({ open, onClose }) {
  const [f, setF] = useState(VACIO);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [listo, setListo] = useState(false);

  const esNIT = f.tipoDoc === 'NIT';
  const dv = useMemo(() => (esNIT ? calcularDV(f.numeroDoc) : ''), [esNIT, f.numeroDoc]);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const cerrar = () => {
    setF(VACIO); setBusy(false); setErr(''); setListo(false);
    onClose();
  };

  const validar = () => {
    if (!f.tipoDoc) return 'Elige el tipo de documento.';
    if (!f.numeroDoc.replace(/\D/g, '')) return 'Ingresa el número de documento.';
    if (esNIT && !f.razonSocial.trim()) return 'Ingresa la razón social de la empresa.';
    if (!f.nombre.trim()) return esNIT ? 'Ingresa el nombre del contacto.' : 'Ingresa tus nombres y apellidos.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return 'Ingresa un correo válido.';
    if (!f.telefono.trim()) return 'Ingresa un teléfono de contacto.';
    if (f.password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
    if (!f.politicaAceptada) return 'Debes aceptar la política de tratamiento de datos.';
    return '';
  };

  const enviar = async () => {
    const v = validar();
    if (v) { setErr(v); return; }
    setErr('');
    setBusy(true);
    const res = await registrarClienteSelfService({
      tipoDoc: f.tipoDoc,
      numeroDoc: f.numeroDoc.replace(/\D/g, ''),
      razonSocial: esNIT ? f.razonSocial.trim() : f.nombre.trim(), // natural: razón social = su nombre
      nombre: f.nombre.trim(),
      email: f.email.trim().toLowerCase(),
      telefono: f.telefono.trim(),
      password: f.password,
      politicaAceptada: f.politicaAceptada
    });
    setBusy(false);
    if (!res.ok) { setErr(res.error || 'No se pudo registrar.'); return; }
    setListo(true);
    toast.success('Cuenta creada', { description: 'Te enviamos un correo de confirmación.' });
  };

  return (
    <Modal
      open={open}
      onClose={cerrar}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-brand" /> Crear cuenta de cliente
        </span>
      }
    >
      {listo ? (
        <div className="space-y-3 p-1 text-center">
          <MailCheck className="w-12 h-12 mx-auto text-emerald-500" />
          <h3 className="text-base font-semibold">Revisa tu correo</h3>
          <p className="text-[12px] text-fg-muted">
            Enviamos un enlace de confirmación a <strong>{f.email}</strong>. Haz clic en él
            para activar tu cuenta y poder ingresar. Revisa también la carpeta de spam.
          </p>
          <button onClick={cerrar} className="btn-primary w-full mt-2">Entendido</button>
        </div>
      ) : (
        <div className="space-y-3 p-1">
          <p className="text-[12px] text-fg-muted">
            Crea tu cuenta para cotizar con nosotros. Es rápido — solo necesitamos tus datos
            básicos y un correo válido.
          </p>

          <Fld label="Tipo de documento">
            <select
              value={f.tipoDoc}
              onChange={(e) => set('tipoDoc', e.target.value)}
              className="input"
              disabled={busy}
            >
              <option value="">Selecciona…</option>
              {TIPOS_DOC.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Fld>

          {f.tipoDoc && (
            <>
              {esNIT ? (
                <div className="flex gap-2">
                  <Fld label="NIT" className="flex-1">
                    <input
                      value={f.numeroDoc}
                      onChange={(e) => set('numeroDoc', e.target.value)}
                      placeholder="901473603"
                      inputMode="numeric"
                      className="input"
                      disabled={busy}
                    />
                  </Fld>
                  <Fld label="DV">
                    <input
                      value={dv}
                      readOnly
                      tabIndex={-1}
                      placeholder="—"
                      className="input w-16 text-center bg-surface-sunken font-mono font-semibold"
                      title="Dígito de verificación (calculado automáticamente)"
                    />
                  </Fld>
                </div>
              ) : (
                <Fld label="Número de documento">
                  <input
                    value={f.numeroDoc}
                    onChange={(e) => set('numeroDoc', e.target.value)}
                    placeholder="Número"
                    className="input"
                    disabled={busy}
                  />
                </Fld>
              )}

              {esNIT && (
                <Fld label="Razón social">
                  <input
                    value={f.razonSocial}
                    onChange={(e) => set('razonSocial', e.target.value)}
                    placeholder="Nombre de la empresa"
                    className="input"
                    disabled={busy}
                  />
                </Fld>
              )}

              <Fld label={esNIT ? 'Nombre del contacto' : 'Nombres y apellidos'}>
                <input
                  value={f.nombre}
                  onChange={(e) => set('nombre', e.target.value)}
                  placeholder={esNIT ? 'Quién nos contacta' : 'Tu nombre completo'}
                  className="input"
                  disabled={busy}
                />
              </Fld>

              <div className="flex gap-2">
                <Fld label="Correo" className="flex-1">
                  <input
                    type="email"
                    value={f.email}
                    onChange={(e) => set('email', e.target.value)}
                    placeholder="tu@correo.com"
                    className="input"
                    disabled={busy}
                  />
                </Fld>
                <Fld label="Teléfono" className="flex-1">
                  <input
                    value={f.telefono}
                    onChange={(e) => set('telefono', e.target.value)}
                    placeholder="3001234567"
                    inputMode="tel"
                    className="input"
                    disabled={busy}
                  />
                </Fld>
              </div>

              <Fld label="Contraseña">
                <input
                  type="password"
                  value={f.password}
                  onChange={(e) => set('password', e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  autoComplete="new-password"
                  className="input"
                  disabled={busy}
                />
              </Fld>

              <label className="flex items-start gap-2 text-[11px] text-fg-muted cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={f.politicaAceptada}
                  onChange={(e) => set('politicaAceptada', e.target.checked)}
                  className="mt-0.5"
                  disabled={busy}
                />
                <span>
                  Autorizo el tratamiento de mis datos personales conforme a la política de
                  privacidad y la Ley 1581 de 2012 (Habeas Data).
                </span>
              </label>
            </>
          )}

          {err && <div className="text-[11px] text-red-600 dark:text-red-400">{err}</div>}

          <div className="flex gap-2 pt-1">
            <button onClick={cerrar} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
            <button onClick={enviar} className="btn-primary flex-1" disabled={busy || !f.tipoDoc}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Crear cuenta
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
