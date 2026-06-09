import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Box, Camera, ChevronRight, Download, Edit3, History, Loader2, MapPin,
  Package, PackagePlus, Save, ShieldAlert, Trash2, Upload, Wrench, X
} from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import {
  fetchItems, crearItemsLote, actualizarItem, actualizarProducto,
  cambioEstadoMasivo, eliminarItem, fetchMovimientosItem, exportarItemsCSV,
  subirFotoProducto, darDeBajaProducto, reactivarProducto
} from '../../data/inventario.js';
import { Confirm } from '../shared/Confirm.jsx';
import { MedidasSelector, formatMedidas } from './MedidasSelector.jsx';

// Eliminar/dar de baja → solo gerencia + CAC (anti-fraude).
const ROLES_ELIMINAR = new Set(['gerencia_general', 'coord_admin_control']);

const ESTADOS = [
  { value: 'disponible', label: 'Disponible',   color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' },
  { value: 'en_evento',  label: 'En evento',    color: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border-blue-200 dark:border-blue-500/30' },
  { value: 'reservado',  label: 'Reservado',    color: 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30' },
  { value: 'reparacion', label: 'Reparación',   color: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30' },
  { value: 'danado',     label: 'Dañado',       color: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300 border-red-200 dark:border-red-500/30' },
  { value: 'baja',       label: 'Baja',         color: 'bg-stone-100 text-stone-600 dark:bg-stone-500/10 dark:text-stone-400 border-stone-300 dark:border-stone-500/30' }
];

const TIPO_MOV_META = {
  creado:             { label: 'Creado',            color: 'text-emerald-600 dark:text-emerald-400' },
  cambio_estado:      { label: 'Cambio de estado',  color: 'text-blue-600 dark:text-blue-400' },
  cambio_ubicacion:   { label: 'Cambio de ubicación', color: 'text-amber-600 dark:text-amber-400' },
  baja:               { label: 'Baja',              color: 'text-stone-600 dark:text-stone-400' },
  reparacion:         { label: 'Reparación',        color: 'text-amber-600 dark:text-amber-400' },
  devuelto:           { label: 'Devuelto',          color: 'text-emerald-600 dark:text-emerald-400' }
};

export function ModalProductoDetalle({ open, onClose, producto, categorias, currentUser, puedeGestionar, onCambio }) {
  const [items, setItems] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [agregando, setAgregando] = useState(false);
  const [editandoProd, setEditandoProd] = useState(false);
  const [confirmBaja, setConfirmBaja] = useState(false);
  const puedeEliminar = ROLES_ELIMINAR.has(currentUser?.rol);
  const inactivo = producto.activo === false;
  const [seleccionados, setSeleccionados] = useState(new Set());
  const [historialItem, setHistorialItem] = useState(null);
  const [datosProd, setDatosProd] = useState({
    nombre: producto.nombre,
    codigoBase: producto.codigoBase,
    color: producto.color,
    material: producto.material,
    medidas: producto.medidas,
    medidaLargo: producto.medidaLargo,
    medidaAlto: producto.medidaAlto,
    medidaAncho: producto.medidaAncho,
    medidaProfundidad: producto.medidaProfundidad,
    medidaDiametro: producto.medidaDiametro,
    descripcion: producto.descripcion,
    categoriaId: producto.categoriaId
  });

  const reload = async () => {
    setCargando(true);
    const its = await fetchItems(producto.id);
    setItems(its);
    setCargando(false);
    setSeleccionados(new Set());
  };

  useEffect(() => { reload(); }, [producto.id]);

  const itemsVisibles = filtroEstado === 'todos' ? items : items.filter((i) => i.estado === filtroEstado);

  const toggleSeleccion = (id) => {
    setSeleccionados((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const seleccionarTodosVisibles = () => {
    setSeleccionados(new Set(itemsVisibles.map((i) => i.id)));
  };

  const handleCambiarEstado = async (item, nuevoEstado, motivo) => {
    const res = await actualizarItem(item.id, { estado: nuevoEstado }, currentUser, motivo);
    if (!res.ok) { toast.error('No se pudo actualizar', { description: res.error }); return; }
    toast.success(`${item.codigo} → ${ESTADOS.find((e) => e.value === nuevoEstado)?.label}`);
    await reload();
    if (onCambio) await onCambio();
  };

  const handleCambiarUbicacion = async (item, nuevaUbicacion) => {
    const res = await actualizarItem(item.id, { ubicacion: nuevaUbicacion }, currentUser, 'cambio manual');
    if (!res.ok) { toast.error('No se pudo actualizar'); return; }
    toast.success('Ubicación actualizada');
    await reload();
    if (onCambio) await onCambio();
  };

  const handleBulkEstado = async (nuevoEstado) => {
    if (seleccionados.size === 0) return;
    const motivo = prompt(`Motivo del cambio masivo a "${nuevoEstado}" para ${seleccionados.size} items:`, 'Cambio masivo');
    if (motivo === null) return;
    const res = await cambioEstadoMasivo(Array.from(seleccionados), nuevoEstado, motivo, currentUser);
    if (!res.ok) { toast.error('No se pudo actualizar', { description: res.error }); return; }
    toast.success(`${res.actualizados} items → ${nuevoEstado}`);
    await reload();
    if (onCambio) await onCambio();
  };

  const handleEliminarItem = async (item) => {
    if (!confirm(`¿Dar de baja ${item.codigo}? Queda en el sistema con estado "baja" para mantener trazabilidad.`)) return;
    const motivo = prompt('Motivo de la baja:', '');
    if (motivo === null) return;
    const res = await eliminarItem(item.id, motivo, currentUser);
    if (!res.ok) { toast.error('No se pudo dar de baja'); return; }
    toast.success(`${item.codigo} dado de baja`);
    await reload();
    if (onCambio) await onCambio();
  };

  const handleGuardarProducto = async () => {
    const res = await actualizarProducto(producto.id, datosProd);
    if (!res.ok) { toast.error('No se pudo guardar', { description: res.error }); return; }
    toast.success('Producto actualizado');
    setEditandoProd(false);
    if (onCambio) await onCambio();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={<span className="flex items-center gap-2"><Package className="w-5 h-5 text-brand" />{producto.nombre}</span>}
      subtitle={producto.categoriaNombre}
    >
      <div className="p-1 grid lg:grid-cols-[260px_1fr] gap-4">
        {/* Sidebar producto */}
        <div className="space-y-3">
          <FotoUploader
            producto={producto}
            puedeGestionar={puedeGestionar}
            onCambio={onCambio}
          />

          {!editandoProd ? (
            <div className="space-y-1 text-[12px]">
              {producto.codigoBase && <Linea label="Código" valor={producto.codigoBase} mono />}
              {producto.color &&      <Linea label="Color"  valor={producto.color} />}
              {producto.material &&   <Linea label="Material" valor={producto.material} />}
              {(formatMedidas(producto) || producto.medidas) && (
                <Linea label="Medidas" valor={formatMedidas(producto) || producto.medidas} />
              )}
              {producto.descripcion && (
                <div className="pt-1 text-[11px] text-fg-muted whitespace-pre-wrap">{producto.descripcion}</div>
              )}
              {puedeGestionar && (
                <button onClick={() => setEditandoProd(true)} className="btn-ghost text-[11px] w-full mt-2">
                  <Edit3 className="w-3.5 h-3.5" /> Editar producto
                </button>
              )}
              {puedeEliminar && (
                inactivo ? (
                  <button
                    onClick={async () => {
                      const res = await reactivarProducto(producto.id, currentUser);
                      if (res.ok) { toast.success('Producto reactivado'); if (onCambio) await onCambio(); onClose(); }
                      else toast.error('No se pudo reactivar', { description: res.error });
                    }}
                    className="btn-ghost text-[11px] w-full mt-1 text-emerald-600 hover:text-emerald-700"
                  >
                    <PackagePlus className="w-3.5 h-3.5" /> Reactivar producto
                  </button>
                ) : (
                  <button onClick={() => setConfirmBaja(true)} className="btn-ghost text-[11px] w-full mt-1 text-red-500 hover:text-red-600">
                    <Trash2 className="w-3.5 h-3.5" /> Dar de baja
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="space-y-2 text-[12px]">
              <Fld label="Nombre">
                <input value={datosProd.nombre} onChange={(e) => setDatosProd({ ...datosProd, nombre: e.target.value })} className="input" />
              </Fld>
              <Fld label="Categoría">
                <select value={datosProd.categoriaId} onChange={(e) => setDatosProd({ ...datosProd, categoriaId: e.target.value })} className="input">
                  {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </Fld>
              <div className="grid grid-cols-2 gap-2">
                <Fld label="Color"><input value={datosProd.color || ''} onChange={(e) => setDatosProd({ ...datosProd, color: e.target.value })} className="input" /></Fld>
                <Fld label="Material"><input value={datosProd.material || ''} onChange={(e) => setDatosProd({ ...datosProd, material: e.target.value })} className="input" /></Fld>
              </div>
              <div className="rounded-xl border border-border p-3">
                <MedidasSelector
                  value={{ largo: datosProd.medidaLargo, alto: datosProd.medidaAlto, ancho: datosProd.medidaAncho, profundidad: datosProd.medidaProfundidad, diametro: datosProd.medidaDiametro }}
                  onChange={(m) => setDatosProd({ ...datosProd, medidaLargo: m.largo, medidaAlto: m.alto, medidaAncho: m.ancho, medidaProfundidad: m.profundidad, medidaDiametro: m.diametro })}
                />
              </div>
              <Fld label="Medida en texto (opcional)" hint="Por si necesitas una nota libre">
                <input value={datosProd.medidas || ''} onChange={(e) => setDatosProd({ ...datosProd, medidas: e.target.value })} placeholder="Ej. asiento 45 cm" className="input" />
              </Fld>
              <div className="flex gap-2 pt-1">
                <button onClick={() => setEditandoProd(false)} className="btn-ghost flex-1 text-[11px]">Cancelar</button>
                <button onClick={handleGuardarProducto} className="btn-primary flex-1 text-[11px]"><Save className="w-3.5 h-3.5" /> Guardar</button>
              </div>
            </div>
          )}

          {/* Resumen de stock */}
          <div className="pt-3 border-t border-border space-y-1.5 text-[11px]">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-1">Stock</div>
            <Conteo label="Disponible"   valor={producto.cantDisponible} color="emerald" />
            <Conteo label="En evento"    valor={producto.cantEnEvento}   color="blue" />
            <Conteo label="Reservado"    valor={producto.cantReservado}  color="purple" />
            <Conteo label="En reparación" valor={producto.cantReparacion} color="amber" />
            <Conteo label="Dañado"       valor={producto.cantDanado}     color="red" />
            <Conteo label="Baja"         valor={producto.cantBaja}       color="stone" />
            <div className="pt-1.5 border-t border-border flex justify-between">
              <span className="text-fg-muted">Activo total</span>
              <strong className="font-mono">{producto.cantActivo}</strong>
            </div>
          </div>

          {items.length > 0 && (
            <button onClick={() => exportarItemsCSV(items, producto)} className="btn-ghost text-[11px] w-full">
              <Download className="w-3.5 h-3.5" /> Exportar items CSV
            </button>
          )}
        </div>

        {/* Items / unidades */}
        <div className="space-y-3 min-w-0">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setFiltroEstado('todos')}
                className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                  filtroEstado === 'todos' ? 'bg-brand text-white border-brand' : 'bg-surface border-border'
                }`}
              >
                Todos ({items.length})
              </button>
              {ESTADOS.map((e) => {
                const count = items.filter((i) => i.estado === e.value).length;
                if (count === 0) return null;
                return (
                  <button
                    key={e.value}
                    onClick={() => setFiltroEstado(e.value)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                      filtroEstado === e.value ? 'bg-brand text-white border-brand' : e.color
                    }`}
                  >
                    {e.label} ({count})
                  </button>
                );
              })}
            </div>
            {puedeGestionar && (
              <button onClick={() => setAgregando(true)} className="btn-primary text-[11px]">
                <PackagePlus className="w-3.5 h-3.5" /> Agregar unidades
              </button>
            )}
          </div>

          {/* Bulk action bar (aparece si hay items seleccionados) */}
          {seleccionados.size > 0 && puedeGestionar && (
            <div className="card p-2.5 border-brand/40 bg-brand/5 flex items-center justify-between flex-wrap gap-2">
              <div className="text-[12px] font-semibold text-brand">
                {seleccionados.size} {seleccionados.size === 1 ? 'item' : 'items'} seleccionados
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] text-fg-muted">Cambiar a:</span>
                {ESTADOS.map((e) => (
                  <button
                    key={e.value}
                    onClick={() => handleBulkEstado(e.value)}
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border hover:opacity-80 ${e.color}`}
                  >
                    {e.label}
                  </button>
                ))}
                <button onClick={() => setSeleccionados(new Set())} className="btn-icon">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {cargando ? (
            <div className="card p-8 text-center"><Loader2 className="w-5 h-5 mx-auto animate-spin text-fg-muted" /></div>
          ) : itemsVisibles.length === 0 ? (
            <div className="card p-6 text-center text-[12px] text-fg-muted">
              {items.length === 0 ? 'Aún no hay unidades · agrega la primera con "Agregar unidades"' : 'Sin items para este filtro'}
            </div>
          ) : (
            <>
              {puedeGestionar && itemsVisibles.length > 1 && (
                <button onClick={seleccionarTodosVisibles} className="text-[10px] text-fg-muted hover:text-fg">
                  Seleccionar los {itemsVisibles.length} visibles
                </button>
              )}
              <div className="card divide-y divide-border overflow-hidden max-h-[60vh] overflow-y-auto">
                {itemsVisibles.map((item) => (
                  <FilaItem
                    key={item.id}
                    item={item}
                    puedeGestionar={puedeGestionar}
                    seleccionado={seleccionados.has(item.id)}
                    onSeleccionar={() => toggleSeleccion(item.id)}
                    onCambiarEstado={(nuevo) => handleCambiarEstado(item, nuevo)}
                    onCambiarUbicacion={(nueva) => handleCambiarUbicacion(item, nueva)}
                    onVerHistorial={() => setHistorialItem(item)}
                    onEliminar={() => handleEliminarItem(item)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {agregando && (
        <ModalAgregarUnidades
          producto={producto}
          currentUser={currentUser}
          onClose={() => setAgregando(false)}
          onAgregadas={async () => { setAgregando(false); await reload(); if (onCambio) await onCambio(); }}
        />
      )}

      {historialItem && (
        <ModalHistorialItem
          item={historialItem}
          onClose={() => setHistorialItem(null)}
        />
      )}

      <Confirm
        open={confirmBaja}
        title="¿Dar de baja el producto?"
        description={`"${producto.nombre}" se ocultará del inventario y del catálogo, pero conserva su historial y unidades. Podrás reactivarlo después.`}
        confirmLabel="Dar de baja"
        onCancel={() => setConfirmBaja(false)}
        onConfirm={async () => {
          const res = await darDeBajaProducto(producto.id, null, currentUser);
          setConfirmBaja(false);
          if (res.ok) { toast.success('Producto dado de baja'); if (onCambio) await onCambio(); onClose(); }
          else toast.error('No se pudo dar de baja', { description: res.error });
        }}
      />
    </Modal>
  );
}

function FilaItem({ item, puedeGestionar, seleccionado, onSeleccionar, onCambiarEstado, onCambiarUbicacion, onVerHistorial, onEliminar }) {
  const meta = ESTADOS.find((e) => e.value === item.estado) || ESTADOS[0];
  const [editando, setEditando] = useState(false);
  const [nuevaUbi, setNuevaUbi] = useState(item.ubicacion);

  return (
    <div className={`p-2.5 flex items-center gap-2 flex-wrap ${seleccionado ? 'bg-brand/5' : ''}`}>
      {puedeGestionar && (
        <input
          type="checkbox"
          checked={seleccionado}
          onChange={onSeleccionar}
          className="w-4 h-4 flex-shrink-0"
        />
      )}
      <span className="font-mono text-[11px] font-bold w-32 flex-shrink-0">{item.codigo}</span>
      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>
        {meta.label}
      </span>
      {!editando ? (
        <span className="text-[11px] text-fg-muted flex items-center gap-1 flex-1 truncate">
          {item.ubicacion ? (<>
            <MapPin className="w-3 h-3" />
            {item.ubicacion}
          </>) : <span className="text-fg-subtle italic">sin ubicación</span>}
        </span>
      ) : (
        <input
          type="text"
          value={nuevaUbi}
          onChange={(e) => setNuevaUbi(e.target.value)}
          onBlur={() => { onCambiarUbicacion(nuevaUbi); setEditando(false); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { onCambiarUbicacion(nuevaUbi); setEditando(false); } }}
          className="input text-[11px] flex-1"
          autoFocus
          placeholder="Bodega A, fila 3..."
        />
      )}
      {puedeGestionar && (
        <div className="flex items-center gap-1 flex-shrink-0">
          <select
            value={item.estado}
            onChange={(e) => onCambiarEstado(e.target.value)}
            className="text-[10px] px-1.5 py-0.5 rounded border border-border bg-surface"
          >
            {ESTADOS.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
          </select>
          <button onClick={() => setEditando(!editando)} className="btn-icon" title="Editar ubicación">
            <Edit3 className="w-3 h-3" />
          </button>
          <button onClick={onVerHistorial} className="btn-icon" title="Ver historial">
            <History className="w-3 h-3" />
          </button>
          <button onClick={onEliminar} className="btn-icon text-fg-muted hover:text-red-600" title="Dar de baja">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}

function ModalHistorialItem({ item, onClose }) {
  const [movimientos, setMovimientos] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    fetchMovimientosItem(item.id).then((m) => {
      setMovimientos(m);
      setCargando(false);
    });
  }, [item.id]);

  return (
    <Modal
      open={true}
      onClose={onClose}
      size="md"
      title={<span className="flex items-center gap-2"><History className="w-5 h-5 text-brand" /> Historial · {item.codigo}</span>}
    >
      <div className="p-1 space-y-2">
        {cargando ? (
          <div className="text-center py-8"><Loader2 className="w-5 h-5 mx-auto animate-spin text-fg-muted" /></div>
        ) : movimientos.length === 0 ? (
          <div className="text-center text-[12px] text-fg-muted py-6">Sin movimientos registrados</div>
        ) : (
          <ol className="space-y-2">
            {movimientos.map((m) => {
              const meta = TIPO_MOV_META[m.tipo] || { label: m.tipo, color: 'text-fg-muted' };
              return (
                <li key={m.id} className="card p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <strong className={meta.color}>{meta.label}</strong>
                    <span className="text-fg-muted">
                      {m.creadoEn ? new Date(m.creadoEn).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                    </span>
                  </div>
                  {m.estadoAnterior && m.estadoNuevo && (
                    <div className="text-fg-muted">
                      Estado: <span className="font-semibold">{m.estadoAnterior}</span> →{' '}
                      <span className="font-semibold text-fg">{m.estadoNuevo}</span>
                    </div>
                  )}
                  {(m.ubicacionAnterior || m.ubicacionNueva) && (
                    <div className="text-fg-muted">
                      Ubicación: <span className="font-semibold">{m.ubicacionAnterior || '—'}</span> →{' '}
                      <span className="font-semibold text-fg">{m.ubicacionNueva || '—'}</span>
                    </div>
                  )}
                  {m.motivo && <div className="text-fg-muted italic mt-0.5">"{m.motivo}"</div>}
                  <div className="text-[10px] text-fg-subtle mt-1">por {m.usuarioNombre || '—'}</div>
                </li>
              );
            })}
          </ol>
        )}
        <button onClick={onClose} className="btn-ghost w-full mt-3">Cerrar</button>
      </div>
    </Modal>
  );
}

function ModalAgregarUnidades({ producto, currentUser, onClose, onAgregadas }) {
  const [cantidad, setCantidad] = useState(1);
  const [ubicacion, setUbicacion] = useState('');
  const [estadoInicial, setEstadoInicial] = useState('disponible');
  const [compradoEn, setCompradoEn] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const codigoBase = producto.codigoBase || producto.nombre.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

  const handleAgregar = async () => {
    setErr('');
    if (!Number(cantidad) || Number(cantidad) < 1) { setErr('Cantidad debe ser mayor a 0'); return; }
    setBusy(true);
    const res = await crearItemsLote({
      productoId: producto.id,
      codigoBase,
      cantidad: Number(cantidad),
      estadoInicial,
      ubicacion: ubicacion.trim() || null,
      compradoEn: compradoEn || null
    }, currentUser);
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    toast.success(`${res.cantidad} unidades agregadas`, {
      description: `${res.codigos[0]} ... ${res.codigos[res.codigos.length - 1]}`
    });
    if (onAgregadas) await onAgregadas();
  };

  return (
    <Modal
      open={true}
      onClose={onClose}
      size="sm"
      title={<span className="flex items-center gap-2"><PackagePlus className="w-5 h-5 text-brand" /> Agregar unidades</span>}
      subtitle={producto.nombre}
    >
      <div className="space-y-3 p-1">
        <div className="card p-2 bg-surface-sunken/40 text-[11px]">
          Código base: <strong className="font-mono">{codigoBase}</strong>{' · '}
          Cada unidad obtendrá un serial único <span className="font-mono">{codigoBase}-001, {codigoBase}-002...</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Fld label="Cuántas unidades">
            <input type="number" min="1" max="200" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className="input text-lg font-bold" autoFocus />
          </Fld>
          <Fld label="Estado inicial">
            <select value={estadoInicial} onChange={(e) => setEstadoInicial(e.target.value)} className="input">
              {ESTADOS.filter((e) => e.value !== 'baja').map((e) => (
                <option key={e.value} value={e.value}>{e.label}</option>
              ))}
            </select>
          </Fld>
        </div>

        <Fld label="Ubicación inicial" hint="Bodega A, fila 3, etc.">
          <input type="text" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} className="input" placeholder="Bodega principal" />
        </Fld>

        <Fld label="Fecha de compra (opcional)">
          <input type="date" value={compradoEn} onChange={(e) => setCompradoEn(e.target.value)} className="input" />
        </Fld>

        {err && (
          <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">{err}</div>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleAgregar} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackagePlus className="w-4 h-4" />}
            Agregar
          </button>
        </div>
      </div>
    </Modal>
  );
}

function FotoUploader({ producto, puedeGestionar, onCambio }) {
  const inputRef = useRef(null);
  const [subiendo, setSubiendo] = useState(false);
  const [hover, setHover] = useState(false);
  const { isOver, dropProps } = useFileDrop((f) => !subiendo && handleFoto(f));

  const handleFoto = async (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('La foto no puede pesar más de 5 MB');
      return;
    }
    if (!file.type.startsWith('image/')) {
      toast.error('Sólo se aceptan imágenes');
      return;
    }
    setSubiendo(true);
    const up = await subirFotoProducto(file);
    if (!up.ok) {
      setSubiendo(false);
      toast.error('No se pudo subir la foto', { description: up.error });
      return;
    }
    const res = await actualizarProducto(producto.id, { fotoUrl: up.url });
    setSubiendo(false);
    if (!res.ok) {
      toast.error('No se pudo guardar la foto');
      return;
    }
    toast.success('Foto actualizada');
    if (onCambio) await onCambio();
  };

  const handleQuitar = async () => {
    if (!confirm('¿Quitar la foto de este producto?')) return;
    const res = await actualizarProducto(producto.id, { fotoUrl: null });
    if (!res.ok) { toast.error('No se pudo quitar la foto'); return; }
    toast.success('Foto quitada');
    if (onCambio) await onCambio();
  };

  if (!puedeGestionar) {
    return (
      <div className="aspect-square rounded-xl overflow-hidden border border-border bg-surface-sunken">
        <FotoProducto foto={producto.fotoUrl} nombre={producto.nombre} />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        {...dropProps}
        className={`aspect-square rounded-xl overflow-hidden border bg-surface-sunken relative cursor-pointer group transition ${
          isOver ? 'border-brand border-2 ring-2 ring-brand/40' : 'border-border'
        }`}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={() => !subiendo && inputRef.current?.click()}
      >
        <FotoProducto foto={producto.fotoUrl} nombre={producto.nombre} />
        {/* Overlay siempre visible si no hay foto, al arrastrar, o en hover si la hay */}
        <div className={`absolute inset-0 bg-stone-900/60 flex items-center justify-center text-white transition-opacity ${
          isOver || !producto.fotoUrl || hover ? 'opacity-100' : 'opacity-0'
        }`}>
          {subiendo ? (
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-[11px]">Subiendo...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <Camera className="w-6 h-6" />
              <span className="text-[11px] font-semibold">
                {isOver ? 'Suelta la imagen' : producto.fotoUrl ? 'Cambiar foto' : 'Subir o arrastrar foto'}
              </span>
            </div>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFoto(e.target.files?.[0])}
      />
      <div className="flex gap-1.5">
        <button
          onClick={() => inputRef.current?.click()}
          disabled={subiendo}
          className="btn-ghost text-[10px] flex-1 justify-center"
        >
          <Upload className="w-3 h-3" />
          {producto.fotoUrl ? 'Cambiar' : 'Subir foto'}
        </button>
        {producto.fotoUrl && (
          <button
            onClick={handleQuitar}
            className="btn-ghost text-[10px] text-fg-muted hover:text-red-600"
            title="Quitar foto"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
}

function Linea({ label, valor, mono }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-[11px]">
      <span className="text-fg-muted">{label}</span>
      <span className={`col-span-2 ${mono ? 'font-mono' : ''}`}>{valor}</span>
    </div>
  );
}

function Conteo({ label, valor, color }) {
  const colorMap = {
    emerald: 'text-emerald-600 dark:text-emerald-400',
    blue: 'text-blue-600 dark:text-blue-400',
    purple: 'text-purple-600 dark:text-purple-400',
    amber: 'text-amber-600 dark:text-amber-400',
    red: 'text-red-600 dark:text-red-400',
    stone: 'text-stone-500'
  };
  return (
    <div className="flex justify-between">
      <span className="text-fg-muted">{label}</span>
      <strong className={`font-mono ${valor > 0 ? colorMap[color] : 'text-fg-subtle'}`}>{valor}</strong>
    </div>
  );
}
