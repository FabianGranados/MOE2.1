import { useEffect, useState } from 'react';
import {
  ArrowLeft, Building2, Calendar, CheckCircle2, ExternalLink, FileText,
  History, Mail, Phone, Plus, ShieldCheck, Trash2, Upload, User, UserCheck, UserPlus, XCircle
} from 'lucide-react';
import { toast } from 'sonner';
import { Fld } from '../shared/Fld.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { Modal } from '../shared/Modal.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { fmtFechaCorta, fmtFechaLarga, money } from '../../utils/format.js';
import { TIPOS_DOCUMENTO } from '../../data/clientes.js';
import { fetchComercialesDisponibles } from '../../data/pedidos.js';
import { ModalInvitarPortal } from './ModalInvitarPortal.jsx';
import { CarteraClienteSection } from './CarteraClienteSection.jsx';

const ROLES_PUEDE_INVITAR_PORTAL = new Set([
  'gerencia_general',
  'direccion_comercial',
  'asesor_comercial'
]);

// Sólo Dirección Comercial y Gerencia asignan el comercial a cargo (cabecera).
const ROLES_PUEDE_CABECERA = new Set([
  'gerencia_general',
  'direccion_comercial'
]);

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

export function ClienteDetalle({ cliente, currentUser, onClose, onUpdate, fetchHistorialCredito, clientesApi }) {
  const [historial, setHistorial] = useState([]);
  const [documentos, setDocumentos] = useState([]);
  const [showCambiarCredito, setShowCambiarCredito] = useState(false);
  const [tipoSubir, setTipoSubir] = useState(null);
  const [showInvitarPortal, setShowInvitarPortal] = useState(false);
  // Cabecera (comercial a cargo)
  const [cabeceraId, setCabeceraId] = useState(cliente?.asesorId || null);
  const [comerciales, setComerciales] = useState([]);
  const [showCambiarCabecera, setShowCambiarCabecera] = useState(false);

  const refreshDocs = async () => {
    if (clientesApi?.fetchDocumentos && cliente?.id) {
      const docs = await clientesApi.fetchDocumentos(cliente.id);
      setDocumentos(docs);
    }
  };

  const refreshHistorial = () => {
    if (fetchHistorialCredito && cliente?.id) {
      fetchHistorialCredito(cliente.id).then(setHistorial).catch(() => {});
    }
  };

  useEffect(() => {
    refreshHistorial();
    refreshDocs();
    fetchComercialesDisponibles().then(setComerciales).catch(() => {});
    setCabeceraId(cliente?.asesorId || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cliente?.id, fetchHistorialCredito]);

  const puedeCambiarCredito = ROLES_PUEDE_CAMBIAR_CREDITO.has(currentUser?.rol);
  const puedeSubirDocs = ['gerencia_general', 'direccion_comercial', 'asistente_contable', 'contador_externo', 'coord_admin_control', 'coord_admin_financiero'].includes(currentUser?.rol);
  const puedeInvitarPortal = ROLES_PUEDE_INVITAR_PORTAL.has(currentUser?.rol);
  const puedeCabecera = ROLES_PUEDE_CABECERA.has(currentUser?.rol);
  const nombreCabecera = comerciales.find((c) => c.id === cabeceraId)?.nombre || (cabeceraId ? '—' : null);

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-4 flex items-center gap-3 flex-wrap">
        <button onClick={onClose} className="btn-icon flex-shrink-0">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-semibold tracking-tight truncate">{cliente.razonSocial}</h1>
          <p className="text-xs text-fg-muted font-mono">{cliente.tipoDoc} {cliente.numeroDoc}</p>
        </div>
        {puedeInvitarPortal && (
          <button
            onClick={() => setShowInvitarPortal(true)}
            className="btn-primary text-[12px] flex-shrink-0"
            title="Crear acceso al portal del cliente"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Invitar al portal
          </button>
        )}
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

      {/* Comercial a cargo (cabecera) */}
      <Card className="mb-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1">Comercial a cargo</div>
            {nombreCabecera ? (
              <div className="flex items-center gap-2 text-sm font-semibold">
                <UserCheck className="w-4 h-4 text-emerald-600" /> {nombreCabecera}
              </div>
            ) : (
              <div className="text-sm text-fg-muted italic">Sin asignar · sus pedidos caen al pozo común</div>
            )}
            <div className="text-[11px] text-fg-muted mt-1">
              Define a quién se rutean automáticamente los pedidos de este cliente.
            </div>
          </div>
          {puedeCabecera && (
            <button onClick={() => setShowCambiarCabecera(true)} className="btn-dark">
              <UserCheck className="w-3.5 h-3.5" /> {cabeceraId ? 'Cambiar' : 'Asignar'}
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

      {/* Cartera del cliente (cuentas por cobrar + registrar pago) */}
      <div className="mb-4">
        <CarteraClienteSection cliente={cliente} currentUser={currentUser} />
      </div>

      {/* Documentos */}
      <Card title="Documentos del cliente" icon={FileText} className="mb-4">
        <div className="space-y-2">
          {TIPOS_DOCUMENTO.map((t) => {
            const docs = documentos.filter((d) => d.tipo === t.key);
            const ultimo = docs[0]; // ya vienen ordenados desc por subido_en
            return (
              <DocumentoSlot
                key={t.key}
                tipo={t}
                ultimo={ultimo}
                documentos={docs}
                puedeSubir={puedeSubirDocs}
                onSubir={() => setTipoSubir(t.key)}
                onVer={async (doc) => {
                  if (!clientesApi?.urlFirmadaDocumento) return;
                  const url = await clientesApi.urlFirmadaDocumento(doc.rutaStorage);
                  if (url) window.open(url, '_blank');
                }}
                onBorrar={async (doc) => {
                  if (!clientesApi?.borrarDocumento) return;
                  if (!window.confirm(`¿Borrar ${doc.nombreArchivo}?`)) return;
                  await clientesApi.borrarDocumento(doc.id, doc.rutaStorage);
                  await refreshDocs();
                }}
              />
            );
          })}
        </div>
      </Card>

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

      {tipoSubir && (
        <ModalSubirDocumento
          tipo={TIPOS_DOCUMENTO.find((t) => t.key === tipoSubir)}
          onCancel={() => setTipoSubir(null)}
          onUpload={async (file, opts) => {
            const res = await clientesApi.subirDocumento(cliente.id, tipoSubir, file, opts, currentUser);
            if (res.ok) {
              await refreshDocs();
              setTipoSubir(null);
            }
            return res;
          }}
        />
      )}

      {showInvitarPortal && (
        <ModalInvitarPortal
          open={showInvitarPortal}
          onClose={() => setShowInvitarPortal(false)}
          cliente={cliente}
        />
      )}

      {showCambiarCabecera && (
        <ModalCambiarCabecera
          cabeceraId={cabeceraId}
          comerciales={comerciales}
          onCancel={() => setShowCambiarCabecera(false)}
          onSave={async (nuevoId) => {
            const res = await clientesApi.asignarCabecera(
              cliente.id,
              {
                asesorId: nuevoId || null,
                asesorNombre: comerciales.find((c) => c.id === nuevoId)?.nombre || '(sin asignar)',
                anteriorNombre: nombreCabecera || '(sin asignar)'
              },
              currentUser
            );
            if (res.ok) {
              setCabeceraId(nuevoId || null);
              setShowCambiarCabecera(false);
              refreshHistorial();
              toast.success('Comercial a cargo actualizado');
            } else {
              toast.error('No se pudo asignar', { description: res.error });
            }
            return res;
          }}
        />
      )}
    </div>
  );
}

// =====================================================================
// Modal para asignar/cambiar el comercial a cargo (cabecera)
// =====================================================================
function ModalCambiarCabecera({ cabeceraId, comerciales, onCancel, onSave }) {
  const [sel, setSel] = useState(cabeceraId || '');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    await onSave(sel || null);
    setBusy(false);
  };

  return (
    <Modal open onClose={onCancel} size="sm" title="Comercial a cargo" subtitle="Sus pedidos se rutearán a esta persona. Queda en el historial.">
      <div className="space-y-4">
        <Fld label="Asignar a">
          <select value={sel} onChange={(e) => setSel(e.target.value)} className="input">
            <option value="">Sin asignar (pozo común)</option>
            {comerciales.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </Fld>
        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <button onClick={onCancel} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={busy}>
            {busy ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// =====================================================================
// Slot por tipo de documento — muestra el último subido + permite subir nuevo
// =====================================================================
function DocumentoSlot({ tipo, ultimo, documentos, puedeSubir, onSubir, onVer, onBorrar }) {
  const vencido = ultimo?.fechaVigencia && new Date(ultimo.fechaVigencia) < new Date();

  return (
    <div className="border border-border rounded-lg p-3">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm">{tipo.label}</span>
            {ultimo ? (
              vencido ? (
                <span className="chip bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300">
                  <XCircle className="w-3 h-3" /> Vencido
                </span>
              ) : (
                <span className="chip bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" /> Vigente
                </span>
              )
            ) : (
              <span className="chip bg-stone-200 text-stone-700 border-stone-300 dark:bg-stone-700 dark:text-stone-300">
                Sin subir
              </span>
            )}
          </div>
          <div className="text-[11px] text-fg-muted mt-0.5">{tipo.ayuda}</div>
          {ultimo && (
            <div className="text-[11px] text-fg-muted mt-1">
              📄 <span className="font-mono">{ultimo.nombreArchivo}</span>
              {' · '}subido por <strong>{ultimo.subidoPorNombre || '—'}</strong>
              {' · '}{fmtFechaCorta(ultimo.subidoEn)}
              {ultimo.fechaVigencia && (
                <>{' · vence '}{fmtFechaCorta(ultimo.fechaVigencia)}</>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1 flex-shrink-0">
          {ultimo && (
            <>
              <button onClick={() => onVer(ultimo)} className="btn-icon text-emerald-600" title="Ver / Descargar">
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              {puedeSubir && (
                <button onClick={() => onBorrar(ultimo)} className="btn-icon hover:text-red-600" title="Borrar">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
          {puedeSubir && (
            <button onClick={onSubir} className="btn-icon hover:bg-brand/10 hover:text-brand" title="Subir nuevo">
              <Upload className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {documentos.length > 1 && (
        <div className="mt-2 pt-2 border-t border-border">
          <div className="text-[10px] text-fg-subtle mb-1">Versiones anteriores ({documentos.length - 1})</div>
          <ul className="space-y-1">
            {documentos.slice(1).map((d) => (
              <li key={d.id} className="text-[11px] text-fg-muted flex items-center justify-between gap-2">
                <span className="truncate">📄 {d.nombreArchivo} · {fmtFechaCorta(d.subidoEn)}</span>
                <div className="flex gap-1 flex-shrink-0">
                  <button onClick={() => onVer(d)} className="text-emerald-600 hover:underline">ver</button>
                  {puedeSubir && (
                    <button onClick={() => onBorrar(d)} className="text-red-600 hover:underline">borrar</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// Modal para subir documento
// =====================================================================
function ModalSubirDocumento({ tipo, onCancel, onUpload }) {
  const [file, setFile] = useState(null);
  const [fechaVigencia, setFechaVigencia] = useState('');
  const [notas, setNotas] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Documentos aceptan PDF además de imágenes → sin filtro de tipo
  const { isOver, dropProps } = useFileDrop((f) => { setFile(f); setErr(''); }, { accept: '' });

  const submit = async () => {
    setErr('');
    if (!file) return setErr('Selecciona un archivo');
    if (file.size > 10 * 1024 * 1024) return setErr('El archivo no puede pesar más de 10 MB');
    setBusy(true);
    const res = await onUpload(file, {
      fechaVigencia: fechaVigencia || null,
      notas: notas || null
    });
    setBusy(false);
    if (!res.ok) setErr(res.error || 'No se pudo subir el archivo');
  };

  return (
    <Modal open onClose={onCancel} title={`Subir ${tipo?.label || 'documento'}`} subtitle={tipo?.ayuda}>
      <div className="space-y-4">
        <Fld label="Archivo" required hint="PDF, JPG o PNG · máx 10 MB">
          <div
            {...dropProps}
            className={`rounded-xl border-2 border-dashed p-2 transition ${
              isOver ? 'border-brand bg-brand/5 ring-2 ring-brand/30' : 'border-border'
            }`}
          >
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="input"
            />
            <div className="text-[10px] text-fg-subtle text-center mt-1.5">
              {isOver ? 'Suelta el archivo aquí' : 'o arrastra el archivo aquí'}
            </div>
          </div>
          {file && (
            <div className="mt-2 text-[11px] text-fg-muted">
              📄 {file.name} · {(file.size / 1024).toFixed(0)} KB
            </div>
          )}
        </Fld>

        {tipo?.vence && (
          <Fld label="Fecha de vigencia" hint="Hasta cuándo es válido este documento">
            <input
              type="date"
              value={fechaVigencia}
              onChange={(e) => setFechaVigencia(e.target.value)}
              className="input"
            />
          </Fld>
        )}

        <Fld label="Notas (opcional)">
          <input
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="ej. Versión actualizada después de cambio de dirección"
            className="input"
          />
        </Fld>

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-xs text-red-800 dark:text-red-300">
            {err}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <button onClick={onCancel} className="btn-ghost" disabled={busy}>Cancelar</button>
          <button onClick={submit} className="btn-primary" disabled={busy || !file}>
            <Upload className="w-3.5 h-3.5" /> {busy ? 'Subiendo...' : 'Subir documento'}
          </button>
        </div>
      </div>
    </Modal>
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
