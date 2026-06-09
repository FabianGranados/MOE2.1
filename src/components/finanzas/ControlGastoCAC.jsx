import { useMemo } from 'react';
import { Layers, MapPin, TrendingUp } from 'lucide-react';
import { money } from '../../utils/format.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Vista de CONTROL para el CAC: en qué se va la plata este mes, por categoría
// y por centro de costos (evento vs general). Incluye las OT aprobadas.
export function ControlGastoCAC({ solicitudes = [], ots = [] }) {
  const d = useMemo(() => {
    const now = new Date();
    const ini = new Date(now.getFullYear(), now.getMonth(), 1);
    const fin = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const enMes = (iso) => { if (!iso) return false; const x = new Date(iso); return x >= ini && x < fin; };

    const gastos = solicitudes.filter((s) => !['rechazada', 'anulada'].includes(s.estado) && enMes(s.creadoEn));
    const otsMes = ots.filter((o) => o.estado === 'aprobada' && enMes(o.aprobadoEn || o.creadoEn));
    const otTotal = otsMes.reduce((a, o) => a + (Number(o.totalCompra) || 0), 0);

    const porCat = new Map();
    const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    gastos.forEach((s) => add(porCat, s.categoria || 'Sin categoría', Number(s.monto) || 0));
    if (otTotal > 0) add(porCat, 'Tercerización (OT)', otTotal);

    const centro = { EVENTO: 0, GENERAL: 0 };
    gastos.forEach((s) => { centro[s.centroCostosTipo === 'EVENTO' ? 'EVENTO' : 'GENERAL'] += Number(s.monto) || 0; });
    centro.EVENTO += otTotal;  // las OT siempre son de un evento

    const cats = [...porCat.entries()].map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
    const total = cats.reduce((a, c) => a + c.v, 0);
    return { total, cats, centro, mes: MESES[now.getMonth()], ano: now.getFullYear(), nGastos: gastos.length, nOt: otsMes.length };
  }, [solicitudes, ots]);

  const maxCat = d.cats[0]?.v || 1;
  const totalCentro = d.centro.EVENTO + d.centro.GENERAL || 1;

  return (
    <div className="space-y-4">
      {/* Total del mes */}
      <div className="card p-4 flex items-center justify-between flex-wrap gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5 text-brand" /> Gasto de {d.mes} {d.ano}</div>
          <div className="text-2xl font-bold tabular-nums mt-0.5">{money(d.total)}</div>
        </div>
        <div className="text-[11px] text-fg-muted text-right">
          {d.nGastos} compra{d.nGastos !== 1 ? 's' : ''}/gasto{d.nGastos !== 1 ? 's' : ''}<br />{d.nOt} orden{d.nOt !== 1 ? 'es' : ''} de trabajo
        </div>
      </div>

      {d.total === 0 ? (
        <div className="card p-10 text-center text-[12px] text-fg-muted">Sin gastos registrados este mes.</div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {/* Por categoría */}
          <div className="card p-4">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-3 flex items-center gap-1.5"><Layers className="w-3.5 h-3.5 text-brand" /> En qué se va — por categoría</div>
            <div className="space-y-2.5">
              {d.cats.map((c) => (
                <div key={c.k}>
                  <div className="flex items-baseline justify-between text-[12px]">
                    <span className="font-medium truncate">{c.k}</span>
                    <span className="tabular-nums font-semibold ml-2">{money(c.v)} <span className="text-fg-muted font-normal">· {Math.round((c.v / d.total) * 100)}%</span></span>
                  </div>
                  <div className="h-1.5 bg-surface-sunken rounded-full mt-1 overflow-hidden">
                    <div className="h-full bg-brand rounded-full" style={{ width: `${Math.round((c.v / maxCat) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Por centro de costos */}
          <div className="card p-4">
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-3 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-brand" /> Por centro de costos</div>
            <div className="space-y-3">
              {[['EVENTO', 'Eventos (clientes)', 'bg-emerald-500'], ['GENERAL', 'Gasto general (operación)', 'bg-indigo-500']].map(([k, label, color]) => (
                <div key={k}>
                  <div className="flex items-baseline justify-between text-[12px]">
                    <span className="font-medium">{label}</span>
                    <span className="tabular-nums font-semibold">{money(d.centro[k])} <span className="text-fg-muted font-normal">· {Math.round((d.centro[k] / totalCentro) * 100)}%</span></span>
                  </div>
                  <div className="h-2 bg-surface-sunken rounded-full mt-1 overflow-hidden">
                    <div className={`h-full ${color} rounded-full`} style={{ width: `${Math.round((d.centro[k] / totalCentro) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="text-[10px] text-fg-muted mt-3">Los eventos son gasto que se factura al cliente; el general es operación interna.</div>
          </div>
        </div>
      )}
    </div>
  );
}
