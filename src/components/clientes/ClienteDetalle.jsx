import { useEffect, useState } from 'react';
import {
  ArrowLeft, Building2, Calendar, CheckCircle2, History, Mail,
  Phone, ShieldCheck, User, XCircle
} from 'lucide-react';
import { Fld } from '../shared/Fld.jsx';
import { Modal } from '../shared/Modal.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { fmtFechaCorta, fmtFechaLarga, money } from '../../utils/format.js';

const ESTADOS_CREDITO = [
  { key: 'sin_credito', label: 'Sin crédito (contado)' },
  { key: 'en_proceso',  label: 'En proceso de aprobación' },
  { key: 'al_dia',      label: 'Al día (aprobado)' },
  { key: 'suspendido',  label: 'Suspendido' }
];

const NIVELES_RIESGO = ['bajo', 'medio', 'alto'];

const QUIENES_APRUEBAN = ['Soyempresa', 'Gerencia', 'Admin Financiera'];

const ROLES_PUEDE_CAMBIAR_CREDITO = new Set([
  'gerencia_general',
  'asistente_contable',
  'contador_externo',
  'coord_admin_financiero'
]);

export function ClienteDetalle({ cliente, currentUser, onClose, onUpdate, fetchHistorialCredito }) {
  const [historial, setHistorial] = useState([]);
  const [showCambiarCredito, setShowCambiarCredito] = useState(false);

  useEffect(() => {
    if (fetchHistorialCredito && cliente?.id) {
      fetchHistorialCredito(cliente.id).then(setHistorial).catch(() => {});
    }
  }, [cliente?.id, fetchHistorialCredito]);

  const puedeCambiarCredito = ROLES_PUEDE_CAMBIAR_CREDITO.has(currentUser?.rol);

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-4 flex items-center gap-3">
        <button onClick={onClose} className="btn-icon">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{cliente.razonSocial}</h1>
          <p className="text-xs text-fg-muted font-mono">{cliente.tipoDoc} {cliente.numeroDoc}</p>
        </div>
      </div>

      {/* Estado actual del crédito · grande arriba */}
      <Card className="mb-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1">Crédito</div>
            <EstadoChip estado={cliente.estadoCredito} grande />
            {cliente.estadoCredito === 'al_dia' && cliente.montoAprobado && (
              <div className="mt-2 text-2xl font-bold font-mono">{money(cliente.montoAprobado)}</div>
            )}
            <div className="text-[11px] text-fg-muted mt-1 space-y-0.5">
              {cliente.nivelRiesgo && <div>Nivel de riesgo: <strong>{cliente.nivelRiesgo}</strong></div>}
              {cliente.quienAprueba && <div>Aprobado por: <strong>{cliente.quienAprueba}</strong></div>}
              {cliente.fechaVencimientoCredito && (
                <div>Vigente hasta: <strong>{fmtFechaCorta(cliente.fechaVencimientoCredito)}</strong></div>
              )}
              {cliente.documentosAlDia ? (
                <div className="text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Documentos al día</div>
              ) : (
                <div className="text-amber-600 flex items-center gap-1"><XCircle className="w-3 h-3" /> Documentos pendientes</div>
              )}
            </div>
          </div>
          {puedeCambiarCredito && (
            <button onClick={() => setShowCambiarCredito(true)} className="btn-dark">
              <ShieldCheck className="w-3.5 h-3.5" /> Cambiar crédito
            </button>
          )}
        </div>
      </Card>

      {/* Contactos */}
      <div className="grid md:grid-cols-2 gap-4 mb-4">
        <Card title="Contacto comercial">
          <ContactoBlock
            nombre={cliente.contactoPrincipalNombre}
            telefono={cliente.contactoPrincipalTelefono}
            email={cliente.contactoPrincipalEmail}
          />
        </Card>
        <Card title="Contacto cartera">
          <ContactoBlock
            nombre={cliente.contactoCarteraNombre}
            telefono={cliente.contactoCarteraTelefono}
            email={cliente.contactoCarteraEmail}
          />
        </Card>
      </div>

      {/* Representante legal */}
      <Card title="Representante legal" className="mb-4">
        {cliente.representanteLegal || cliente.representanteLegalDoc ? (
          <div className="text-sm">
            <div className="font-semibold">{cliente.representanteLegal || '—'}</div>
            {cliente.representanteLegalDoc && (
              <div className="text-[11px] text-fg-muted font-mono">{cliente.representanteLegalDoc}</div>
            )}
          </div>
        ) : (
          <div className="text-xs text-fg-muted italic">Sin información</div>
        )}
      </Card>

      {/* Comentarios */}
      {cliente.comentarios && (
        <Card title="Comentarios" className="mb-4">
          <p className="text-sm whitespace-pre-wrap">{cliente.comentarios}</p>
        </Card>
      )}

      {/* Histórico de crédito */}
      <Card title="Histórico de cambios de crédito" icon={History}>
        {historial.length === 0 ? (
          <div className="text-xs text-fg-muted italic">Sin cambios registrados</div>
        ) : (
          <ul className="space-y-2">
            {historial.map((h) => (
              <li key={h.id} className="border-l-2 border-border pl-3 py-1">
                <div className="text-[11px] text-fg-muted">
                  <strong>{h.cambiadoPorNombre || '—'}</strong> · {fmtFechaLarga(h.cambiadoEn)}
                </div>
                <div className="text-sm">
                  <span className="text-fg-muted">{h.campo}:</span>{' '}
                  <span className="font-mono text-red-600">{h.valorAnterior || '∅'}</span> →{' '}
                  <span className="font-mono text-emerald-600">{h.valorNuevo || '∅'}</span>
                </div>
                {h.motivo && <div className="text-[11px] text-fg-subtle mt-0.5">📌 {h.motivo}</div>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {showCambiarCredito && (
        <ModalCambiarCredito
          cliente={cliente}
          onCancel={() => setShowCambiarCredito(false)}
          onSave={async (cambios, motivo) => {
            const res = await onUpdate(cambios, motivo);
            if (res.ok) {
              setShowCambiarCredito(false);
              if (fetchHistorialCredito) {
                fetchHistorialCredito(cliente.id).then(setHistorial);
              }
            }
            return res;
          }}
        />
      )}
    </div>
  );
}

function Card({ title, icon: Icon, children, className = '' }) {
  return (
    <div className={`card p-4 ${className}`}>
      {title && (
        <div className="flex items-center gap-2 mb-2">
          {Icon && <Icon className="w-3.5 h-3.5 text-fg-muted" />}
          <h3 className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{title}</h3>
        </div>
      )}
      {children}
    </div>
  );
}

function ContactoBlock({ nombre, telefono, email }) {
  if (!nombre && !telefono && !email) {
    return <div className="text-xs text-fg-muted italic">Sin información</div>;
  }
  return (
    <div className="space-y-1.5 text-sm">
      {nombre && (
        <div className="flex items-center gap-2"><User className="w-3.5 h-3.5 text-fg-muted" />{nombre}</div>
      )}
      {telefono && (
        <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-fg-muted" />{telefono}</div>
      )}
      {email && (
        <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-fg-muted" />{email}</div>
      )}
    </div>
  );
}

function EstadoChip({ estado, grande }) {
  const map = {
    al_dia:      { label: 'Al día',      className: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40' },
    en_proceso:  { label: 'En proceso',  className: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40' },
    suspendido:  { label: 'Suspendido',  className: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40' },
    sin_credito: { label: 'Sin crédito', className: 'bg-stone-200 text-stone-800 border-stone-300 dark:bg-stone-700 dark:text-stone-300 dark:border-stone-600' }
  }[estado] || { label: estado, className: '' };
  return (
    <span className={`chip ${map.className} ${grande ? 'text-sm px-3 py-1' : ''}`}>
      {map.label}
    </span>
  );
}

function ModalCambiarCredito({ cliente, onCancel, onSave }) {
  const [estado, setEstado] = useState(cliente.estadoCredito || 'sin_credito');
  const [monto, setMonto] = useState(cliente.montoAprobado || 0);
  const [riesgo, setRiesgo] = useState(cliente.nivelRiesgo || '');
  const [quien, setQuien] = useState(cliente.quienAprueba || '');
  const [docsAlDia, setDocsAlDia] = useState(cliente.documentosAlDia || false);
  const [vencimiento, setVencimiento] = useState(cliente.fechaVencimientoCredito || '');
  const [motivo, setMotivo] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr('');
    if (!motivo.trim()) return setErr('Debes escribir el motivo del cambio (queda en audit)');
    setBusy(true);
    const cambios = {
      estadoCredito: estado,
      montoAprobado: estado === 'al_dia' ? (Number(monto) || 0) : null,
      nivelRiesgo: riesgo || null,
      quienAprueba: quien || null,
      documentosAlDia: docsAlDia,
      fechaVencimientoCredito: vencimiento || null
    };
    const res = await onSave(cambios, motivo);
    setBusy(false);
    if (!res.ok) setErr(res.error || 'No se pudo guardar');
  };

  return (
    <Modal open onClose={onCancel} title="Cambiar condiciones de crédito" subtitle="El cambio queda en audit log con quién, cuándo y por qué">
      <div className="space-y-4">
        <Fld label="Estado del crédito" required>
          <select value={estado} onChange={(e) => setEstado(e.target.value)} className="input">
            {ESTADOS_CREDITO.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
          </select>
        </Fld>
        {estado === 'al_dia' && (
          <Fld label="Monto aprobado" required>
            <InputMoney value={monto} onChange={setMonto} />
          </Fld>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Nivel de riesgo">
            <select value={riesgo} onChange={(e) => setRiesgo(e.target.value)} className="input">
              <option value="">—</option>
              {NIVELES_RIESGO.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Fld>
          <Fld label="Quién aprueba">
            <select value={quien} onChange={(e) => setQuien(e.target.value)} className="input">
              <option value="">—</option>
              {QUIENES_APRUEBAN.map((q) => <option key={q} value={q}>{q}</option>)}
            </select>
          </Fld>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Vigente hasta">
            <input type="date" value={vencimiento} onChange={(e) => setVencimiento(e.target.value)} className="input" />
          </Fld>
          <Fld label="Documentos al día">
            <label className="flex items-center gap-2 text-sm cursor-pointer pt-2">
              <input type="checkbox" checked={docsAlDia} onChange={(e) => setDocsAlDia(e.target.checked)} />
              <span>Sí</span>
            </label>
          </Fld>
        </div>
        <Fld label="Motivo del cambio" required hint="Queda en el historial">
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={2}
            placeholder="ej. Cliente solicita aumento de cupo · Suspende por falta de pago de FV-2-XXX"
            className="input resize-none"
          />
        </Fld>

        {err && <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-xs text-red-800 dark:text-red-300">{err}</div>}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <button onClick={onCancel} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={busy || !motivo.trim()}>
            {busy ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
