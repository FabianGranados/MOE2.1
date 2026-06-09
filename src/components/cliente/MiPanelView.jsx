import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Calendar, CheckCircle2, ChevronRight, Clock,
  FileSignature, MapPin, Search, Sparkles, ThumbsUp, Upload, Eye, Loader2, ShoppingBag
} from 'lucide-react';
import { money, fmtFechaLarga, diasHasta } from '../../utils/format.js';
import { calcTotal } from '../../utils/calculos.js';
import { supabase } from '../../data/supabase.js';
import { aceptarCotizacion } from '../../data/clienteAcciones.js';
import { Confirm } from '../shared/Confirm.jsx';

const ESTADO_CLIENTE = {
  'EN ESPERA': {
    label: 'Esperando tu confirmación',
    chip: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
    accionable: true
  },
  'VENDIDO': {
    label: 'Confirmado',
    chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    accionable: true
  },
  'PERDIDO': {
    label: 'Cerrado',
    chip: 'bg-stone-500/10 text-stone-600 dark:text-stone-400 border-stone-500/30',
    accionable: false
  }
};

function pagadoValidado(ev) {
  return (ev.pagos || [])
    .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

function pagadoPendiente(ev) {
  return (ev.pagos || [])
    .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'pendiente')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
}

// Fetch en una sola query del estado de la OS de todas las cotizaciones
// del cliente. Devuelve un map cotizacionId → { estado, id, firmadoEn }
function useOSMap(events) {
  const [map, setMap] = useState({});
  const ids = useMemo(
    () => (events || []).filter((e) => e.estado === 'VENDIDO').map((e) => e.id),
    [events]
  );
  useEffect(() => {
    let mounted = true;
    if (!supabase || ids.length === 0) { setMap({}); return; }
    (async () => {
      const { data, error } = await supabase
        .from('ordenes_servicio')
        .select('id, cotizacion_id, estado, firmado_en, firmado_por_nombre')
        .in('cotizacion_id', ids)
        .in('estado', ['pendiente_llenar', 'firmada']);
      if (!mounted) return;
      if (error) { console.warn('[useOSMap]', error.message); return; }
      const m = {};
      (data || []).forEach((r) => { m[r.cotizacion_id] = r; });
      setMap(m);
    })();
    return () => { mounted = false; };
  }, [ids.join('|')]);
  return map;
}

