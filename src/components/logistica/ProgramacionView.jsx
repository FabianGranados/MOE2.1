import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, Car, CheckCircle2, ChevronLeft, ChevronRight, Clock, Eye, FileText, GripVertical, Lock,
  MapPin, MessageCircle, Navigation, PackageCheck, Sparkles, StickyNote, Truck, UserPlus, Users, Warehouse, X, XCircle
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
  actualizarOrdenParadas, eliminarRuta, cerrarParada
} from '../../data/logistica.js';
import { generarProgramacionPDF } from './pdfProgramacion.js';
import { ModalRecepcionBodega } from './ModalRecepcionBodega.jsx';

const FRANJAS = { manana: 'Mañana', tarde: 'Tarde', noche: 'Noche' };
const ESTADOS_PARADA_ACTIVOS = ['pendiente', 'en_camino', 'completada'];

// Observaciones preestablecidas para la cuadrilla (un clic las agrega al PDF)
const PRESETS_NOTAS = [
  'Llamar al cliente antes de dirigirse al sitio.',
  'Confirmar hora de entrega con el cliente.',
  'Hacer chequeo del vehículo antes de salir.',
  'Verificar inventario completo antes de salir.',
  'Tomar fotos del montaje terminado.',
  'Reportar daños de inmediato a logística.'
];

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
  events, remisiones, vehiculos, cuadrillas, personal, bodegas, rutas, paradas, currentUser, onReload
}) {
  const [fecha, setFecha] = useState(manianaIso());
  const [detalle, setDetalle] = useState(null); // { ev, tipo }
  const [recepcion, setRecepcion] = useState(null); // { parada, ev, fechaProgramada }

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
  const personalMap = useMemo(() => {
    const m = {}; (personal || []).forEach((p) => { m[p.id] = p; }); return m;
  }, [personal]);
  const bodegaMap = useMemo(() => {
    const m = {}; (bodegas || []).forEach((b) => { m[b.id] = b; }); return m;
  }, [bodegas]);

  const vehiculosActivos = useMemo(
    () => (vehiculos || []).filter((v) => v.activo !== false),
    [vehiculos]
  );
  const bodegasActivas = useMemo(
    () => (bodegas || []).filter((b) => b.activa !== false),
    [bodegas]
  );

  // Todos los stops (montaje + desmontaje) cuya fecha cae en el día elegido
  const stopsDelDia = useMemo(() => {
    const out = [];
    (remisiones || []).filter((r) => r.finalizada).forEach((rem) => {
      const ev = eventosMap[rem.cotizacionId];
      if (!ev) return;
      if (ev.montaje?.fecha === fecha) out.push({ key: `${rem.id}-entrega`, rem, ev, tipo: 'entrega', info: ev.montaje });
      if (ev.desmontaje?.fecha === fecha) out.push({ key: `${rem.id}-recogida`, rem, ev, tipo: 'recogida', info: ev.desmontaje });
    });
    return out.sort(cmpStop);
  }, [remisiones, eventosMap, fecha]);

  // Carros / retenciones programados para el día
  const rutasDelDia = useMemo(
    () => (rutas || []).filter((r) => r.fecha === fecha),
    [rutas, fecha]
  );
  const carrosVehiculo = useMemo(() => rutasDelDia.filter((r) => r.vehiculoId), [rutasDelDia]);
  const retencionesBodega = useMemo(() => rutasDelDia.filter((r) => r.bodegaId && !r.vehiculoId), [rutasDelDia]);

  // Mapa stop → asignación actual { parada, ruta }
  const asignacionPorStop = useMemo(() => {
    const m = {};
    stopsDelDia.forEach((s) => {
      const parada = (paradas || []).find(
        (p) => p.remisionId === s.rem.id && p.tipo === s.tipo && ESTADOS_PARADA_ACTIVOS.includes(p.estado)
      );
      const ruta = parada ? (rutas || []).find((r) => r.id === parada.rutaId) || null : null;
      m[s.key] = parada ? { parada, ruta } : null;
    });
    return m;
  }, [stopsDelDia, paradas, rutas]);

  const asignadasCount = useMemo(
    () => Object.values(asignacionPorStop).filter(Boolean).length,
    [asignacionPorStop]
  );

  const paradasPorRuta = useMemo(() => {
    const m = {};
    (paradas || []).forEach((p) => { (m[p.rutaId] ||= []).push(p); });
    Object.values(m).forEach((arr) => arr.sort((a, b) => a.orden - b.orden));
    return m;
  }, [paradas]);

  const rutaMap = useMemo(() => {
    const m = {}; (rutas || []).forEach((r) => { m[r.id] = r; }); return m;
  }, [rutas]);

  // Paradas vencidas sin gestionar: su ruta era de un día que YA pasó y siguen
  // abiertas. Desmontajes (= por recibir en bodega) primero. Aquí se delata el
  // desmontaje olvidado y la mercancía que nadie confirmó en bodega.
  const vencidas = useMemo(() => {
    const hoy = hoyIso();
    const out = [];
    (paradas || []).forEach((p) => {
      if (!['pendiente', 'en_camino'].includes(p.estado)) return;
      const ruta = rutaMap[p.rutaId] || null;
      const due = ruta?.fecha;
      if (!due || due >= hoy) return; // solo lo que ya pasó de fecha
      const rem = remisionesMap[p.remisionId];
      const ev = rem ? eventosMap[rem.cotizacionId] : null;
      if (!ev) return;
      out.push({ parada: p, ev, tipo: p.tipo, due, ruta });
    });
    out.sort((a, b) => {
      const da = a.tipo === 'recogida' ? 0 : 1; // desmontajes primero
      const db = b.tipo === 'recogida' ? 0 : 1;
      if (da !== db) return da - db;
      return a.due.localeCompare(b.due);
    });
    return out;
  }, [paradas, rutaMap, remisionesMap, eventosMap]);

  // Cierre de un MONTAJE (se hizo / no se hizo / reabrir)
  const cerrar = async (parada, estado, ctx = {}) => {
    let motivo;
    if (estado === 'no_realizada') {
      motivo = window.prompt('¿Por qué no se realizó? Queda en el registro de auditoría.');
      if (motivo === null) return; // canceló el prompt
    }
    const res = await cerrarParada(parada.id, estado, { motivo, tipo: ctx.tipo, cliente: ctx.cliente }, currentUser);
    if (!res.ok) { toast.error('No se pudo registrar', { description: res.error }); return; }
    toast.success(
      estado === 'completada' ? 'Confirmada como realizada'
      : estado === 'no_realizada' ? 'Registrada: no se hizo'
      : 'Reabierta'
    );
    await onReload();
  };

  // Abre el modal de recepción en bodega para un DESMONTAJE
  const abrirRecepcion = (parada, ev) => {
    const ruta = rutaMap[parada.rutaId];
    setRecepcion({ parada, ev, fechaProgramada: ruta?.fecha });
  };

  // -------- acciones --------

  // Asigna (o mueve / quita) el stop a un destino: "veh:<id>" o "bod:<id>".
  const asignarDestino = async (stop, raw) => {
    const actual = asignacionPorStop[stop.key];
    const paradaActual = actual?.parada || null;

    // Quitar del destino
    if (!raw) {
      if (paradaActual) {
        const res = await quitarParada(paradaActual.id);
        if (!res.ok) { toast.error('No se pudo quitar', { description: res.error }); return; }
        await onReload();
      }
      return;
    }

    const [kind, id] = raw.split(':');
    const esBodega = kind === 'bod';

    // ¿Ya está en ese mismo destino?
    let ruta = esBodega
      ? rutasDelDia.find((r) => r.bodegaId === id && !r.vehiculoId)
      : rutasDelDia.find((r) => r.vehiculoId === id);
    if (paradaActual && ruta && paradaActual.rutaId === ruta.id) return;

    // Crear la ruta del destino si no existe para el día
    if (!ruta) {
      const datos = esBodega ? { fecha, bodegaId: id } : { fecha, vehiculoId: id };
      const res = await crearRuta(datos, currentUser);
      if (!res.ok) { toast.error('No se pudo crear el destino', { description: res.error }); return; }
      ruta = res.data;
    }

    // Si estaba en otro destino, lo movemos
    if (paradaActual) {
      const res = await quitarParada(paradaActual.id);
      if (!res.ok) { toast.error('No se pudo mover', { description: res.error }); return; }
    }

    const orden = (paradas || []).filter((p) => p.rutaId === ruta.id).length + 1;
    const res2 = await agregarParada(ruta.id, stop.rem.id, stop.tipo, orden);
    if (!res2.ok) { toast.error('No se pudo asignar', { description: res2.error }); return; }
    toast.success(esBodega ? `En bodega: ${bodegaMap[id]?.nombre || ''}` : `Asignado a ${vehiculoMap[id]?.placa || 'carro'}`);
    await onReload();
  };

  const setRutaCampo = async (rutaId, patch) => {
    if (!rutaId) return;
    const res = await actualizarRuta(rutaId, patch);
    if (!res.ok) { toast.error('No se pudo guardar', { description: res.error }); return; }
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

  const eliminarRutaDelDia = async (ruta) => {
    const nombre = ruta.vehiculoId ? vehiculoMap[ruta.vehiculoId]?.placa : `bodega ${bodegaMap[ruta.bodegaId]?.nombre || ''}`;
    if (!confirm(`¿Quitar ${nombre || 'esto'} de la programación? Sus remisiones vuelven a quedar sin asignar.`)) return;
    const res = await eliminarRuta(ruta.id);
    if (!res.ok) { toast.error('No se pudo quitar', { description: res.error }); return; }
    await onReload();
  };

  const persistirOrden = async (cambios) => {
    const res = await actualizarOrdenParadas(cambios);
    if (!res.ok) { toast.error('No se pudo reordenar', { description: res.error }); return; }
    await onReload();
  };

  const nombresPersonal = (ruta) =>
    (ruta?.personalIds || []).map((id) => personalMap[id]?.nombre).filter(Boolean);

  const generarPDF = async (ruta) => {
    if (!ruta.horaSalidaEstimada) {
      toast.error('Falta la hora de citación', { description: 'Ponla antes de exportar la programación.' });
      return;
    }
    const veh = vehiculoMap[ruta.vehiculoId];
    const cuad = ruta.cuadrillaId ? cuadrillaMap[ruta.cuadrillaId] : null;
    const lista = paradasPorRuta[ruta.id] || [];
    try {
      await generarProgramacionPDF({
        ruta, paradas: lista, cuadrilla: cuad, extraPersonal: nombresPersonal(ruta),
        veh, eventosMap, remisionesMap, fecha
      });
    } catch (e) {
      toast.error('No se pudo generar el PDF', { description: e.message });
    }
  };

  const enviarWhatsApp = (ruta) => {
    if (!ruta.horaSalidaEstimada) {
      toast.error('Falta la hora de citación', { description: 'Ponla antes de enviar la programación.' });
      return;
    }
    const veh = vehiculoMap[ruta.vehiculoId];
    const cuad = ruta.cuadrillaId ? cuadrillaMap[ruta.cuadrillaId] : null;
    const lista = paradasPorRuta[ruta.id] || [];
    const texto = textoPrograma(ruta, lista, cuad, nombresPersonal(ruta), veh, eventosMap, remisionesMap, fecha);
    if (navigator.clipboard) navigator.clipboard.writeText(texto).catch(() => {});
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
    toast.success('Programación copiada', { description: 'Se abrió WhatsApp y se copió al portapapeles' });
  };

  const fechaDate = useMemo(() => { const [y, m, d] = fecha.split('-').map(Number); return new Date(y, m - 1, d); }, [fecha]);
  const moverDia = (n) => { const d = new Date(fechaDate); d.setDate(d.getDate() + n); setFecha(isoLocal(d)); };

  return (
    <div className="space-y-4">
      {/* Alerta: paradas vencidas sin gestionar (desmontaje olvidado / por recibir) */}
      {vencidas.length > 0 && (
        <PanelVencidas
          vencidas={vencidas}
          onCerrar={cerrar}
          onRecibir={abrirRecepcion}
          onVerDetalle={(ev, tipo) => setDetalle({ ev, tipo })}
        />
      )}

      {/* Selector de fecha */}
      <div className="card p-3 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => moverDia(-1)} className="btn-icon"><ChevronLeft className="w-4 h-4" /></button>
          <div>
            <div className="text-sm font-semibold capitalize">{fmtFechaLarga(fecha)}</div>
            <div className="text-[11px] text-fg-muted">
              {stopsDelDia.length} {stopsDelDia.length === 1 ? 'remisión' : 'remisiones'} · {asignadasCount} asignadas · {carrosVehiculo.length} carros
            </div>
          </div>
          <button onClick={() => moverDia(1)} className="btn-icon"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setFecha(hoyIso())} className={`btn-ghost text-[11px] ${fecha === hoyIso() ? 'text-brand' : ''}`}>Hoy</button>
          <button onClick={() => setFecha(manianaIso())} className={`btn-ghost text-[11px] ${fecha === manianaIso() ? 'text-brand' : ''}`}>Mañana</button>
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="input py-1 text-[12px] w-auto" />
        </div>
      </div>

      {/* Remisiones del día — cada una con sus selectores */}
      <div>
        <div className="text-[11px] uppercase tracking-wider font-bold text-fg-muted mb-2">
          Remisiones del día ({stopsDelDia.length})
        </div>
        {stopsDelDia.length === 0 ? (
          <div className="card p-6 text-center text-[12px] text-fg-muted">
            No hay montajes ni desmontajes finalizados para este día.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {stopsDelDia.map((s) => (
              <StopCard
                key={s.key}
                stop={s}
                asignacion={asignacionPorStop[s.key]}
                vehiculos={vehiculosActivos}
                bodegas={bodegasActivas}
                cuadrillas={cuadrillas || []}
                personal={personal || []}
                personalMap={personalMap}
                bodegaMap={bodegaMap}
                onAsignarDestino={asignarDestino}
                onSetCuadrilla={(ruta, id) => setRutaCampo(ruta?.id, { cuadrillaId: id })}
                onSetPersonal={(ruta, ids) => setRutaCampo(ruta?.id, { personalIds: ids })}
                onVerDetalle={() => setDetalle({ ev: s.ev, tipo: s.tipo })}
              />
            ))}
          </div>
        )}
      </div>

      {/* Carros del día (vista consolidada + PDF) */}
      <div className="space-y-3">
        <div className="text-[11px] uppercase tracking-wider font-bold text-fg-muted">
          Carros del día ({carrosVehiculo.length})
        </div>

        {carrosVehiculo.length === 0 ? (
          <div className="card p-10 text-center">
            <Truck className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
            <div className="text-sm font-semibold mb-1">Aún no hay carros con programación</div>
            <div className="text-xs text-fg-muted">Asigna una remisión a un carro arriba y aparecerá acá su hoja de ruta.</div>
          </div>
        ) : (
          <div className="space-y-3">
            {carrosVehiculo.map((ruta) => (
              <CarroCard
                key={ruta.id}
                ruta={ruta}
                veh={vehiculoMap[ruta.vehiculoId]}
                cuadrilla={ruta.cuadrillaId ? cuadrillaMap[ruta.cuadrillaId] : null}
                personalNombres={nombresPersonal(ruta)}
                paradas={paradasPorRuta[ruta.id] || []}
                remisionesMap={remisionesMap}
                eventosMap={eventosMap}
                onSetHora={(hora) => setRutaCampo(ruta.id, { horaSalidaEstimada: hora })}
                onSetNotas={(notas) => setRutaCampo(ruta.id, { notas })}
                onCerrarParada={cerrar}
                onRecibirBodega={abrirRecepcion}
                onQuitarParada={quitar}
                onPersistirOrden={persistirOrden}
                onOrdenarSugerido={ordenarSugerido}
                onWhatsApp={enviarWhatsApp}
                onPDF={generarPDF}
                onEliminar={eliminarRutaDelDia}
                onVerDetalle={(ev, tipo) => setDetalle({ ev, tipo })}
              />
            ))}
          </div>
        )}
      </div>

      {/* Se queda en bodega */}
      {retencionesBodega.length > 0 && (
        <div className="space-y-3">
          <div className="text-[11px] uppercase tracking-wider font-bold text-fg-muted">
            Se queda en bodega ({retencionesBodega.length})
          </div>
          {retencionesBodega.map((ruta) => (
            <BodegaCard
              key={ruta.id}
              ruta={ruta}
              bodega={bodegaMap[ruta.bodegaId]}
              paradas={paradasPorRuta[ruta.id] || []}
              remisionesMap={remisionesMap}
              eventosMap={eventosMap}
              onCerrarParada={cerrar}
              onQuitarParada={quitar}
              onEliminar={eliminarRutaDelDia}
              onVerDetalle={(ev, tipo) => setDetalle({ ev, tipo })}
            />
          ))}
        </div>
      )}

      {detalle && (
        <ModalDetalleStop detalle={detalle} onClose={() => setDetalle(null)} />
      )}

      {recepcion && (
        <ModalRecepcionBodega
          open
          parada={recepcion.parada}
          ev={recepcion.ev}
          fechaProgramada={recepcion.fechaProgramada}
          currentUser={currentUser}
          onClose={() => setRecepcion(null)}
          onConfirmada={async () => { setRecepcion(null); await onReload(); }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Panel de alerta: paradas vencidas sin confirmar (desmontajes primero)
// ---------------------------------------------------------------------
function PanelVencidas({ vencidas, onCerrar, onRecibir, onVerDetalle }) {
  const desmontajes = vencidas.filter((v) => v.tipo === 'recogida').length;
  const TOPE = 12;
  const visibles = vencidas.slice(0, TOPE);
  const resto = vencidas.length - visibles.length;
  return (
    <div className="card border-2 border-red-400/60 bg-red-50/40 dark:bg-red-500/5 p-3">
      <div className="flex items-center gap-2 mb-1">
        <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
        <span className="text-sm font-bold text-red-700 dark:text-red-300">
          {vencidas.length} {vencidas.length === 1 ? 'parada vencida sin gestionar' : 'paradas vencidas sin gestionar'}
        </span>
      </div>
      <div className="text-[11px] text-fg-muted mb-2.5">
        Ya pasó la fecha y nadie las cerró.
        {desmontajes > 0 && (
          <span className="text-red-600 dark:text-red-400 font-semibold">
            {' '}{desmontajes} {desmontajes === 1 ? 'es un desmontaje por recibir en bodega' : 'son desmontajes por recibir en bodega'}.
          </span>
        )}
      </div>
      <div className="space-y-1.5">
        {visibles.map((v) => {
          const desmontaje = v.tipo === 'recogida';
          return (
            <div key={v.parada.id} className="flex items-center gap-2 flex-wrap p-2 rounded-lg bg-surface border border-red-200 dark:border-red-500/30">
              <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                desmontaje ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300 border-red-300 dark:border-red-500/40'
                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
              }`}>{TIPO_LABEL[v.tipo]}</span>
              <span className="text-[11px] font-semibold truncate flex-1 min-w-0">{v.ev.razonSocial || 'Sin cliente'}</span>
              <span className="text-[10px] text-fg-muted whitespace-nowrap">era {fmtFechaCorta(v.due)}</span>
              <button onClick={() => onVerDetalle(v.ev, v.tipo)} className="btn-icon w-6 h-6" title="Ver detalle"><Eye className="w-3.5 h-3.5" /></button>
              {desmontaje ? (
                <button
                  onClick={() => onRecibir(v.parada, v.ev)}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand border border-brand/40 rounded-full px-2 py-0.5 hover:bg-brand/10"
                >
                  <PackageCheck className="w-3 h-3" /> Recibir en bodega
                </button>
              ) : (
                <BotonesCierre estado={v.parada.estado} onCerrar={(estado) => onCerrar(v.parada, estado, { tipo: v.tipo, cliente: v.ev.razonSocial })} />
              )}
            </div>
          );
        })}
        {resto > 0 && (
          <div className="text-[11px] text-fg-muted text-center pt-1">
            y {resto} {resto === 1 ? 'parada vencida más' : 'paradas vencidas más'} sin gestionar
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Tarjeta de remisión con sus selectores (destino / cuadrilla / personal)
// ---------------------------------------------------------------------
function StopCard({
  stop, asignacion, vehiculos, bodegas, cuadrillas, personal, personalMap, bodegaMap,
  onAsignarDestino, onSetCuadrilla, onSetPersonal, onVerDetalle
}) {
  const { ev, tipo, info } = stop;
  const cerrada = info?.tipo === 'cerrado';
  const ruta = asignacion?.ruta || null;
  const enBodega = !!ruta?.bodegaId && !ruta?.vehiculoId;
  const asignado = !!ruta;
  const destinoValue = ruta?.vehiculoId ? `veh:${ruta.vehiculoId}` : ruta?.bodegaId ? `bod:${ruta.bodegaId}` : '';

  return (
    <div className={`card p-2.5 ${asignado ? `ring-1 ${enBodega ? 'ring-amber-400/50' : 'ring-emerald-400/40'}` : cerrada ? 'ring-1 ring-amber-400/40' : ''}`}>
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

      {/* Selectores */}
      <div className="mt-2 pt-2 border-t border-border space-y-1.5">
        {/* Destino: vehículo o bodega */}
        <div className="flex items-center gap-1.5">
          {enBodega ? <Warehouse className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" /> : <Truck className="w-3.5 h-3.5 text-fg-muted flex-shrink-0" />}
          <select
            value={destinoValue}
            onChange={(e) => onAsignarDestino(stop, e.target.value)}
            className={`input py-1 text-[11px] w-full ${
              enBodega ? 'border-amber-300 dark:border-amber-500/40' : asignado ? 'border-emerald-300 dark:border-emerald-500/40' : ''
            }`}
          >
            <option value="">— Sin asignar —</option>
            <optgroup label="Vehículos">
              {vehiculos.map((v) => <option key={v.id} value={`veh:${v.id}`}>{v.placa}{v.marca ? ` · ${v.marca}` : ''}</option>)}
            </optgroup>
            {bodegas.length > 0 && (
              <optgroup label="Se queda en bodega">
                {bodegas.map((b) => <option key={b.id} value={`bod:${b.id}`}>📦 {b.nombre}</option>)}
              </optgroup>
            )}
          </select>
        </div>

        {enBodega ? (
          <div className="text-[10px] text-amber-700 dark:text-amber-400 flex items-center gap-1 pl-5">
            <Warehouse className="w-3 h-3" /> Se queda en {bodegaMap[ruta.bodegaId]?.nombre || 'bodega'} · no requiere cuadrilla
          </div>
        ) : (
          <>
            {/* Cuadrilla */}
            <div className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-fg-muted flex-shrink-0" />
              <select
                value={ruta?.cuadrillaId || ''}
                disabled={!asignado}
                onChange={(e) => onSetCuadrilla(ruta, e.target.value || null)}
                className="input py-1 text-[11px] w-full disabled:opacity-50"
                title={asignado ? 'Cuadrilla del carro' : 'Elige un carro primero'}
              >
                <option value="">{asignado ? '— Sin cuadrilla —' : 'Elige carro primero'}</option>
                {cuadrillas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>

            {/* Personal suelto */}
            <PersonalPicker
              personal={personal}
              personalMap={personalMap}
              selectedIds={ruta?.personalIds || []}
              disabled={!asignado}
              onChange={(ids) => onSetPersonal(ruta, ids)}
            />
          </>
        )}
      </div>
    </div>
  );
}

// Selector de personas sueltas (chips + agregar)
function PersonalPicker({ personal, personalMap, selectedIds, onChange, disabled }) {
  const selected = selectedIds || [];
  const disponibles = (personal || []).filter((p) => !selected.includes(p.id));
  return (
    <div>
      <div className="flex items-center gap-1.5">
        <UserPlus className="w-3.5 h-3.5 text-fg-muted flex-shrink-0" />
        <select
          value=""
          disabled={disabled || disponibles.length === 0}
          onChange={(e) => { if (e.target.value) onChange([...selected, e.target.value]); }}
          className="input py-1 text-[11px] w-full disabled:opacity-50"
        >
          <option value="">
            {disabled ? 'Elige carro primero' : selected.length ? '+ Agregar personal…' : '— Personal (opcional) —'}
          </option>
          {disponibles.map((p) => (
            <option key={p.id} value={p.id}>{p.nombre}{p.cargo ? ` · ${p.cargo}` : ''}</option>
          ))}
        </select>
      </div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1 pl-5">
          {selected.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 text-[10px] bg-surface-sunken border border-border rounded-full pl-2 pr-1 py-0.5">
              {personalMap[id]?.nombre || 'Persona'}
              <button onClick={() => onChange(selected.filter((x) => x !== id))} className="hover:text-red-500" title="Quitar">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Tarjeta del carro (vista consolidada de la programación + PDF)
// ---------------------------------------------------------------------
function CarroCard({
  ruta, veh, cuadrilla, personalNombres, paradas, remisionesMap, eventosMap,
  onSetHora, onSetNotas, onCerrarParada, onRecibirBodega, onQuitarParada, onPersistirOrden, onOrdenarSugerido, onWhatsApp, onPDF, onEliminar, onVerDetalle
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

  const miembros = (cuadrilla?.miembros || []).map((m) => m.nombre).filter(Boolean);
  const equipo = [...miembros, ...(personalNombres || [])];
  const sinHora = !ruta.horaSalidaEstimada;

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
          <button onClick={() => onPDF(ruta)} className="btn-primary text-[11px]" disabled={paradas.length === 0 || sinHora} title={sinHora ? 'Pon la hora de citación primero' : 'Descargar PDF'}>
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button onClick={() => onWhatsApp(ruta)} className="btn-ghost text-[11px]" disabled={paradas.length === 0 || sinHora} title={sinHora ? 'Pon la hora de citación primero' : 'Copiar texto para WhatsApp'}>
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
          </button>
          <button onClick={() => onEliminar(ruta)} className="btn-icon text-red-600 dark:text-red-400" title="Quitar carro"><X className="w-4 h-4" /></button>
        </div>
      </div>

      {/* Equipo + hora de citación */}
      <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
        <div className="flex items-center gap-2 text-[12px] min-w-0">
          <Users className="w-4 h-4 text-fg-muted flex-shrink-0" />
          {cuadrilla ? (
            <span className="font-semibold">{cuadrilla.nombre}</span>
          ) : equipo.length === 0 ? (
            <span className="text-fg-subtle italic">Sin cuadrilla — asígnala en la tarjeta de la remisión</span>
          ) : null}
          {equipo.length > 0 && <span className="text-fg-muted truncate">{equipo.join(', ')}</span>}
        </div>
        <label className={`flex items-center gap-2 text-[12px] rounded-lg px-1 ${sinHora ? 'ring-2 ring-red-400/50' : ''}`}>
          <Clock className={`w-4 h-4 flex-shrink-0 ${sinHora ? 'text-red-500' : 'text-fg-muted'}`} />
          <input
            type="time"
            value={(ruta.horaSalidaEstimada || '').slice(0, 5)}
            onChange={(e) => onSetHora(e.target.value || null)}
            className="input py-1 text-[12px] w-auto"
            title="Hora de citación"
          />
          {ruta.horaSalidaEstimada ? (
            <span className="text-[11px] font-bold text-brand">{ampm(ruta.horaSalidaEstimada)}</span>
          ) : (
            <span className="text-[10px] font-bold text-red-500 whitespace-nowrap">obligatoria</span>
          )}
          <span className="text-[10px] text-fg-subtle whitespace-nowrap">citación</span>
        </label>
      </div>

      {/* Paradas (arrastrables) */}
      {paradas.length === 0 ? (
        <div className="text-[11px] text-fg-subtle italic py-3 text-center border border-dashed border-border rounded-lg">
          Asigna remisiones a este carro desde las tarjetas de arriba.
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
                    key={p.id} parada={p} indice={i} ev={ev} info={info} rutaFecha={ruta.fecha}
                    onVerDetalle={onVerDetalle} onQuitar={onQuitarParada}
                    onCerrar={onCerrarParada} onRecibirBodega={onRecibirBodega}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Observaciones para la cuadrilla (van en el PDF, debajo de la programación) */}
      <NotasCarro notas={ruta.notas} onSave={onSetNotas} />
    </div>
  );
}

// ---------------------------------------------------------------------
// Observaciones de un carro: presets de un clic + texto libre.
// Guarda en blur para no disparar una escritura por cada tecla.
// ---------------------------------------------------------------------
function NotasCarro({ notas, onSave }) {
  const [val, setVal] = useState(notas || '');
  useEffect(() => { setVal(notas || ''); }, [notas]);

  const dirty = val.trim() !== (notas || '').trim();

  const agregarPreset = (txt) => {
    setVal((v) => {
      const lineas = v.split('\n').map((l) => l.trim());
      if (lineas.includes(txt)) return v; // evitar duplicado
      const base = v.trim();
      return base ? `${base}\n${txt}` : txt;
    });
  };

  const guardar = () => { if (dirty) onSave(val.trim()); };

  return (
    <div className="mt-3 pt-3 border-t border-border">
      <div className="flex items-center gap-1.5 mb-1.5">
        <StickyNote className="w-3.5 h-3.5 text-fg-muted" />
        <span className="text-[11px] font-bold uppercase tracking-wide text-fg-muted">Observaciones para la cuadrilla</span>
        <span className="text-[10px] text-fg-subtle">· salen en el PDF</span>
      </div>
      <div className="flex flex-wrap gap-1 mb-1.5">
        {PRESETS_NOTAS.map((txt) => (
          <button
            key={txt}
            type="button"
            onClick={() => agregarPreset(txt)}
            className="text-[10px] px-2 py-0.5 rounded-full border border-border text-fg-muted hover:border-brand hover:text-brand transition-colors"
            title="Agregar a las observaciones"
          >
            + {txt}
          </button>
        ))}
      </div>
      <textarea
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onBlur={guardar}
        rows={2}
        placeholder="Ej: El cliente no puede recibir en otro horario. Llamar antes de llegar."
        className="input text-[12px] w-full resize-y"
      />
      {dirty && (
        <div className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
          Sin guardar — toca fuera del campo para guardar.
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Tarjeta de "se queda en bodega" (lista simple, sin ruta/citación)
// ---------------------------------------------------------------------
function BodegaCard({ ruta, bodega, paradas, remisionesMap, eventosMap, onCerrarParada, onQuitarParada, onEliminar, onVerDetalle }) {
  return (
    <div className="card p-4 ring-1 ring-amber-400/30">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3 py-1.5">
            <Warehouse className="w-5 h-5 text-amber-600 dark:text-amber-400 mr-2" />
            <span className="font-serif font-bold text-lg">{bodega?.nombre || 'Bodega'}</span>
          </div>
          <div className="text-[11px] text-fg-muted">
            <div>{paradas.length} {paradas.length === 1 ? 'remisión' : 'remisiones'} en bodega</div>
            {bodega?.direccion && <div className="truncate">{bodega.direccion}</div>}
          </div>
        </div>
        <button onClick={() => onEliminar(ruta)} className="btn-icon text-red-600 dark:text-red-400" title="Quitar"><X className="w-4 h-4" /></button>
      </div>

      {paradas.length === 0 ? (
        <div className="text-[11px] text-fg-subtle italic py-3 text-center border border-dashed border-border rounded-lg">
          Asigna remisiones a esta bodega desde las tarjetas de arriba.
        </div>
      ) : (
        <div className="space-y-1.5">
          {paradas.map((p) => {
            const rem = remisionesMap[p.remisionId];
            const ev = rem ? eventosMap[rem.cotizacionId] : null;
            const info = ev ? (p.tipo === 'recogida' ? ev.desmontaje : ev.montaje) : null;
            const cerrada = info?.tipo === 'cerrado';
            return (
              <div key={p.id} className="flex items-start gap-2 p-2 rounded-lg border border-border bg-surface-sunken/40">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[9px] font-bold uppercase px-1 py-0.5 rounded border ${
                      p.tipo === 'entrega' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30'
                    }`}>{TIPO_LABEL[p.tipo]}</span>
                    {info?.hora && <span className="text-[11px] font-bold flex items-center gap-0.5">{cerrada && <Lock className="w-2.5 h-2.5 text-amber-500" />}{hora12(info.hora)}</span>}
                    <span className="text-[12px] font-semibold truncate">{ev?.razonSocial || 'Sin cliente'}</span>
                  </div>
                  {descItems(ev || {}) && <div className="text-[10px] text-fg-subtle mt-0.5 line-clamp-1">{descItems(ev)}</div>}
                  {onCerrarParada && <BotonesCierre estado={p.estado} onCerrar={(estado) => onCerrarParada(p, estado, { tipo: p.tipo, cliente: ev?.razonSocial })} />}
                </div>
                <div className="flex items-center gap-0.5 flex-shrink-0">
                  <button onClick={() => ev && onVerDetalle(ev, p.tipo)} className="btn-icon w-6 h-6" title="Ver detalle"><Eye className="w-3.5 h-3.5" /></button>
                  <button onClick={() => onQuitarParada(p)} className="btn-icon w-6 h-6 text-red-600 dark:text-red-400" title="Quitar"><X className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Fila de parada arrastrable (drag handle a la izquierda)
function ParadaSortable({ parada: p, indice: i, ev, info, rutaFecha, onVerDetalle, onQuitar, onCerrar, onRecibirBodega }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id });
  const cerrada = info?.tipo === 'cerrado';
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  const hecha = p.estado === 'completada';
  const noHecha = p.estado === 'no_realizada';
  const esDesmontaje = p.tipo === 'recogida';
  // Sólo se gestiona el día de la ruta o después (no antes de tiempo)
  const yaLlego = !rutaFecha || rutaFecha <= hoyIso();
  const ctx = { tipo: p.tipo, cliente: ev?.razonSocial };
  return (
    <div ref={setNodeRef} style={style}
      className={`flex items-start gap-2 p-2 rounded-lg border ${
        hecha ? 'bg-emerald-50/40 dark:bg-emerald-500/5 border-emerald-200 dark:border-emerald-500/30'
        : noHecha ? 'bg-red-50/40 dark:bg-red-500/5 border-red-200 dark:border-red-500/30'
        : isDragging ? 'bg-surface-sunken/40 border-brand shadow-lg' : 'bg-surface-sunken/40 border-border'
      }`}>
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
        <ControlParada
          parada={p} ev={ev} esDesmontaje={esDesmontaje} yaLlego={yaLlego}
          onCerrar={onCerrar ? (estado) => onCerrar(p, estado, ctx) : null}
          onRecibirBodega={onRecibirBodega}
        />
      </div>
      <div className="flex items-center gap-0.5 flex-shrink-0">
        <button onClick={() => ev && onVerDetalle(ev, p.tipo)} className="btn-icon w-6 h-6" title="Ver detalle"><Eye className="w-3.5 h-3.5" /></button>
        <button onClick={() => onQuitar(p)} className="btn-icon w-6 h-6 text-red-600 dark:text-red-400" title="Quitar"><X className="w-3.5 h-3.5" /></button>
      </div>
    </div>
  );
}

// Control de gestión de una parada según tipo y si ya llegó su día.
// Montaje → se hizo / no se hizo. Desmontaje → recibir en bodega.
function ControlParada({ parada: p, ev, esDesmontaje, yaLlego, onCerrar, onRecibirBodega }) {
  if (esDesmontaje) {
    if (p.recibidoBodegaEn) {
      return (
        <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
          <PackageCheck className="w-3.5 h-3.5" /> Recibida en bodega{p.recibidoBodegaCompleto === false ? ' · con novedad' : ''}
        </span>
      );
    }
    if (!yaLlego) {
      return <span className="block mt-1 text-[10px] text-fg-subtle italic">Se recibe en bodega el día del desmontaje</span>;
    }
    return (
      <button
        onClick={() => onRecibirBodega?.(p, ev)}
        className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold text-brand border border-brand/40 rounded-full px-2 py-0.5 hover:bg-brand/10"
      >
        <PackageCheck className="w-3 h-3" /> Recibir en bodega
      </button>
    );
  }
  // Montaje
  if (!yaLlego) {
    return <span className="block mt-1 text-[10px] text-fg-subtle italic">Se confirma el día del montaje</span>;
  }
  return onCerrar ? <BotonesCierre estado={p.estado} onCerrar={onCerrar} /> : null;
}

// Control compacto de cierre: confirmar / no se hizo / reabrir.
function BotonesCierre({ estado, onCerrar }) {
  if (estado === 'completada') {
    return (
      <button onClick={() => onCerrar('pendiente')}
        className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
        title="Confirmada — clic para reabrir">
        <CheckCircle2 className="w-3.5 h-3.5" /> Se hizo
      </button>
    );
  }
  if (estado === 'no_realizada') {
    return (
      <button onClick={() => onCerrar('pendiente')}
        className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold text-red-600 dark:text-red-400 hover:underline"
        title="No se hizo — clic para reabrir">
        <XCircle className="w-3.5 h-3.5" /> No se hizo
      </button>
    );
  }
  return (
    <div className="flex items-center gap-2 mt-1">
      <button onClick={() => onCerrar('completada')}
        className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/40 rounded-full px-2 py-0.5 hover:bg-emerald-50 dark:hover:bg-emerald-500/10">
        <CheckCircle2 className="w-3 h-3" /> Se hizo
      </button>
      <button onClick={() => onCerrar('no_realizada')}
        className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700 dark:text-red-400 border border-red-300 dark:border-red-500/40 rounded-full px-2 py-0.5 hover:bg-red-50 dark:hover:bg-red-500/10">
        <XCircle className="w-3 h-3" /> No se hizo
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------
// Modal de detalle de una remisión/stop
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
function textoPrograma(ruta, paradas, cuadrilla, personalNombres, veh, eventosMap, remisionesMap, fecha) {
  const L = [];
  L.push(`PROGRAMACIÓN ${fmtFechaLarga(fecha).toUpperCase()}`);
  const equipo = [...(cuadrilla?.miembros || []).map((m) => m.nombre).filter(Boolean), ...(personalNombres || [])];
  const cab = [];
  if (equipo.length) cab.push(equipo.join(', '));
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

  const notas = (ruta.notas || '').trim();
  if (notas) {
    L.push('📝 OBSERVACIONES:');
    notas.split('\n').forEach((linea) => { if (linea.trim()) L.push(`  • ${linea.trim()}`); });
    L.push('');
  }

  return L.join('\n').trim();
}
