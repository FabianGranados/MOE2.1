import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft, Calendar, MapPin, Package, Truck, FileText, CheckCircle2,
  Clock, AlertCircle, FileSignature, ChevronRight, ThumbsUp, Loader2, Download
} from 'lucide-react';
import { money, fmtFechaLarga, fmtFechaCorta } from '../../utils/format.js';
import {
  aplicaIva, calcIva, calcItemAuto, calcProductosLista, calcDescuentoMonto, calcTotal, calcTransporte
} from '../../utils/calculos.js';
import { fetchByCotizacion } from '../../data/remisiones.js';
import { fetchByCotizacion as fetchOSByCotizacion } from '../../data/ordenesServicio.js';
import { aceptarCotizacion } from '../../data/clienteAcciones.js';
import { descargarCotizacionPDF } from '../evento/pdfCotizacion.js';
import { Confirm } from '../shared/Confirm.jsx';
import { FotoProducto } from '../shared/FotoProducto.jsx';
import { ChatHilo } from '../shared/ChatHilo.jsx';

const ESTADO_PAGO = {
  validado:   { label: 'Validado',    color: 'text-emerald-600 dark:text-emerald-400', Icon: CheckCircle2 },
  pendiente:  { label: 'En revisión', color: 'text-amber-600 dark:text-amber-400',    Icon: Clock },
  rechazado:  { label: 'Rechazado',   color: 'text-rose-600 dark:text-rose-400',     Icon: AlertCircle }
};

function pagoEstado(p) {
  return p.estado || (p.validado ? 'validado' : 'pendiente');
}