export function MiPanelView({ currentUser, events, reloadEvents, onOpen, onFirmarOS, onSubirPago, onIrCatalogo }) {
  const firstName = (currentUser?.nombre || 'Cliente').split(' ')[0];
  const osMap = useOSMap(events);

  const eventos = useMemo(() => (events || []).filter((e) => e.finalizado !== false), [events]);
  const porConfirmar = useMemo(() => eventos.filter((e) => e.estado === 'EN ESPERA'), [eventos]);
  const confirmadas = useMemo(
    () => eventos
      .filter((e) => e.estado === 'VENDIDO')
      .sort((a, b) => (a.fechaEvento || '') < (b.fechaEvento || '') ? -1 : 1),
    [eventos]
  );
  const cerradas = useMemo(() => eventos.filter((e) => e.estado === 'PERDIDO'), [eventos]);
  const sinNada = porConfirmar.length === 0 && confirmadas.length === 0 && cerradas.length === 0;

  // Búsqueda y filtro de cotizaciones.
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todas'); // todas|por_aprobar|confirmadas|cerradas
  const filtrando = busqueda.trim() !== '' || filtroEstado !== 'todas';
  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return eventos
      .filter((e) => {
        if (filtroEstado === 'por_aprobar' && e.estado !== 'EN ESPERA') return false;
        if (filtroEstado === 'confirmadas' && e.estado !== 'VENDIDO') return false;
        if (filtroEstado === 'cerradas' && e.estado !== 'PERDIDO') return false;
        if (!q) return true;
        return `${e.numeroEvento}-${e.version} ${e.tipoEvento || ''} ${e.razonSocial || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (a.fechaEvento || '') < (b.fechaEvento || '') ? 1 : -1);
  }, [eventos, busqueda, filtroEstado]);

  // Saldo pendiente total de los eventos confirmados (total − pagos validados).
  const saldoPendiente = useMemo(
    () => confirmadas.reduce((s, ev) => s + Math.max(0, calcTotal(ev) - pagadoValidado(ev)), 0),
    [confirmadas]
  );

  // Aprobar cotización desde la franja "Lo que debes hacer".
  const [aprobarEv, setAprobarEv] = useState(null);
  const [aprobando, setAprobando] = useState(false);
  const handleAprobar = async () => {
    if (!aprobarEv) return;
    setAprobando(true);
    const res = await aceptarCotizacion(aprobarEv.id);
    setAprobando(false);
    setAprobarEv(null);
    if (!res?.ok) { toast.error('No se pudo confirmar', { description: res?.error || 'Intenta de nuevo' }); return; }
    toast.success('¡Cotización confirmada!', { description: 'Tu comercial seguirá con los siguientes pasos.' });
    if (reloadEvents) await reloadEvents();
  };

  // Lista de acciones pendientes del cliente (lo que debe hacer ya).
  const acciones = useMemo(() => {
    const out = [];
    porConfirmar.forEach((ev) => out.push({
      key: `ap-${ev.id}`, Icon: ThumbsUp,
      label: `Aprobar tu cotización ${ev.numeroEvento}-${ev.version}`,
      onClick: () => setAprobarEv(ev)
    }));
    confirmadas.forEach((ev) => {
      const os = osMap[ev.id];
      if (os?.estado === 'pendiente_llenar') out.push({
        key: `os-${ev.id}`, Icon: FileSignature,
        label: `Firmar la orden de servicio · ${ev.numeroEvento}-${ev.version}`,
        onClick: () => onFirmarOS && onFirmarOS(ev.id)
      });
      const saldo = Math.max(0, calcTotal(ev) - pagadoValidado(ev));
      if (saldo > 0 && pagadoPendiente(ev) === 0) out.push({
        key: `pg-${ev.id}`, Icon: Upload,
        label: `Pagar saldo de ${ev.numeroEvento}-${ev.version} · ${money(saldo)}`,
        onClick: () => onSubirPago && onSubirPago(ev.id)
      });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [porConfirmar, confirmadas, osMap]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Mis cotizaciones</h1>
        <p className="text-xs text-fg-muted mt-0.5">Hola {firstName}, aquí apruebas cotizaciones, firmas tu orden de servicio y subes pagos.</p>
      </div>

      {!sinNada && (
        <div className="grid grid-cols-3 gap-2.5">
          <Kpi label="Por aprobar" valor={porConfirmar.length} tono={porConfirmar.length ? 'amber' : 'muted'} />
          <Kpi label="Confirmados" valor={confirmadas.length} tono={confirmadas.length ? 'emerald' : 'muted'} />
          <Kpi label="Saldo pendiente" valor={money(saldoPendiente)} tono={saldoPendiente ? 'amber' : 'muted'} pequeno />
        </div>
      )}

      {/* Lo que debes hacer */}
      {acciones.length > 0 && (
        <div className="card p-4 border-amber-300/60 dark:border-amber-500/30 bg-gradient-to-br from-amber-50/60 to-transparent dark:from-amber-500/5">
          <div className="text-sm font-bold mb-2.5 flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
            <Sparkles className="w-4 h-4" /> Lo que debes hacer
          </div>
          <div className="space-y-1.5">
            {acciones.map((a) => (
              <button
                key={a.key}
                onClick={a.onClick}
                className="w-full flex items-center gap-2.5 text-left p-2 rounded-xl bg-surface hover:bg-surface-sunken border border-border transition active:scale-[0.99]"
              >
                <span className="w-8 h-8 rounded-full bg-brand/10 text-brand flex items-center justify-center flex-shrink-0">
                  <a.Icon className="w-4 h-4" />
                </span>
                <span className="flex-1 min-w-0 text-[12.5px] font-medium">{a.label}</span>
                <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Buscar y filtrar cotizaciones */}
      {eventos.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-2 items-stretch">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por número, tipo o nombre…" className="input pl-9 w-full" />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {[['todas', 'Todas'], ['por_aprobar', 'Por aprobar'], ['confirmadas', 'Confirmadas'], ['cerradas', 'Cerradas']].map(([k, l]) => (
              <button key={k} onClick={() => setFiltroEstado(k)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${filtroEstado === k ? 'bg-brand text-white border-brand' : 'bg-surface border-border text-fg-muted hover:border-border-strong'}`}>
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      {filtrando ? (
        <Seccion titulo="Resultados" subtitulo={`${filtradas.length} ${filtradas.length === 1 ? 'cotización' : 'cotizaciones'}`}>
          {filtradas.length === 0 ? (
            <div className="card p-8 text-center text-[12px] text-fg-muted">Ninguna cotización coincide con tu búsqueda.</div>
          ) : filtradas.map((ev) => (
            <CardEvento key={ev.id} evento={ev} os={osMap[ev.id] || null}
              onOpen={onOpen} onFirmarOS={onFirmarOS} onSubirPago={onSubirPago} reloadEvents={reloadEvents} />
          ))}
        </Seccion>
      ) : (<>
      {sinNada && (
        <div className="card p-10 text-center">
          <Sparkles className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Aún no tienes cotizaciones</div>
          <div className="text-xs text-fg-muted mb-4">
            Arma tu pedido desde el catálogo y tu comercial te enviará la cotización aquí.
          </div>
          {onIrCatalogo && (
            <button onClick={onIrCatalogo} className="btn-primary">
              <ShoppingBag className="w-4 h-4" /> Explorar catálogo
            </button>
          )}
        </div>
      )}

      {porConfirmar.length > 0 && (
        <Seccion
          titulo="Esperando tu confirmación"
          subtitulo={`${porConfirmar.length} ${porConfirmar.length === 1 ? 'cotización pendiente' : 'cotizaciones pendientes'}`}
          urgente
        >
          {porConfirmar.map((ev) => (
            <CardEvento
              key={ev.id}
              evento={ev}
              os={null}
              onOpen={onOpen}
              onFirmarOS={onFirmarOS}
              onSubirPago={onSubirPago}
              reloadEvents={reloadEvents}
            />
          ))}
        </Seccion>
      )}

      {confirmadas.length > 0 && (
        <Seccion
          titulo="Tus eventos confirmados"
          subtitulo={`${confirmadas.length} ${confirmadas.length === 1 ? 'evento' : 'eventos'} en curso`}
        >
          {confirmadas.map((ev) => (
            <CardEvento
              key={ev.id}
              evento={ev}
              os={osMap[ev.id] || null}
              onOpen={onOpen}
              onFirmarOS={onFirmarOS}
              onSubirPago={onSubirPago}
              reloadEvents={reloadEvents}
            />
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
              <CardEvento
                key={ev.id}
                evento={ev}
                os={null}
                onOpen={onOpen}
                onFirmarOS={onFirmarOS}
                onSubirPago={onSubirPago}
                reloadEvents={reloadEvents}
                compacta
              />
            ))}
          </div>
        </details>
      )}
      </>)}

      <Confirm
        open={!!aprobarEv}
        onCancel={() => setAprobarEv(null)}
        onConfirm={handleAprobar}
        title="¿Confirmar esta cotización?"
        description="Al confirmar le indicas a Decolounge que aceptas los productos, fechas y total cotizados. Tu comercial seguirá con el proceso para reservar tu mobiliario."
        confirmLabel={aprobando ? 'Confirmando…' : 'Sí, confirmar'}
        tone="success"
      />
    </div>
  );
}

