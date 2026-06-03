import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Car, ChevronLeft, ChevronRight, Clock, Eye, FileText, GripVertical, Lock,
  MapPin, MessageCircle, Navigation, Plus, Sparkles, Truck, Users, X
} from 'lucide-react';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors
} from '@dnd-kit/core';
import {
  SortableContext, arrayMove, useSortable, verticalListSortingStrategy, sortableKeyboardCoordinates
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Modal } from '../shared/Modal.jsx';
import { fmtFechaCorta, fmtFechaLarga } from '../../utils/format.js';
import {
  crearRuta, actualizarRuta, agregarParada, quitarParada,
  actualizarOrdenParadas, eliminarRuta
} from '../../data/logistica.js';
import { generarProgramacionPDF } from './pdfProgramacion.js';

const FRANJAS = { manana: 'Mañana', tarde: 'Tarde', noche: 'Noche' };

// "07:00" → "AM"/"PM"
function ampm(t) {
  if (!t) return '';
  const h = Number(String(t).split(':')[0]);
  return h < 12 ? 'AM' : 'PM';
}

const SERVICIOS = new Set(['transporte', 'montaje', 'desmontaje', 'servicio', 'servicios', 'logistica']);

const isoLocal = (d) => {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const hoyIso = () => isoLocal(new Date());
const manianaIso = () => { const d = new Date(); d.setDate(d.getDate() + 1); return isoLocal(d); };

// "07:00" / "07:00:00" → "7:00AM"
function hora12(t) {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  const ap = h < 12 ? 'AM' : 'PM';
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m || 0).padStart(2, '0')}${ap}`;
}

function descItems(ev) {
  return (ev.items || [])
    .filter((it) => !SERVICIOS.has((it.categoria || '').toLowerCase()))
    .map((it) => `${it.cantidad} ${it.nombre}`)
    .join(', ');
}

const TIPO_LABEL = { entrega: 'MONTAJE', recogida: 'DESMONTAJE' };

// Orden sugerido: hora cerrada primero, luego por hora
function cmpStop(a, b) {
  const ca = a.info?.tipo === 'cerrado' ? 0 : 1;
  const cb = b.info?.tipo === 'cerrado' ? 0 : 1;
  if (ca !== cb) return ca - cb;
  return (a.info?.hora || '99:99').localeCompare(b.info?.hora || '99:99');
}

export function ProgramacionView({
  events, remisiones, vehiculos, cuadrillas, rutas, paradas, currentUser, onReload
}) {
  const [fecha, setFecha] = useState(manianaIso());
  const [vehParaProgramar, setVehParaProgramar] = useState('');
  const [detalle, setDetalle] = useState(null); // { ev, tipo }

  const eventosMap = useMemo(() => {
    const m = {}; (events || []).forEach((e) => { m[e.id] = e; }); return m;
  }, [events]);
  const remisionesMap = useMemo(() => {
    const m = {}; (remisiones || []).forEach((r) => { m[r.id] = r; }); return m;
  }, [remisiones]);
  const vehiculoMap = useMemo(() => {
    const m = {}; (vehiculos || []).forEach((v) => { m[v.id] = v; }); return m;
  }, [vehiculos]);
  const cuadrillaMap = useMemo(() => {
    const m = {}; (cuadrillas || []).forEach((c) => { m[c.id] = c; }); return m;
  }, [cuadrillas]);

  // Todos los stops (montaje + desmontaje) cuya fecha cae en el día elegido
  const stopsDelDia = useMemo(() => {
    const out = [];
    (remisiones || []).filter((r) => r.finalizada).forEach((rem) => {
      const ev = eventosMap[rem.cotizacionId];
      if (!ev) return;
      if (ev.montaje?.fecha === fecha) out.push({ key: `${rem.id}-entrega`, rem, ev, tipo: 'entrega', info: ev.montaje });
      if (ev.desmontaje?.fecha === fecha) out.push({ key: `${rem.id}-recogida`, rem, ev, tipo: 'recogida', info: ev.desmontaje });
    });
    return out;
  }, [remisiones, eventosMap, fecha]);

  // Claves ya asignadas a alguna ruta (parada activa)
  const asignadasKey = useMemo(() => {
    const s = new Set();
    (paradas || []).forEach((p) => {
      if (['pendiente', 'en_camino', 'completada'].includes(p.estado)) s.add(`${p.remisionId}-${p.tipo}`);
    });
    return s;
  }, [paradas]);

  const pozo = useMemo(
    () => stopsDelDia.filter((s) => !asignadasKey.has(`${s.rem.id}-${s.tipo}`)).sort(cmpStop),
    [stopsDelDia, asignadasKey]
  );

  // Carros programados para el día
  const carrosDelDia = useMemo(
    () => (rutas || []).filter((r) => r.fecha === fecha),
    [rutas, fecha]
  );
  const paradasPorRuta = useMemo(() => {
    const m = {};
    (paradas || []).forEach((p) => { (m[p.rutaId] ||= []).push(p); });
    Object.values(m).forEach((arr) => arr.sort((a, b) => a.orden - b.orden));
    return m;
  }, [paradas]);

  const vehiculosLibres = useMemo(() => {
    const ocupados = new Set(carrosDelDia.map((r) => r.vehiculoId));
    return (vehiculos || []).filter((v) => v.activo && !ocupados.has(v.id));
  }, [vehiculos, carrosDelDia]);

  // -------- acciones --------
  const programarCarro = async () => {
    if (!vehParaProgramar) { toast.error('Elige un vehículo'); return; }
    const res = await crearRuta({ fecha, vehiculoId: vehParaProgramar }, currentUser);
    if (!res.ok) { toast.error('No se pudo programar', { description: res.error }); return; }
    setVehParaProgramar('');
    await onReload();
  };

  const asignar = async (stop, rutaId) => {
    const orden = (paradasPorRuta[rutaId]?.length || 0) + 1;
    const res = await agregarParada(rutaId, stop.rem.id, stop.tipo, orden);
    if (!res.ok) { toast.error('No se pudo asignar', { description: res.error }); return; }
    await onReload();
  };

  const quitar = async (parada) => {
    const res = await quitarParada(parada.id);
    if (!res.ok) { toast.error('No se pudo quitar', { description: res.error }); return; }
    await onReload();
  };

  const ordenarSugerido = async (rutaId) => {
    const lista = (paradasPorRuta[rutaId] || []).map((p) => {
      const rem = remisionesMap[p.remisionId];
      const ev = rem ? eventosMap[rem.cotizacionId] : null;
      const info = ev ? (p.tipo === 'recogida' ? ev.desmontaje : ev.montaje) : null;
      return { p, info };
    });
    lista.sort(cmpStop);
    const cambios = lista.map((x, i) => ({ id: x.p.id, orden: i + 1 }));
    const res = await actualizarOrdenParadas(cambios);
    if (!res.ok) { toast.error('No se pudo ordenar', { description: res.error }); return; }
    toast.success('Orden sugerido aplicado');
    await onReload();
  };

  const setRutaCampo = async (rutaId, patch) => {
    const res = await actualizarRuta(rutaId, patch);
    if (!res.ok) { toast.error('No se pudo guardar', { description: res.error }); return; }
    await onReload();
  };

  const eliminarCarro = async (ruta) => {
    const veh = vehiculoMap[ruta.vehiculoId];
    if (!confirm(`¿Quitar el carro ${veh?.placa || ''} de la programación? Sus montajes vuelven al pozo.`)) return;
    const res = await eliminarRuta(ruta.id);
    if (!res.ok) { toast.error('No se pudo quitar', { description: res.error }); return; }
    await onReload();
  };

  const persistirOrden = async (cambios) => {
    const res = await actualizarOrdenParadas(cambios);
    if (!res.ok) { toast.error('No se pudo reordenar', { description: res.error }); return; }
    await onReload();
  };

  const generarPDF = async (ruta) => {
    const veh = vehiculoMap[ruta.vehiculoId];
    const cuad = ruta.cuadrillaId ? cuadrillaMap[ruta.cuadrillaId] : null;
    const lista = paradasPorRuta[ruta.id] || [];
    try {
      await generarProgramacionPDF({ ruta, paradas: lista, cuadrilla: cuad, veh, eventosMap, remisionesMap, fecha });
    } catch (e) {
      toast.error('No se pudo generar el PDF', { description: e.message });
    }
  };

  const enviarWhatsApp = (ruta) => {
    const veh = vehiculoMap[ruta.vehiculoId];
    const cuad = ruta.cuadrillaId ? cuadrillaMap[ruta.cuadrillaId] : null;
    const lista = paradasPorRuta[ruta.id] || [];
    const texto = textoPrograma(ruta, lista, cuad, veh, eventosMap, remisionesMap, fecha);
    if (navigator.clipboard) navigator.clipboard.writeText(texto).catch(() => {});
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
    toast.success('Programación copiada', { description: 'Se abrió WhatsApp y se copió al portapapeles' });
  };

  const fechaDate = useMemo(() => { const [y, m, d] = fecha.split('-').map(Number); return new Date(y, m - 1, d); }, [fecha]);
  const moverDia = (n) => { const d = new Date(fechaDate); d.setDate(d.getDate() + n); setFecha(isoLocal(d)); };

  return (
    <div className="space-y-4">
      {/* Selector de fecha */}
      <div className="card p-3 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => moverDia(-1)} className="btn-icon"><ChevronLeft className="w-4 h-4" /></button>
          <div>
            <div className="text-sm font-semibold capitalize">{fmtFechaLarga(fecha)}</div>
            <div className="text-[11px] text-fg-muted">{pozo.length} sin asignar · {carrosDelDia.length} carros</div>
          </div>
          <button onClick={() => moverDia(1)} className="btn-icon"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setFecha(hoyIso())} className={`btn-ghost text-[11px] ${fecha === hoyIso() ? 'text-brand' : ''}`}>Hoy</button>
          <button onClick={() => setFecha(manianaIso())} className={`btn-ghost text-[11px] ${fecha === manianaIso() ? 'text-brand' : ''}`}>Mañana</button>
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="input py-1 text-[12px] w-auto" />
        </div>
      </div>

      {/* Pozo de montajes/desmontajes sin asignar */}
      <div>
        <div className="text-[11px] uppercase tracking-wider font-bold text-fg-muted mb-2">
          Sin asignar ({pozo.length})
        </div>
        {pozo.length === 0 ? (
          <div className="card p-6 text-center text-[12px] text-fg-muted">
            No hay montajes ni desmontajes sin asignar para este día.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {pozo.map((s) => (
              <StopCard key={s.key} stop={s} carros={carrosDelDia} vehiculoMap={vehiculoMap}
                onAsignar={asignar} onVerDetalle={() => setDetalle({ ev: s.ev, tipo: s.tipo })} />
            ))}
          </div>
        )}
      </div>

      {/* Carros programados */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="text-[11px] uppercase tracking-wider font-bold text-fg-muted">
            Carros del día ({carrosDelDia.length})
          </div>
          <div className="flex items-center gap-1">
            <select value={vehParaProgramar} onChange={(e) => setVehParaProgramar(e.target.value)} className="input py-1 text-[12px] w-auto">
              <option value="">— Elegir vehículo —</option>
              {vehiculosLibres.map((v) => <option key={v.id} value={v.id}>{v.placa} · {v.marca} {v.modelo}</option>)}
            </select>
            <button onClick={programarCarro} className="btn-primary text-[11px]" disabled={!vehParaProgramar}>
              <Plus className="w-3.5 h-3.5" /> Programar carro
            </button>
          </div>
        </div>

        {carrosDelDia.length === 0 ? (
          <div className="card p-10 text-center">
            <Truck className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
            <div className="text-sm font-semibold mb-1">Aún no hay carros programados</div>
            <div className="text-xs text-fg-muted">Elige un vehículo arriba y toca "Programar carro" para empezar.</div>
          </div>
        ) : (
          <div className="space-y-3">
            {carrosDelDia.map((ruta) => (
              <CarroCard
                key={ruta.id}
                ruta={ruta}
                veh={vehiculoMap[ruta.vehiculoId]}
                cuadrillas={cuadrillas}
                cuadrilla={ruta.cuadrillaId ? cuadrillaMap[ruta.cuadrillaId] : null}
                paradas={paradasPorRuta[ruta.id] || []}
                remisionesMap={remisionesMap}
                eventosMap={eventosMap}
                onSetCampo={setRutaCampo}
                onQuitarParada={quitar}
                onPersistirOrden={persistirOrden}
                onOrdenarSugerido={ordenarSugerido}
                onWhatsApp={enviarWhatsApp}
                onPDF={generarPDF}
                onEliminar={eliminarCarro}
                onVerDetalle={(ev, tipo) => setDetalle({ ev, tipo })}
              />
            ))}
          </div>
        )}
      </div>

      {detalle && (
        <ModalDetalleStop detalle={detalle} onClose={() => setDetalle(null)} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Tarjeta de stop en el pozo
// ---------------------------------------------------------------------
function StopCard({ stop, carros, vehiculoMap, onAsignar, onVerDetalle }) {
  const { ev, tipo, info } = stop;
  const cerrada = info?.tipo === 'cerrado';
  return (
    <div className={`card p-2.5 ${cerrada ? 'ring-1 ring-amber-400/40' : ''}`}>
      <div className="flex items-center gap-1.5 flex-wrap mb-1">
        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
          tipo === 'entrega' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
          : 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30'
        }`}>{TIPO_LABEL[tipo]}</span>
        {info?.hora && (
          <span className="text-[10px] font-bold flex items-center gap-0.5">
            {cerrada && <Lock className="w-2.5 h-2.5 text-amber-500" />}
            {hora12(info.hora)}
          </span>
        )}
        {cerrada && <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400">HORA CERRADA</span>}
        <button onClick={onVerDetalle} className="btn-icon w-6 h-6 ml-auto" title="Ver detalle"><Eye className="w-3.5 h-3.5" /></button>
      </div>
      <div className="text-[12px] font-semibold truncate">{ev.razonSocial || 'Sin cliente'}</div>
      {ev.direccion && (
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.direccion)}`}
          target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-1 text-[10px] text-fg-muted hover:text-brand mt-0.5 w-fit">
          <Navigation className="w-3 h-3 flex-shrink-0" />
          <span className="truncate underline decoration-dotted">{ev.direccion}</span>
        </a>
      )}
      {descItems(ev) && <div className="text-[10px] text-fg-subtle mt-0.5 line-clamp-2">{descItems(ev)}</div>}
      <div className="mt-2">
        {carros.length === 0 ? (
          <div className="text-[10px] text-fg-subtle italic">Programa un carro para asignar</div>
        ) : (
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] text-fg-muted mr-0.5">Asignar a:</span>
            {carros.map((r) => {
              const v = vehiculoMap[r.vehiculoId];
              return (
                <button
                  key={r.id}
                  onClick={() => onAsignar(stop, r.id)}
                  className="text-[11px] font-mono font-bold px-2 py-1 rounded-md border border-border bg-surface-sunken hover:border-brand hover:text-brand active:scale-[0.97] transition flex items-center gap-1"
                  title={`Asignar a ${v?.placa || 'carro'}`}
                >
                  <Truck className="w-3 h-3" /> {v?.placa || 'Carro'}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Tarjeta del carro (placa grande + su programación)
// ---------------------------------------------------------------------
function CarroCard({
  ruta, veh, cuadrillas, cuadrilla, paradas, remisionesMap, eventosMap,
  onSetCampo, onQuitarParada, onPersistirOrden, onOrdenarSugerido, onWhatsApp, onPDF, onEliminar, onVerDetalle
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (e) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIdx = paradas.findIndex((p) => p.id === active.id);
    const newIdx = paradas.findIndex((p) => p.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    const nuevo = arrayMove(paradas, oldIdx, newIdx);
    onPersistirOrden(nuevo.map((p, i) => ({ id: p.id, orden: i + 1 })));
  };

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center bg-surface-sunken border-2 border-border rounded-lg px-3 py-1.5">
            <Car className="w-5 h-5 text-fg-muted mr-2" />
            <span className="font-mono font-bold text-2xl tracking-wider">{veh?.placa || '—'}</span>
          </div>
          <div className="text-[11px] text-fg-muted">
            {veh && <div>{veh.marca} {veh.modelo}</div>}
            <div>{paradas.length} {paradas.length === 1 ? 'parada' : 'paradas'}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button onClick={() => onOrdenarSugerido(ruta.id)} className="btn-ghost text-[11px]" disabled={paradas.length < 2} title="Ordenar por hora (cerradas primero)">
            <Sparkles className="w-3.5 h-3.5" /> Orden sugerido
          </button>
          <button onClick={() => onPDF(ruta)} className="btn-primary text-[11px]" disabled={paradas.length === 0}>
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button onClick={() => onWhatsApp(ruta)} className="btn-ghost text-[11px]" disabled={paradas.length === 0} title="Copiar texto para WhatsApp">
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
          </button>
          <button onClick={() => onEliminar(ruta)} className="btn-icon text-red-600 dark:text-red-400" title="Quitar carro"><X className="w-4 h-4" /></button>
        </div>
      </div>

      {/* Cuadrilla + hora de citación */}
      <div className="grid sm:grid-cols-2 gap-2 mb-3">
        <label className="flex items-center gap-2 text-[12px]">
          <Users className="w-4 h-4 text-fg-muted flex-shrink-0" />
          <select
            value={ruta.cuadrillaId || ''}
            onChange={(e) => onSetCampo(ruta.id, { cuadrillaId: e.target.value || null })}
            className="input py-1 text-[12px]"
          >
            <option value="">— Sin cuadrilla —</option>
            {cuadrillas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[12px]">
          <Clock className="w-4 h-4 text-fg-muted flex-shrink-0" />
          <input
            type="time"
            value={(ruta.horaSalidaEstimada || '').slice(0, 5)}
            onChange={(e) => onSetCampo(ruta.id, { horaSalidaEstimada: e.target.value || null })}
            className="input py-1 text-[12px]"
            title="Hora de citación"
          />
          {ruta.horaSalidaEstimada && (
            <span className="text-[11px] font-bold text-brand">{ampm(ruta.horaSalidaEstimada)}</span>
          )}
          <span className="text-[10px] text-fg-subtle whitespace-nowrap">citación</span>
        </label>
      </div>
      {cuadrilla && (
        <div className="text-[11px] text-fg-muted mb-3 -mt-1">
          {cuadrilla.miembros.map((m) => m.nombre).filter(Boolean).join(', ')}
        </div>
      )}

      {/* Paradas (arrastrables) */}
      {paradas.length === 0 ? (
        <div className="text-[11px] text-fg-subtle italic py-3 text-center border border-dashed border-border rounded-lg">
          Asigna montajes desde el pozo de arriba.
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={paradas.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-1.5">
              {paradas.map((p, i) => {
                const rem = remisionesMap[p.remisionId];
                const ev = rem ? eventosMap[rem.cotizacionId] : null;
                const info = ev ? (p.tipo === 'recogida' ? ev.desmontaje : ev.montaje) : null;
                return (
                  <ParadaSortable
                    key={p.id} parada={p} indice={i} ev={ev} info={info}
                    onVerDetalle={onVerDetalle} onQuitar={onQuitarParada}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

// Fila de parada arrastrable (drag handle a la izquierda)
function ParadaSortable({ parada: p, indice: i, ev, info, onVerDetalle, onQuitar }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id });
  const cerrada = info?.tipo === 'cerrado';
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  return (
    <div ref={setNodeRef} style={style}
      className={`flex items-start gap-2 p-2 rounded-lg border bg-surface-sunken/40 ${isDragging ? 'border-brand shadow-lg' : 'border-border'}`}>
      <div className="flex items-center gap-1 pt-0.5">
        <button {...attributes} {...listeners} className="btn-icon w-6 h-6 cursor-grab active:cursor-grabbing touch-none" title="Arrastrar para reordenar">
          <GripVertical className="w-4 h-4 text-fg-subtle" />
        </button>
        <span className="text-[11px] font-bold text-fg-muted w-4 text-center">{i + 1}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`text-[9px] font-bold uppercase px-1 py-0.5 rounded border ${
            p.tipo === 'entrega' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
            : 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30'
          }`}>{TIPO_LABEL[p.tipo]}</span>
          {info?.hora && <span className="text-[11px] font-bold flex items-center gap-0.5">{cerrada && <Lock className="w-2.5 h-2.5 text-amber-500" />}{hora12(info.hora)}</span>}
          <span className="text-[12px] font-semibold truncate">{ev?.razonSocial || 'Sin cliente'}</span>
        </div>
        {ev?.direccion && (
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.direccion)}`}
            target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1 text-[10px] text-fg-muted hover:text-brand mt-0.5 w-fit">
            <Navigation className="w-3 h-3 flex-shrink-0" /><span className="truncate underline decoration-dotted">{ev.direccion}</span>
          </a>
        )}
      </div>
      <div className="flex items-center gap-0.5 flex-shrink-0">
        <button onClick={() => ev && onVerDetalle(ev, p.tipo)} className="btn-icon w-6 h-6" title="Ver detalle"><Eye className="w-3.5 h-3.5" /></button>
        <button onClick={() => onQuitar(p)} className="btn-icon w-6 h-6 text-red-600 dark:text-red-400" title="Quitar"><X className="w-3.5 h-3.5" /></button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Modal de detalle de una remisión/stop antes de asignar
