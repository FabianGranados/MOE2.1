import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle, AlertTriangle, Building2, Calendar, CheckCircle2, ChevronRight,
  Clock, ExternalLink, FileText, Loader2, Receipt, ShieldCheck, ShoppingCart, ThumbsUp,
  User, X, XCircle, Zap
} from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { Confirm } from '../shared/Confirm.jsx';
import { money, fmtFechaCorta, fmtFechaLarga } from '../../utils/format.js';
import { BANCOS } from '../../constants.js';
import {
  fetchAprobacionesBySolicitud, registrarAprobacion, siguienteAccion,
  subirComprobantePago, subirFacturaProveedor
} from '../../data/gastos.js';
import { descargarOrdenTrabajoPDF } from './pdfOrdenTrabajo.js';
import { ESTADO_META } from './GastosView.jsx';
import { Download } from 'lucide-react';

const TIPOS_PASO = [
  { tipo: 'revision_contabilidad', label: 'Revisión contabilidad',  Icon: Building2 },
  { tipo: 'aprobacion_cac',        label: 'Aprobación CAC',        Icon: ShieldCheck },
  { tipo: 'aprobacion_gerencia',   label: 'Aprobación Gerencia',   Icon: ShieldCheck },
  { tipo: 'programacion_pago',     label: 'Programación pago',     Icon: Calendar },
  { tipo: 'verificacion_pre_pago', label: 'Verificación pre-pago', Icon: ShieldCheck },
  { tipo: 'ejecucion_pago',        label: 'Ejecución del pago',    Icon: ShoppingCart },
  { tipo: 'conciliacion',          label: 'Conciliación banco',    Icon: CheckCircle2 }
];

const HOY = new Date().toISOString().slice(0, 10);

