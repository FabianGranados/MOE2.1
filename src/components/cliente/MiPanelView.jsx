import { useMemo } from 'react';
import {
  Calendar, CheckCircle2, ChevronRight, Clock,
  FileSignature, MapPin, Sparkles
} from 'lucide-react';
import { money, fmtFechaCorta, fmtFechaLarga, diasHasta } from '../../utils/format.js';
import { calcTotal, calcPagado } from '../../utils/calculos.js';

// Etiquetas y colores DESDE LA PERSPECTIVA DEL CLIENTE (no la interna)
const ESTADO_CLIENTE = {
  'EN ESPERA': {
    label: 'Esperando tu confirmación',
    chip: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
    accion: 'confirmar'
  },
  'VENDIDO': {
    label: 'Confirmado',
    chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    accion: 'gestionar'
  },
  'PERDIDO': {
    label: 'Cerrado',
    chip: 'bg-stone-500/10 text-stone-600 dark:text-stone-400 border-stone-500/30',
    accion: null
  }
};

function pagadoValidado(ev) {
  return (ev.pagos || [])
    .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

export function MiPanelView({ currentUser, events, onOpen }) {
  const firstName = (currentUser?.nombre || 'Cliente').split(' ')[0];

  // Sólo cotizaciones finalizadas son visibles al cliente. Las borradores no.
  const eventos = useMemo(() => (events || []).filter((e) => e.finalizado !== false), [events]);

  const porConfirmar = useMemo(
    () => eventos.filter((e) => e.estado === 'EN ESPERA'),
    [eventos]
  );

  const confirmadas = useMemo(
    () => eventos
      .filter((e) => e.estado === 'VENDIDO')
      .sort((a, b) => {
        const fa = a.fechaEvento || '';
        const fb = b.fechaEvento || '';
        return fa < fb ? -1 : 1;
      }),
    [eventos]
  );

  const cerradas = useMemo(
    () => eventos.filter((e) => e.estado === 'PERDIDO'),
    [eventos]
  );

  const sinNada = porConfirmar.length === 0 && confirmadas.length === 0 && cerradas.length === 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Hola, {firstName} 👋</h1>
        <p className="text-xs text-fg-muted mt-0.5">Este es el resumen de tus eventos con Decolounge.</p>
      </div>

      {sinNada && (
        <div className="card p-10 text-center">
          <Sparkles className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Aún no tienes cotizaciones</div>
          <div className="text-xs text-fg-muted">
            Cuando Decolounge te envíe una cotización aparecerá acá para que la revises y confirmes.
          </div>
        </div>
      )}

      {porConfirmar.length > 0 && (
        <Seccion
          titulo="Esperando tu confirmación"
          subtitulo={`${porConfirmar.length} ${porConfirmar.length === 1 ? 'cotización pendiente' : 'cotizaciones pendientes'} de revisar`}
          urgente
        >
          {porConfirmar.map((ev) => (
            <CardCotizacion key={ev.id} evento={ev} onOpen={onOpen} />
          ))}
        </Seccion>
      )}

      {confirmadas.length > 0 && (
        <Seccion
          titulo="Tus eventos confirmados"
          subtitulo={`${confirmadas.length} ${confirmadas.length === 1 ? 'evento' : 'eventos'} en curso`}
        >
          {confirmadas.map((ev) => (
            <CardCotizacion key={ev.id} evento={ev} onOpen={onOpen} />
          ))}
        </Seccion>
      )}

      {cerradas.length > 0 && (
        <details className="card p-4">
          <summary className="cursor-pointer text-[11px] uppercase tracking-wider text-fg-muted font-semibold">
            Histórico cerrado ({cerradas.length})
          </summary>
          <div className="space-y-2 mt-3">
            {cerradas.map((ev) => (
              <CardCotizacion key={ev.id} evento={ev} onOpen={onOpen} compacta />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function Seccion({ titulo, subtitulo, urgente, children }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between flex-wrap gap-2">
        <h2 className={`text-sm font-semibold ${urgente ? 'text-amber-600 dark:text-amber-400' : ''}`}>
          {urgente && <span className="mr-1">●</span>}{titulo}
        </h2>
        {subtitulo && <span className="text-[11px] text-fg-muted">{subtitulo}</span>}
      </div>
      <div className="space-y-3">
        {children}
      </div>
    </section>
  );
}

function CardCotizacion({ evento, onOpen, compacta = false }) {
  const meta = ESTADO_CLIENTE[evento.estado] || ESTADO_CLIENTE['EN ESPERA'];
  const total = calcTotal(evento);
  const pagado = pagadoValidado(evento);
  const saldo = Math.max(0, total - pagado);
  const dias = diasHasta(evento.fechaEvento);

  const proximidad =
    dias !== null && dias >= 0 && dias <= 60
      ? dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias} días`
      : null;

  return (
    <button
      onClick={() => onOpen(evento.id)}
      className={`card w-full p-4 text-left hover:border-brand/50 transition group ${
        meta.accion === 'confirmar' ? 'border-amber-300/60 dark:border-amber-500/30' : ''
      }`}
    >
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] px-2 py-0.5 bg-surface-sunken border border-border rounded">
              {evento.numeroEvento}-{evento.version}
            </span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.chip}`}>
              {meta.label}
            </span>
            {proximidad && evento.estado !== 'PERDIDO' && (
              <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                {proximidad}
              </span>
            )}
          </div>

          {!compacta && (
            <div className="text-sm font-semibold truncate">
              {evento.tipoEvento || 'Evento'}
            </div>
          )}

          {!compacta && (
            <div className="space-y-1 text-[11px] text-fg-muted">
              {evento.fechaEvento && (
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3 h-3 flex-shrink-0" />
                  <span>{fmtFechaLarga(evento.fechaEvento)}</span>
                </div>
              )}
              {evento.direccion && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">
                    {evento.direccion}{evento.ciudad ? ` · ${evento.ciudad}` : ''}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="text-right space-y-1 flex-shrink-0">
          <div className="text-[10px] uppercase tracking-wider text-fg-subtle">Total</div>
          <div className="text-base font-bold tabular-nums">{money(total)}</div>
          {evento.estado === 'VENDIDO' && total > 0 && (
            saldo > 0 ? (
              <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                Saldo {money(saldo)}
              </div>
            ) : (
              <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                Pagado al 100%
              </div>
            )
          )}
        </div>

        <ChevronRight className="w-4 h-4 text-fg-subtle group-hover:text-brand transition flex-shrink-0 mt-1" />
      </div>

      {evento.estado === 'EN ESPERA' && !compacta && (
        <div className="mt-3 pt-3 border-t border-amber-200/50 dark:border-amber-500/20 flex items-center gap-2 text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
          <Clock className="w-3.5 h-3.5" />
          Toca para revisar y confirmar
        </div>
      )}
      {evento.estado === 'VENDIDO' && !compacta && (
        <div className="mt-3 pt-3 border-t border-border flex items-center gap-2 text-[11px] text-fg-muted">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          Toca para ver detalles, firmar la OS o registrar pagos
        </div>
      )}
    </button>
  );
}