// ---------------------------------------------------------------------
function bloqueHorario(info) {
  if (!info?.fecha) return '—';
  const cerrada = info.tipo === 'cerrado';
  const horaTxt = info.hora ? `${hora12(info.hora)}${cerrada ? ' (cerrada)' : ''}` : (cerrada ? 'cerrada' : (FRANJAS[info.franja] || ''));
  return `${fmtFechaCorta(info.fecha)} · ${horaTxt}`.trim();
}

function ModalDetalleStop({ detalle, onClose }) {
  const { ev, tipo } = detalle;
  const items = (ev.items || []).filter((it) => it.nombre);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={<span className="flex items-center gap-2"><Eye className="w-5 h-5 text-brand" /> {ev.razonSocial || 'Remisión'}</span>}
    >
      <div className="space-y-3 p-1 text-[12px]">
        <div className="flex flex-wrap gap-2">
          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
            tipo === 'entrega' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
            : 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30'
          }`}>{TIPO_LABEL[tipo]}</span>
          {ev.tipoEvento && <span className="text-[10px] text-fg-muted uppercase">{ev.tipoEvento}</span>}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] uppercase font-bold text-fg-muted">Contacto</div>
            <div>{ev.contactoNombre || '—'}</div>
            {ev.contactoTelefono && <div className="text-fg-muted">{ev.contactoTelefono}</div>}
            {ev.contactoEmail && <div className="text-fg-muted">{ev.contactoEmail}</div>}
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-fg-muted">Montaje</div>
            <div>{bloqueHorario(ev.montaje)}</div>
            <div className="text-[10px] uppercase font-bold text-fg-muted mt-1">Desmontaje</div>
            <div>{bloqueHorario(ev.desmontaje)}</div>
          </div>
        </div>

        {ev.direccion && (
          <div>
            <div className="text-[10px] uppercase font-bold text-fg-muted">Dirección</div>
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.direccion)}`}
              target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1 text-brand hover:underline w-fit">
              <MapPin className="w-3.5 h-3.5" /> {ev.direccion}
            </a>
          </div>
        )}

        <div>
          <div className="text-[10px] uppercase font-bold text-fg-muted mb-1">Items ({items.length})</div>
          {items.length === 0 ? (
            <div className="text-fg-subtle">Sin items</div>
          ) : (
            <div className="card divide-y divide-border max-h-56 overflow-y-auto">
              {items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                  <span className="truncate">{it.nombre}{it.categoria ? <span className="text-[10px] text-fg-subtle ml-1">· {it.categoria}</span> : null}</span>
                  <span className="font-bold tabular-nums flex-shrink-0">×{it.cantidad}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button onClick={onClose} className="btn-primary">Cerrar</button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------
// Texto para WhatsApp (formato Decolounge)
// ---------------------------------------------------------------------
function textoPrograma(ruta, paradas, cuadrilla, veh, eventosMap, remisionesMap, fecha) {
  const L = [];
  L.push(`PROGRAMACIÓN ${fmtFechaLarga(fecha).toUpperCase()}`);
  const nombres = (cuadrilla?.miembros || []).map((m) => m.nombre).filter(Boolean).join(', ');
  const cab = [];
  if (nombres) cab.push(nombres);
  const detalle = [];
  if (ruta.horaSalidaEstimada) detalle.push(`llegar ${hora12(ruta.horaSalidaEstimada)}`);
  if (veh) detalle.push(`Vehículo ${veh.placa}`);
  if (cab.length || detalle.length) L.push([cab.join(', '), detalle.join(' · ')].filter(Boolean).join(' — '));
  L.push('Hacer chequeo diario del vehículo');
  L.push('');

  paradas.forEach((p) => {
    const rem = remisionesMap[p.remisionId];
    const ev = rem ? eventosMap[rem.cotizacionId] : null;
    if (!ev) return;
    const info = p.tipo === 'recogida' ? ev.desmontaje : ev.montaje;
    const cerrada = info?.tipo === 'cerrado';
    const titulo = [TIPO_LABEL[p.tipo], cerrada ? 'HORA CERRADA' : '', info?.hora ? hora12(info.hora) : '']
      .filter(Boolean).join(' ');
    L.push(`▸ ${titulo}`);
    const contacto = [ev.razonSocial, ev.contactoNombre, ev.contactoTelefono].filter(Boolean).join(' · ');
    L.push(`  ${contacto}`);
    const items = descItems(ev);
    if (items) L.push(`  ${items}`);
    if (ev.direccion) L.push(`  📍 ${ev.direccion}`);
    L.push('');
  });

  return L.join('\n').trim();
}