export function ModalDetalleGasto({ open, onClose, solicitud, currentUser, onReload, onAnular }) {
  const [aprobaciones, setAprobaciones] = useState([]);
  const [observaciones, setObservaciones] = useState('');
  const [fechaPago, setFechaPago] = useState('');
  const [banco, setBanco] = useState('');
  const [referenciaPago, setReferenciaPago] = useState('');
  const [comprobante, setComprobante] = useState(null);
  const [checkProv, setCheckProv] = useState({ rut: false, camara: false, tributario: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirmAnular, setConfirmAnular] = useState(false);
  const tomarComprobante = (f) => {
    if (f && f.size > 10 * 1024 * 1024) { setErr('Máx 10 MB'); return; }
    setComprobante(f || null);
  };
  const { isOver, dropProps } = useFileDrop((f) => tomarComprobante(f), { accept: '' });

  const reload = async () => {
    if (!solicitud?.id) return;
    const aprobs = await fetchAprobacionesBySolicitud(solicitud.id);
    setAprobaciones(aprobs);
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitud?.id]);

  if (!solicitud) return null;
  const meta = ESTADO_META[solicitud.estado] || ESTADO_META.pendiente_aprobacion;
  const siguiente = siguienteAccion(solicitud, aprobaciones);
  const tieneOTAprobada = aprobaciones.some((a) => a.tipo === 'aprobacion_cac' && a.resultado === 'aprobado')
    && (Number(solicitud.monto) <= 2_000_000 ||
        aprobaciones.some((a) => a.tipo === 'aprobacion_gerencia' && a.resultado === 'aprobado'));
  const meAplica = siguiente && siguiente.rolesPermitidos.includes(currentUser?.rol) && solicitud.solicitanteId !== currentUser?.id;
  const requiereGerencia = Number(solicitud.monto) > 2_000_000;
  const puedeAnular = ['pendiente_aprobacion', 'aprobada', 'programada', 'lista_para_pagar'].includes(solicitud.estado);

  const handleAccion = async (resultado) => {
    setErr('');
    if (resultado === 'rechazado' && !observaciones.trim()) {
      setErr('Indica el motivo del rechazo');
      return;
    }
    if (siguiente?.tipo === 'programacion_pago' && resultado === 'aprobado') {
      if (!fechaPago) { setErr('Indica la fecha de pago programada'); return; }
      if (!banco) { setErr('Indica desde qué cuenta se va a pagar'); return; }
    }
    if (siguiente?.tipo === 'ejecucion_pago' && resultado === 'aprobado' && !comprobante) {
      setErr('Sube la foto/PDF del comprobante del pago — sin él no se puede ejecutar.');
      return;
    }
    if (siguiente?.tipo === 'revision_contabilidad' && resultado === 'aprobado') {
      if (!solicitud.cotizacionProveedorUrl) {
        setErr('No hay cotización del proveedor adjunta. Pídela al solicitante antes de validar.');
        return;
      }
      if (!checkProv.rut || !checkProv.camara || !checkProv.tributario) {
        setErr('Marca las tres verificaciones del proveedor antes de aprobar.');
        return;
      }
    }

    // Para la revisión de contabilidad, dejamos constancia de qué se verificó.
    let obsFinal = observaciones;
    if (siguiente?.tipo === 'revision_contabilidad' && resultado === 'aprobado') {
      obsFinal = `Proveedor validado: RUT ✓ · Cámara de Comercio ✓ · Estado tributario ✓${observaciones ? ` — ${observaciones}` : ''}`;
    }

    setBusy(true);

    // Si es ejecución, primero subir el comprobante
    if (siguiente?.tipo === 'ejecucion_pago' && resultado === 'aprobado' && comprobante) {
      const up = await subirComprobantePago(solicitud.id, comprobante);
      if (!up?.ok) {
        setBusy(false);
        setErr(`No se pudo subir el comprobante: ${up?.error || 'error desconocido'}`);
        return;
      }
    }
    const res = await registrarAprobacion({
      solicitudId: solicitud.id,
      tipo: siguiente.tipo,
      resultado,
      observaciones: obsFinal,
      fecha: fechaPago || null,
      banco: banco || null,
      referencia: referenciaPago || null
    }, currentUser);
    setBusy(false);

    if (!res?.ok) {
      const mensajes = {
        ANTI_FRAUDE_SOLICITANTE: '🔒 No puedes aprobar una solicitud que tú mismo creaste.',
        ANTI_FRAUDE_DOBLE_ROL: '🔒 No puedes ejecutar el pago de algo que tú mismo aprobaste o programaste.'
      };
      setErr(mensajes[res?.error] || res?.error || 'No se pudo registrar');
      return;
    }
    toast.success(resultado === 'aprobado' ? 'Aprobación registrada' : 'Solicitud rechazada');
    setObservaciones('');
    setFechaPago('');
    setBanco('');
    setReferenciaPago('');
    setComprobante(null);
    setCheckProv({ rut: false, camara: false, tributario: false });
    if (onReload) await onReload();
    await reload();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2 truncate">
          <ShoppingCart className="w-5 h-5 text-brand flex-shrink-0" />
          <span className="truncate">{solicitud.concepto}</span>
        </span>
      }
      subtitle={`${solicitud.numero}`}
    >
      <div className="space-y-4 p-1">
        {/* Banner: OT lista para descargar */}
        {tieneOTAprobada && (
          <div className="card p-3 border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-between gap-2 flex-wrap">
            <div className="text-[12px]">
              <strong className="text-emerald-700 dark:text-emerald-300">OT aprobada</strong>
              <span className="text-fg-muted"> · descargable para enviar al proveedor</span>
            </div>
            <button
              onClick={async () => {
                const res = await descargarOrdenTrabajoPDF(solicitud, aprobaciones);
                if (!res.ok) toast.error('No se pudo generar el PDF', { description: res.error });
              }}
              className="btn-primary text-[11px]"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar OT (PDF)
            </button>
          </div>
        )}
        {/* Estado + monto */}
        <div className="card p-3 bg-surface-sunken/40">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <div className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-block ${meta.color}`}>
                {meta.label}
              </div>
              {solicitud.urgente && (
                <span className="ml-2 text-[10px] font-bold text-red-600 dark:text-red-400 uppercase inline-flex items-center gap-0.5">
                  <Zap className="w-3 h-3" /> Urgente
                </span>
              )}
              {requiereGerencia && (
                <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30">
                  Requiere Gerencia
                </span>
              )}
            </div>
            <div className="text-right">
              <div className="text-[10px] text-fg-subtle uppercase tracking-wider">Monto</div>
              <div className="text-2xl font-bold tabular-nums">{money(solicitud.monto)}</div>
            </div>
          </div>
        </div>

        {/* Documentos (cotización proveedor, factura, comprobante) */}
        <DocumentosGasto solicitud={solicitud} />

        {/* Datos */}
        <div className="card p-3 space-y-1.5 text-[12px]">
          <Linea label="Concepto" valor={solicitud.concepto} bold />
          {solicitud.descripcion && <Linea label="Descripción" valor={solicitud.descripcion} />}
          {solicitud.proveedorNombre && (
            <Linea label="Proveedor" valor={`${solicitud.proveedorNombre}${solicitud.proveedorNit ? ` · ${solicitud.proveedorNit}` : ''}`} />
          )}
          {solicitud.solicitadoPor && <Linea label="Solicitado por" valor={solicitud.solicitadoPor} />}
          {solicitud.categoria && <Linea label="Categoría" valor={solicitud.categoria} />}
          <Linea label="Centro de costos" valor={solicitud.centroCostosTipo === 'EVENTO' ? `Evento ${solicitud.cotizacionId}` : 'Gasto general'} />
          {solicitud.fechaNecesaria && <Linea label="Necesario" valor={fmtFechaLarga(solicitud.fechaNecesaria)} />}
          <Linea label="Solicitante" valor={`${solicitud.solicitanteNombre} (${ROLES_TXT[solicitud.solicitanteRol] || solicitud.solicitanteRol})`} />
          <Linea label="Solicitado" valor={solicitud.creadoEn ? new Date(solicitud.creadoEn).toLocaleString('es-CO') : '—'} />
          {solicitud.observacionesSolicitante && (
            <Linea label="Notas del solicitante" valor={solicitud.observacionesSolicitante} />
          )}
          {solicitud.estado === 'programada' && solicitud.fechaPagoProgramada && (
            <Linea label="Pago programado" valor={`${fmtFechaLarga(solicitud.fechaPagoProgramada)}${solicitud.bancoOrigen ? ` · ${solicitud.bancoOrigen}` : ''}`} bold />
          )}
          {solicitud.estado === 'pagada' && solicitud.fechaPagoReal && (
            <Linea label="Pagado" valor={fmtFechaLarga(solicitud.fechaPagoReal)} bold />
          )}
        </div>

        {/* Timeline del flujo */}
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">
            Flujo y firmas
          </div>
          <Timeline aprobaciones={aprobaciones} solicitud={solicitud} requiereGerencia={requiereGerencia} />
        </div>

        {/* Acción si me corresponde */}
        {meAplica && siguiente && (
          <div className="card p-3 border-brand/40 bg-brand/5">
            <div className="flex items-center gap-2 mb-2 text-brand">
              <ThumbsUp className="w-4 h-4" />
              <strong className="text-[13px]">Tu acción: {siguiente.label}</strong>
            </div>

            {siguiente.tipo === 'revision_contabilidad' && (
              <div className="mb-2">
                <div className="text-[11px] text-fg-muted mb-2">
                  Antes de pasar a CAC, valida que el proveedor esté en regla. Revisa la
                  cotización en <strong>Documentos</strong> (arriba) y confirma:
                </div>
                <div className="space-y-1.5">
                  {[
                    { k: 'rut', label: 'RUT del proveedor verificado' },
                    { k: 'camara', label: 'Cámara de Comercio / existencia legal' },
                    { k: 'tributario', label: 'Estado tributario al día (no en lista negra / sanciones)' }
                  ].map((c) => (
                    <label key={c.k} className="flex items-center gap-2 p-2 rounded-lg border border-border cursor-pointer hover:border-border-strong text-[12px]">
                      <input
                        type="checkbox"
                        checked={checkProv[c.k]}
                        onChange={(e) => setCheckProv((p) => ({ ...p, [c.k]: e.target.checked }))}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {siguiente.tipo === 'programacion_pago' && (
              <div className="grid sm:grid-cols-2 gap-2 mb-2">
                <Fld label="Fecha programada">
                  <input
                    type="date"
                    value={fechaPago}
                    min={HOY}
                    onChange={(e) => setFechaPago(e.target.value)}
                    className="input"
                  />
                </Fld>
                <Fld label="Banco / cuenta">
                  <select value={banco} onChange={(e) => setBanco(e.target.value)} className="input">
                    <option value="">— Selecciona —</option>
                    {BANCOS.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </Fld>
              </div>
            )}

            {siguiente.tipo === 'ejecucion_pago' && (
              <>
                <Fld label="Referencia del pago" hint="N° transacción del banco">
                  <input
                    type="text"
                    value={referenciaPago}
                    onChange={(e) => setReferenciaPago(e.target.value)}
                    className="input"
                    placeholder="Ej. 1234567890"
                  />
                </Fld>
                <Fld label="Comprobante del pago" hint="Foto/PDF del soporte del banco (obligatorio)">
                  {!comprobante ? (
                    <label className="block" {...dropProps}>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        capture="environment"
                        onChange={(e) => tomarComprobante(e.target.files?.[0])}
                        className="hidden"
                      />
                      <div className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition ${
                        isOver ? 'border-brand bg-brand/5 ring-2 ring-brand/30' : 'border-border hover:border-brand/50'
                      }`}>
                        <FileText className="w-6 h-6 mx-auto text-fg-subtle mb-1" />
                        <div className="text-[11px] font-semibold">{isOver ? 'Suelta el archivo aquí' : 'Subir o arrastrar comprobante'}</div>
                        <div className="text-[10px] text-fg-subtle">PDF, JPG, PNG · máx 10MB</div>
                      </div>
                    </label>
                  ) : (
                    <div className="flex items-center justify-between p-2 rounded-lg border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10">
                      <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{comprobante.name}</span>
                      </div>
                      <button onClick={() => setComprobante(null)} className="text-fg-muted hover:text-red-600">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </Fld>
              </>
            )}

            <Fld label="Observaciones (opcional para aprobar, obligatorio para rechazar)">
              <textarea
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                rows={2}
                className="input resize-none"
                placeholder="Notas, motivo del rechazo, etc."
              />
            </Fld>

            {err && (
              <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2 mb-2">
                {err}
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => handleAccion('rechazado')}
                className="btn-ghost flex-1 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10"
                disabled={busy}
              >
                <XCircle className="w-4 h-4" />
                Rechazar
              </button>
              <button
                onClick={() => handleAccion('aprobado')}
                className="btn-primary flex-1 justify-center"
                disabled={busy}
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                Aprobar
              </button>
            </div>
          </div>
        )}

        {!meAplica && siguiente && (
          <div className="card p-3 bg-surface-sunken/40 text-[12px]">
            <div className="flex items-center gap-1.5 text-fg-muted">
              <Clock className="w-3.5 h-3.5" />
              Esperando: <strong className="text-fg">{siguiente.label}</strong>
            </div>
            <div className="text-[10px] text-fg-subtle mt-1">
              {solicitud.solicitanteId === currentUser?.id
                ? '🔒 Tú creaste esta solicitud, no puedes aprobarla. Está esperando a otro miembro del equipo.'
                : `Tu rol (${ROLES_TXT[currentUser?.rol] || currentUser?.rol}) no participa en este paso.`}
            </div>
          </div>
        )}

        {/* Anular */}
        {puedeAnular && !confirmAnular && (
          <div className="flex gap-2 pt-2">
            <button onClick={onClose} className="btn-ghost flex-1">Cerrar</button>
            <button
              onClick={() => setConfirmAnular(true)}
              className="btn-ghost text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10"
            >
              <X className="w-3.5 h-3.5" />
              Anular solicitud
            </button>
          </div>
        )}
        {!puedeAnular && (
          <div className="pt-2">
            <button onClick={onClose} className="btn-ghost w-full">Cerrar</button>
          </div>
        )}

        {confirmAnular && (
          <div className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5">
            <strong className="text-[12px] text-red-700 dark:text-red-300">¿Anular solicitud {solicitud.numero}?</strong>
            <Fld label="Motivo">
              <textarea
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                rows={2}
                className="input resize-none"
              />
            </Fld>
            <div className="flex gap-2 mt-2">
              <button onClick={() => { setConfirmAnular(false); setObservaciones(''); }} className="btn-ghost flex-1">Cancelar</button>
              <button
                onClick={async () => {
                  if (!observaciones.trim()) { setErr('Motivo obligatorio'); return; }
                  const ok = await onAnular(solicitud, observaciones.trim());
                  if (ok) onClose();
                }}
                className="btn-primary flex-1 justify-center bg-red-600 hover:bg-red-700"
              >
                Confirmar anulación
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------
function Timeline({ aprobaciones, solicitud, requiereGerencia }) {
  // Filtrar pasos aplicables según monto
  const pasos = TIPOS_PASO.filter((p) => p.tipo !== 'aprobacion_gerencia' || requiereGerencia);

  // Si la solicitud fue rechazada o anulada, sólo mostrar lo que pasó
  const cancelada = ['rechazada', 'anulada'].includes(solicitud.estado);

  return (
    <ol className="space-y-2">
      {pasos.map((p, i) => {
        const aprob = aprobaciones.find((a) => a.tipo === p.tipo);
        const aprobado = aprob && aprob.resultado === 'aprobado';
        const rechazado = aprob && aprob.resultado === 'rechazado';
        const { Icon } = p;

        return (
          <li key={p.tipo} className={`flex items-start gap-3 p-2.5 rounded-lg border ${
            aprobado ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10'
            : rechazado ? 'border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10'
            : cancelada ? 'border-stone-200 dark:border-stone-500/20 bg-stone-50 dark:bg-stone-500/5 opacity-60'
            : 'border-border bg-surface-sunken/40'
          }`}>
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold flex-shrink-0 ${
              aprobado ? 'bg-emerald-500 text-white'
              : rechazado ? 'bg-red-500 text-white'
              : 'bg-surface border border-border'
            }`}>
              {aprobado ? <CheckCircle2 className="w-4 h-4" /> : rechazado ? <XCircle className="w-4 h-4" /> : i + 1}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5 text-fg-muted" />
                <strong className="text-[12px]">{p.label}</strong>
              </div>
              {aprob ? (
                <div className="text-[11px] text-fg-muted mt-0.5">
                  {aprob.resultado === 'aprobado' ? '✓ ' : '✗ '}
                  {aprob.aprobadorNombre} ({ROLES_TXT[aprob.aprobadorRol] || aprob.aprobadorRol})
                  {aprob.creadoEn ? ` · ${new Date(aprob.creadoEn).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
                  {aprob.fecha && ` · ${fmtFechaCorta(aprob.fecha)}`}
                  {aprob.banco && ` · ${aprob.banco}`}
                  {aprob.observaciones && (
                    <div className="text-[11px] mt-0.5 italic">"{aprob.observaciones}"</div>
                  )}
                </div>
              ) : (
                <div className="text-[10px] text-fg-subtle mt-0.5">
                  {cancelada ? 'No completado' : 'Pendiente'}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------------
// Documentos de la solicitud (cotización proveedor, factura, comprobante)
// Prominentes para que CAC pueda revisar antes de aprobar.
// ---------------------------------------------------------------------
function esImagen(url = '') {
  const base = url.split('?')[0].toLowerCase();
  return /\.(png|jpe?g|webp|gif|heic|bmp)$/.test(base);
}

function DocumentosGasto({ solicitud }) {
  const docs = [
    {
      url: solicitud.cotizacionProveedorUrl,
      label: 'Cotización del proveedor',
      desc: 'Lo que cotizó el proveedor (revísalo antes de aprobar)',
      icon: FileText, principal: true
    },
    {
      url: solicitud.facturaProveedorUrl,
      label: 'Factura del proveedor',
      desc: 'Factura radicada con el N° de OT',
      icon: Receipt
    },
    {
      url: solicitud.comprobantePagoUrl,
      label: 'Comprobante del pago',
      desc: 'Soporte del banco',
      icon: CheckCircle2, ok: true
    }
  ].filter((d) => d.url);

  return (
    <div className="card p-3">
      <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">Documentos</div>
      {!solicitud.cotizacionProveedorUrl && (
        <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg p-2 mb-2">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          Sin cotización del proveedor adjunta. Pídela al solicitante antes de aprobar.
        </div>
      )}
      {docs.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-2">
          {docs.map((d) => <DocItem key={d.label} {...d} />)}
        </div>
      )}
    </div>
  );
}

function DocItem({ url, label, desc, icon: Icon, principal, ok }) {
  const img = esImagen(url);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`block rounded-lg border p-2.5 transition hover:border-brand/50 hover:bg-surface-sunken/40 ${
        principal ? 'border-brand/40 bg-brand/5 sm:col-span-2'
        : ok ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5'
        : 'border-border'
      }`}
    >
      <div className="flex items-center gap-2.5">
        {img ? (
          <img src={url} alt={label} className="w-12 h-12 rounded object-cover border border-border flex-shrink-0" />
        ) : (
          <div className="w-12 h-12 rounded bg-surface-sunken border border-border flex items-center justify-center flex-shrink-0">
            <Icon className={`w-5 h-5 ${ok ? 'text-emerald-500' : 'text-fg-muted'}`} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-semibold flex items-center gap-1">
            {label} <ExternalLink className="w-3 h-3 flex-shrink-0" />
          </div>
          {desc && <div className="text-[10px] text-fg-muted">{desc}</div>}
          {img && <div className="text-[10px] text-fg-subtle mt-0.5">Toca para ampliar</div>}
        </div>
      </div>
    </a>
  );
}

function Linea({ label, valor, bold }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-0.5">
      <div className="text-fg-muted">{label}</div>
      <div className={`col-span-2 ${bold ? 'font-bold' : ''}`}>{valor || '—'}</div>
    </div>
  );
}

const ROLES_TXT = {
  gerencia_general: 'Gerencia',
  direccion_comercial: 'Dir. Comercial',
  asesor_comercial: 'Asesor',
  coord_admin_control: 'CAC',
  coord_admin_financiero: 'Financiera',
  asistente_contable: 'Contabilidad',
  contador_externo: 'Contador',
  jefe_bodega: 'Bodega',
  coord_logistica: 'Logística'
};
