import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { DollarSign, FileText, Lock, Plus, Search, Share2, Trash2 } from 'lucide-react';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { EstadoBadge } from '../shared/Estado.jsx';
import { ContactActions } from '../shared/ContactActions.jsx';
import { Confirm } from '../shared/Confirm.jsx';
import { ModalVender } from './ModalVender.jsx';
import { ModalPerder } from './ModalPerder.jsx';
import { ModalSubirPagoComercial } from './ModalSubirPagoComercial.jsx';
import { ModalSolicitarOT } from './ModalSolicitarOT.jsx';
import { ShareModal } from '../evento/ShareModal.jsx';
import { ESTADOS } from '../../constants.js';
import { money, fmtFecha } from '../../utils/format.js';
import { aplicaIva, calcTotal } from '../../utils/calculos.js';
import { semaforo } from '../../utils/semaforo.js';

const ROLES_PUEDE_BORRAR_BORRADOR = new Set([
  'gerencia_general',
  'direccion_comercial',
  'asesor_comercial'
]);

export function LeadsView({ events, currentUser, onOpen, onNew, onMarcarVendida, onMarcarPerdida, onNuevaVersion, onEliminar, reloadEvents }) {
  const [search, setSearch] = useState('');
  const [filtro, setFiltro] = useState('TODOS');
  const [accion, setAccion] = useState(null);
  const [borradorAEliminar, setBorradorAEliminar] = useState(null);
  const [compartir, setCompartir] = useState(null);
  const [pagoEv, setPagoEv] = useState(null);
  const [otEv, setOtEv] = useState(null);

  const filtered = useMemo(() => {
    return events
      .filter((e) => {
        if (filtro !== 'TODOS' && e.estado !== filtro) return false;
        if (search) {
          const s = search.toLowerCase();
          return `${e.numeroEvento} ${e.razonSocial} ${e.contactoNombre}`.toLowerCase().includes(s);
        }
        return true;
      })
      .sort(
        (a, b) =>
          (b.numeroEvento || '').localeCompare(a.numeroEvento || '') ||
          (b.version || 0) - (a.version || 0)
      );
  }, [events, filtro, search]);

  const puedeCrear = ['direccion_comercial', 'asesor_comercial', 'gerencia_general'].includes(currentUser.rol);

  return (
    <div>
      <PageHeader
        title="Leads & Cotizaciones"
        subtitle="Gestión de oportunidades"
        action={
          puedeCrear && (
            <button onClick={onNew} className="btn-dark">
              <Plus className="w-3.5 h-3.5" /> Nueva cotización
            </button>
          )
        }
      />

      <div className="card p-3 mb-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por cliente, contacto, número..."
            className="input pl-8"
          />
        </div>
        <select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="input w-auto">
          <option value="TODOS">Todos</option>
          {ESTADOS.map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
        <span className="text-[10px] text-fg-muted ml-auto font-mono">{filtered.length} / {events.length}</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={events.length === 0 ? 'Sin eventos aún' : 'Sin resultados'}
          description={events.length === 0 ? 'Crea la primera cotización para comenzar.' : 'Ajusta los filtros para encontrar lo que buscas.'}
          action={events.length === 0 && puedeCrear ? (
            <button onClick={onNew} className="btn-primary">
              <Plus className="w-3.5 h-3.5" /> Nueva cotización
            </button>
          ) : null}
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((e, idx) => {
            const puedeAccion = e.finalizado && e.estado === 'EN ESPERA';
            // Borrador = no finalizada. Sólo el dueño (asesor) o gerencia/dirección pueden borrarla.
            const esBorrador = !e.finalizado;
            const esDueno = e.comercial === currentUser.alias || e.createdBy === currentUser.id;
            const puedeBorrar = esBorrador && ROLES_PUEDE_BORRAR_BORRADOR.has(currentUser.rol)
              && (currentUser.rol !== 'asesor_comercial' || esDueno);
            const sem = semaforo(e);
            const total = calcTotal(e);
            const pagado = (e.pagos || [])
              .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'validado')
              .reduce((a, p) => a + (Number(p.monto) || 0), 0);
            const saldo = Math.max(0, total - pagado);
            const pagosPorValidar = (e.pagos || [])
              .filter((p) => (p.estado || (p.validado ? 'validado' : 'pendiente')) === 'pendiente').length;
            const pct = total > 0 ? Math.min(100, Math.round((pagado / total) * 100)) : 0;
            const esVendido = e.estado === 'VENDIDO';
            return (
              <motion.div
                key={e.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.02, 0.3), duration: 0.2 }}
                className="card-hover relative overflow-hidden"
              >
                <div className={`absolute left-0 top-0 bottom-0 w-1 ${sem.dot}`} />

                <div className="p-3 pl-4">
                  {/* Encabezado: número, estado y dueño */}
                  <div className="flex items-center gap-2 flex-wrap mb-1.5">
                    <span className="font-mono text-[11px] font-semibold bg-surface-sunken px-2 py-0.5 rounded">
                      {e.numeroEvento}-{e.version}
                    </span>
                    <EstadoBadge estado={e.estado} />
                    {(e.tipoDocumento || 'COTIZACION') === 'REMISION' && (
                      <span className="chip bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">📋 Remisión</span>
                    )}
                    {e.llevaProveedorExterno && (
                      <span className="chip bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30">🔗 Proveedor ext.</span>
                    )}
                    {esBorrador && (
                      <span className="chip bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">BORRADOR</span>
                    )}
                    {e.finalizado && (
                      <span className="chip bg-fg text-surface border-fg"><Lock className="w-2.5 h-2.5" />BLOQUEADA</span>
                    )}
                    <span className="ml-auto text-[10px] text-fg-subtle uppercase tracking-wide">{e.comercial || '—'}</span>
                  </div>

                  {/* Info clickable */}
                  <div onClick={() => onOpen(e.id)} className="cursor-pointer">
                    <div className="text-[15px] font-semibold truncate text-fg">
                      {e.razonSocial || <span className="text-fg-subtle">Sin nombre</span>}
                    </div>
                    <div className="text-[11px] text-fg-muted mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>📅 {e.fechaEvento ? fmtFecha(e.fechaEvento) : 'Sin fecha'}</span>
                      {e.contactoNombre && <><span>·</span><span className="truncate">{e.contactoNombre}</span></>}
                    </div>

                    {/* Dinero */}
                    <div className="mt-2 flex items-end justify-between gap-3">
                      <div>
                        <div className="text-[9px] uppercase tracking-wider font-bold text-fg-subtle">Total</div>
                        <div className="text-lg font-bold tabular-nums">
                          {money(total)} {!aplicaIva(e) && <span className="text-[10px] font-normal text-fg-subtle">(sin IVA)</span>}
                        </div>
                      </div>
                      {esVendido && (
                        <div className="text-right">
                          <div className="text-[9px] uppercase tracking-wider font-bold text-fg-subtle">Saldo</div>
                          <div className={`text-lg font-bold tabular-nums ${saldo > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            {money(saldo)}
                          </div>
                        </div>
                      )}
                    </div>
                    {esVendido && total > 0 && (
                      <>
                        <div className="mt-1.5 h-1.5 rounded-full bg-surface-sunken overflow-hidden">
                          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="text-[10px] text-fg-muted mt-0.5">
                          Pagado {money(pagado)} de {money(total)}
                          {pagosPorValidar > 0 && <span className="text-sky-600 dark:text-sky-400"> · {pagosPorValidar} por validar</span>}
                        </div>
                      </>
                    )}
                    {sem.nivel !== 'gris' && (
                      <div className={`text-[10px] mt-1 font-medium ${sem.text}`}>● {sem.razon}</div>
                    )}
                  </div>
                </div>

                {/* Acciones */}
                <div className="border-t border-border px-3 py-2 flex items-center gap-1.5 flex-wrap">
                  <ContactActions
                    telefono={e.contactoTelefono}
                    email={e.contactoEmail}
                    cliente={e.contactoNombre || e.razonSocial}
                    size="sm"
                  />
                  <div className="ml-auto flex items-center gap-1.5 flex-wrap justify-end">
                    {e.finalizado && (
                      <button onClick={() => setCompartir(e)} className="text-[10px] px-2.5 py-1 bg-brand/10 hover:bg-brand/20 text-brand border border-brand/30 rounded-full font-semibold transition active:scale-95 flex items-center gap-1" title="Enviar al cliente o descargar el PDF">
                        <Share2 className="w-3 h-3" /> Enviar / PDF
                      </button>
                    )}
                    {puedeAccion && (
                      <>
                        <button onClick={() => setAccion({ tipo: 'vender', ev: e })} className="text-[10px] px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full font-semibold transition active:scale-95">✓ Vendida</button>
                        <button onClick={() => setAccion({ tipo: 'perder', ev: e })} className="text-[10px] px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-full font-semibold transition active:scale-95">✗ Perdida</button>
                        <button onClick={() => onNuevaVersion(e)} className="text-[10px] px-2.5 py-1 border border-border hover:bg-surface-sunken text-fg-muted rounded-full font-medium transition">+ Versión</button>
                      </>
                    )}
                    {esVendido && (
                      <>
                        <button onClick={() => setPagoEv(e)} className="text-[10px] px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full font-semibold transition active:scale-95 flex items-center gap-1" title="Subir un pago de esta cotización">
                          <DollarSign className="w-3 h-3" /> Subir pago
                        </button>
                        {e.llevaProveedorExterno && (
                          <button onClick={() => setOtEv(e)} className="text-[10px] px-2.5 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded-full font-semibold transition active:scale-95 flex items-center gap-1" title="Solicitar orden de trabajo a un proveedor externo">
                            🔗 Solicitar OT
                          </button>
                        )}
                        <button onClick={() => onNuevaVersion(e)} className="text-[10px] px-2.5 py-1 border border-border hover:bg-surface-sunken text-fg-muted rounded-full font-medium transition">+ Versión</button>
                      </>
                    )}
                    {puedeBorrar && (
                      <button onClick={() => setBorradorAEliminar(e)} className="text-[10px] px-2.5 py-1 border border-red-300 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10 text-red-700 dark:text-red-400 rounded-full font-medium transition flex items-center gap-1" title="Eliminar este borrador">
                        <Trash2 className="w-3 h-3" /> Eliminar
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <Confirm
        open={!!borradorAEliminar}
        onCancel={() => setBorradorAEliminar(null)}
        onConfirm={() => {
          if (borradorAEliminar && onEliminar) onEliminar(borradorAEliminar.id);
          setBorradorAEliminar(null);
        }}
        title={borradorAEliminar ? `¿Eliminar borrador ${borradorAEliminar.numeroEvento}-${borradorAEliminar.version}?` : ''}
        description={borradorAEliminar
          ? `Razón social: ${borradorAEliminar.razonSocial || 'sin nombre'}. Esta acción no se puede deshacer. Sólo borra borradores; las cotizaciones finalizadas no se pueden eliminar.`
          : ''}
        confirmLabel="Eliminar borrador"
        tone="danger"
      />

      <ModalVender
        open={accion?.tipo === 'vender'}
        ev={accion?.ev}
        currentUser={currentUser}
        eventos={events}
        onCancel={() => setAccion(null)}
        onConfirm={(datos) => {
          onMarcarVendida(accion.ev, datos);
          setAccion(null);
        }}
      />
      <ModalSubirPagoComercial
        open={!!pagoEv}
        evento={pagoEv}
        currentUser={currentUser}
        onClose={() => setPagoEv(null)}
        onSubido={() => { if (reloadEvents) reloadEvents(); }}
      />
      <ModalSolicitarOT
        open={!!otEv}
        evento={otEv}
        currentUser={currentUser}
        onClose={() => setOtEv(null)}
        onCreada={() => { setOtEv(null); if (reloadEvents) reloadEvents(); }}
      />
      <ModalPerder
        open={accion?.tipo === 'perder'}
        ev={accion?.ev}
        onCancel={() => setAccion(null)}
        onConfirm={(motivo) => {
          onMarcarPerdida(accion.ev, motivo);
          setAccion(null);
        }}
      />

      <ShareModal
        open={!!compartir}
        ev={compartir}
        onClose={() => setCompartir(null)}
      />
    </div>
  );
}
