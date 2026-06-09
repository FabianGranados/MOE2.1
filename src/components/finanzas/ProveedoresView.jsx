import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Building2, CheckCircle2, ChevronRight, ExternalLink, FileText, Loader2,
  Plus, Search, ShieldCheck, Truck, Upload, X, XCircle
} from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { Confirm } from '../shared/Confirm.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { BANCOS } from '../../constants.js';
import {
  ESTADOS_PROVEEDOR, fetchProveedores, crearProveedor, actualizarProveedor,
  verificarProveedor, rechazarProveedor, cambiarEstadoProveedor, subirDocProveedor
} from '../../data/proveedores.js';

const CATEGORIAS_PROV = [
  'Materia prima', 'Transporte', 'Mano de obra (evento)', 'Decoración / floristería',
  'Alquileres externos', 'Servicios públicos', 'Software / suscripciones', 'Marketing',
  'Mantenimiento', 'Dotación / EPP', 'Ferretería', 'Otros'
];

const ROLES_GESTIONA = ['gerencia_general', 'coord_admin_control', 'coord_admin_financiero', 'asistente_contable', 'contador_externo'];

const TABS = [
  { key: 'aprobado', label: 'Aprobados' },
  { key: 'pendiente_verificacion', label: 'Por verificar' },
  { key: 'rechazado', label: 'Rechazados' },
  { key: 'inactivo', label: 'Inactivos' },
  { key: 'todos', label: 'Todos' }
];

