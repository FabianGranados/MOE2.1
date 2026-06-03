import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, Boxes, Box, Calendar, CalendarClock, CheckCircle2, ChevronRight, Clock,
  ExternalLink, LayoutDashboard, Loader2, Package, PackageCheck, PackageOpen, Search,
  ShieldAlert, Truck, Warehouse
} from 'lucide-react';
import { money, fmtFechaCorta, fmtFechaLarga, diasHasta } from '../../utils/format.js';
import { ModalArmarCarga } from './ModalArmarCarga.jsx';
import { ModalRecibirDevolucion } from './ModalRecibirDevolucion.jsx';
import { ModalRecepcionBodega } from '../logistica/ModalRecepcionBodega.jsx';
import { fetchDanos } from '../../data/bodega.js';
import { fetchRutas, fetchTodasParadas } from '../../data/logistica.js';

const hoyIso = () => {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const ESTADO_BODEGA_META = {
  pendiente_armado: { label: 'Por armar',      color: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200 dark:border-amber-500/30', dot: 'bg-amber-500' },
  armada:           { label: 'Armada',         color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30', dot: 'bg-emerald-500' },
  en_uso:           { label: 'En el evento',   color: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border-blue-200 dark:border-blue-500/30', dot: 'bg-blue-500' },
  por_revisar:      { label: 'Por revisar',    color: 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30', dot: 'bg-purple-500' },
  finalizada:       { label: 'Finalizada',     color: 'bg-stone-50 text-stone-700 dark:bg-stone-500/10 dark:text-stone-300 border-stone-200 dark:border-stone-500/30', dot: 'bg-stone-500' }
};

const TABS = [
  { key: 'resumen',     label: 'Resumen',       estado: null,               Icon: LayoutDashboard },
  { key: 'por_recibir', label: 'Por recibir',   estado: null,               Icon: Warehouse },
  { key: 'por_armar',   label: 'Por armar',     estado: 'pendiente_armado', Icon: PackageOpen },
  { key: 'armadas',     label: 'Armadas',       estado: 'armada',           Icon: PackageCheck },
  { key: 'en_uso',      label: 'En evento',     estado: 'en_uso',           Icon: Truck },
  { key: 'por_revisar', label: 'Devueltas',     estado: 'por_revisar',      Icon: AlertTriangle },
  { key: 'danos',       label: 'Daños',         estado: null,               Icon: ShieldAlert }
];

export function BodegaView({ events, remisionesApi, currentUser }) {
  const [tab, setTab] = useState('resumen');
  const [busqueda, setBusqueda] = useState('');
  const [danos, setDanos] = useState([]);
  const [cargandoDanos, setCargandoDanos] = useState(false);
  const [armandoRemision, setArmandoRemision] = useState(null);
  const [recibiendoRemision, setRecibiendoRemision] = useState(null);
  const [rutas, setRutas] = useState([]);
  const [paradas, setParadas] = useState([]);
  const [recepcion, setRecepcion] = useState(null); // { parada, ev, fechaProgramada }

  useEffect(() => {
    setCargandoDanos(true);
    fetchDanos().then((d) => {
      setDanos(d);
      setCargandoDanos(false);
    });
    Promise.all([fetchRutas(), fetchTodasParadas()]).then(([ru, pa]) => {
      setRutas(ru); setParadas(pa);
    });
  }, []);

  const reloadDanos = async () => {
    const d = await fetchDanos();
    setDanos(d);
  };

  const reloadParadas = async () => {
    const [ru, pa] = await Promise.all([fetchRutas(), fetchTodasParadas()]);
    setRutas(ru); setParadas(pa);
  };

  // Map cotizacionId → evento para enriquecer las remisiones
  const eventosMap = useMemo(() => {
    const m = {};
    (events || []).forEach((e) => { m[e.id] = e; });
    return m;
  }, [events]);

  const remisionMap = useMemo(() => {
    const m = {}; (remisionesApi?.remisiones || []).forEach((r) => { m[r.id] = r; }); return m;
  }, [remisionesApi?.remisiones]);

  // Desmontajes por recibir: paradas de recogida cuya ruta ya pasó (o es hoy)
  // y que bodega aún no confirmó. Es la lista de trabajo del jefe de bodega.
  const desmontajesPorRecibir = useMemo(() => {
    const hoy = hoyIso();
    const rutaMap = {}; rutas.forEach((r) => { rutaMap[r.id] = r; });
    const out = [];
    paradas.forEach((p) => {
      if (p.tipo !== 'recogida') return;
      if (p.recibidoBodegaEn) return;
      if (!['pendiente', 'en_camino'].includes(p.estado)) return;
      const ruta = rutaMap[p.rutaId];
      if (!ruta?.fecha || ruta.fecha > hoy) return; // sólo lo que ya tocó
      const rem = remisionMap[p.remisionId];
      const ev = rem ? eventosMap[rem.cotizacionId] : null;
      if (!ev) return;
      out.push({ parada: p, ev, ruta });
    });
    out.sort((a, b) => a.ruta.fecha.localeCompare(b.ruta.fecha)); // más viejo primero
    return out;
  }, [paradas, rutas, remisionMap, eventosMap]);

  // Remisiones agrupadas por estado
  const porEstado = useMemo(() => {
    const grupos = {
      pendiente_armado: [],
      armada: [],
      en_uso: [],
      por_revisar: [],
      finalizada: []
    };
    const todas = (remisionesApi?.remisiones || []).filter((r) => r.finalizada);
    todas.forEach((r) => {
      const estado = r.estadoBodega || 'pendiente_armado';
      if (!grupos[estado]) grupos[estado] = [];
      grupos[estado].push(r);
    });
    // Ordenar cada grupo por proximidad del evento (más urgentes primero)
    Object.keys(grupos).forEach((k) => {
      grupos[k].sort((a, b) => {
        const ea = eventosMap[a.cotizacionId];
        const eb = eventosMap[b.cotizacionId];
        return (ea?.fechaEvento || '') < (eb?.fechaEvento || '') ? -1 : 1;
      });
    });
    return grupos;
  }, [remisionesApi?.remisiones, eventosMap]);

  // KPIs
  const stats = useMemo(() => {
    const porArmar = porEstado.pendiente_armado?.length || 0;
    const armadas = porEstado.armada?.length || 0;
    const enUso = porEstado.en_uso?.length || 0;
    const porRevisar = porEstado.por_revisar?.length || 0;
    const danosNoCobrados = danos.filter((d) => !d.cobradoAlCliente).length;
    const valorDanosSinCobrar = danos
      .filter((d) => !d.cobradoAlCliente)
      .reduce((s, d) => s + (Number(d.montoReposicion) || 0), 0);

    // Urgentes: remisiones por armar cuyo evento es en ≤3 días
    const urgentes = (porEstado.pendiente_armado || []).filter((r) => {
      const e = eventosMap[r.cotizacionId];
      if (!e?.fechaEvento) return false;
      const dias = diasHasta(e.fechaEvento);
      return dias !== null && dias <= 3;
    }).length;

    return { porArmar, armadas, enUso, porRevisar, danosNoCobrados, valorDanosSinCobrar, urgentes };
  }, [porEstado, danos, eventosMap]);

  // Categorías que NO son material físico de bodega (servicios)
  const SERVICIOS = ['transporte', 'montaje', 'desmontaje', 'servicio', 'logist', 'flete'];

  // Remisiones activas (finalizadas, aún no devueltas) con evento futuro
  const activasFuturas = useMemo(() => {
    return (remisionesApi?.remisiones || [])
      .filter((r) => r.finalizada && !['por_revisar', 'finalizada'].includes(r.estadoBodega))
      .map((r) => ({ r, ev: eventosMap[r.cotizacionId] }))
      .filter((x) => x.ev?.fechaEvento && diasHasta(x.ev.fechaEvento) !== null && diasHasta(x.ev.fechaEvento) >= 0);
  }, [remisionesApi?.remisiones, eventosMap]);

  // ⭐ Qué material se necesita en los próximos 7 días (agregado por producto)
  const necesitaSemana = useMemo(() => {
    const acc = {};
    activasFuturas.forEach(({ ev }) => {
      if (diasHasta(ev.fechaEvento) > 7) return;
      (ev.items || []).forEach((it) => {
        const cat = (it.categoria || '').toLowerCase();
        if (SERVICIOS.some((s) => cat.includes(s))) return;
        const key = (it.nombre || '').trim() || '(sin nombre)';
        if (!acc[key]) acc[key] = { nombre: key, categoria: it.categoria || '', cantidad: 0, eventos: new Set() };
        acc[key].cantidad += Number(it.cantidad) || 0;
        acc[key].eventos.add(ev.id);
      });
    });
    return Object.values(acc)
      .map((x) => ({ ...x, eventos: x.eventos.size }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [activasFuturas]);

  // Próximos despachos (timeline por fecha)
  const proximosDespachos = useMemo(() => {
    return [...activasFuturas]
      .sort((a, b) => (a.ev.fechaEvento < b.ev.fechaEvento ? -1 : 1))
      .slice(0, 10);
  }, [activasFuturas]);

  const visibles = useMemo(() => {
    if (tab === 'danos') return [];
    const estado = TABS.find((t) => t.key === tab)?.estado;
    let lista = porEstado[estado] || [];
    if (busqueda) {
      const q = busqueda.toLowerCase();
      lista = lista.filter((r) => {
        const ev = eventosMap[r.cotizacionId];
        return `${r.numero || ''} ${ev?.razonSocial || ''} ${ev?.tipoEvento || ''}`.toLowerCase().includes(q);
      });
    }
    return lista;
  }, [tab, porEstado, busqueda, eventosMap]);

  const danosVisibles = useMemo(() => {
    if (!busqueda) return danos;
    const q = busqueda.toLowerCase();
    return danos.filter((d) => d.productoNombre.toLowerCase().includes(q));
  }, [danos, busqueda]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-serif font-semibold tracking-tight">Bodega</h1>
        <p className="text-xs text-fg-muted mt-0.5">
          {stats.urgentes > 0 && (
            <span className="text-red-600 dark:text-red-400 font-semibold">
              ⚡ {stats.urgentes} {stats.urgentes === 1 ? 'urgente' : 'urgentes'} (evento en ≤3 días) ·{' '}
            </span>
          )}
          Gestión operativa de armado, despacho y daños
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiBox label="Por armar" valor={stats.porArmar} color="amber" Icon={PackageOpen} alerta={stats.urgentes > 0} />
        <KpiBox label="Armadas" valor={stats.armadas} color="success" Icon={PackageCheck} />
        <KpiBox label="En evento" valor={stats.enUso} color="indigo" Icon={Truck} />
        <KpiBox label="Por revisar" valor={stats.porRevisar} color="purple" Icon={AlertTriangle} />
        <KpiBox label="Daños sin cobrar" valor={stats.danosNoCobrados} color="danger" Icon={ShieldAlert} />
      </div>

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => {
          const { Icon } = t;
          const count = t.key === 'por_recibir' ? desmontajesPorRecibir.length
            : t.key === 'danos' ? stats.danosNoCobrados
            : t.estado === 'pendiente_armado' ? stats.porArmar
            : t.estado === 'armada' ? stats.armadas
            : t.estado === 'en_uso' ? stats.enUso
            : t.estado === 'por_revisar' ? stats.porRevisar
            : 0;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 text-[12px] font-semibold transition flex items-center gap-1.5 border-b-2 -mb-px ${
                active ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
              {count > 0 && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  active ? 'bg-brand/15 text-brand' : 'bg-surface-sunken text-fg-muted'
                }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Búsqueda */}
      {tab !== 'resumen' && tab !== 'por_recibir' && (
        <div className="relative max-w-md">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={tab === 'danos' ? 'Producto dañado...' : 'Cliente, tipo de evento, N° remisión...'}
            className="w-full pl-9 pr-3 py-1.5 rounded-full border border-border bg-surface text-[11px]"
          />
        </div>
      )}

      {/* Listado */}
      {tab === 'resumen' ? (
        <ResumenBodega
          necesitaSemana={necesitaSemana}
          proximosDespachos={proximosDespachos}
          stats={stats}
          porRecibir={desmontajesPorRecibir.length}
          onIrPorArmar={() => setTab('por_armar')}
          onIrPorRecibir={() => setTab('por_recibir')}
        />
      ) : tab === 'por_recibir' ? (
        <ListaPorRecibir
          items={desmontajesPorRecibir}
          onRecibir={(it) => setRecepcion({ parada: it.parada, ev: it.ev, fechaProgramada: it.ruta.fecha })}
        />
      ) : tab !== 'danos' ? (
        <ListaRemisiones
          remisiones={visibles}
          eventosMap={eventosMap}
          onArmar={(r) => setArmandoRemision(r)}
          onRecibir={(r) => setRecibiendoRemision(r)}
          tab={tab}
        />
      ) : (
        <ListaDanos
          danos={danosVisibles}
          eventosMap={eventosMap}
          remisionesApi={remisionesApi}
          cargando={cargandoDanos}
          onReload={reloadDanos}
        />
      )}

      {armandoRemision && (
        <ModalArmarCarga
          open={!!armandoRemision}
          onClose={() => setArmandoRemision(null)}
          remision={armandoRemision}
          evento={eventosMap[armandoRemision.cotizacionId]}
          currentUser={currentUser}
          onArmada={async () => {
            await remisionesApi?.refresh?.();
            setArmandoRemision(null);
          }}
        />
      )}

      {recibiendoRemision && (
        <ModalRecibirDevolucion
          open={!!recibiendoRemision}
          onClose={() => setRecibiendoRemision(null)}
          remision={recibiendoRemision}
          evento={eventosMap[recibiendoRemision.cotizacionId]}
          currentUser={currentUser}
          onRecibida={async () => {
            await remisionesApi?.refresh?.();
            await reloadDanos();
            setRecibiendoRemision(null);
          }}
        />
      )}

      {recepcion && (
        <ModalRecepcionBodega
          open
          parada={recepcion.parada}
          ev={recepcion.ev}
          fechaProgramada={recepcion.fechaProgramada}
          currentUser={currentUser}
          onClose={() => setRecepcion(null)}
          onConfirmada={async () => { setRecepcion(null); await reloadParadas(); }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de desmontajes por recibir en bodega (trabajo del día siguiente)
// ---------------------------------------------------------------------
function ListaPorRecibir({ items, onRecibir }) {
  const hoy = hoyIso();
  if (items.length === 0) {
    return (
      <div className="card p-10 text-center">
        <Warehouse className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
        <div className="text-sm font-semibold mb-1">Nada por recibir 🎉</div>
        <div className="text-xs text-fg-muted">
          Cuando un desmontaje programado pase de fecha, aparecerá acá para que confirmes que el material llegó a bodega.
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="text-[11px] text-fg-muted">
        Confirma que el material recogido efectivamente llegó. Lo más antiguo primero.
      </div>
      <div className="card divide-y divide-border overflow-hidden">
        {items.map(({ parada, ev, ruta }) => {
          const atrasado = ruta.fecha < hoy;
          return (
            <div key={parada.id} className="p-3 flex items-center gap-3 flex-wrap hover:bg-surface-sunken/40 transition">
              <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${atrasado ? 'bg-red-500' : 'bg-amber-500'}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300 border-purple-200 dark:border-purple-500/30">Desmontaje</span>
                  <span className="text-[13px] font-semibold truncate">{ev.razonSocial || 'Sin cliente'}</span>
                </div>
                <div className="text-[11px] text-fg-muted mt-0.5">
                  Programado {fmtFechaCorta(ruta.fecha)}
                  {atrasado && <span className="text-red-600 dark:text-red-400 font-semibold"> · atrasado</span>}
                </div>
              </div>
              <button onClick={() => onRecibir({ parada, ev, ruta })} className="btn-primary text-[11px] flex-shrink-0">
                <PackageCheck className="w-3.5 h-3.5" /> Recibir
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Resumen (dashboard de bodega)
// ---------------------------------------------------------------------
function ResumenBodega({ necesitaSemana, proximosDespachos, stats, porRecibir = 0, onIrPorArmar, onIrPorRecibir }) {
  const totalUnidades = necesitaSemana.reduce((s, p) => s + p.cantidad, 0);

  return (
    <div className="space-y-5">
      {/* Desmontajes por recibir — confirmar que el material llegó a bodega */}
      {porRecibir > 0 && (
        <button
          onClick={onIrPorRecibir}
          className="w-full card p-4 text-left hover:bg-surface-sunken/40 transition flex items-center gap-3 ring-1 ring-amber-400/40"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center flex-shrink-0">
            <Warehouse className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold">{porRecibir} {porRecibir === 1 ? 'desmontaje por recibir' : 'desmontajes por recibir'}</div>
            <div className="text-[11px] text-fg-muted">Confirma que el material recogido llegó a bodega · toca aquí</div>
          </div>
          <ChevronRight className="w-4 h-4 text-fg-subtle ml-auto flex-shrink-0" />
        </button>
      )}

      {/* Alertas accionables */}
      {(stats.urgentes > 0 || stats.valorDanosSinCobrar > 0) && (
        <div className="grid sm:grid-cols-2 gap-3">
          {stats.urgentes > 0 && (
            <button
              onClick={onIrPorArmar}
              className="card p-4 text-left hover:bg-surface-sunken/40 transition flex items-center gap-3 ring-1 ring-red-400/30"
            >
              <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-500/10 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold">{stats.urgentes} {stats.urgentes === 1 ? 'remisión urgente' : 'remisiones urgentes'}</div>
                <div className="text-[11px] text-fg-muted">Evento en ≤3 días y aún por armar · toca aquí</div>
              </div>
              <ChevronRight className="w-4 h-4 text-fg-subtle ml-auto flex-shrink-0" />
            </button>
          )}
          {stats.valorDanosSinCobrar > 0 && (
            <div className="card p-4 flex items-center gap-3 ring-1 ring-amber-400/30">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center flex-shrink-0">
                <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold tabular-nums">{money(stats.valorDanosSinCobrar)} en daños sin cobrar</div>
                <div className="text-[11px] text-fg-muted">{stats.danosNoCobrados} {stats.danosNoCobrados === 1 ? 'registro pendiente' : 'registros pendientes'}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ⭐ Qué se necesita esta semana */}
      <div className="card overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Boxes className="w-4 h-4 text-brand" />
            <h2 className="text-[13px] font-serif font-semibold">Qué se necesita esta semana</h2>
          </div>
          {necesitaSemana.length > 0 && (
            <span className="text-[10px] text-fg-muted">
              {necesitaSemana.length} {necesitaSemana.length === 1 ? 'referencia' : 'referencias'} · {totalUnidades} unidades
            </span>
          )}
        </div>
        {necesitaSemana.length === 0 ? (
          <div className="p-8 text-center">
            <Boxes className="w-9 h-9 mx-auto text-fg-subtle mb-2" />
            <div className="text-[13px] font-semibold mb-0.5">Nada que alistar en 7 días</div>
            <div className="text-[11px] text-fg-muted">Cuando haya remisiones de eventos próximos, el material se suma aquí.</div>
          </div>
        ) : (
          <div className="divide-y divide-border max-h-[420px] overflow-y-auto">
            {necesitaSemana.map((p) => (
              <div key={p.nombre} className="px-4 py-2.5 flex items-center gap-3 hover:bg-surface-sunken/40 transition">
                <Package className="w-4 h-4 text-fg-subtle flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium truncate">{p.nombre}</div>
                  <div className="text-[10px] text-fg-muted">
                    {p.categoria && `${p.categoria} · `}{p.eventos} {p.eventos === 1 ? 'evento' : 'eventos'}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="text-lg font-bold tabular-nums text-brand">{p.cantidad}</span>
                  <span className="text-[10px] text-fg-muted ml-1">und</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Próximos despachos */}
      <div className="card overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-brand" />
          <h2 className="text-[13px] font-serif font-semibold">Próximos despachos</h2>
        </div>
        {proximosDespachos.length === 0 ? (
          <div className="p-8 text-center">
            <Calendar className="w-9 h-9 mx-auto text-fg-subtle mb-2" />
            <div className="text-[13px] font-semibold mb-0.5">Sin despachos próximos</div>
            <div className="text-[11px] text-fg-muted">Las remisiones de eventos futuros aparecerán acá ordenadas por fecha.</div>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {proximosDespachos.map(({ r, ev }) => {
              const dias = diasHasta(ev.fechaEvento);
              const urgente = dias !== null && dias <= 3;
              const meta = ESTADO_BODEGA_META[r.estadoBodega] || ESTADO_BODEGA_META.pendiente_armado;
              return (
                <div key={r.id} className="px-4 py-2.5 flex items-center gap-3">
                  <div className="w-12 flex-shrink-0 text-center">
                    <div className={`text-[11px] font-bold ${urgente ? 'text-red-600 dark:text-red-400' : 'text-fg'}`}>
                      {dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `${dias}d`}
                    </div>
                    <div className="text-[9px] text-fg-muted">{fmtFechaCorta(ev.fechaEvento)}</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold truncate">{ev.razonSocial || 'Sin cliente'}</div>
                    <div className="text-[10px] text-fg-muted truncate">
                      {ev.tipoEvento && `${ev.tipoEvento} · `}{(ev.items || []).length} productos
                      {r.entregaEnSede && ' · recoge en sede'}
                    </div>
                  </div>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex-shrink-0 ${meta.color}`}>
                    {meta.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de remisiones
// ---------------------------------------------------------------------
function ListaRemisiones({ remisiones, eventosMap, onArmar, onRecibir, tab }) {
  if (remisiones.length === 0) {
    const mensajes = {
      por_armar: { titulo: 'Sin remisiones por armar 🎉', sub: 'Cuando comerciales finalicen remisiones llegarán acá.' },
      armadas: { titulo: 'Sin cargas armadas', sub: 'Las que armes aparecerán hasta que salgan al evento.' },
      en_uso: { titulo: 'Sin eventos en curso', sub: 'Las cargas en sitio aparecerán acá.' },
      por_revisar: { titulo: 'Nada por revisar', sub: 'Cuando algo vuelva del evento aparecerá acá para que registres daños.' }
    };
    const m = mensajes[tab] || { titulo: 'Sin remisiones', sub: '' };
    return (
      <div className="card p-10 text-center">
        <Package className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
        <div className="text-sm font-semibold mb-1">{m.titulo}</div>
        <div className="text-xs text-fg-muted">{m.sub}</div>
      </div>
    );
  }

  return (
    <div className="card divide-y divide-border overflow-hidden">
      {remisiones.map((r) => (
        <FilaRemision
          key={r.id}
          remision={r}
          evento={eventosMap[r.cotizacionId]}
          onArmar={() => onArmar(r)}
          onRecibir={() => onRecibir(r)}
          tab={tab}
        />
      ))}
    </div>
  );
}

function FilaRemision({ remision: r, evento: ev, onArmar, onRecibir, tab }) {
  const meta = ESTADO_BODEGA_META[r.estadoBodega] || ESTADO_BODEGA_META.pendiente_armado;
  const dias = ev?.fechaEvento ? diasHasta(ev.fechaEvento) : null;
  const urgente = dias !== null && dias >= 0 && dias <= 3;
  const productos = ev?.items || [];

  return (
    <div className="p-3 hover:bg-surface-sunken/50 transition flex items-center gap-3 flex-wrap">
      <div className={`w-2.5 h-2.5 rounded-full ${meta.dot} flex-shrink-0`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          {r.numero && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
              {r.numero}
            </span>
          )}
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>
            {meta.label}
          </span>
          {urgente && tab === 'por_armar' && (
            <span className="text-[10px] font-bold text-red-600 dark:text-red-400 uppercase">
              ⚡ {dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias}d`}
            </span>
          )}
          {ev?.numeroEvento && (
            <span className="text-[10px] text-fg-muted">
              {ev.numeroEvento}-{ev.version}
            </span>
          )}
        </div>
        <div className="text-[13px] font-semibold truncate">{ev?.razonSocial || 'Sin cliente'}</div>
        <div className="text-[11px] text-fg-muted">
          {ev?.tipoEvento && `${ev.tipoEvento} · `}
          {ev?.fechaEvento && `${fmtFechaCorta(ev.fechaEvento)}`}
          {productos.length > 0 && ` · ${productos.length} productos`}
        </div>
        {r.notasArmado && tab !== 'por_armar' && (
          <div className="text-[10px] text-fg-subtle italic mt-1">Armado: "{r.notasArmado}"</div>
        )}
        {r.notasDevolucion && tab === 'por_revisar' && (
          <div className="text-[10px] text-fg-subtle italic mt-1">Devolución: "{r.notasDevolucion}"</div>
        )}
      </div>

      {/* Acción según tab */}
      <div className="flex items-center gap-1 flex-shrink-0">
        {tab === 'por_armar' && (
          <button onClick={onArmar} className="btn-primary text-[11px]">
            <PackageCheck className="w-3.5 h-3.5" /> Armar carga
          </button>
        )}
        {tab === 'por_revisar' && (
          <button onClick={onRecibir} className="btn-primary text-[11px]">
            <CheckCircle2 className="w-3.5 h-3.5" /> Revisar
          </button>
        )}
        {tab === 'armadas' && (
          <button onClick={onRecibir} className="btn-ghost text-[11px]">
            <Truck className="w-3.5 h-3.5" /> Marcar salida
          </button>
        )}
        {tab === 'en_uso' && (
          <button onClick={onRecibir} className="btn-ghost text-[11px]">
            <CheckCircle2 className="w-3.5 h-3.5" /> Recibir
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de daños
// ---------------------------------------------------------------------
function ListaDanos({ danos, eventosMap, remisionesApi, cargando, onReload }) {
  if (cargando) {
    return (
      <div className="card p-12 text-center">
        <Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" />
        <div className="text-[12px] text-fg-muted">Cargando daños...</div>
      </div>
    );
  }
  if (danos.length === 0) {
    return (
      <div className="card p-10 text-center">
        <ShieldAlert className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
        <div className="text-sm font-semibold mb-1">Sin daños registrados</div>
        <div className="text-xs text-fg-muted">Buen trabajo. Si algo llega dañado lo registras al recibir la devolución.</div>
      </div>
    );
  }

  // Resolver evento via remision_id
  const remisionMap = {};
  (remisionesApi?.remisiones || []).forEach((r) => { remisionMap[r.id] = r; });

  return (
    <div className="card divide-y divide-border overflow-hidden">
      {danos.map((d) => {
        const r = remisionMap[d.remisionId];
        const ev = r ? eventosMap[r.cotizacionId] : null;
        return (
          <div key={d.id} className="p-3 flex items-center gap-3 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-0.5">
                <span className="text-[12px] font-semibold">{d.productoNombre}</span>
                <span className="text-[10px] font-mono text-fg-muted">×{d.cantidad}</span>
                {!d.cobradoAlCliente && d.montoReposicion > 0 && (
                  <span className="text-[10px] font-bold text-red-600 dark:text-red-400 uppercase">Por cobrar</span>
                )}
                {d.cobradoAlCliente && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Cobrado</span>
                )}
              </div>
              <div className="text-[11px] text-fg-muted">
                {ev?.razonSocial || 'Cliente'}
                {ev?.numeroEvento && ` · ${ev.numeroEvento}-${ev.version}`}
                {d.creadoEn && ` · ${fmtFechaCorta(d.creadoEn.slice(0, 10))}`}
                {d.creadoPorNombre && ` · ${d.creadoPorNombre}`}
              </div>
              {d.descripcion && (
                <div className="text-[11px] text-fg-muted italic mt-1">"{d.descripcion}"</div>
              )}
            </div>
            <div className="text-right">
              {d.montoReposicion > 0 && (
                <div className="text-[13px] font-bold tabular-nums">{money(d.montoReposicion)}</div>
              )}
              {d.fotoUrl && (
                <a href={d.fotoUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] text-brand hover:underline flex items-center gap-0.5 justify-end mt-1">
                  Ver foto <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------
// KPI
// ---------------------------------------------------------------------
function KpiBox({ label, valor, color, Icon, alerta }) {
  const colorMap = {
    brand: 'text-brand',
    amber: 'text-amber-600 dark:text-amber-400',
    success: 'text-emerald-600 dark:text-emerald-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300',
    purple: 'text-purple-600 dark:text-purple-400',
    danger: 'text-red-600 dark:text-red-400'
  };
  return (
    <div className={`card p-4 ${alerta ? 'ring-2 ring-red-400/40 animate-pulse-slow' : ''}`}>
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${colorMap[color]}`} />}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
    </div>
  );
}

export { ESTADO_BODEGA_META };
