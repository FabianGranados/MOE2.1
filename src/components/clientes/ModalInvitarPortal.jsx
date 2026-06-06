import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, ExternalLink, KeyRound, Loader2, Mail, MessageCircle, UserPlus } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { CamposDocumento } from '../shared/CamposDocumento.jsx';
import { invitarClienteAlPortal } from '../../data/clienteAcciones.js';

/**
 * Modal para que un comercial cree el acceso al portal de un cliente.
 * Devuelve email, password y URL para que el comercial los comparta
 * por WhatsApp / correo.
 */
export function ModalInvitarPortal({ open, onClose, cliente, onInvitado }) {
  // Sin `cliente` → modo rápido: crea un prospecto y lo invita en un paso.
  const modoRapido = !cliente;
  const [email, setEmail] = useState(cliente?.contactoPrincipalEmail || '');
  const [nombre, setNombre] = useState(cliente?.contactoPrincipalNombre || '');
  const [razonSocial, setRazonSocial] = useState('');
  const [tipoDoc, setTipoDoc] = useState('NIT');
  const [numeroDoc, setNumeroDoc] = useState('');
  const [telefono, setTelefono] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [resultado, setResultado] = useState(null);

  const reset = () => {
    setEmail(cliente?.contactoPrincipalEmail || '');
    setNombre(cliente?.contactoPrincipalNombre || '');
    setRazonSocial('');
    setTipoDoc('NIT');
    setNumeroDoc('');
    setTelefono('');
    setBusy(false);
    setErr('');
    setResultado(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    setErr('');
    if (!email.trim()) {
      setErr('El correo es obligatorio');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErr('Correo no válido');
      return;
    }
    if (modoRapido && !razonSocial.trim()) {
      setErr('El nombre de la empresa es obligatorio');
      return;
    }
    setBusy(true);
    const res = await invitarClienteAlPortal({
      email: email.trim(),
      nombre: nombre.trim(),
      clienteId: cliente?.id,
      nuevoCliente: modoRapido
        ? { razonSocial: razonSocial.trim(), tipoDoc, numeroDoc: numeroDoc.trim(), telefono: telefono.trim() }
        : undefined
    });
    setBusy(false);
    if (!res?.ok) {
      const mensajes = {
        EMAIL_YA_REGISTRADO: 'Este correo ya tiene acceso al sistema.',
        EMAIL_INVALIDO: 'El correo no es válido.',
        ROL_NO_PERMITIDO: 'No tienes permiso para invitar clientes.',
        CLIENTE_NO_ENCONTRADO: 'No se encontró el cliente en la base de datos.',
        FALTAN_DATOS: 'Faltan datos: correo y nombre de la empresa.',
        ERROR_CREANDO_CLIENTE: 'No se pudo crear el cliente prospecto.'
      };
      setErr(`${mensajes[res?.error] || res?.error || 'Algo salió mal'}${res?.detalle ? ' · ' + res.detalle : ''}`);
      return;
    }
    setResultado(res);
    onInvitado?.();
  };

  const copiar = async (texto, etiqueta) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(`${etiqueta} copiado`);
    } catch {
      toast.error('No se pudo copiar');
    }
  };

  const clienteParaMensaje = cliente || {
    razonSocial: resultado?.cliente || razonSocial,
    contactoPrincipalNombre: nombre,
    contactoPrincipalTelefono: telefono
  };
  const textoWhatsApp = resultado ? armarMensajeWhatsApp(resultado, clienteParaMensaje) : '';
  const enviarWhatsApp = () => {
    const tel = (clienteParaMensaje?.contactoPrincipalTelefono || '').replace(/\D/g, '');
    if (!tel) {
      window.open(`https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`, '_blank');
    } else {
      window.open(`https://wa.me/57${tel}?text=${encodeURIComponent(textoWhatsApp)}`, '_blank');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-emerald-600" /> Invitar cliente al portal
        </span>
      }
      subtitle={cliente?.razonSocial || (modoRapido ? 'Nuevo cliente prospecto' : '')}
    >
      {!resultado ? (
        <div className="space-y-3 p-1">
          <p className="text-[12px] text-fg-muted">
            {modoRapido
              ? 'Crea el acceso de un cliente nuevo. Quedará registrado como prospecto (sin crédito); contabilidad completa los datos después. Verá las cotizaciones que tengan su correo como contacto.'
              : 'Vamos a crear una cuenta para que tu cliente entre al portal de Decolounge. Verá únicamente las cotizaciones que tengan su correo registrado como contacto.'}
          </p>

          {modoRapido && (
            <>
              <CamposDocumento
                tipoDoc={tipoDoc}
                numeroDoc={numeroDoc}
                onChange={(patch) => {
                  if (patch.tipoDoc !== undefined) setTipoDoc(patch.tipoDoc);
                  if (patch.numeroDoc !== undefined) setNumeroDoc(patch.numeroDoc);
                }}
                disabled={busy}
              />
              <div className="grid grid-cols-2 gap-2">
                <Fld label={tipoDoc === 'NIT' ? 'Razón social' : 'Nombre completo'} hint="Cómo se llama el cliente">
                  <input
                    type="text"
                    value={razonSocial}
                    onChange={(e) => setRazonSocial(e.target.value)}
                    placeholder={tipoDoc === 'NIT' ? 'Eventos Bogotá S.A.S' : 'Nombre y apellidos'}
                    className="input"
                    disabled={busy}
                  />
                </Fld>
                <Fld label="Teléfono (opcional)">
                  <input
                    type="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    placeholder="3001234567"
                    className="input"
                    disabled={busy}
                  />
                </Fld>
              </div>
            </>
          )}

          <Fld label="Correo electrónico del cliente" hint="Será su usuario para entrar">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cliente@empresa.com"
              className="input"
              disabled={busy}
            />
          </Fld>

          <Fld label="Nombre (opcional)" hint="Para saludarlo en su panel">
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre del contacto"
              className="input"
              disabled={busy}
            />
          </Fld>

          {err && (
            <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-[12px] text-red-800 dark:text-red-300">
              {err}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button onClick={handleClose} className="btn-ghost flex-1" disabled={busy}>
              Cancelar
            </button>
            <button onClick={handleSubmit} className="btn-primary flex-1" disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              {busy ? 'Creando cuenta...' : 'Crear cuenta'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 p-1">
          <div className="card p-3 border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
              <Check className="w-4 h-4" />
              <strong className="text-[13px]">Cuenta creada</strong>
            </div>
            <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-1">
              Envía estos datos a tu cliente por WhatsApp o correo. Cuando entre por
              primera vez podrá cambiar su contraseña desde su perfil.
            </p>
          </div>

          <CampoCopiable label="Sitio" Icon={ExternalLink} valor={resultado.url} onCopy={copiar} />
          <CampoCopiable label="Correo" Icon={Mail} valor={resultado.email} onCopy={copiar} />
          <CampoCopiable label="Contraseña" Icon={KeyRound} valor={resultado.password} onCopy={copiar} mono />

          <div className="card p-3 bg-surface-sunken/40">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">
              Mensaje listo para enviar
            </div>
            <pre className="text-[11px] whitespace-pre-wrap font-sans text-fg-muted leading-relaxed">
              {textoWhatsApp}
            </pre>
            <div className="flex gap-2 mt-3">
              <button onClick={() => copiar(textoWhatsApp, 'Mensaje')} className="btn-ghost text-[11px] flex-1">
                <Copy className="w-3.5 h-3.5" /> Copiar
              </button>
              <button onClick={enviarWhatsApp} className="btn-primary text-[11px] flex-1">
                <MessageCircle className="w-3.5 h-3.5" /> Abrir WhatsApp
              </button>
            </div>
          </div>

          <button onClick={handleClose} className="btn-ghost w-full mt-2">
            Cerrar
          </button>
        </div>
      )}
    </Modal>
  );
}

function CampoCopiable({ label, Icon, valor, onCopy, mono = false }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1 flex items-center gap-1">
        <Icon className="w-3 h-3" />
        {label}
      </div>
      <div className="flex items-center gap-2">
        <code className={`flex-1 bg-surface-sunken border border-border rounded-lg px-3 py-2 text-[12px] truncate ${mono ? 'font-mono' : ''}`}>
          {valor}
        </code>
        <button
          onClick={() => onCopy(valor, label)}
          className="btn-ghost text-[11px] flex-shrink-0"
          title="Copiar"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function armarMensajeWhatsApp(r, cliente) {
  return [
    `Hola${cliente?.contactoPrincipalNombre ? ' ' + cliente.contactoPrincipalNombre : ''},`,
    '',
    `Acabamos de habilitarte tu acceso al portal de Decolounge para ${cliente?.razonSocial || 'tu empresa'}.`,
    'Desde ahí podrás ver tus cotizaciones, confirmarlas, firmar la Orden de Servicio y registrar pagos.',
    '',
    `🔗 Sitio: ${r.url}`,
    `✉️ Correo: ${r.email}`,
    `🔑 Contraseña: ${r.password}`,
    '',
    'Te recomendamos cambiar la contraseña apenas entres.',
    'Cualquier duda nos escribes ✨'
  ].join('\n');
}
