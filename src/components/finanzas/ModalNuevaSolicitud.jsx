import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, FileText, Loader2, Plus, Upload, X, Zap } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { InputMoney } from '../shared/InputMoney.jsx';
import { crearSolicitud, subirCotizacionProveedor } from '../../data/gastos.js';
import { fetchProveedoresAprobados } from '../../data/proveedores.js';
import { UMBRAL_APROBACION_GERENCIA } from '../../constants.js';

const CATEGORIAS = [
  'Materia prima',
  'Transporte',
  'Mano de obra (evento)',
  'Decoración / floristería',
  'Alquileres externos',
  'Servicios públicos',
  'Arriendo',
  'Salarios',
  'Honorarios',
  'Software / suscripciones',
  'Marketing',
  'Impuestos / DIAN',
  'Comisiones bancarias / GMF',
  'Mantenimiento',
  'Otros'
];

const HOY = new Date().toISOString().slice(0, 10);

export function ModalNuevaSolicitud({ open, onClose, currentUser, events, onCreada, fechaInicial }) {
  const [datos, setDatos] = useState({
    concepto: '',
    descripcion: '',
    proveedorId: '',
    proveedorNombre: '',
    proveedorNit: '',
    solicitadoPor: '',
    monto: 0,
    categoria: '',
    centroCostosTipo: 'GENERAL',
    cotizacionId: '',
    urgente: false,
    fechaNecesaria: '',
    observacionesSolicitante: ''
  });
  const [archivo, setArchivo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [proveedores, setProveedores] = useState([]);

  const set = (patch) => setDatos((p) => ({ ...p, ...patch }));

  // Al abrir desde un día del calendario, prellenamos la fecha de pago.
  useEffect(() => {
    if (open && fechaInicial) set({ fechaNecesaria: fechaInicial });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fechaInicial]);

  // Cargar proveedores aprobados para elegirlos (alta una sola vez).
  useEffect(() => {
    if (open) fetchProveedoresAprobados().then(setProveedores);
  }, [open]);

  // Al elegir un proveedor del maestro, prellenamos nombre y NIT.
  const elegirProveedor = (id) => {
    const p = proveedores.find((x) => x.id === id);
    if (p) set({ proveedorId: p.id, proveedorNombre: p.nombre, proveedorNit: p.nit });
    else set({ proveedorId: '', proveedorNombre: '', proveedorNit: '' });
  };

  const eventosVendidos = useMemo(
    () => (events || [])
      .filter((e) => e.estado === 'VENDIDO')
      .sort((a, b) => (b.fechaEvento || '') < (a.fechaEvento || '') ? -1 : 1)
      .slice(0, 50),
    [events]
  );

  const handleArchivo = (file) => {
    if (!file) return setArchivo(null);
    if (file.size > 10 * 1024 * 1024) { setErr('El archivo no puede pesar más de 10 MB'); return; }
    setErr('');
    setArchivo(file);
  };
  const { isOver, dropProps } = useFileDrop((f) => handleArchivo(f), { accept: '' });

  const handleSubmit = async () => {
    setErr('');
    if (!datos.concepto.trim()) { setErr('El concepto es obligatorio'); return; }
    if (!Number(datos.monto) || Number(datos.monto) <= 0) { setErr('El monto debe ser mayor a cero'); return; }
    if (datos.centroCostosTipo === 'EVENTO' && !datos.cotizacionId) {
      setErr('Selecciona la cotización del evento'); return;
    }

    setBusy(true);
    const res = await crearSolicitud(datos, currentUser);
    if (!res?.ok) {
      setBusy(false);
      setErr(res?.error || 'No se pudo crear la solicitud');
      return;
    }

    // Si trae archivo, subirlo
    if (archivo) {
      const up = await subirCotizacionProveedor(res.data.id, archivo);
      if (!up?.ok) {
        toast.warning('Solicitud creada, pero la cotización del proveedor no se subió', {
          description: up?.error
        });
      }
    }

    setBusy(false);
    toast.success(`Solicitud ${res.data.numero} creada`, {
      description: Number(datos.monto) > UMBRAL_APROBACION_GERENCIA
        ? 'Requiere aprobación de CAC + Gerencia'
        : 'En espera de aprobación CAC'
    });
    if (onCreada) await onCreada();
  };

  const requiereGerencia = Number(datos.monto) > UMBRAL_APROBACION_GERENCIA;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Plus className="w-5 h-5 text-brand" />
          Nueva solicitud de compra/gasto
        </span>
      }
      subtitle={`Solicitada por ${currentUser?.nombre || 'tú'}`}
    >
      <div className="space-y-3 p-1">
        <div className="card p-3 bg-surface-sunken/40 text-[11px] text-fg-muted">
          <strong className="text-fg">🔒 Flujo anti-fraude:</strong> tu solicitud pasará por aprobación
          de CAC{requiereGerencia ? ' + Gerencia (porque supera $10.000.000)' : ''} antes de ser programada
          y pagada por Financiera. Cada paso queda firmado y nadie puede aprobar lo que él mismo creó.
        </div>

        <Fld label="Concepto" hint="Qué se compra o qué gasto es">
          <input
            type="text"
            value={datos.concepto}
            onChange={(e) => set({ concepto: e.target.value })}
            placeholder="Ej. 100 sillas adicionales para evento del 15-jul"
            className="input"
            autoFocus
          />
        </Fld>

        <Fld label="Proveedor" hint={proveedores.length ? 'Elige un proveedor aprobado, o escríbelo manualmente' : 'No hay proveedores aprobados aún; escríbelo manualmente o créalo en Proveedores'}>
          <select
            value={datos.proveedorId || '__manual__'}
            onChange={(e) => elegirProveedor(e.target.value === '__manual__' ? '' : e.target.value)}
            className="input"
          >
            <option value="__manual__">— Escribir manualmente —</option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}{p.nit ? ` · ${p.nit}` : ''}{p.categoria ? ` · ${p.categoria}` : ''}
              </option>
            ))}
          </select>
        </Fld>

        {datos.proveedorId ? (
          <div className="flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-lg p-2">
            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
            Proveedor aprobado: <strong>{datos.proveedorNombre}</strong>{datos.proveedorNit ? ` · ${datos.proveedorNit}` : ''}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            <Fld label="Proveedor (nombre)">
              <input
                type="text"
                value={datos.proveedorNombre}
                onChange={(e) => set({ proveedorNombre: e.target.value })}
                placeholder="Razón social o persona"
                className="input"
              />
            </Fld>
            <Fld label="NIT / CC del proveedor" hint="Opcional">
              <input
                type="text"
                value={datos.proveedorNit}
                onChange={(e) => set({ proveedorNit: e.target.value })}
                placeholder="900.123.456-7"
                className="input"
              />
            </Fld>
          </div>
        )}

        <Fld label="Solicitado por" hint="¿Quién pidió esta compra? Ej. el comercial del evento">
          <input
            type="text"
            value={datos.solicitadoPor}
            onChange={(e) => set({ solicitadoPor: e.target.value })}
            placeholder="Ej. Ana Gómez (comercial) · evento del 15-jul"
            className="input"
          />
        </Fld>

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Monto a pagar">
            <InputMoney value={datos.monto} onChange={(v) => set({ monto: v })} placeholder="$0" />
          </Fld>
          <Fld label="Categoría">
            <select
              value={datos.categoria}
              onChange={(e) => set({ categoria: e.target.value })}
              className="input"
            >
              <option value="">— Selecciona —</option>
              {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Fld>
        </div>

        <Fld label="Centro de costos" hint="¿Aplica a un evento específico o es gasto general?">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => set({ centroCostosTipo: 'GENERAL', cotizacionId: '' })}
              className={`p-2 rounded-lg border text-[12px] font-medium transition ${
                datos.centroCostosTipo === 'GENERAL'
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border hover:border-border-strong'
              }`}
            >
              Gasto general
            </button>
            <button
              type="button"
              onClick={() => set({ centroCostosTipo: 'EVENTO' })}
              className={`p-2 rounded-lg border text-[12px] font-medium transition ${
                datos.centroCostosTipo === 'EVENTO'
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border hover:border-border-strong'
              }`}
            >
              Asociado a un evento
            </button>
          </div>
        </Fld>

        {datos.centroCostosTipo === 'EVENTO' && (
          <Fld label="Evento (cotización)">
            <select
              value={datos.cotizacionId}
              onChange={(e) => set({ cotizacionId: e.target.value })}
              className="input"
            >
              <option value="">— Selecciona un evento vendido —</option>
              {eventosVendidos.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.numeroEvento}-{ev.version} · {ev.razonSocial} · {ev.fechaEvento || 'sin fecha'}
                </option>
              ))}
            </select>
          </Fld>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Fecha en que se necesita el pago">
            <input
              type="date"
              value={datos.fechaNecesaria}
              min={HOY}
              onChange={(e) => set({ fechaNecesaria: e.target.value })}
              className="input"
            />
          </Fld>
          <Fld label="¿Es urgente?" hint="Marca si no puede esperar al viernes">
            <label className="flex items-center gap-2 p-2 rounded-lg border border-border cursor-pointer hover:border-border-strong">
              <input
                type="checkbox"
                checked={datos.urgente}
                onChange={(e) => set({ urgente: e.target.checked })}
              />
              <Zap className="w-4 h-4 text-red-600 dark:text-red-400" />
              <span className="text-[12px]">Pago urgente fuera de calendario</span>
            </label>
          </Fld>
        </div>

        <Fld label="Descripción (opcional)" hint="Para qué se necesita, contexto adicional">
          <textarea
            value={datos.descripcion}
            onChange={(e) => set({ descripcion: e.target.value })}
            rows={2}
            className="input resize-none"
          />
        </Fld>

        <Fld label="Cotización del proveedor" hint="PDF / foto del precio que dio el proveedor (recomendado)">
          {!archivo ? (
            <label className="block" {...dropProps}>
              <input type="file" accept="image/*,application/pdf" onChange={(e) => handleArchivo(e.target.files?.[0])} className="hidden" />
              <div className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition ${
                isOver ? 'border-brand bg-brand/5 ring-2 ring-brand/30' : 'border-border hover:border-brand/50'
              }`}>
                <Upload className="w-6 h-6 mx-auto text-fg-subtle mb-1" />
                <div className="text-[11px] font-semibold">{isOver ? 'Suelta el archivo aquí' : 'Subir o arrastrar archivo'}</div>
                <div className="text-[10px] text-fg-subtle">PDF, JPG, PNG · máx 10MB</div>
              </div>
            </label>
          ) : (
            <div className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-surface-sunken/40">
              <div className="flex items-center gap-2 text-[12px] min-w-0">
                <FileText className="w-3.5 h-3.5 text-fg-muted flex-shrink-0" />
                <span className="truncate">{archivo.name}</span>
                <span className="text-fg-subtle text-[10px] flex-shrink-0">({(archivo.size / 1024).toFixed(0)} KB)</span>
              </div>
              <button type="button" onClick={() => setArchivo(null)} className="text-fg-muted hover:text-red-600">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </Fld>

        <Fld label="Notas para el aprobador (opcional)">
          <textarea
            value={datos.observacionesSolicitante}
            onChange={(e) => set({ observacionesSolicitante: e.target.value })}
            rows={2}
            placeholder="Ej. comparé con otros 2 proveedores, este es el más económico."
            className="input resize-none"
          />
        </Fld>

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-[12px] text-red-800 dark:text-red-300">
            {err}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleSubmit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {busy ? 'Creando...' : 'Crear solicitud'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
