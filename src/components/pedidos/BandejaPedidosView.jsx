import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { ArrowRight, CalendarDays, Clock, Inbox, MapPin, Package, User, X } from 'lucide-react';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { money, fmtFechaCorta } from '../../utils/format.js';
import { multiplicadorDias } from '../../utils/calculos.js';

// Formatea el horario pedido por el cliente: { fecha, hora, tipo }
function fmtHorarioPedido(h) {
  if (!h) return '—';
  const partes = [];
  if (h.fecha) partes.push(fmtFechaCorta(h.fecha));
  if (h.tipo === 'cerrado') {
    if (h.hora) partes.push(h.hora);
    partes.push('hora exacta (CERRADO · cobrar adicional)');
  } else {
    partes.push(h.franja === 'manana' ? 'Mañana (9-12)' : h.franja === 'tarde' ? 'Tarde (1-4)' : 'flexible');
  }
  return partes.join(' · ');
}

const TABS = [
  { key: 'pendientes', label: 'Pendientes' },
  { key: 'convertido', label: 'Convertidos' },
  { key: 'rechazado',  label: 'Rechazados' },
  { key: 'todos',      label: 'Todos' }
];

const ESTADO_META = {
  enviado:     { label: 'Nuevo',        cls: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30' },
  en_revision: { label: 'En revisión',  cls: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30' },
  convertido:  { label: 'Convertido',   cls: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30' },
  rechazado:   { label: 'Rechazado',    cls: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30' }
};

const lineaEstimada = (it) =>
  (Number(it.precioUnitario) || 0) * (Number(it.cantidad) || 0) * multiplicadorDias(it.dias);

export function BandejaPedidosView({ pedidosApi, onConvertir, currentUser }) {
  const { pedidos, hydrated, actualizar } = pedidosApi;
  const [tab, setTab] = useState('pendientes');
  const [rechazando, setRechazando] = useState(null);

  const filtrados = useMemo(() => {
    if (tab === 'pendientes') return pedidos.filter((p) => p.estado === 'enviado' || p.estado === 'en_revision');
    if (tab === 'todos') return pedidos;
    return pedidos.filter((p) => p.estado === tab);
  }, [pedidos, tab]);

  const pendientesCount = pedidos.filter((p) => p.estado === 'enviado' || p.estado === 'en_revision').length;

  return (
    <div>
      <PageHeader
        title="Solicitudes de clientes"
        subtitle={`${pendientesCount} pendiente${pendientesCount !== 1 ? 's' : ''} de revisar`}
      />

      <div className="flex gap-1 mb-4 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3 py-2 text-xs font-semibold border-b-2 -mb-px transition ${
              tab === t.key ? 'border-brand text-fg' : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            {t.label}
            {t.key === 'pendientes' && pendientesCount > 0 && (
              <span className="ml-1.5 bg-brand text-white text-[10px] rounded-full px-1.5 py-0.5 font-bold">{pendientesCount}</span>
            )}
          </button>
        ))}
      </div>

      {!hydrated ? (
        <EmptyState icon={Inbox} title="Cargando..." description="" />
      ) : filtrados.length === 0 ? (
        <EmptyState icon={Inbox} title="Sin solicitudes" description="Aquí llegan los pedidos que arman los clientes desde el catálogo." />
      ) : (
        <div className="space-y-3">
          {filtrados.map((ped, idx) => (
            <PedidoCard
              key={ped.id}
              pedido={ped}
              idx={idx}
              currentUser={currentUser}
              onConvertir={() => onConvertir(ped)}
              onRechazar={() => setRechazando(ped)}
            />
          ))}
        </div>
      )}

      <ModalRechazar
        pedido={rechazando}
        onCancel={() => setRechazando(null)}
        onConfirm={async (motivo) => {
          const res = await actualizar(rechazando.id, { estado: 'rechazado', motivoRechazo: motivo });
          if (res.ok) toast.success('Pedido rechazado');
          else toast.error('No se pudo rechazar', { description: res.error });
          setRechazando(null);
        }}
      />
    </div>
  );
}

function PedidoCard({ pedido: ped, idx, currentUser, onConvertir, onRechazar }) {
  const meta = ESTADO_META[ped.estado] || ESTADO_META.enviado;
  const total = ped.items.reduce((s, it) => s + lineaEstimada(it), 0);
  const cerrado = ped.estado === 'convertido' || ped.estado === 'rechazado';
  // Ruteo: ¿es mío, de otro, o del pozo común (sin asignar)?
  const esMio = ped.comercialId && ped.comercialId === currentUser?.id;
  const enPozo = !ped.comercialId;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(idx * 0.03, 0.3), duration: 0.2 }}
      className="card p-4"
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-fg">
            <User className="w-3.5 h-3.5 text-fg-muted" />
            {ped.clienteNombre || ped.clienteEmail}
          </div>
          <div className="text-[11px] text-fg-muted mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
            <span className="inline-flex items-center gap-1"><CalendarDays className="w-3 h-3" /> {ped.fechaEvento ? fmtFechaCorta(ped.fechaEvento) : 'sin fecha'}</span>
            {ped.tipoEvento && <span>{ped.tipoEvento}</span>}
            {(ped.ciudad || ped.direccion) && (
              <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {[ped.ciudad, ped.direccion].filter(Boolean).join(' · ')}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {esMio && <span className="chip bg-brand/10 text-brand border-brand/30">Tuyo</span>}
          {enPozo && <span className="chip bg-stone-200 text-stone-700 border-stone-300 dark:bg-stone-700 dark:text-stone-300">Pozo común</span>}
          <span className={`chip ${meta.cls}`}>{meta.label}</span>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-border overflow-hidden">
        <table className="min-w-full text-xs">
          <tbody className="divide-y divide-border">
            {ped.items.map((it) => (
              <tr key={it.id}>
                <td className="px-3 py-2">
                  <div className="font-semibold text-fg flex items-center gap-1.5">
                    {it.nombre}
                    {it.esPaquete && <Package className="w-3 h-3 text-brand" />}
                  </div>
                  {it.esPaquete && it.incluye && (
                    <div className="text-[10px] text-fg-muted mt-0.5 whitespace-pre-line">Incluye: {it.incluye}</div>
                  )}
                </td>
                <td className="px-2 py-2 text-center text-fg-muted whitespace-nowrap">{it.cantidad} u · {it.dias} d</td>
                <td className="px-3 py-2 text-right font-mono font-semibold text-fg whitespace-nowrap">{money(lineaEstimada(it))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(ped.montaje || ped.desmontaje) && (
        <div className="mt-2 text-[11px] bg-surface-sunken rounded-lg p-2 flex flex-col gap-1">
          {ped.montaje && (
            <span className="inline-flex items-center gap-1.5 text-fg-muted">
              <Clock className="w-3 h-3 text-brand" /> <strong className="text-fg">Montaje:</strong> {fmtHorarioPedido(ped.montaje)}
            </span>
          )}
          {ped.desmontaje && (
            <span className="inline-flex items-center gap-1.5 text-fg-muted">
              <Clock className="w-3 h-3 text-brand" /> <strong className="text-fg">Desmontaje:</strong> {fmtHorarioPedido(ped.desmontaje)}
            </span>
          )}
        </div>
      )}

      {ped.notas && (
        <div className="mt-2 text-[11px] text-fg-muted bg-surface-sunken rounded-lg p-2">
          <strong>Nota del cliente:</strong> {ped.notas}
        </div>
      )}
      {ped.estado === 'rechazado' && ped.motivoRechazo && (
        <div className="mt-2 text-[11px] text-red-700 dark:text-red-300">Motivo de rechazo: {ped.motivoRechazo}</div>
      )}

      <div className="flex items-center justify-between mt-3 pt-3 border-t border-border flex-wrap gap-2">
        <div className="text-xs">
          <span className="text-fg-muted uppercase font-bold text-[10px]">Estimado </span>
          <span className="font-mono font-bold text-fg">{money(total)}</span>
        </div>
        {!cerrado && (
          <div className="flex gap-2">
            <button onClick={onRechazar} className="btn-ghost text-[11px] text-fg-muted hover:text-red-600">
              <X className="w-3.5 h-3.5" /> Rechazar
            </button>
            <button onClick={onConvertir} className="btn-primary text-[11px]">
              Convertir a cotización <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function ModalRechazar({ pedido, onCancel, onConfirm }) {
  const [motivo, setMotivo] = useState('');
  return (
    <Modal
      open={!!pedido}
      onClose={onCancel}
      size="sm"
      title="Rechazar pedido"
      footer={
        <>
          <button onClick={onCancel} className="btn-ghost">Cancelar</button>
          <button onClick={() => onConfirm(motivo.trim())} disabled={!motivo.trim()} className="btn-dark">Rechazar</button>
        </>
      }
    >
      <div className="p-5">
        <Fld label="Motivo (lo verá el cliente)" required>
          <textarea
            autoFocus
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={3}
            className="input resize-none"
            placeholder="Ej. No hay disponibilidad para esa fecha"
          />
        </Fld>
      </div>
    </Modal>
  );
}