export function ProveedoresView({ currentUser }) {
  const [proveedores, setProveedores] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState('aprobado');
  const [busqueda, setBusqueda] = useState('');
  const [activo, setActivo] = useState(null);     // proveedor abierto en modal
  const [creando, setCreando] = useState(false);

  const puedeGestionar = ROLES_GESTIONA.includes(currentUser?.rol);

  const reload = async () => {
    setCargando(true);
    setProveedores(await fetchProveedores());
    setCargando(false);
  };
  useEffect(() => { reload(); }, []);

  const stats = useMemo(() => ({
    aprobados: proveedores.filter((p) => p.estado === 'aprobado').length,
    pendientes: proveedores.filter((p) => p.estado === 'pendiente_verificacion').length
  }), [proveedores]);

  const visibles = useMemo(() => {
    let lista = tab === 'todos' ? proveedores : proveedores.filter((p) => p.estado === tab);
    if (busqueda) {
      const q = busqueda.toLowerCase();
      lista = lista.filter((p) => `${p.nombre} ${p.nit} ${p.categoria} ${p.contactoNombre}`.toLowerCase().includes(q));
    }
    return lista;
  }, [proveedores, tab, busqueda]);

  const abrirFresco = async (prov) => {
    // Tras una acción, recargar y refrescar el proveedor activo
    await reload();
    const fresh = (await fetchProveedores()).find((x) => x.id === prov.id);
    setActivo(fresh || null);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">Proveedores</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            Maestro de proveedores · se validan una sola vez (RUT, Cámara, cuenta) y quedan aprobados
          </p>
        </div>
        {puedeGestionar && (
          <button onClick={() => setCreando(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Nuevo proveedor
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBox label="Aprobados" valor={stats.aprobados} color="success" Icon={CheckCircle2} />
        <KpiBox label="Por verificar" valor={stats.pendientes} color="amber" Icon={ShieldCheck} />
      </div>

      <div className="flex items-center flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => {
          const count = t.key === 'pendiente_verificacion' ? stats.pendientes : null;
          const act = tab === t.key;
          return (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-2 text-[12px] font-semibold transition border-b-2 -mb-px flex items-center gap-1.5 ${
                act ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'}`}>
              {t.label}
              {count !== null && count > 0 && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${act ? 'bg-brand/15 text-brand' : 'bg-surface-sunken text-fg-muted'}`}>{count}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="relative max-w-md">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
        <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Nombre, NIT, categoría, contacto..."
          className="w-full pl-9 pr-3 py-1.5 rounded-full border border-border bg-surface text-[11px]" />
      </div>

      {cargando ? (
        <div className="card p-12 text-center">
          <Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" />
          <div className="text-[12px] text-fg-muted">Cargando proveedores...</div>
        </div>
      ) : visibles.length === 0 ? (
        <div className="card p-10 text-center">
          <Truck className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Sin proveedores para mostrar</div>
          <div className="text-xs text-fg-muted">
            {puedeGestionar ? 'Crea el primero con “Nuevo proveedor”.' : 'Aún no hay proveedores en esta vista.'}
          </div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {visibles.map((p) => <FilaProveedor key={p.id} p={p} onAbrir={() => setActivo(p)} />)}
        </div>
      )}

      {creando && (
        <ModalProveedor
          modo="crear"
          currentUser={currentUser}
          puedeGestionar={puedeGestionar}
          onClose={() => setCreando(false)}
          onGuardado={async () => { setCreando(false); await reload(); }}
        />
      )}

      {activo && (
        <ModalProveedor
          modo="detalle"
          proveedor={activo}
          currentUser={currentUser}
          puedeGestionar={puedeGestionar}
          onClose={() => setActivo(null)}
          onGuardado={() => abrirFresco(activo)}
          onCerrarTrasAccion={() => { reload(); setActivo(null); }}
        />
      )}
    </div>
  );
}

function FilaProveedor({ p, onAbrir }) {
  const meta = ESTADOS_PROVEEDOR[p.estado] || ESTADOS_PROVEEDOR.pendiente_verificacion;
  return (
    <button onClick={onAbrir} className="w-full text-left p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap">
      <div className={`w-2.5 h-2.5 rounded-full ${meta.dot} flex-shrink-0`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-0.5">
          <span className="text-[13px] font-semibold truncate">{p.nombre}</span>
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>{meta.label}</span>
        </div>
        <div className="text-[11px] text-fg-muted">
          {p.nit && `${p.nit} · `}{p.categoria || 'Sin categoría'}
          {p.banco && ` · ${p.banco}`}
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
    </button>
  );
}

// ---------------------------------------------------------------------
// Modal crear / detalle / verificar
// ---------------------------------------------------------------------
function ModalProveedor({ modo, proveedor, currentUser, puedeGestionar, onClose, onGuardado, onCerrarTrasAccion }) {
  const esDetalle = modo === 'detalle';
  const [editando, setEditando] = useState(!esDetalle);
  const [datos, setDatos] = useState(() => ({
    nombre: proveedor?.nombre || '', nit: proveedor?.nit || '', tipo: proveedor?.tipo || 'empresa',
    categoria: proveedor?.categoria || '', contactoNombre: proveedor?.contactoNombre || '',
    telefono: proveedor?.telefono || '', email: proveedor?.email || '',
    banco: proveedor?.banco || '', tipoCuenta: proveedor?.tipoCuenta || '',
    numeroCuenta: proveedor?.numeroCuenta || '', notas: proveedor?.notas || ''
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [motivo, setMotivo] = useState('');
  const [rechazando, setRechazando] = useState(false);
  const set = (patch) => setDatos((p) => ({ ...p, ...patch }));

  const meta = proveedor ? (ESTADOS_PROVEEDOR[proveedor.estado] || ESTADOS_PROVEEDOR.pendiente_verificacion) : null;
  const esCreador = proveedor?.creadoPor && currentUser?.id && proveedor.creadoPor === currentUser.id;

  const guardar = async () => {
    setErr('');
    if (!datos.nombre.trim()) { setErr('El nombre es obligatorio'); return; }
    setBusy(true);
    const res = modo === 'crear'
      ? await crearProveedor(datos, currentUser)
      : await actualizarProveedor(proveedor.id, datos);
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    toast.success(modo === 'crear' ? 'Proveedor registrado · queda pendiente de verificar' : 'Proveedor actualizado');
    if (onGuardado) await onGuardado();
    if (modo === 'crear') return; // onGuardado cierra
    setEditando(false);
  };

  const subir = async (archivo, tipo) => {
    if (!archivo || !proveedor?.id) return;
    if (archivo.size > 10 * 1024 * 1024) { toast.error('Máx 10 MB'); return; }
    setBusy(true);
    const res = await subirDocProveedor(proveedor.id, archivo, tipo);
    setBusy(false);
    if (!res.ok) { toast.error('No se pudo subir', { description: res.error }); return; }
    toast.success(`${tipo === 'rut' ? 'RUT' : 'Cámara de Comercio'} subido`);
    if (onGuardado) await onGuardado();
  };

  const verificar = async () => {
    setBusy(true);
    const res = await verificarProveedor(proveedor, currentUser);
    setBusy(false);
    if (!res.ok) { toast.error('No se pudo aprobar', { description: res.error }); return; }
    toast.success('Proveedor aprobado ✓');
    onCerrarTrasAccion?.();
  };

  const rechazar = async () => {
    if (!motivo.trim()) { setErr('Indica el motivo'); return; }
    setBusy(true);
    const res = await rechazarProveedor(proveedor, motivo, currentUser);
    setBusy(false);
    if (!res.ok) { toast.error('No se pudo rechazar', { description: res.error }); return; }
    toast.success('Proveedor rechazado');
    onCerrarTrasAccion?.();
  };

  return (
    <Modal open onClose={onClose} size="lg"
      title={
        <span className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-brand" />
          {modo === 'crear' ? 'Nuevo proveedor' : proveedor.nombre}
        </span>
      }
      subtitle={meta ? meta.label : 'Se validará antes de poder usarse en pagos'}
    >
      <div className="space-y-3 p-1">
        {editando ? (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <Fld label="Nombre / razón social">
                <input className="input" value={datos.nombre} onChange={(e) => set({ nombre: e.target.value })} autoFocus />
              </Fld>
              <Fld label="NIT / CC">
                <input className="input" value={datos.nit} onChange={(e) => set({ nit: e.target.value })} placeholder="900.123.456-7" />
              </Fld>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Fld label="Tipo">
                <select className="input" value={datos.tipo} onChange={(e) => set({ tipo: e.target.value })}>
                  <option value="empresa">Empresa</option>
                  <option value="persona">Persona natural</option>
                </select>
              </Fld>
              <Fld label="Categoría">
                <select className="input" value={datos.categoria} onChange={(e) => set({ categoria: e.target.value })}>
                  <option value="">— Selecciona —</option>
                  {CATEGORIAS_PROV.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Fld>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <Fld label="Contacto"><input className="input" value={datos.contactoNombre} onChange={(e) => set({ contactoNombre: e.target.value })} /></Fld>
              <Fld label="Teléfono"><input className="input" value={datos.telefono} onChange={(e) => set({ telefono: e.target.value })} /></Fld>
              <Fld label="Email"><input className="input" value={datos.email} onChange={(e) => set({ email: e.target.value })} /></Fld>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <Fld label="Banco">
                <select className="input" value={datos.banco} onChange={(e) => set({ banco: e.target.value })}>
                  <option value="">— Selecciona —</option>
                  {BANCOS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </Fld>
              <Fld label="Tipo de cuenta">
                <select className="input" value={datos.tipoCuenta} onChange={(e) => set({ tipoCuenta: e.target.value })}>
                  <option value="">—</option>
                  <option value="ahorros">Ahorros</option>
                  <option value="corriente">Corriente</option>
                </select>
              </Fld>
              <Fld label="N° de cuenta"><input className="input" value={datos.numeroCuenta} onChange={(e) => set({ numeroCuenta: e.target.value })} /></Fld>
            </div>
            <Fld label="Notas (opcional)">
              <textarea className="input resize-none" rows={2} value={datos.notas} onChange={(e) => set({ notas: e.target.value })} />
            </Fld>

            {err && <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">{err}</div>}

            <div className="flex gap-2 pt-1">
              <button onClick={esDetalle ? () => setEditando(false) : onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
              <button onClick={guardar} className="btn-primary flex-1 justify-center" disabled={busy}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {modo === 'crear' ? 'Registrar' : 'Guardar'}
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Resumen */}
            <div className="card p-3 space-y-1.5 text-[12px]">
              <Linea label="NIT / CC" valor={proveedor.nit} />
              <Linea label="Tipo" valor={proveedor.tipo === 'persona' ? 'Persona natural' : 'Empresa'} />
              <Linea label="Categoría" valor={proveedor.categoria} />
              <Linea label="Contacto" valor={[proveedor.contactoNombre, proveedor.telefono, proveedor.email].filter(Boolean).join(' · ')} />
              <Linea label="Cuenta" valor={[proveedor.banco, proveedor.tipoCuenta, proveedor.numeroCuenta].filter(Boolean).join(' · ')} />
              {proveedor.notas && <Linea label="Notas" valor={proveedor.notas} />}
              {proveedor.verificadoPorNombre && (
                <Linea label="Verificado por" valor={`${proveedor.verificadoPorNombre}${proveedor.verificadoEn ? ` · ${new Date(proveedor.verificadoEn).toLocaleDateString('es-CO')}` : ''}`} />
              )}
              {proveedor.estado === 'rechazado' && proveedor.motivoRechazo && (
                <Linea label="Motivo rechazo" valor={proveedor.motivoRechazo} />
              )}
            </div>

            {/* Documentos */}
            <div className="card p-3">
              <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">Documentos del proveedor</div>
              <div className="grid sm:grid-cols-2 gap-2">
                <DocSlot label="RUT" url={proveedor.rutUrl} tipo="rut" puede={puedeGestionar} onSubir={subir} busy={busy} />
                <DocSlot label="Cámara de Comercio" url={proveedor.camaraUrl} tipo="camara" puede={puedeGestionar} onSubir={subir} busy={busy} />
              </div>
            </div>

            {/* Acciones de verificación */}
            {puedeGestionar && proveedor.estado === 'pendiente_verificacion' && !rechazando && (
              <div className="card p-3 border-brand/40 bg-brand/5 space-y-2">
                <div className="text-[12px] font-semibold flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-brand" /> Verificación del proveedor</div>
                <div className="text-[11px] text-fg-muted">Revisa RUT, Cámara y cuenta bancaria. Una vez aprobado, podrá usarse en pagos sin volver a validar.</div>
                {esCreador && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg p-2">
                    🔒 Tú registraste este proveedor; debe verificarlo otra persona de contabilidad.
                  </div>
                )}
                <div className="flex gap-2">
                  <button onClick={() => setRechazando(true)} className="btn-ghost flex-1 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30" disabled={busy}>
                    <XCircle className="w-4 h-4" /> Rechazar
                  </button>
                  <button onClick={verificar} className="btn-primary flex-1 justify-center" disabled={busy || esCreador}>
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Aprobar
                  </button>
                </div>
              </div>
            )}

            {rechazando && (
              <div className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/5">
                <Fld label="Motivo del rechazo">
                  <textarea className="input resize-none" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                </Fld>
                {err && <div className="text-[12px] text-red-700 dark:text-red-300 mt-1">{err}</div>}
                <div className="flex gap-2 mt-2">
                  <button onClick={() => { setRechazando(false); setErr(''); }} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
                  <button onClick={rechazar} className="btn-primary flex-1 justify-center bg-red-600 hover:bg-red-700" disabled={busy}>Confirmar rechazo</button>
                </div>
              </div>
            )}

            {/* Botones inferiores */}
            <div className="flex gap-2 pt-1 flex-wrap">
              <button onClick={onClose} className="btn-ghost flex-1">Cerrar</button>
              {puedeGestionar && <button onClick={() => setEditando(true)} className="btn-ghost">Editar</button>}
              {puedeGestionar && proveedor.estado === 'aprobado' && (
                <button onClick={async () => { await cambiarEstadoProveedor(proveedor.id, 'inactivo'); onCerrarTrasAccion?.(); }} className="btn-ghost text-fg-muted">Inactivar</button>
              )}
              {puedeGestionar && proveedor.estado === 'inactivo' && (
                <button onClick={async () => { await cambiarEstadoProveedor(proveedor.id, 'aprobado'); onCerrarTrasAccion?.(); }} className="btn-ghost">Reactivar</button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function DocSlot({ label, url, tipo, puede, onSubir, busy }) {
  const { isOver, dropProps } = useFileDrop((f) => onSubir(f, tipo), { accept: '' });
  if (url) {
    return (
      <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5 p-2.5 flex items-center justify-between gap-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-[12px] font-semibold min-w-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
          <span className="truncate">{label}</span>
          <ExternalLink className="w-3 h-3 flex-shrink-0" />
        </a>
        {puede && (
          <label className="text-[10px] text-fg-muted hover:text-brand cursor-pointer flex-shrink-0">
            Reemplazar
            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => onSubir(e.target.files?.[0], tipo)} />
          </label>
        )}
      </div>
    );
  }
  if (!puede) {
    return <div className="rounded-lg border border-border p-2.5 text-[11px] text-fg-subtle flex items-center gap-2"><FileText className="w-4 h-4" /> {label}: sin subir</div>;
  }
  return (
    <label className="block" {...dropProps}>
      <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => onSubir(e.target.files?.[0], tipo)} disabled={busy} />
      <div className={`border-2 border-dashed rounded-lg p-2.5 text-center cursor-pointer transition ${isOver ? 'border-brand bg-brand/5' : 'border-border hover:border-brand/50'}`}>
        <Upload className="w-4 h-4 mx-auto text-fg-subtle mb-0.5" />
        <div className="text-[11px] font-semibold">{label}</div>
        <div className="text-[10px] text-fg-subtle">Subir o arrastrar</div>
      </div>
    </label>
  );
}

function Linea({ label, valor }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-0.5">
      <div className="text-fg-muted">{label}</div>
      <div className="col-span-2">{valor || '—'}</div>
    </div>
  );
}

function KpiBox({ label, valor, color, Icon }) {
  const colorMap = { success: 'text-emerald-600 dark:text-emerald-400', amber: 'text-amber-600 dark:text-amber-400' };
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${colorMap[color]}`} />}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
    </div>
  );
}