function PasoProgreso({ ok, label }) {
  return (
    <span className={`inline-flex items-center gap-1 ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-fg-subtle'}`}>
      {ok
        ? <CheckCircle2 className="w-3.5 h-3.5" />
        : <span className="w-2 h-2 rounded-full border border-current opacity-60" />}
      {label}
    </span>
  );
}

function Kpi({ label, valor, tono = 'muted', pequeno = false }) {
  const tonos = {
    amber: 'text-amber-600 dark:text-amber-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
    muted: 'text-fg'
  };
  return (
    <div className="card p-3 text-center">
      <div className={`font-bold tabular-nums ${pequeno ? 'text-base' : 'text-2xl'} ${tonos[tono]}`}>{valor}</div>
      <div className="text-[10px] uppercase tracking-wider text-fg-muted font-semibold mt-0.5">{label}</div>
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
      <div className="space-y-3">{children}</div>
    </section>
  );
}

// La card del evento es ahora un panel rico con todos los datos y los
// botones de acción inline — no requiere entrar al detalle salvo para
// ver el resumen completo.
function CardEvento({ evento, os, onOpen, onFirmarOS, onSubirPago, reloadEvents, compacta = false }) {
  const meta = ESTADO_CLIENTE[evento.estado] || ESTADO_CLIENTE['EN ESPERA'];
  const total = calcTotal(evento);
  const pagado = pagadoValidado(evento);
  const saldo = Math.max(0, total - pagado);
  const pendiente = pagadoPendiente(evento);
  const dias = diasHasta(evento.fechaEvento);
  const proximidad =
    dias !== null && dias >= 0 && dias <= 60
      ? dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias} días`
      : null;

  const [confirmAceptar, setConfirmAceptar] = useState(false);
  const [aceptando, setAceptando] = useState(false);

  const handleAceptar = async () => {
    setAceptando(true);
    const res = await aceptarCotizacion(evento.id);
    setAceptando(false);
    setConfirmAceptar(false);
    if (!res?.ok) {
      toast.error('No se pudo confirmar', { description: res?.error || 'Intenta de nuevo' });
      return;
    }
    toast.success('¡Cotización confirmada!', {
      description: 'Tu comercial te contactará para los siguientes pasos.'
    });
    if (reloadEvents) await reloadEvents();
  };

  const handleSubirPago = () => {
    if (onSubirPago) onSubirPago(evento.id);
  };

  return (
    <div
      className={`card p-4 transition ${
        meta.label === 'Esperando tu confirmación' ? 'border-amber-300/60 dark:border-amber-500/30' : ''
      }`}
    >
      {/* Cabecera */}
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] px-2 py-0.5 bg-surface-sunken border border-border rounded">
              {evento.numeroEvento}-{evento.version}
            </span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.chip}`}>
              {meta.label}
            </span>
            {os?.estado === 'firmada' && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30">
                OS firmada
              </span>
            )}
            {os?.estado === 'pendiente_llenar' && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30">
                OS por firmar
              </span>
            )}
            {proximidad && evento.estado !== 'PERDIDO' && (
              <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                {proximidad}
              </span>
            )}
          </div>

          {!compacta && (
            <div className="text-sm font-semibold truncate">{evento.tipoEvento || 'Evento'}</div>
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

        <div className="text-right space-y-0.5 flex-shrink-0">
          <div className="text-[10px] uppercase tracking-wider text-fg-subtle">Total</div>
          <div className="text-base font-bold tabular-nums">{money(total)}</div>
          {evento.estado === 'VENDIDO' && total > 0 && (
            saldo > 0 ? (
              <>
                <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                  Saldo {money(saldo)}
                </div>
                {pendiente > 0 && (
                  <div className="text-[10px] text-amber-600/90 dark:text-amber-400/90 inline-flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" /> {money(pendiente)} en revisión
                  </div>
                )}
              </>
            ) : (
              <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                Pagado 100%
              </div>
            )
          )}
        </div>
      </div>

      {/* Progreso del proceso (solo eventos confirmados) */}
      {!compacta && evento.estado === 'VENDIDO' && (
        <div className="mt-3 flex items-center gap-3 flex-wrap text-[10px] font-semibold">
          <PasoProgreso ok label="Aprobada" />
          <PasoProgreso ok={os?.estado === 'firmada'} label="OS firmada" />
          <PasoProgreso ok={total > 0 && saldo === 0} label="Pago al día" />
        </div>
      )}

      {/* Botones de acción inline */}
      {!compacta && meta.accionable && (
        <div className="mt-4 pt-3 border-t border-border flex flex-wrap gap-2">
          {evento.estado === 'EN ESPERA' && (
            <>
              <button
                onClick={() => setConfirmAceptar(true)}
                className="btn-primary flex-1 min-w-[140px] justify-center"
                disabled={aceptando}
              >
                {aceptando ? <Loader2 className="w-4 h-4 animate-spin" /> : <ThumbsUp className="w-4 h-4" />}
                Confirmar cotización
              </button>
              <button
                onClick={() => onOpen(evento.id)}
                className="btn-ghost"
              >
                <Eye className="w-4 h-4" />
                Ver detalles
              </button>
            </>
          )}

          {evento.estado === 'VENDIDO' && (
            <>
              {os?.estado === 'pendiente_llenar' ? (
                <button
                  onClick={() => onFirmarOS(evento.id)}
                  className="btn-primary flex-1 min-w-[140px] justify-center"
                >
                  <FileSignature className="w-4 h-4" />
                  Firmar Orden de Servicio
                </button>
              ) : os?.estado === 'firmada' ? (
                <button
                  onClick={() => onFirmarOS(evento.id)}
                  className="btn-ghost"
                >
                  <FileSignature className="w-4 h-4" />
                  Ver OS firmada
                </button>
              ) : null}

              {saldo > 0 && (
                <button
                  onClick={handleSubirPago}
                  className={`${(os?.estado === 'pendiente_llenar' || pendiente > 0) ? 'btn-ghost' : 'btn-primary flex-1 min-w-[140px] justify-center'}`}
                >
                  <Upload className="w-4 h-4" />
                  {pendiente > 0 ? 'Subir otro pago' : 'Subir pago'}
                </button>
              )}

              <button
                onClick={() => onOpen(evento.id)}
                className="btn-ghost"
              >
                <Eye className="w-4 h-4" />
                Ver detalles
              </button>
            </>
          )}
        </div>
      )}

      {compacta && (
        <button onClick={() => onOpen(evento.id)} className="text-[11px] text-fg-muted hover:text-fg flex items-center gap-1 mt-2">
          Ver detalles <ChevronRight className="w-3 h-3" />
        </button>
      )}

      <Confirm
        open={confirmAceptar}
        onCancel={() => setConfirmAceptar(false)}
        onConfirm={handleAceptar}
        title="¿Confirmar esta cotización?"
        description="Al confirmar le indicas a Decolounge que aceptas los productos, fechas y total cotizados. Tu comercial seguirá con el proceso para reservar tu mobiliario."
        confirmLabel="Sí, confirmar"
        tone="success"
      />
    </div>
  );
}
