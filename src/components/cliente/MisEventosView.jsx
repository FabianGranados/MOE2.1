import { useMemo } from 'react';
import { Calendar, ChevronRight, MapPin, Package } from 'lucide-react';
import { money, fmtFechaCorta, fmtFechaLarga, diasHasta } from '../../utils/format.js';

const ESTADO_COLOR = {
  'EN ESPERA': 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  'VENDIDO':   'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  'PERDIDO':   'bg-stone-500/10 text-stone-600 dark:text-stone-400 border-stone-500/30'
};

const ESTADO_LABEL = {
  'EN ESPERA': 'Cotización',
  'VENDIDO':   'Vendido',
  'PERDIDO':   'Cerrado'
};

function totalCotizacion(ev) {
  return (ev.items || []).reduce((acc, it) => {
    const sub = (Number(it.cantidad) || 0) * (Number(it.precio) || 0) * (Number(it.dias) || 1);
    return acc + sub;
  }, 0) - (Number(ev.descuentoEspecial) || 0);
}

function totalPagadoValidado(ev) {
  return (ev.pagos || [])
    .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'validado')
    .reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
}

export function MisEventosView({ events, onOpen }) {
  const eventos = useMemo(() => {
    return (events || [])
      .filter((ev) => ev.estado !== 'PERDIDO')
      .slice()
      .sort((a, b) => {
        const fa = a.fechaEvento || '';
        const fb = b.fechaEvento || '';
        if (fa && fb) return fa < fb ? -1 : 1;
        return 0;
      });
  }, [events]);

  if (!eventos.length) {
    return (
      <div className="card p-8 text-center">
        <Package className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
        <div className="text-sm font-semibold mb-1">Aún no tienes eventos contratados</div>
        <div className="text-xs text-fg-muted">
          Cuando Decolounge te envíe una cotización aparecerá acá.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Mis eventos</h1>
        <p className="text-xs text-fg-muted mt-0.5">
          {eventos.length} {eventos.length === 1 ? 'evento' : 'eventos'} · todo lo que has contratado con Decolounge
        </p>
      </div>

      <div className="space-y-3">
        {eventos.map((ev) => {
          const total = totalCotizacion(ev);
          const pagado = totalPagadoValidado(ev);
          const saldo = Math.max(0, total - pagado);
          const dias = diasHasta(ev.fechaEvento);
          const proximoEnDias =
            dias !== null && dias >= 0 && dias <= 60
              ? dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias} días`
              : null;

          return (
            <button
              key={ev.id}
              onClick={() => onOpen(ev.id)}
              className="card w-full p-4 text-left hover:border-brand/50 transition group"
            >
              <div className="flex items-start gap-3 flex-wrap">
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] px-2 py-0.5 bg-surface-sunken border border-border rounded">
                      {ev.numeroEvento}-{ev.version}
                    </span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${ESTADO_COLOR[ev.estado] || ESTADO_COLOR['EN ESPERA']}`}>
                      {ESTADO_LABEL[ev.estado] || ev.estado}
                    </span>
                    {proximoEnDias && (
                      <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                        {proximoEnDias}
                      </span>
                    )}
                  </div>

                  <div className="text-sm font-semibold truncate">
                    {ev.tipoEvento || 'Evento'}
                  </div>

                  <div className="space-y-1 text-[11px] text-fg-muted">
                    {ev.fechaEvento && (
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3 h-3 flex-shrink-0" />
                        <span>{fmtFechaLarga(ev.fechaEvento)}</span>
                      </div>
                    )}
                    {ev.direccion && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 flex-shrink-0" />
                        <span className="truncate">
                          {ev.direccion}{ev.ciudad ? ` · ${ev.ciudad}` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right space-y-1 flex-shrink-0">
                  <div className="text-[10px] uppercase tracking-wider text-fg-subtle">Total</div>
                  <div className="text-base font-bold tabular-nums">{money(total)}</div>
                  {saldo > 0 ? (
                    <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                      Saldo {money(saldo)}
                    </div>
                  ) : total > 0 ? (
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      Pagado al 100%
                    </div>
                  ) : null}
                </div>

                <ChevronRight className="w-4 h-4 text-fg-subtle group-hover:text-brand transition flex-shrink-0 mt-1" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
