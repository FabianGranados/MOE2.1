import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Search, History, Eye, TrendingUp, Clock, CheckCircle2, FileText } from 'lucide-react';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { EstadoBadge } from '../shared/Estado.jsx';
import { Modal } from '../shared/Modal.jsx';
import { ROLES } from '../../constants.js';
import { money, fmtFecha, fmtFechaCorta, fmtHora } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { fetchUsuarios } from '../../data/usuarios.js';
import { fetchHistorialCotizacion } from '../../data/auditoria.js';

const ROLES_COMERCIALES = ['direccion_comercial', 'asesor_comercial'];

// Cotizaciones de un comercial: por id (createdBy) o, en su defecto, por alias.
function esDe(ev, comercial) {
  if (comercial.id && ev.createdBy) return ev.createdBy === comercial.id;
  return (ev.comercial || '').toUpperCase() === (comercial.alias || '').toUpperCase();
}

function Kpi({ icon: Icon, label, valor, sub, tone = 'text-fg' }) {
  return (
    <div className="card p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold text-fg-muted mb-1">
        <Icon className="w-3.5 h-3.5" /> {label}
      </div>
      <div className={`text-xl font-bold ${tone}`}>{valor}</div>
      {sub && <div className="text-[11px] text-fg-muted mt-0.5">{sub}</div>}
    </div>
  );
}

