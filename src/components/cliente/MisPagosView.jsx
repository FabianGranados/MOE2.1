import { useMemo } from 'react';
import { CheckCircle2, Clock, AlertCircle, FileText } from 'lucide-react';
import { money, fmtFechaCorta } from '../../utils/format.js';

const ESTADO_META = {
  validado:  { label: 'Validado',  color: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500', Icon: CheckCircle2 },
  pendiente: { label: 'En revisión', color: 'text-amber-600 dark:text-amber-400',  dot: 'bg-amber-500',  Icon: Clock },
  rechazado: { label: 'Rechazado', color: 'text-rose-600 dark:text-rose-400',     dot: 'bg-rose-500',   Icon: AlertCircle }
};

function pagoEstado(p) {
  return p.estado || (p.validado ? 'validado' : 'pendiente');
}

export function MisPagosView({ events, onOpenEvento }) {
  const pagos = useMemo(() => {
    const out = [];
    (events || []).forEach((ev) => {
      (ev.pagos || []).forEach((p) => {
        out.push({
          ...p,
          estado: pagoEstado(p),
          eventoId: ev.id,
          numeroEvento: ev.numeroEvento,
          versionEvento: ev.version,
          tipoEvento: ev.tipoEvento
        });
      });
    });
    return out.sort((a, b) => {
      const fa = a.fecha || '';
      const fb = b.fecha || '';
      return fa > fb ? -1 : 1;
    });
  }, [events]);

  const totales = useMemo(() => {
    return pagos.reduce(
      (acc, p) => {
        const m = Number(p.monto) || 0;
        acc.total += m;
        if (p.estado === 'validado') acc.validado += m;
        else if (p.estado === 'pendiente') acc.pendiente += m;
        return acc;
      },
      { total: 0, validado: 0, pendiente: 0 }
    );
  }, [pagos]);

  if (!pagos.length) {
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-semibold tracking-tight">Mis pagos</h1>
        <div className="card p-8 text-center">
          <FileText className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">No has registrado pagos todavía</div>
          <div className="text-xs text-fg-muted">
            Cuando tu comercial registre un abono lo verás acá con su estado.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Mis pagos</h1>
        <p className="text-xs text-fg-muted mt-0.5">
          Todos los pagos asociados a tus eventos y su estado actual de validación.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Kpi label="Total pagado" valor={money(totales.total)} />
        <Kpi label="Validado" valor={money(totales.validado)} acento="emerald" />
        <Kpi label="En revisión" valor={money(totales.pendiente)} acento="amber" />
      </div>

      <div className="space-y-2">
        {pagos.map((p) => {
          const meta = ESTADO_META[p.estado] || ESTADO_META.pendiente;
          const { Icon } = meta;
          return (
            <button
              key={p.id}
              onClick={() => onOpenEvento(p.eventoId)}
              className="card w-full text-left p-3 hover:border-brand/50 transition"
            >
              <div className="flex items-start gap-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface-sunken border border-border rounded">
                      {p.numeroEvento}-{p.versionEvento}
                    </span>
                    <span className="text-[11px] text-fg-muted truncate">
                      {p.tipoEvento || 'Evento'}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[12px] text-fg-muted">
                    {p.fecha ? fmtFechaCorta(p.fecha) : '—'} · {p.metodo || '—'}
                    {p.banco ? ` · ${p.banco}` : ''}
                    {p.referencia ? ` · ${p.referencia}` : ''}
                  </div>
                  {p.estado === 'rechazado' && p.motivoRechazo && (
                    <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      Motivo: {p.motivoRechazo}
                    </div>
                  )}
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-sm font-bold tabular-nums">{money(p.monto)}</div>
                  <div className={`text-[11px] font-semibold flex items-center gap-1 mt-0.5 ${meta.color}`}>
                    <Icon className="w-3.5 h-3.5" />
                    {meta.label}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Kpi({ label, valor, acento }) {
  const color =
    acento === 'emerald' ? 'text-emerald-600 dark:text-emerald-400'
    : acento === 'amber' ? 'text-amber-600 dark:text-amber-400'
    : '';
  return (
    <div className="rounded-xl border border-border p-3 bg-surface">
      <div className="text-[9px] uppercase tracking-wider text-fg-subtle">{label}</div>
      <div className={`text-sm font-bold tabular-nums ${color}`}>{valor}</div>
    </div>
  );
}
