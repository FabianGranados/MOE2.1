import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ChevronRight, ClipboardList, Clock, ShieldCheck, Timer, TrendingUp, XCircle, Zap
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from 'recharts';
import { money } from '../../utils/format.js';
import { UMBRAL_APROBACION_GERENCIA } from '../../constants.js';
import { supabase } from '../../data/supabase.js';

const COLOR_BRAND = '#E200CD';
const COLOR_SUCCESS = '#10b981';
const COLOR_DANGER = '#ef4444';
const COLOR_INDIGO = '#4D23B8';
const COLOR_PURPURA = '#7B2CD6';
const PALETA = [COLOR_BRAND, COLOR_INDIGO, COLOR_PURPURA, '#1B34D8', '#FF6FE6', '#B23BE0', '#0891b2', '#059669'];

function inicioMes() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
}
function inicioSemana() {
  const d = new Date();
  const dia = d.getDay() === 0 ? 7 : d.getDay();
  d.setDate(d.getDate() - (dia - 1));
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/**
 * Panel personal de gestión para CAC, Gerencia o Financiera.
 * Muestra estadísticas de SUS aprobaciones: cuántas hizo, cuáles
 * aprobó, cuáles rechazó, tiempo promedio, montos, etc.
 */
export function MiGestionCAC({ currentUser, solicitudes, pendientes = [], otPendientes = 0, onAbrir, onVerOT, onVerTodas }) {
  const [misAprobaciones, setMisAprobaciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const esCAC = currentUser?.rol === 'coord_admin_control';

  // Pendientes por aprobar, ordenados por urgencia (urgente → monto alto).
  const urgentes = useMemo(() => {
    return [...pendientes].sort((a, b) =>
      (b.urgente ? 1 : 0) - (a.urgente ? 1 : 0) || (Number(b.monto) || 0) - (Number(a.monto) || 0)
    );
  }, [pendientes]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!supabase || !currentUser?.id) { setCargando(false); return; }
      const { data, error } = await supabase
        .from('gastos_aprobaciones')
        .select('*')
        .eq('aprobador_id', currentUser.id)
        .order('creado_en', { ascending: false });
      if (!mounted) return;
      if (error) console.warn('[MiGestionCAC]', error.message);
      setMisAprobaciones(data || []);
      setCargando(false);
    })();
    return () => { mounted = false; };
  }, [currentUser?.id]);

  // Map solicitud_id → solicitud para cruzar montos
  const solicitudPorId = useMemo(() => {
    const m = {};
    solicitudes.forEach((s) => { m[s.id] = s; });
    return m;
  }, [solicitudes]);

  const stats = useMemo(() => {
    const iniMes = inicioMes();
    const iniSem = inicioSemana();
    let aprobadasMes = 0, rechazadasMes = 0, aprobadasSem = 0;
    let montoAprobMes = 0;
    let sumaTiempo = 0, countTiempo = 0;

    misAprobaciones.forEach((a) => {
      const sol = solicitudPorId[a.solicitud_id];
      const dentroMes = a.creado_en >= iniMes;
      const dentroSem = a.creado_en >= iniSem;
      if (a.resultado === 'aprobado') {
        if (dentroMes) aprobadasMes++;
        if (dentroSem) aprobadasSem++;
        if (dentroMes && sol) montoAprobMes += Number(sol.monto);
      } else {
        if (dentroMes) rechazadasMes++;
      }
      // Tiempo de respuesta
      if (sol?.creadoEn && a.creado_en) {
        const ms = new Date(a.creado_en) - new Date(sol.creadoEn);
        if (ms > 0 && ms < 30 * 24 * 60 * 60 * 1000) {
          sumaTiempo += ms;
          countTiempo++;
        }
      }
    });

    const tiempoProm = countTiempo > 0 ? sumaTiempo / countTiempo : 0;
    const tasa = (aprobadasMes + rechazadasMes) > 0
      ? (aprobadasMes / (aprobadasMes + rechazadasMes)) * 100 : 100;
    const horasProm = tiempoProm / (1000 * 60 * 60);

    return {
      aprobadasMes, rechazadasMes, aprobadasSem,
      montoAprobMes, tasa, horasProm,
      totalHistorico: misAprobaciones.length
    };
  }, [misAprobaciones, solicitudPorId]);

  // Distribución por tipo de aprobación
  const porTipo = useMemo(() => {
    const map = {};
    misAprobaciones.forEach((a) => {
      const k = TIPOS_LABEL[a.tipo] || a.tipo;
      if (!map[k]) map[k] = { name: k, value: 0 };
      map[k].value++;
    });
    return Object.values(map);
  }, [misAprobaciones]);

  // Distribución por mes (últimos 6)
  const porMes = useMemo(() => {
    const hoy = new Date();
    const meses = [];
    for (let i = 5; i >= 0; i--) {
      const m = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const fin = new Date(hoy.getFullYear(), hoy.getMonth() - i + 1, 0);
      const ini = m.toISOString();
      const fn = new Date(fin.getTime() + 86400000).toISOString();
      const aprob = misAprobaciones.filter((a) => a.creado_en >= ini && a.creado_en < fn && a.resultado === 'aprobado').length;
      const rech = misAprobaciones.filter((a) => a.creado_en >= ini && a.creado_en < fn && a.resultado === 'rechazado').length;
      meses.push({ mes: m.toLocaleDateString('es-CO', { month: 'short' }), aprobadas: aprob, rechazadas: rech });
    }
    return meses;
  }, [misAprobaciones]);

  // Mis últimas 8 acciones
  const ultimas = misAprobaciones.slice(0, 8);

  if (cargando) {
    return (
      <div className="card p-12 text-center text-[12px] text-fg-muted">
        Cargando tu gestión...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Lo más urgente por hacer (solo CAC) */}
      {esCAC && (
        <div className="card p-4 border-brand/30 bg-brand/5">
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2.5 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-brand" /> Lo más urgente por hacer
          </div>
          {urgentes.length === 0 && otPendientes === 0 ? (
            <div className="text-[12px] text-fg-muted">Nada pendiente de tu visto bueno 🎉</div>
          ) : (
            <div className="space-y-1.5">
              {otPendientes > 0 && (
                <button onClick={onVerOT} className="w-full flex items-center justify-between gap-2 p-2.5 rounded-lg bg-surface hover:bg-surface-sunken/60 border border-border transition">
                  <span className="text-[12px] font-semibold flex items-center gap-1.5"><ClipboardList className="w-3.5 h-3.5 text-brand" /> {otPendientes} orden{otPendientes !== 1 ? 'es' : ''} de trabajo por aprobar</span>
                  <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
                </button>
              )}
              {urgentes.slice(0, 5).map((s) => (
                <button key={s.id} onClick={() => onAbrir?.(s)} className="w-full flex items-center justify-between gap-2 p-2.5 rounded-lg bg-surface hover:bg-surface-sunken/60 border border-border transition text-left">
                  <span className="min-w-0">
                    <span className="text-[12px] font-semibold truncate flex items-center gap-1.5">
                      {s.urgente && <AlertTriangle className="w-3 h-3 text-red-500 flex-shrink-0" />}{s.concepto || 'Solicitud'}
                    </span>
                    <span className="block text-[10px] text-fg-muted truncate">
                      {s.proveedorNombre || s.solicitanteNombre || '—'} · {money(s.monto)}{Number(s.monto) > UMBRAL_APROBACION_GERENCIA ? ' · supera tope' : ''}
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
                </button>
              ))}
              {urgentes.length > 5 && (
                <button onClick={onVerTodas} className="text-[11px] text-brand font-semibold pt-1">Ver las {urgentes.length} por aprobar →</button>
              )}
            </div>
          )}
        </div>
      )}

      {/* KPIs personales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBox
          label="Aprobadas este mes"
          valor={stats.aprobadasMes}
          extra={`${stats.aprobadasSem} esta semana`}
          color="success" Icon={CheckCircle2}
        />
        <KpiBox
          label="Rechazadas este mes"
          valor={stats.rechazadasMes}
          color="danger" Icon={XCircle}
        />
        <KpiBox
          label="Monto autorizado"
          valor={money(stats.montoAprobMes)}
          extra="este mes"
          color="brand" Icon={TrendingUp}
        />
        <KpiBox
          label="Tiempo medio de respuesta"
          valor={stats.horasProm < 24 ? `${stats.horasProm.toFixed(1)}h` : `${(stats.horasProm / 24).toFixed(1)}d`}
          extra={`Tasa aprobación ${stats.tasa.toFixed(0)}%`}
          color="indigo" Icon={Timer}
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        {/* Distribución mensual */}
        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-3">Tu actividad mensual</h2>
          {porMes.every((m) => m.aprobadas === 0 && m.rechazadas === 0) ? (
            <SinDatos />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={porMes} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
                <XAxis dataKey="mes" tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 11 }} stroke="rgb(var(--border))" />
                <YAxis tick={{ fill: 'rgb(var(--fg-muted))', fontSize: 10 }} stroke="rgb(var(--border))" allowDecimals={false} />
                <Tooltip contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="aprobadas" name="Aprobadas" fill={COLOR_SUCCESS} radius={[6, 6, 0, 0]} />
                <Bar dataKey="rechazadas" name="Rechazadas" fill={COLOR_DANGER} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Distribución por tipo de paso */}
        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-3">Tipos de aprobación que haces</h2>
          {porTipo.length === 0 ? (
            <SinDatos />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={porTipo} dataKey="value" innerRadius={50} outerRadius={75} paddingAngle={2}>
                    {porTipo.map((_, i) => <Cell key={i} fill={PALETA[i % PALETA.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="space-y-1 mt-2 text-[11px]">
                {porTipo.map((t, i) => (
                  <li key={t.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: PALETA[i % PALETA.length] }} />
                      <span className="truncate">{t.name}</span>
                    </div>
                    <span className="font-mono">{t.value}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {/* Últimas acciones */}
      <div className="card overflow-hidden">
        <div className="p-3 border-b border-border">
          <h2 className="text-sm font-semibold">Tus últimas decisiones</h2>
        </div>
        {ultimas.length === 0 ? (
          <div className="p-8 text-center text-[12px] text-fg-muted">
            Aún no has aprobado nada. Cuando lo hagas aparecerá acá.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {ultimas.map((a) => {
              const sol = solicitudPorId[a.solicitud_id];
              return (
                <li key={a.id} className="p-3 flex items-center gap-3 flex-wrap">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                    a.resultado === 'aprobado' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
                  }`}>
                    {a.resultado === 'aprobado' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold truncate">
                      {sol?.concepto || 'Solicitud eliminada'}
                    </div>
                    <div className="text-[10px] text-fg-muted">
                      {sol?.numero ? `${sol.numero} · ` : ''}
                      {TIPOS_LABEL[a.tipo] || a.tipo}
                      {' · '}
                      {a.creado_en ? new Date(a.creado_en).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                    </div>
                    {a.observaciones && (
                      <div className="text-[10px] italic text-fg-muted mt-0.5">"{a.observaciones}"</div>
                    )}
                  </div>
                  {sol?.monto && (
                    <div className="text-right">
                      <div className="text-[12px] font-bold tabular-nums">{money(sol.monto)}</div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

const TIPOS_LABEL = {
  aprobacion_cac: 'Aprobación CAC',
  aprobacion_gerencia: 'Aprobación Gerencia',
  programacion_pago: 'Programación pago',
  verificacion_pre_pago: 'Verificación pre-pago',
  ejecucion_pago: 'Ejecución pago',
  conciliacion: 'Conciliación banco'
};

function KpiBox({ label, valor, extra, color, Icon }) {
  const colorMap = {
    brand: 'text-brand',
    success: 'text-emerald-600 dark:text-emerald-400',
    danger: 'text-red-600 dark:text-red-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300'
  };
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
        {Icon && <Icon className={`w-4 h-4 ${colorMap[color]}`} />}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${colorMap[color] || ''}`}>{valor}</div>
      {extra && <div className="text-[11px] text-fg-muted mt-0.5">{extra}</div>}
    </div>
  );
}

function SinDatos() {
  return <div className="py-10 text-center text-[11px] text-fg-muted">Sin datos para mostrar</div>;
}
