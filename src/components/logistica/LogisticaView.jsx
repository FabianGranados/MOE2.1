import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDown, ArrowUp, Calendar, Car, ChevronLeft, ChevronRight, Clock,
  Loader2, MapPin, Navigation, Package, PackagePlus, Pencil, Plus, Route, Sparkles, Trash2, Truck, UserPlus, Users, Warehouse, Wrench
} from 'lucide-react';
import { money, fmtFechaCorta, fmtFechaLarga, diasHasta } from '../../utils/format.js';
import {
  fetchVehiculos, fetchRutas, fetchTodasParadas, cambiarEstadoRuta, eliminarRuta,
  actualizarOrdenParadas
} from '../../data/logistica.js';
import { fetchCuadrillas, eliminarCuadrilla } from '../../data/cuadrillas.js';
import { fetchBodegas, eliminarBodega } from '../../data/bodegas.js';
import { fetchPersonal, eliminarPersona } from '../../data/personal.js';

// Abre la dirección en Google Maps (navegación en el celular)
function mapsUrl(direccion) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`;
}
import { ModalVehiculos } from './ModalVehiculos.jsx';
import { ModalCuadrilla } from './ModalCuadrilla.jsx';
import { ModalBodega } from './ModalBodega.jsx';
import { ModalPersonal } from './ModalPersonal.jsx';
import { ProgramacionView } from './ProgramacionView.jsx';

const TABS = [
  { key: 'programacion', label: 'Programación', Icon: Sparkles },
  { key: 'calendario', label: 'Calendario', Icon: Calendar },
  { key: 'rutas',      label: 'Rutas',      Icon: Route },
  { key: 'cuadrillas', label: 'Cuadrillas', Icon: Users },
  { key: 'personal',   label: 'Personal',   Icon: UserPlus },
  { key: 'vehiculos',  label: 'Vehículos',  Icon: Car },
  { key: 'bodegas',    label: 'Bodegas',    Icon: Warehouse }
];

const ESTADO_RUTA_META = {
  planificada: { label: 'Planificada', dot: 'bg-amber-500',  color: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30' },
  en_ruta:     { label: 'En ruta',     dot: 'bg-blue-500',   color: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border-blue-200 dark:border-blue-500/30' },
  completada:  { label: 'Completada',  dot: 'bg-emerald-500',color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' },
  cancelada:   { label: 'Cancelada',   dot: 'bg-stone-500',  color: 'bg-stone-50 text-stone-700 dark:bg-stone-500/10 dark:text-stone-400 border-stone-200 dark:border-stone-500/30' }
};

const NOMBRES_DIA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function rangoSemana(offset) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dia = hoy.getDay() === 0 ? 7 : hoy.getDay();
  const lunes = new Date(hoy);
  lunes.setDate(hoy.getDate() - (dia - 1) + offset * 7);
  const dias = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(lunes);
    d.setDate(lunes.getDate() + i);
    dias.push(d);
  }
  return dias;
}

const toIso = (d) => d.toISOString().slice(0, 10);
const esHoy = (d) => { const h = new Date(); h.setHours(0, 0, 0, 0); return d.getTime() === h.getTime(); };

export function LogisticaView({ events, remisionesApi, currentUser }) {
  const [tab, setTab] = useState('programacion');
  const [vehiculos, setVehiculos] = useState([]);
  const [rutas, setRutas] = useState([]);
  const [paradas, setParadas] = useState([]);
  const [cuadrillas, setCuadrillas] = useState([]);
  const [bodegas, setBodegas] = useState([]);
  const [personal, setPersonal] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [offsetSem, setOffsetSem] = useState(0);
  const [vehiculoEdicion, setVehiculoEdicion] = useState(null);
  const [mostrandoVehiculo, setMostrandoVehiculo] = useState(false);
  const [cuadrillaEdicion, setCuadrillaEdicion] = useState(null);
  const [mostrandoCuadrilla, setMostrandoCuadrilla] = useState(false);
  const [bodegaEdicion, setBodegaEdicion] = useState(null);
  const [mostrandoBodega, setMostrandoBodega] = useState(false);
  const [personaEdicion, setPersonaEdicion] = useState(null);
  const [mostrandoPersona, setMostrandoPersona] = useState(false);

  const reload = async (silent = false) => {
    if (!silent) setCargando(true);
    const [veh, ru, pa, cu, bo, pe] = await Promise.all([
      fetchVehiculos(), fetchRutas(), fetchTodasParadas(), fetchCuadrillas(), fetchBodegas(), fetchPersonal()
    ]);
    setVehiculos(veh);
    setRutas(ru);
    setParadas(pa);
    setCuadrillas(cu);
    setBodegas(bo);
    setPersonal(pe);
    setCargando(false);
  };
  useEffect(() => { reload(); }, []);

  // Maps
  const eventosMap = useMemo(() => {
    const m = {}; (events || []).forEach((e) => { m[e.id] = e; }); return m;
  }, [events]);

  const remisionesMap = useMemo(() => {
    const m = {}; (remisionesApi?.remisiones || []).forEach((r) => { m[r.id] = r; }); return m;
  }, [remisionesApi?.remisiones]);

  const vehiculoMap = useMemo(() => {
    const m = {}; vehiculos.forEach((v) => { m[v.id] = v; }); return m;
  }, [vehiculos]);

  const paradasPorRuta = useMemo(() => {
    const m = {};
    paradas.forEach((p) => {
      if (!m[p.rutaId]) m[p.rutaId] = [];
      m[p.rutaId].push(p);
    });
    return m;
  }, [paradas]);

  // Remisiones disponibles para programar (armadas pero sin parada activa)
  const remisionesDisponibles = useMemo(() => {
    const remIds = new Set(paradas.filter((p) => ['pendiente', 'en_camino'].includes(p.estado)).map((p) => p.remisionId));
    return (remisionesApi?.remisiones || []).filter((r) => {
      if (!r.finalizada) return false;
      if (!['armada', 'pendiente_armado'].includes(r.estadoBodega)) return false;
      return !remIds.has(r.id);
    });
  }, [remisionesApi?.remisiones, paradas]);

  // KPIs
  const stats = useMemo(() => {
    const hoyStr = new Date().toISOString().slice(0, 10);
    const enRutaHoy = rutas.filter((r) => r.fecha === hoyStr && r.estado === 'en_ruta').length;
    const planificadasHoy = rutas.filter((r) => r.fecha === hoyStr && r.estado === 'planificada').length;
    const totalParadasHoy = paradas.filter((p) => {
      const ruta = rutas.find((r) => r.id === p.rutaId);
      return ruta?.fecha === hoyStr;
    }).length;
    const vehDisponibles = vehiculos.filter((v) => v.estado === 'disponible').length;
    return {
      enRutaHoy, planificadasHoy, totalParadasHoy,
      vehDisponibles, vehTotal: vehiculos.length,
      sinProgramar: remisionesDisponibles.length
    };
  }, [rutas, paradas, vehiculos, remisionesDisponibles]);

  // Semana
  const dias = useMemo(() => rangoSemana(offsetSem), [offsetSem]);
  const rutasPorDia = useMemo(() => {
    const m = {};
    rutas.forEach((r) => {
      if (!m[r.fecha]) m[r.fecha] = [];
      m[r.fecha].push(r);
    });
    return m;
  }, [rutas]);

  const handleCambiarEstadoRuta = async (ruta, nuevoEstado) => {
    const res = await cambiarEstadoRuta(ruta.id, nuevoEstado);
    if (!res.ok) { toast.error('No se pudo cambiar el estado', { description: res.error }); return; }
    toast.success(`Ruta ${nuevoEstado === 'en_ruta' ? 'iniciada' : 'completada'}`);
    await reload();
  };

  // Sube o baja una parada dentro de su ruta (intercambia el orden con la vecina)
  const handleReordenarParada = async (rutaId, parada, direccion) => {
    const lista = (paradasPorRuta[rutaId] || []).slice().sort((a, b) => a.orden - b.orden);
    const idx = lista.findIndex((p) => p.id === parada.id);
    const destino = direccion === 'arriba' ? idx - 1 : idx + 1;
    if (idx < 0 || destino < 0 || destino >= lista.length) return;
    const vecina = lista[destino];
    const res = await actualizarOrdenParadas([
      { id: parada.id, orden: vecina.orden },
      { id: vecina.id, orden: parada.orden }
    ]);
    if (!res.ok) { toast.error('No se pudo reordenar', { description: res.error }); return; }
    await reload();
  };

  const handleEliminarRuta = async (ruta) => {
    if (!confirm(`¿Eliminar ruta ${ruta.numero}? Las remisiones volverán a estar disponibles.`)) return;
    const res = await eliminarRuta(ruta.id);
    if (!res.ok) { toast.error('No se pudo eliminar', { description: res.error }); return; }
    toast.success('Ruta eliminada');
    await reload();
  };

  const handleEliminarCuadrilla = async (c) => {
    if (!confirm(`¿Eliminar la cuadrilla "${c.nombre}"?`)) return;
    const res = await eliminarCuadrilla(c.id);
    if (!res.ok) { toast.error('No se pudo eliminar', { description: res.error }); return; }
    toast.success('Cuadrilla eliminada');
    await reload();
  };

  const handleEliminarBodega = async (b) => {
    if (!confirm(`¿Eliminar la bodega "${b.nombre}"?`)) return;
    const res = await eliminarBodega(b.id);
    if (!res.ok) { toast.error('No se pudo eliminar', { description: res.error }); return; }
    toast.success('Bodega eliminada');
    await reload();
  };

  const handleEliminarPersona = async (p) => {
    if (!confirm(`¿Eliminar a "${p.nombre}"?`)) return;
    const res = await eliminarPersona(p.id);
    if (!res.ok) { toast.error('No se pudo eliminar', { description: res.error }); return; }
    toast.success('Persona eliminada');
    await reload();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-serif font-semibold tracking-tight">Logística</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            Programación de rutas, vehículos y entregas
          </p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiBox label="En ruta hoy" valor={stats.enRutaHoy} Icon={Truck} color="indigo" />
        <KpiBox label="Planificadas hoy" valor={stats.planificadasHoy} Icon={Clock} color="amber" />
        <KpiBox label="Paradas hoy" valor={stats.totalParadasHoy} Icon={MapPin} color="brand" />
        <KpiBox label="Vehículos disponibles" valor={`${stats.vehDisponibles}/${stats.vehTotal}`} Icon={Car} color="success" />
        <KpiBox
          label="Sin programar"
          valor={stats.sinProgramar}
          extra="remisiones armadas"
          Icon={PackagePlus}
          color={stats.sinProgramar > 0 ? 'danger' : 'success'}
          alerta={stats.sinProgramar > 0}
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => {
          const active = tab === t.key;
          const { Icon } = t;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 text-[12px] font-semibold transition border-b-2 -mb-px flex items-center gap-1.5 ${
                active ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {cargando ? (
        <div className="card p-12 text-center">
          <Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" />
        </div>
      ) : tab === 'programacion' ? (
        <ProgramacionView
          events={events}
          remisiones={remisionesApi?.remisiones || []}
          vehiculos={vehiculos}
          cuadrillas={cuadrillas}
          personal={personal}
          bodegas={bodegas}
          rutas={rutas}
          paradas={paradas}
          currentUser={currentUser}
          onReload={() => reload(true)}
        />
      ) : tab === 'calendario' ? (
        <CalendarioSemana
          dias={dias}
          rutasPorDia={rutasPorDia}
          paradasPorRuta={paradasPorRuta}
          vehiculoMap={vehiculoMap}
          offsetSem={offsetSem}
          setOffsetSem={setOffsetSem}
          onCambiarEstado={handleCambiarEstadoRuta}
          onEliminar={handleEliminarRuta}
        />
      ) : tab === 'rutas' ? (
        <ListaRutas
          rutas={rutas}
          paradasPorRuta={paradasPorRuta}
          vehiculoMap={vehiculoMap}
          remisionesMap={remisionesMap}
          eventosMap={eventosMap}
          onCambiarEstado={handleCambiarEstadoRuta}
          onEliminar={handleEliminarRuta}
          onReordenar={handleReordenarParada}
        />
      ) : tab === 'cuadrillas' ? (
        <ListaCuadrillas
          cuadrillas={cuadrillas}
          vehiculoMap={vehiculoMap}
          onCrear={() => { setCuadrillaEdicion(null); setMostrandoCuadrilla(true); }}
          onEditar={(c) => { setCuadrillaEdicion(c); setMostrandoCuadrilla(true); }}
          onEliminar={handleEliminarCuadrilla}
        />
      ) : tab === 'personal' ? (
        <ListaPersonal
          personal={personal}
          onCrear={() => { setPersonaEdicion(null); setMostrandoPersona(true); }}
          onEditar={(p) => { setPersonaEdicion(p); setMostrandoPersona(true); }}
          onEliminar={handleEliminarPersona}
        />
      ) : tab === 'bodegas' ? (
        <ListaBodegas
          bodegas={bodegas}
          onCrear={() => { setBodegaEdicion(null); setMostrandoBodega(true); }}
          onEditar={(b) => { setBodegaEdicion(b); setMostrandoBodega(true); }}
          onEliminar={handleEliminarBodega}
        />
      ) : (
        <ListaVehiculos
          vehiculos={vehiculos}
          onCrear={() => { setVehiculoEdicion(null); setMostrandoVehiculo(true); }}
          onEditar={(v) => { setVehiculoEdicion(v); setMostrandoVehiculo(true); }}
        />
      )}

      {mostrandoVehiculo && (
        <ModalVehiculos
          open={mostrandoVehiculo}
          onClose={() => { setMostrandoVehiculo(false); setVehiculoEdicion(null); }}
          vehiculo={vehiculoEdicion}
          onGuardado={async () => {
            setMostrandoVehiculo(false);
            await reload();
          }}
        />
      )}

      {mostrandoCuadrilla && (
        <ModalCuadrilla
          open={mostrandoCuadrilla}
          onClose={() => { setMostrandoCuadrilla(false); setCuadrillaEdicion(null); }}
          cuadrilla={cuadrillaEdicion}
          vehiculos={vehiculos}
          onGuardada={async () => {
            setMostrandoCuadrilla(false);
            setCuadrillaEdicion(null);
            await reload();
          }}
        />
      )}

      {mostrandoBodega && (
        <ModalBodega
          open={mostrandoBodega}
          onClose={() => { setMostrandoBodega(false); setBodegaEdicion(null); }}
          bodega={bodegaEdicion}
          onGuardada={async () => { setMostrandoBodega(false); setBodegaEdicion(null); await reload(); }}
        />
      )}

      {mostrandoPersona && (
        <ModalPersonal
          open={mostrandoPersona}
          onClose={() => { setMostrandoPersona(false); setPersonaEdicion(null); }}
          persona={personaEdicion}
          onGuardada={async () => { setMostrandoPersona(false); setPersonaEdicion(null); await reload(); }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de cuadrillas (equipos: jefe + auxiliares)
// ---------------------------------------------------------------------
const ROL_MIEMBRO_META = {
  jefe: { label: 'Jefe', color: 'bg-brand/10 text-brand border-brand/30' },
  conductor: { label: 'Conductor', color: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border-blue-200 dark:border-blue-500/30' },
  auxiliar: { label: 'Auxiliar', color: 'bg-surface-sunken text-fg-muted border-border' }
};

function ListaCuadrillas({ cuadrillas, vehiculoMap, onCrear, onEditar, onEliminar }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button onClick={onCrear} className="btn-primary text-[11px]">
          <Plus className="w-3.5 h-3.5" /> Nueva cuadrilla
        </button>
      </div>
      {cuadrillas.length === 0 ? (
        <div className="card p-10 text-center">
          <Users className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Aún no hay cuadrillas</div>
          <div className="text-xs text-fg-muted">Crea tus equipos (jefe + auxiliares) para asignarlos a los carros al programar.</div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cuadrillas.map((c) => {
            const veh = c.vehiculoId ? vehiculoMap[c.vehiculoId] : null;
            const jefe = c.miembros.find((m) => m.rol === 'jefe');
            return (
              <div key={c.id} className="card p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="font-serif font-semibold text-base truncate">{c.nombre}</div>
                    {veh && (
                      <div className="flex items-center gap-1 text-[11px] text-fg-muted mt-0.5">
                        <Car className="w-3.5 h-3.5" /> <span className="font-mono">{veh.placa}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={() => onEditar(c)} className="btn-icon w-7 h-7" title="Editar"><Pencil className="w-3.5 h-3.5" /></button>
                    <button onClick={() => onEliminar(c)} className="btn-icon w-7 h-7 text-red-600 dark:text-red-400" title="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <div className="space-y-1">
                  {c.miembros.map((m, i) => {
                    const meta = ROL_MIEMBRO_META[m.rol] || ROL_MIEMBRO_META.auxiliar;
                    return (
                      <div key={i} className="flex items-center gap-2 text-[12px]">
                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${meta.color}`}>{meta.label}</span>
                        <span className="truncate">{m.nombre}</span>
                        {m.telefono && <span className="text-[10px] text-fg-subtle ml-auto">{m.telefono}</span>}
                      </div>
                    );
                  })}
                  {c.miembros.length === 0 && <div className="text-[11px] text-fg-subtle">Sin integrantes</div>}
                </div>
                {!jefe && c.miembros.length > 0 && (
                  <div className="text-[10px] text-amber-600 dark:text-amber-400 mt-2">⚠ Falta marcar el jefe</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Calendario semanal
// ---------------------------------------------------------------------
function CalendarioSemana({ dias, rutasPorDia, paradasPorRuta, vehiculoMap, offsetSem, setOffsetSem, onCambiarEstado, onEliminar }) {
  return (
    <div className="card p-3">
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-semibold">
          Semana del {dias[0].toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} —{' '}
          {dias[6].toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setOffsetSem((o) => o - 1)} className="btn-icon"><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={() => setOffsetSem(0)} className="btn-ghost text-[11px]" disabled={offsetSem === 0}>Esta semana</button>
          <button onClick={() => setOffsetSem((o) => o + 1)} className="btn-icon"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {dias.map((d, i) => {
          const k = toIso(d);
          const rutasDelDia = rutasPorDia[k] || [];
          return (
            <div key={k} className={`border rounded-lg min-h-[180px] p-2 ${
              esHoy(d) ? 'border-brand bg-brand/5' : i === 4 ? 'border-purple-200 dark:border-purple-500/30 bg-purple-50/30 dark:bg-purple-500/5' : 'border-border bg-surface'
            }`}>
              <div className="text-[10px] font-bold uppercase text-fg-muted">
                {NOMBRES_DIA[i]}
              </div>
              <div className={`text-lg font-bold ${esHoy(d) ? 'text-brand' : ''}`}>
                {d.getDate()}
              </div>
              {rutasDelDia.length === 0 ? (
                <div className="text-[10px] text-fg-subtle mt-2">Sin rutas</div>
              ) : (
                <div className="space-y-1 mt-2">
                  {rutasDelDia.map((r) => {
                    const meta = ESTADO_RUTA_META[r.estado];
                    const veh = vehiculoMap[r.vehiculoId];
                    const cantParadas = paradasPorRuta[r.id]?.length || 0;
                    return (
                      <div key={r.id} className={`p-1.5 rounded text-[10px] border ${meta.color}`}>
                        <div className="font-bold font-mono">{r.numero}</div>
                        {veh && <div className="truncate">{veh.placa}</div>}
                        <div>{cantParadas} {cantParadas === 1 ? 'parada' : 'paradas'}</div>
                        {r.estado === 'planificada' && (
                          <button
                            onClick={() => onCambiarEstado(r, 'en_ruta')}
                            className="text-[9px] hover:underline mt-0.5"
                          >
                            Iniciar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de rutas
// ---------------------------------------------------------------------
function ListaRutas({ rutas, paradasPorRuta, vehiculoMap, remisionesMap, eventosMap, onCambiarEstado, onEliminar, onReordenar }) {
  if (rutas.length === 0) {
    return (
      <div className="card p-10 text-center">
        <Route className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
        <div className="text-sm font-semibold mb-1">Sin rutas programadas</div>
        <div className="text-xs text-fg-muted">Cuando crees rutas aparecerán acá ordenadas por fecha.</div>
      </div>
    );
  }
  return (
    <div className="card divide-y divide-border overflow-hidden">
      {rutas.map((r) => {
        const meta = ESTADO_RUTA_META[r.estado];
        const veh = vehiculoMap[r.vehiculoId];
        const paradas = (paradasPorRuta[r.id] || []).slice().sort((a, b) => a.orden - b.orden);
        const puedeReordenar = r.estado === 'planificada' && paradas.length > 1;
        return (
          <div key={r.id} className="p-3 hover:bg-surface-sunken/30 transition">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`w-2.5 h-2.5 rounded-full ${meta.dot}`} />
                <span className="font-mono text-[11px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">{r.numero}</span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>{meta.label}</span>
                <span className="text-[11px] text-fg-muted">{fmtFechaLarga(r.fecha)}</span>
                {veh && <span className="text-[11px] font-mono text-fg-muted">· {veh.placa}</span>}
                {r.conductorNombre && <span className="text-[11px] text-fg-muted">· {r.conductorNombre}</span>}
              </div>
              <div className="flex items-center gap-1">
                {r.estado === 'planificada' && (
                  <>
                    <button onClick={() => onCambiarEstado(r, 'en_ruta')} className="btn-ghost text-[11px]">
                      <Truck className="w-3.5 h-3.5" /> Iniciar
                    </button>
                    <button onClick={() => onEliminar(r)} className="btn-ghost text-[11px] text-red-600 dark:text-red-400">
                      Eliminar
                    </button>
                  </>
                )}
                {r.estado === 'en_ruta' && (
                  <button onClick={() => onCambiarEstado(r, 'completada')} className="btn-primary text-[11px]">
                    Completar
                  </button>
                )}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {paradas.map((p, i) => {
                const rem = remisionesMap[p.remisionId];
                const ev = rem ? eventosMap[rem.cotizacionId] : null;
                return (
                  <div key={p.id} className="text-[11px] p-2 rounded-lg border border-border bg-surface-sunken/40">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-fg-muted mr-1 inline">#{i + 1}</div>
                        <span className="font-semibold">{ev?.razonSocial || 'Sin cliente'}</span>
                        {ev?.direccion && (
                          <a
                            href={mapsUrl(ev.direccion)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-fg-muted hover:text-brand transition mt-0.5 w-fit"
                            title="Abrir en Google Maps"
                          >
                            <Navigation className="w-3 h-3 flex-shrink-0" />
                            <span className="truncate underline decoration-dotted">{ev.direccion}</span>
                          </a>
                        )}
                        <div className={`text-[10px] uppercase font-bold mt-0.5 ${
                          p.estado === 'completada' ? 'text-emerald-600 dark:text-emerald-400'
                          : p.estado === 'en_camino' ? 'text-blue-600 dark:text-blue-400'
                          : 'text-fg-subtle'
                        }`}>{p.estado.replace('_', ' ')}</div>
                      </div>
                      {puedeReordenar && (
                        <div className="flex flex-col gap-0.5 flex-shrink-0">
                          <button
                            onClick={() => onReordenar(r.id, p, 'arriba')}
                            disabled={i === 0}
                            className="btn-icon w-6 h-6 disabled:opacity-30 disabled:cursor-default"
                            title="Subir"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onReordenar(r.id, p, 'abajo')}
                            disabled={i === paradas.length - 1}
                            className="btn-icon w-6 h-6 disabled:opacity-30 disabled:cursor-default"
                            title="Bajar"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {r.notas && <div className="text-[11px] italic text-fg-muted mt-2">"{r.notas}"</div>}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de personal (individuos)
// ---------------------------------------------------------------------
function ListaPersonal({ personal, onCrear, onEditar, onEliminar }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button onClick={onCrear} className="btn-primary text-[11px]"><Plus className="w-3.5 h-3.5" /> Nueva persona</button>
      </div>
      {personal.length === 0 ? (
        <div className="card p-10 text-center">
          <UserPlus className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Aún no hay personal</div>
          <div className="text-xs text-fg-muted">Agrega a las personas para asignarlas a tareas de bodega o a los carros.</div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {personal.map((p) => (
            <div key={p.id} className="p-3 flex items-center gap-3 flex-wrap hover:bg-surface-sunken/30 transition">
              <UserPlus className="w-5 h-5 text-fg-muted flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold">{p.nombre}</span>
                  {p.cargo && <span className="text-[11px] text-fg-muted">{p.cargo}</span>}
                  {p.seQuedaBodega && <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30">En bodega</span>}
                </div>
                {(p.telefono || p.documento) && <div className="text-[11px] text-fg-muted">{[p.telefono, p.documento].filter(Boolean).join(' · ')}</div>}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button onClick={() => onEditar(p)} className="btn-icon w-7 h-7" title="Editar"><Pencil className="w-3.5 h-3.5" /></button>
                <button onClick={() => onEliminar(p)} className="btn-icon w-7 h-7 text-red-600 dark:text-red-400" title="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de bodegas
// ---------------------------------------------------------------------
function ListaBodegas({ bodegas, onCrear, onEditar, onEliminar }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button onClick={onCrear} className="btn-primary text-[11px]"><Plus className="w-3.5 h-3.5" /> Nueva bodega</button>
      </div>
      {bodegas.length === 0 ? (
        <div className="card p-10 text-center">
          <Warehouse className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Aún no hay bodegas</div>
          <div className="text-xs text-fg-muted">Crea tus sedes para asignar ahí las remisiones que se quedan en bodega.</div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {bodegas.map((b) => (
            <div key={b.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><Warehouse className="w-4 h-4 text-fg-muted" /><span className="font-serif font-semibold">{b.nombre}</span></div>
                  {b.direccion && <div className="text-[11px] text-fg-muted mt-1">{b.direccion}</div>}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => onEditar(b)} className="btn-icon w-7 h-7" title="Editar"><Pencil className="w-3.5 h-3.5" /></button>
                  <button onClick={() => onEliminar(b)} className="btn-icon w-7 h-7 text-red-600 dark:text-red-400" title="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de vehículos
// ---------------------------------------------------------------------
function ListaVehiculos({ vehiculos, onCrear, onEditar }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button onClick={onCrear} className="btn-primary text-[11px]">
          <Plus className="w-3.5 h-3.5" /> Nuevo vehículo
        </button>
      </div>
      {vehiculos.length === 0 ? (
        <div className="card p-10 text-center">
          <Car className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Aún no hay vehículos</div>
          <div className="text-xs text-fg-muted">Registra el primero para empezar a programar rutas.</div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {vehiculos.map((v) => (
            <button
              key={v.id}
              onClick={() => onEditar(v)}
              className="w-full text-left p-3 hover:bg-surface-sunken/30 transition flex items-center gap-3 flex-wrap"
            >
              <Car className="w-5 h-5 text-fg-muted flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold">{v.placa}</span>
                  <span className="text-[11px] text-fg-muted">{v.marca} {v.modelo} {v.ano && `(${v.ano})`}</span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    v.estado === 'disponible' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                    : v.estado === 'en_ruta' ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border-blue-300 dark:border-blue-500/30'
                    : v.estado === 'mantenimiento' ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-300 dark:border-amber-500/30'
                    : 'bg-stone-50 text-stone-700 dark:bg-stone-500/10 dark:text-stone-300 border-stone-300 dark:border-stone-500/30'
                  }`}>{v.estado}</span>
                </div>
                <div className="text-[11px] text-fg-muted">
                  Tipo: {v.tipo}
                  {v.capacidadKg && ` · ${v.capacidadKg} kg`}
                  {v.capacidadM3 && ` · ${v.capacidadM3} m³`}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function KpiBox({ label, valor, extra, Icon, color, alerta }) {
  const colorMap = {
    brand: 'text-brand',
    amber: 'text-amber-600 dark:text-amber-400',
    success: 'text-emerald-600 dark:text-emerald-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300',
    danger: 'text-red-600 dark:text-red-400'
  };
  return (
    <div className={`card p-4 ${alerta ? 'ring-2 ring-red-400/40' : ''}`}>
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${colorMap[color]}`} />}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
      {extra && <div className="text-[11px] text-fg-muted mt-0.5">{extra}</div>}
    </div>
  );
}
