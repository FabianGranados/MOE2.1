import { useState } from 'react';
import { toast } from 'sonner';
import {
  Calendar, CheckCircle2, Clock, ExternalLink, FileText, Loader2,
  Mail, MessageCircle, Phone, Plus, ThumbsDown, User, XCircle
} from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { money, fmtFechaCorta, fmtFechaLarga } from '../../utils/format.js';
import { crearNota } from '../../data/cobranza.js';

const TIPOS_NOTA = [
  { value: 'contacto',      label: 'Contactado',     Icon: Phone,        color: 'text-blue-600 dark:text-blue-400',     bg: 'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30' },
  { value: 'promesa_pago',  label: 'Prometió pagar', Icon: Calendar,     color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30' },
  { value: 'no_responde',   label: 'No responde',    Icon: Clock,        color: 'text-amber-600 dark:text-amber-400',     bg: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30' },
  { value: 'rechazo',       label: 'Rechaza pago',   Icon: ThumbsDown,   color: 'text-red-600 dark:text-red-400',         bg: 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30' },
  { value: 'nota',          label: 'Nota interna',   Icon: FileText,     color: 'text-fg-muted',                          bg: 'bg-surface-sunken border-border' }
];

const HOY = new Date().toISOString().slice(0, 10);

export function ModalDetalleCartera({ open, onClose, cuenta, currentUser, onNotaCreada, onAbrirEvento }) {
  const [tipoNueva, setTipoNueva] = useState('contacto');
  const [texto, setTexto] = useState('');
  const [fechaPrometida, setFechaPrometida] = useState('');
  const [busy, setBusy] = useState(false);

  if (!cuenta) return null;
  const { evento: ev, total, pagado, saldo, diasMora, semaforo: s, notas } = cuenta;

  const handleAgregar = async () => {
    if (tipoNueva === 'promesa_pago' && !fechaPrometida) {
      toast.error('Indica la fecha prometida');
      return;
    }
    setBusy(true);
    const res = await crearNota({
      cotizacionId: ev.id,
      tipo: tipoNueva,
      texto,
      fechaPrometida
    }, currentUser);
    setBusy(false);
    if (!res?.ok) {
      toast.error('No se pudo registrar la nota', { description: res?.error });
      return;
    }
    toast.success('Nota registrada');
    setTexto('');
    setFechaPrometida('');
    setTipoNueva('contacto');
    if (onNotaCreada) await onNotaCreada();
  };

  const tel = (ev.contactoTelefono || '').replace(/\D/g, '');
  const whatsappUrl = tel
    ? `https://wa.me/57${tel}?text=${encodeURIComponent(`Hola ${ev.contactoNombre || ev.razonSocial}, te escribo de Decolounge sobre tu cotización ${ev.numeroEvento}-${ev.version}.`)}`
    : null;
  const emailUrl = ev.contactoEmail ? `mailto:${ev.contactoEmail}?subject=${encodeURIComponent(`Decolounge · Cotización ${ev.numeroEvento}-${ev.version}`)}` : null;
  const telUrl = tel ? `tel:+57${tel}` : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2 truncate">
          <span className={`w-2.5 h-2.5 rounded-full ${s.dot} flex-shrink-0`} />
          {ev.razonSocial || 'Cuenta por cobrar'}
        </span>
      }
      subtitle={`${ev.numeroEvento}-${ev.version} · ${ev.tipoEvento || 'Evento'}`}
    >
      <div className="space-y-4 p-1">
        {/* Resumen */}
        <div className="grid grid-cols-3 gap-2">
          <KpiMini label="Total" valor={money(total)} />
          <KpiMini label="Pagado" valor={money(pagado)} acento="emerald" />
          <KpiMini label="Saldo" valor={money(saldo)} acento="amber" destacado />
        </div>

        {/* Datos del cliente y contacto rápido */}
        <div className="card p-3 bg-surface-sunken/40 space-y-2">
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">Cliente y contacto</div>
          <div className="text-[12px] space-y-1">
            <div className="flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-fg-subtle" />
              {ev.contactoNombre || '—'}
            </div>
            {ev.contactoTelefono && (
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-fg-subtle" />
                {ev.contactoTelefono}
              </div>
            )}
            {ev.contactoEmail && (
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-fg-subtle" />
                {ev.contactoEmail}
              </div>
            )}
            {ev.fechaEvento && (
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-fg-subtle" />
                Evento: {fmtFechaLarga(ev.fechaEvento)}
                {diasMora !== null && diasMora > 0 && (
                  <span className="text-[11px] font-bold text-red-600 dark:text-red-400">
                    · {diasMora} días vencido
                  </span>
                )}
              </div>
            )}
            {ev.comercial && (
              <div className="text-[11px] text-fg-subtle pt-1 border-t border-border mt-2">
                Comercial: {ev.comercial}
              </div>
            )}
          </div>
          <div className="flex gap-1.5 pt-2">
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost text-[11px] flex-1 justify-center hover:bg-emerald-50 dark:hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
              </a>
            )}
            {telUrl && (
              <a href={telUrl} className="btn-ghost text-[11px] flex-1 justify-center">
                <Phone className="w-3.5 h-3.5" /> Llamar
              </a>
            )}
            {emailUrl && (
              <a href={emailUrl} className="btn-ghost text-[11px] flex-1 justify-center">
                <Mail className="w-3.5 h-3.5" /> Email
              </a>
            )}
          </div>
        </div>

        {/* Registrar nueva nota */}
        <div className="card p-3 border-brand/30">
          <div className="text-[10px] uppercase tracking-wider font-bold text-brand mb-2 flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Registrar gestión de cobro
          </div>

          <Fld label="Tipo">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {TIPOS_NOTA.map((t) => {
                const { Icon } = t;
                const active = tipoNueva === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setTipoNueva(t.value)}
                    className={`p-2 rounded-lg border text-[11px] font-medium transition flex flex-col items-center gap-1 ${
                      active ? `${t.bg} ${t.color}` : 'border-border hover:border-border-strong text-fg-muted'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </Fld>

          {tipoNueva === 'promesa_pago' && (
            <Fld label="¿Para qué fecha prometió pagar?">
              <input
                type="date"
                value={fechaPrometida}
                min={HOY}
                onChange={(e) => setFechaPrometida(e.target.value)}
                className="input"
              />
            </Fld>
          )}

          <Fld label="Detalle / observaciones (opcional)">
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={2}
              placeholder="Ej. Habló con Pedro, dice que paga mañana al medio día..."
              className="input resize-none"
            />
          </Fld>

          <button onClick={handleAgregar} disabled={busy} className="btn-primary w-full justify-center mt-1">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Registrar gestión
          </button>
        </div>

        {/* Histórico de notas */}
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">
            Histórico de gestión ({notas.length})
          </div>
          {notas.length === 0 ? (
            <div className="text-[12px] text-fg-muted py-3 text-center">
              Aún no hay gestión registrada. Cualquier contacto con el cliente déjalo acá para que quede el historial.
            </div>
          ) : (
            <ul className="space-y-2">
              {notas.map((n) => {
                const meta = TIPOS_NOTA.find((t) => t.value === n.tipo) || TIPOS_NOTA[4];
                const { Icon } = meta;
                return (
                  <li key={n.id} className={`p-2.5 rounded-lg border ${meta.bg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Icon className={`w-3.5 h-3.5 ${meta.color}`} />
                        <strong className={`text-[12px] ${meta.color}`}>{meta.label}</strong>
                      </div>
                      <span className="text-[10px] text-fg-muted">
                        {n.creadoEn ? new Date(n.creadoEn).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                      </span>
                    </div>
                    {n.fechaPrometida && (
                      <div className="text-[11px] mt-1 font-semibold">
                        Compromiso de pago: {fmtFechaLarga(n.fechaPrometida)}
                      </div>
                    )}
                    {n.texto && (
                      <div className="text-[12px] mt-1 whitespace-pre-wrap">{n.texto}</div>
                    )}
                    <div className="text-[10px] text-fg-subtle mt-1">
                      Por {n.creadoPorNombre || '—'}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1">Cerrar</button>
          <button onClick={() => onAbrirEvento?.(ev.id)} className="btn-primary flex-1 justify-center">
            <ExternalLink className="w-3.5 h-3.5" />
            Abrir cotización
          </button>
        </div>
      </div>
    </Modal>
  );
}

function KpiMini({ label, valor, acento, destacado }) {
  const color =
    acento === 'emerald' ? 'text-emerald-600 dark:text-emerald-400'
    : acento === 'amber' ? 'text-amber-600 dark:text-amber-400'
    : '';
  return (
    <div className={`text-center p-2 rounded-lg border ${destacado ? 'border-amber-300 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/5' : 'border-border bg-surface-sunken/40'}`}>
      <div className="text-[9px] uppercase tracking-wider text-fg-subtle">{label}</div>
      <div className={`text-[13px] font-bold tabular-nums ${color}`}>{valor}</div>
    </div>
  );
}