export function AuditoriaComercialView({ events = [], currentUser, onOpen }) {
  const [comerciales, setComerciales] = useState([]);
  const [selId, setSelId] = useState(null);
  const [buscarCom, setBuscarCom] = useState('');
  const [filtro, setFiltro] = useState('TODOS');
  const [histDe, setHistDe] = useState(null);   // cotización para ver historial
  const [hist, setHist] = useState([]);
  const [histLoad, setHistLoad] = useState(false);

  useEffect(() => {
    fetchUsuarios().then((us) =>
      setComerciales(us.filter((u) => ROLES_COMERCIALES.includes(u.role_id)))
    );
  }, []);

  // Conteo de cotizaciones por comercial (para mostrar en la lista).
  const conteo = useMemo(() => {
    const m = {};
    for (const c of comerciales) m[c.id] = events.filter((e) => esDe(e, c)).length;
    return m;
  }, [comerciales, events]);

  const comercialesFiltrados = useMemo(() => {
    const q = buscarCom.trim().toLowerCase();
    return comerciales
      .filter((c) => !q || c.nombre.toLowerCase().includes(q) || (c.alias || '').toLowerCase().includes(q))
      .sort((a, b) => (conteo[b.id] || 0) - (conteo[a.id] || 0));
  }, [comerciales, buscarCom, conteo]);

  const sel = comerciales.find((c) => c.id === selId) || null;

  const cotis = useMemo(() => {
    if (!sel) return [];
    return events
      .filter((e) => esDe(e, sel))
      .sort((a, b) => (b.fechaCreacion || '').localeCompare(a.fechaCreacion || ''));
  }, [events, sel]);

  const stats = useMemo(() => {
    const vendidas = cotis.filter((e) => e.estado === 'VENDIDO');
    const espera = cotis.filter((e) => e.estado === 'EN ESPERA');
    const perdidas = cotis.filter((e) => e.estado === 'PERDIDO');
    const borradores = cotis.filter((e) => !e.finalizado);
    const valVend = vendidas.reduce((s, e) => s + calcTotal(e), 0);
    const valEspera = espera.reduce((s, e) => s + calcTotal(e), 0);
    const cerradas = vendidas.length + perdidas.length;
    const tasa = cerradas ? Math.round((vendidas.length / cerradas) * 100) : 0;
    return { vendidas, espera, perdidas, borradores, valVend, valEspera, tasa };
  }, [cotis]);

  const cotisFiltradas = useMemo(() => {
    if (filtro === 'TODOS') return cotis;
    if (filtro === 'BORRADOR') return cotis.filter((e) => !e.finalizado);
    return cotis.filter((e) => e.estado === filtro);
  }, [cotis, filtro]);

  const abrirHistorial = async (ev) => {
    setHistDe(ev);
    setHistLoad(true);
    const data = await fetchHistorialCotizacion(ev.id);
    setHist(data.length ? data : (ev.historial || []));
    setHistLoad(false);
  };

  const FILTROS = [
    { key: 'TODOS', label: 'Todas' },
    { key: 'EN ESPERA', label: 'En espera' },
    { key: 'VENDIDO', label: 'Vendidas' },
    { key: 'PERDIDO', label: 'Perdidas' },
    { key: 'BORRADOR', label: 'Borradores' }
  ];

  return (
    <div>
      <PageHeader
        eyebrow={<><Users className="w-3 h-3" /> Dirección Comercial</>}
        title="Auditoría comercial"
        subtitle="Elige un comercial para ver sus cotizaciones y cómo las construyó."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-5">
        {/* Selector de comercial */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
            <input
              value={buscarCom}
              onChange={(e) => setBuscarCom(e.target.value)}
              placeholder="Buscar comercial…"
              className="input pl-9"
            />
          </div>
          <div className="card divide-y divide-border overflow-hidden">
            {comercialesFiltrados.length === 0 && (
              <div className="p-4 text-[11px] text-fg-muted text-center">Sin comerciales.</div>
            )}
            {comercialesFiltrados.map((c) => {
              const activo = c.id === selId;
              return (
                <button
                  key={c.id}
                  onClick={() => { setSelId(c.id); setFiltro('TODOS'); }}
                  className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition ${activo ? 'bg-brand/10' : 'hover:bg-surface-sunken'}`}
                >
                  <span className={`w-8 h-8 rounded-full grid place-items-center text-[11px] font-bold text-white flex-shrink-0 ${ROLES[c.role_id]?.accent || 'bg-stone-500'}`}>
                    {(c.alias || c.nombre || '?').slice(0, 2).toUpperCase()}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-fg truncate">{c.nombre}</span>
                    <span className="block text-[10px] text-fg-muted">
                      {ROLES[c.role_id]?.short}{!c.activo && ' · inactivo'}
                    </span>
                  </span>
                  <span className="text-[11px] font-bold text-fg-muted">{conteo[c.id] || 0}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Panel del comercial */}
        <div className="min-w-0">
          {!sel ? (
            <EmptyState icon={Users} title="Selecciona un comercial" description="Verás su productividad, sus cotizaciones y el historial de cambios de cada una." />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Kpi icon={FileText} label="Cotizaciones" valor={cotis.length} sub={`${stats.borradores.length} en borrador`} />
                <Kpi icon={CheckCircle2} label="Vendidas" valor={stats.vendidas.length} sub={money(stats.valVend)} tone="text-emerald-600 dark:text-emerald-400" />
                <Kpi icon={Clock} label="En espera" valor={stats.espera.length} sub={money(stats.valEspera)} tone="text-amber-600 dark:text-amber-400" />
                <Kpi icon={TrendingUp} label="Cierre" valor={`${stats.tasa}%`} sub={`${stats.perdidas.length} perdidas`} />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {FILTROS.map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setFiltro(f.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${filtro === f.key ? 'bg-fg text-bg border-fg' : 'border-border text-fg-muted hover:border-border-strong'}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {cotisFiltradas.length === 0 ? (
                <EmptyState icon={FileText} title="Sin cotizaciones" description="Este comercial no tiene cotizaciones en este filtro." />
              ) : (
                <div className="card divide-y divide-border overflow-hidden">
                  {cotisFiltradas.map((ev) => (
                    <motion.div
                      key={ev.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="px-4 py-3 flex items-center gap-3 hover:bg-surface-sunken/60"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] font-bold text-fg-muted">#{ev.numeroEvento}{ev.version > 1 ? ` v${ev.version}` : ''}</span>
                          <EstadoBadge estado={ev.estado} size="xs" />
                          {!ev.finalizado && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-stone-200 dark:bg-stone-700 text-fg-muted font-semibold">Borrador</span>}
                        </div>
                        <div className="text-sm font-semibold text-fg truncate mt-0.5">{ev.razonSocial || 'Sin cliente'}</div>
                        <div className="text-[11px] text-fg-muted">{fmtFecha(ev.fechaCreacion)} · {money(calcTotal(ev))}</div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button onClick={() => abrirHistorial(ev)} className="btn-ghost text-[11px]" title="Historial de cambios">
                          <History className="w-3.5 h-3.5" /> Historial
                        </button>
                        {onOpen && (
                          <button onClick={() => onOpen(ev.id)} className="btn-ghost text-[11px]" title="Abrir cotización">
                            <Eye className="w-3.5 h-3.5" /> Ver
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Historial de cambios */}
      <Modal
        open={!!histDe}
        onClose={() => setHistDe(null)}
        title={histDe ? `Historial · #${histDe.numeroEvento}` : ''}
        subtitle={histDe?.razonSocial || ''}
        size="lg"
      >
        <div className="p-4">
          {histLoad ? (
            <div className="py-8 text-center text-[12px] text-fg-muted">Cargando…</div>
          ) : hist.length === 0 ? (
            <div className="py-8 text-center text-[12px] text-fg-muted">Sin cambios registrados para esta cotización.</div>
          ) : (
            <ol className="relative border-l border-border ml-2 space-y-4">
              {hist.map((h) => (
                <li key={h.id} className="ml-4">
                  <span className="absolute -left-1.5 w-3 h-3 rounded-full bg-brand border-2 border-surface" />
                  <div className="text-[10px] text-fg-subtle">
                    {h.ts ? `${fmtFechaCorta(h.ts)} ${fmtHora(h.ts)}` : ''} · {h.usuario_nombre || 'Sistema'}
                  </div>
                  <div className="text-[12px] font-semibold text-fg">{h.label || h.campo}</div>
                  <div className="text-[11px] text-fg-muted">
                    <span className="line-through opacity-70">{h.anterior || '—'}</span>
                    <span className="mx-1.5">→</span>
                    <span className="text-fg font-medium">{h.nuevo || '—'}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </Modal>
    </div>
  );
}