export function EventoDetalleCliente({ evento, currentUser, onBack, onFirmarOS, onSubirPago, onReloadEvents }) {
  const [remision, setRemision] = useState(null);
  const [os, setOs] = useState(null);
  const [confirmandoVenta, setConfirmandoVenta] = useState(false);
  const [aceptando, setAceptando] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);

  const subtotalProductos = useMemo(() => calcProductosLista(evento), [evento]);
  const descuento = useMemo(() => calcDescuentoMonto(evento), [evento]);
  const subtotalTransporte = useMemo(() => calcTransporte(evento), [evento]);
  const iva = useMemo(() => calcIva(evento), [evento]);
  const total = useMemo(() => calcTotal(evento), [evento]);
  const llevaIva = aplicaIva(evento);

  const pagos = evento.pagos || [];
  const pagadoValidado = pagos
    .filter((p) => pagoEstado(p) === 'validado')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);
  const saldo = Math.max(0, total - pagadoValidado);
  const pagadoPendiente = pagos
    .filter((p) => pagoEstado(p) === 'pendiente')
    .reduce((a, p) => a + (Number(p.monto) || 0), 0);

  useEffect(() => {
    let mounted = true;
    if (evento.estado === 'VENDIDO') {
      fetchByCotizacion(evento.id, evento.version || 1).then((r) => {
        if (mounted) setRemision(r);
      });
      fetchOSByCotizacion(evento.id, evento.version || 1).then((r) => {
        if (mounted) setOs(r);
      });
    }
    return () => { mounted = false; };
  }, [evento.id, evento.version, evento.estado]);

  const handleAceptar = async () => {
    setAceptando(true);
    const res = await aceptarCotizacion(evento.id);
    setAceptando(false);
    setConfirmandoVenta(false);
    if (!res?.ok) {
      toast.error('No se pudo confirmar la cotización', { description: res?.error || 'Intenta de nuevo' });
      return;
    }
    toast.success('¡Cotización confirmada!', {
      description: 'Completa los últimos datos y firma tu Orden de Servicio.'
    });
    if (onReloadEvents) await onReloadEvents();
    // La aceptación ya creó la OS (servidor); llevamos al cliente a llenarla
    // y firmarla en el mismo paso.
    if (onFirmarOS) onFirmarOS(evento.id);
  };

  const handleDescargarPdf = async () => {
    setDescargandoPdf(true);
    const res = await descargarCotizacionPDF(evento);
    setDescargandoPdf(false);
    if (!res?.ok) {
      toast.error('No se pudo generar el PDF', { description: res?.error || '' });
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Header con back + descargar PDF */}
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={onBack} className="btn-icon flex-shrink-0">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-semibold tracking-tight truncate">
              {evento.tipoEvento || 'Evento'}
            </h1>
            <span className="font-mono text-[11px] px-2 py-0.5 bg-surface-sunken border border-border rounded">
              {evento.numeroEvento}-{evento.version}
            </span>
          </div>
          {evento.fechaEvento && (
            <p className="text-xs text-fg-muted mt-0.5">{fmtFechaLarga(evento.fechaEvento)}</p>
          )}
        </div>
        <button
          onClick={handleDescargarPdf}
          disabled={descargandoPdf}
          className="btn-ghost text-[11px]"
          title="Descargar la cotización en PDF"
        >
          {descargandoPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          PDF
        </button>
      </div>

      {/* CTA grande: confirmar cotización pendiente */}
      {evento.estado === 'EN ESPERA' && evento.finalizado !== false && (
        <div className="card p-5 border-amber-300/60 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/5 space-y-3">
          <div>
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
              <Clock className="w-5 h-5" />
              <strong className="text-sm">Esperando tu confirmación</strong>
            </div>
            <p className="text-[12px] text-amber-800/90 dark:text-amber-200/80 mt-1">
              Revisa con calma productos, fotos, fechas y total. Si todo está bien, confirma la cotización
              para reservar tu mobiliario.
            </p>
          </div>
          <button
            onClick={() => setConfirmandoVenta(true)}
            className="btn-primary w-full justify-center"
            disabled={aceptando}
          >
            {aceptando ? <Loader2 className="w-4 h-4 animate-spin" /> : <ThumbsUp className="w-4 h-4" />}
            Confirmar esta cotización
          </button>
        </div>
      )}

      {/* Resumen del evento */}
      <Bloque titulo="Resumen del evento" Icon={Calendar}>
        <Dato label="Fecha" valor={evento.fechaEvento ? fmtFechaLarga(evento.fechaEvento) : '—'} />
        <Dato
          label="Dirección"
          valor={
            evento.direccion ? (
              <span>
                {evento.direccion}{evento.ciudad ? ` · ${evento.ciudad}` : ''}
                {evento.mapsUrl && (
                  <a href={evento.mapsUrl} target="_blank" rel="noopener noreferrer" className="ml-2 text-brand hover:underline text-[11px]">
                    Abrir en Maps ↗
                  </a>
                )}
              </span>
            ) : '—'
          }
        />
        <Dato
          label="Montaje"
          valor={
            evento.montaje?.fecha
              ? `${fmtFechaCorta(evento.montaje.fecha)} · ${
                  evento.montaje.tipo === 'cerrado'
                    ? `Hora ${evento.montaje.hora || '—'}`
                    : `Franja ${evento.montaje.franja || '—'}`
                }`
              : '—'
          }
        />
        <Dato
          label="Desmontaje"
          valor={
            evento.desmontaje?.fecha
              ? `${fmtFechaCorta(evento.desmontaje.fecha)} · ${
                  evento.desmontaje.tipo === 'cerrado'
                    ? `Hora ${evento.desmontaje.hora || '—'}`
                    : `Franja ${evento.desmontaje.franja || '—'}`
                }`
              : '—'
          }
        />
      </Bloque>

      {/* Productos con fotos y subtotales */}
      <Bloque titulo={`Productos contratados (${(evento.items || []).length})`} Icon={Package}>
        {(evento.items || []).length === 0 ? (
          <div className="text-[11px] text-fg-muted">Aún no se cargaron productos.</div>
        ) : (
          <ul className="space-y-2.5">
            {(evento.items || []).map((it) => (
              <ItemRow key={it.id} item={it} />
            ))}
          </ul>
        )}

        {/* Breakdown completo del total */}
        {(evento.items || []).length > 0 && (
          <div className="mt-4 pt-4 border-t border-border space-y-1.5 text-[12px]">
            <RowTotales label="Subtotal productos" valor={subtotalProductos} />
            {descuento > 0 && (
              <div className="flex items-baseline justify-between">
                <span className="text-emerald-700 dark:text-emerald-400">Descuento</span>
                <span className="tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">−{money(descuento)}</span>
              </div>
            )}
            {subtotalTransporte > 0 && (
              <RowTotales label="Transporte y servicios" valor={subtotalTransporte} />
            )}
            {llevaIva && <RowTotales label="IVA 19%" valor={iva} muted />}
            <div className="pt-2 mt-2 border-t border-border flex items-baseline justify-between">
              <span className="text-[11px] uppercase tracking-wider text-fg-muted font-bold">
                Total{llevaIva ? ' (IVA incluido)' : ''}
              </span>
              <span className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {money(total)}
              </span>
            </div>
          </div>
        )}
      </Bloque>

      {/* OS sólo aparece cuando ya está confirmada (VENDIDO) */}
      {evento.estado === 'VENDIDO' && (
        <Bloque titulo="Orden de Servicio" Icon={FileSignature}>
          {os == null ? (
            <div className="text-[11px] text-fg-muted">
              Tu Orden de Servicio aún no está disponible. Tu comercial la creará pronto.
            </div>
          ) : os.estado === 'firmada' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span className="text-[12px] font-semibold">Firmada</span>
                </div>
                <div className="text-[11px] text-fg-muted">
                  {os.firmadoEn ? new Date(os.firmadoEn).toLocaleString('es-CO') : '—'}
                </div>
              </div>
              <div className="text-[11px] text-fg-muted">
                Firmada por <strong>{os.firmadoPorNombre}</strong>
              </div>
              <button
                onClick={() => onFirmarOS && onFirmarOS(evento.id)}
                className="btn-ghost text-[11px] w-full justify-between mt-2"
              >
                Ver detalles de la firma
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <Clock className="w-4 h-4" />
                <span className="text-[12px] font-semibold">Pendiente de firma</span>
              </div>
              <p className="text-[11px] text-fg-muted">
                Para que tu evento pueda ejecutarse necesitamos que firmes la Orden de
                Servicio con los datos finales y aceptes los términos del contrato.
              </p>
              <button
                onClick={() => onFirmarOS && onFirmarOS(evento.id)}
                className="btn-primary w-full justify-center"
              >
                <FileSignature className="w-4 h-4" />
                Firmar Orden de Servicio
              </button>
            </div>
          )}
        </Bloque>
      )}

      {/* Pagos siempre visibles */}
      {evento.estado !== 'PERDIDO' && (
        <Bloque titulo="Pagos" Icon={FileText}>
          <div className="grid grid-cols-3 gap-2 mb-3 text-center">
            <Kpi label="Total" valor={money(total)} />
            <Kpi label="Pagado" valor={money(pagadoValidado)} acento="emerald" />
            <Kpi label="Saldo" valor={money(saldo)} acento={saldo > 0 ? 'amber' : 'emerald'} />
          </div>

          {/* Pago en revisión: avisa que ya hay un comprobante esperando validación */}
          {evento.estado === 'VENDIDO' && pagadoPendiente > 0 && (
            <div className="mb-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 text-[12px] text-amber-900 dark:text-amber-300 flex gap-2">
              <Clock className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                Ya enviaste un pago de <strong>{money(pagadoPendiente)}</strong> que está <strong>en revisión</strong>.
                Contabilidad lo está verificando contra el banco; el saldo se actualizará cuando lo apruebe.
              </span>
            </div>
          )}

          {/* Botón subir comprobante — sólo si está confirmado y hay saldo */}
          {evento.estado === 'VENDIDO' && saldo > 0 && onSubirPago && (
            <button
              onClick={() => onSubirPago(evento.id)}
              className={`w-full justify-center mb-3 ${pagadoPendiente > 0 ? 'btn-ghost' : 'btn-primary'}`}
            >
              <FileText className="w-4 h-4" />
              {pagadoPendiente > 0 ? 'Subir otro comprobante' : 'Subir comprobante de pago'}
            </button>
          )}

          {pagos.length === 0 ? (
            <div className="text-[11px] text-fg-muted">
              {evento.estado === 'EN ESPERA'
                ? 'Cuando confirmes la cotización podrás registrar tu anticipo (50%).'
                : 'Aún no se ha registrado ningún pago.'}
            </div>
          ) : (
            <ul className="space-y-2">
              {pagos.map((p) => {
                const est = pagoEstado(p);
                const meta = ESTADO_PAGO[est] || ESTADO_PAGO.pendiente;
                const { Icon } = meta;
                return (
                  <li key={p.id} className="flex items-start justify-between gap-3 p-2.5 rounded-lg border border-border bg-surface-sunken/40">
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-semibold tabular-nums">{money(p.monto)}</div>
                      <div className="text-[11px] text-fg-muted">
                        {p.fecha ? fmtFechaCorta(p.fecha) : '—'} · {p.metodo || '—'}
                        {p.banco ? ` · ${p.banco}` : ''}
                      </div>
                    </div>
                    <span className={`text-[11px] font-semibold flex items-center gap-1 ${meta.color}`}>
                      <Icon className="w-3.5 h-3.5" />
                      {meta.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 pt-3 border-t border-border text-[10px] text-fg-subtle">
            Los pagos en revisión los está verificando contabilidad contra el extracto bancario.
            Apenas se confirme la entrada del dinero el estado cambia a Validado.
          </p>
        </Bloque>
      )}

      {/* Chat con el comercial — hilo general (mismo de la burbuja) */}
      {evento.createdBy && (
        <ChatHilo
          comercialId={evento.createdBy}
          clienteEmail={currentUser?.email}
          currentUser={currentUser}
          canal="cliente"
          titulo="Mensajes con tu comercial"
          placeholder="Escríbele a tu comercial…"
        />
      )}

      {/* Logística cuando hay remisión */}
      {evento.estado === 'VENDIDO' && (
        <Bloque titulo="Logística del evento" Icon={Truck}>
          {!remision ? (
            <div className="text-[11px] text-fg-muted">
              La remisión operativa aparecerá acá cuando Decolounge la prepare.
            </div>
          ) : !remision.finalizada ? (
            <div className="text-[11px] text-fg-muted">
              La remisión está en preparación. Te avisaremos cuando esté lista.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-[12px] font-semibold">Remisión {remision.numero}</div>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Lista para ejecutarse
                </span>
              </div>
              {remision.notasOperativas && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-fg-subtle mb-1">Notas operativas</div>
                  <div className="text-[12px] whitespace-pre-wrap">{remision.notasOperativas}</div>
                </div>
              )}
              {(remision.addendums || []).length > 0 && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-fg-subtle mb-1">
                    Otrosíes ({remision.addendums.length})
                  </div>
                  <ul className="space-y-1.5">
                    {remision.addendums.map((a) => (
                      <li key={a.id} className="text-[11px] p-2 rounded border border-border bg-surface-sunken/40">
                        <div className="text-fg-muted text-[10px]">
                          {a.creadoPorNombre || '—'} · {a.creadoEn ? fmtFechaCorta(a.creadoEn.slice(0, 10)) : '—'}
                        </div>
                        <div className="mt-0.5">{a.texto}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Bloque>
      )}

      <Confirm
        open={confirmandoVenta}
        onCancel={() => setConfirmandoVenta(false)}
        onConfirm={handleAceptar}
        title="¿Confirmar esta cotización?"
        description={
          'Al confirmar le indicas a Decolounge que aceptas los productos, fechas y total cotizados. ' +
          'Los siguientes pasos serán: (1) firmar tu Orden de Servicio con los datos finales del montaje ' +
          'y aceptar los términos, y (2) registrar el anticipo del 50% (lo puedes subir desde aquí o ' +
          'enviárselo directamente a tu comercial).'
        }
        confirmLabel="Sí, confirmar"
        tone="success"
      />
    </div>
  );
}

// ---------------------------------------------------------------------
// Componentes internos
// ---------------------------------------------------------------------

function ItemRow({ item }) {
  const subtotal = calcItemAuto(item);   // el cliente ve precio de lista; el descuento va aparte (general)
  const cantidad = Number(item.cantidad) || 0;
  const dias = Number(item.dias) || 1;
  return (
    <li className="flex items-stretch gap-3 p-2.5 rounded-lg border border-border bg-surface-sunken/40">
      <div className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-surface border border-border">
        <FotoProducto foto={item.foto} nombre={item.nombre} />
      </div>
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="text-[13px] font-semibold leading-tight">{item.nombre}</div>
        {item.categoria && (
          <div className="text-[10px] text-fg-subtle mt-0.5">{item.categoria}</div>
        )}
        <div className="text-[11px] text-fg-muted mt-1">
          <span className="font-mono">×{cantidad}</span>
          {dias > 1 && <span> · {dias} días</span>}
        </div>
      </div>
      <div className="text-right flex flex-col justify-center flex-shrink-0">
        <div className="text-[13px] font-bold tabular-nums">{money(subtotal)}</div>
      </div>
    </li>
  );
}

function RowTotales({ label, valor, muted }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className={`text-[11px] ${muted ? 'text-fg-subtle' : 'text-fg-muted'}`}>{label}</span>
      <span className={`tabular-nums ${muted ? 'text-fg-subtle text-[11px]' : 'font-semibold'}`}>
        {money(valor)}
      </span>
    </div>
  );
}

function Bloque({ titulo, Icon, children }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-3 text-[10px] font-bold uppercase tracking-wider text-fg-muted">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        {titulo}
      </div>
      {children}
    </div>
  );
}

function Dato({ label, valor }) {
  return (
    <div className="grid grid-cols-3 gap-3 py-1.5 text-[12px] border-b border-border last:border-0">
      <div className="text-fg-muted">{label}</div>
      <div className="col-span-2 font-medium">{valor}</div>
    </div>
  );
}

function Kpi({ label, valor, acento }) {
  const color =
    acento === 'emerald' ? 'text-emerald-600 dark:text-emerald-400'
    : acento === 'amber' ? 'text-amber-600 dark:text-amber-400'
    : '';
  return (
    <div className="rounded-lg border border-border p-2 bg-surface-sunken/40">
      <div className="text-[9px] uppercase tracking-wider text-fg-subtle">{label}</div>
      <div className={`text-sm font-bold tabular-nums ${color}`}>{valor}</div>
    </div>
  );
}
