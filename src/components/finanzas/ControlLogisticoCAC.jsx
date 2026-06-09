import { useEffect, useMemo, useState } from 'react';
import { Loader2, Route, Search, Truck, User, MapPin, Home, LogOut } from 'lucide-react';
import { fetchRutas, fetchTodasParadas, fetchVehiculos } from '../../data/logistica.js';
import { fetchPersonal } from '../../data/personal.js';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hhmm = (v) => { if (!v) return null; const s = String(v); return s.includes('T') ? s.split('T')[1]?.slice(0, 5) : s.slice(0, 5); };
const fmtFecha = (iso) => { if (!iso) return ''; const d = new Date(iso + 'T00:00:00'); return `${['dom','lun','mar','mié','jue','vie','sáb'][d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`; };

const ESTADO_RUTA = {
  planificada: { label: 'Planificada', cls: 'bg-stone-100 text-stone-600 dark:bg-stone-500/10 dark:text-stone-400' },
  en_ruta:     { label: 'En ruta',     cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' },
  completada:  { label: 'Completada',  cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  cancelada:   { label: 'Cancelada',   cls: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' }
};

// Control logístico (solo lectura) para el CAC: rutas de los últimos 7 días con
// sus horarios reales (salida / paradas / retorno) y la cuadrilla, para auditar
// quién estuvo en ruta y a qué hora.
export function ControlLogisticoCAC() {
  const [rutas, setRutas] = useState([]);
  const [paradas, setParadas] = useState([]);
  const [personal, setPersonal] = useState([]);
  const [vehiculos, setVehiculos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [q, setQ] = useState('');
  const [dias, setDias] = useState(7);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true);
      const hoy = new Date();
      const desde = new Date(); desde.setDate(hoy.getDate() - (dias - 1));
      const [r, p, per, veh] = await Promise.all([
        fetchRutas(ymd(desde), ymd(hoy)), fetchTodasParadas(), fetchPersonal(), fetchVehiculos()
      ]);
      if (!vivo) return;
      setRutas(r); setParadas(p); setPersonal(per); setVehiculos(veh); setCargando(false);
    })();
    return () => { vivo = false; };
  }, [dias]);

  const personalById = useMemo(() => Object.fromEntries(personal.map((x) => [x.id, x.nombre])), [personal]);
  const vehById = useMemo(() => Object.fromEntries(vehiculos.map((x) => [x.id, x.placa])), [vehiculos]);
  const paradasByRuta = useMemo(() => {
    const m = {};
    [...paradas].sort((a, b) => (a.orden || 0) - (b.orden || 0)).forEach((p) => { (m[p.rutaId] ||= []).push(p); });
    return m;
  }, [paradas]);

  const enriquecidas = useMemo(() => rutas.map((r) => ({
    ...r,
    cuadrillaNombres: (r.personalIds || []).map((id) => personalById[id]).filter(Boolean),
    vehiculoPlaca: vehById[r.vehiculoId] || '',
    paradas: paradasByRuta[r.id] || []
  })), [rutas, personalById, vehById, paradasByRuta]);

  const visibles = useMemo(() => {
    if (!q.trim()) return enriquecidas;
    const s = q.toLowerCase();
    return enriquecidas.filter((r) =>
      `${r.conductorNombre} ${r.cuadrillaNombres.join(' ')} ${r.vehiculoPlaca} ${r.fecha}`.toLowerCase().includes(s)
    );
  }, [enriquecidas, q]);

  // Agrupar por fecha (desc)
  const porFecha = useMemo(() => {
    const m = {};
    visibles.forEach((r) => { (m[r.fecha] ||= []).push(r); });
    return Object.entries(m).sort((a, b) => (b[0] || '').localeCompare(a[0] || ''));
  }, [visibles]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex bg-surface-sunken/60 rounded-full p-0.5">
          {[7, 15, 30].map((n) => (
            <button key={n} onClick={() => setDias(n)}
              className={`px-3 py-1.5 text-[12px] font-semibold rounded-full transition ${dias === n ? 'bg-surface shadow-sm text-fg' : 'text-fg-muted hover:text-fg'}`}>
              {n} días
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[180px] max-w-xs ml-auto">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Empleado, conductor, placa…"
            className="w-full pl-9 pr-3 py-1.5 rounded-full border border-border bg-surface text-[11px]" />
        </div>
      </div>

      {cargando ? (
        <div className="card p-12 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" /><div className="text-[12px] text-fg-muted">Cargando rutas…</div></div>
      ) : porFecha.length === 0 ? (
        <div className="card p-10 text-center">
          <Route className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Sin rutas en el periodo</div>
          <div className="text-xs text-fg-muted">No hay rutas registradas en los últimos {dias} días.</div>
        </div>
      ) : (
        <div className="space-y-4">
          {porFecha.map(([fecha, rs]) => (
            <div key={fecha}>
              <div className="text-[11px] uppercase tracking-wider font-bold text-fg-muted mb-2 capitalize">{fmtFecha(fecha)}</div>
              <div className="space-y-2">
                {rs.map((r) => <RutaCard key={r.id} r={r} />)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RutaCard({ r }) {
  const meta = ESTADO_RUTA[r.estado] || ESTADO_RUTA.planificada;
  const salida = hhmm(r.horaSalidaReal);
  const retorno = hhmm(r.horaRetornoReal);
  return (
    <div className="card p-3">
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${meta.cls}`}>{meta.label}</span>
        {r.vehiculoPlaca && <span className="text-[11px] text-fg-muted flex items-center gap-1"><Truck className="w-3 h-3" /> {r.vehiculoPlaca}</span>}
        <span className="text-[11px] text-fg-muted flex items-center gap-1 ml-auto">
          <User className="w-3 h-3" /> {r.conductorNombre || 'Sin conductor'}
          {r.cuadrillaNombres.length > 0 && <span className="text-fg-subtle"> · {r.cuadrillaNombres.join(', ')}</span>}
        </span>
      </div>

      {/* Línea de tiempo */}
      <div className="space-y-1 text-[12px]">
        <FilaHora Icon={LogOut} label="Salida" real={salida} est={hhmm(r.horaSalidaEstimada)} />
        {r.paradas.map((p) => (
          <FilaHora key={p.id} Icon={MapPin}
            label={`${p.tipo === 'recogida' ? 'Recogida' : 'Entrega'}${p.recibidoPorNombre ? ` · ${p.recibidoPorNombre}` : ''}`}
            real={hhmm(p.horaReal)} est={hhmm(p.horaEstimada)} estado={p.estado} />
        ))}
        <FilaHora Icon={Home} label="Retorno" real={retorno} est={hhmm(r.horaRetornoEstimada)} />
      </div>
    </div>
  );
}

function FilaHora({ Icon, label, real, est, estado }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="w-3.5 h-3.5 text-fg-subtle flex-shrink-0" />
      <span className="flex-1 min-w-0 truncate text-fg-muted">{label}{estado && estado !== 'pendiente' ? ` · ${estado}` : ''}</span>
      {real ? (
        <span className="font-mono font-semibold tabular-nums">{real}</span>
      ) : est ? (
        <span className="font-mono text-fg-subtle tabular-nums">{est} <span className="text-[9px]">prog.</span></span>
      ) : (
        <span className="text-fg-subtle">—</span>
      )}
    </div>
  );
}
