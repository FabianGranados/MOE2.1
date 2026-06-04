import { useMemo, useState } from 'react';
import {
  AlertTriangle, Building2, CheckCircle2, ChevronRight, Clock,
  Pause, Plus, Search, User, UserPlus, XCircle
} from 'lucide-react';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { fmtFechaCorta, money } from '../../utils/format.js';
import { ModalCrearCliente } from './ModalCrearCliente.jsx';
import { ModalInvitarPortal } from './ModalInvitarPortal.jsx';
import { ClienteDetalle } from './ClienteDetalle.jsx';

const ESTADOS = [
  { key: 'todos',       label: 'Todos',        color: 'fg' },
  { key: 'al_dia',      label: 'Al día',       color: 'emerald' },
  { key: 'en_proceso',  label: 'En proceso',   color: 'amber' },
  { key: 'suspendido',  label: 'Suspendidos',  color: 'red' },
  { key: 'sin_credito', label: 'Sin crédito',  color: 'stone' }
];

const ROLES_PUEDE_CREAR = new Set([
  'gerencia_general', 'direccion_comercial',
  'asistente_contable', 'contador_externo',
  'coord_admin_control', 'coord_admin_financiero'
]);

// Comerciales pueden invitar al portal (creando un prospecto si hace falta).
const ROLES_PUEDE_INVITAR = new Set([
  'gerencia_general', 'direccion_comercial', 'asesor_comercial'
]);

export function ClientesView({ clientesApi, currentUser }) {
  const { clientes, hydrated, crear, actualizar, fetchHistorialCredito, refresh } = clientesApi;
  const [filtro, setFiltro] = useState('todos');
  const [busqueda, setBusqueda] = useState('');
  const [showCrear, setShowCrear] = useState(false);
  const [showInvitar, setShowInvitar] = useState(false);
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null);

  const puedeCrear = ROLES_PUEDE_CREAR.has(currentUser?.rol);
  const puedeInvitar = ROLES_PUEDE_INVITAR.has(currentUser?.rol);

  const conteos = useMemo(() => {
    const c = { todos: clientes.length, al_dia: 0, en_proceso: 0, suspendido: 0, sin_credito: 0 };
    clientes.forEach((cl) => {
      if (c[cl.estadoCredito] !== undefined) c[cl.estadoCredito]++;
    });
    return c;
  }, [clientes]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return clientes
      .filter((c) => filtro === 'todos' || c.estadoCredito === filtro)
      .filter((c) => {
        if (!q) return true;
        return (
          c.numeroDoc.toLowerCase().includes(q) ||
          c.razonSocial.toLowerCase().includes(q) ||
          (c.nombreComercial || '').toLowerCase().includes(q)
        );
      });
  }, [clientes, filtro, busqueda]);

  if (clienteSeleccionado) {
    return (
      <ClienteDetalle
        cliente={clienteSeleccionado}
        currentUser={currentUser}
        onClose={() => setClienteSeleccionado(null)}
        onUpdate={async (cambios, motivo) => {
          const res = await actualizar(clienteSeleccionado.id, cambios, currentUser, motivo);
          if (res.ok) setClienteSeleccionado(res.data);
          return res;
        }}
        fetchHistorialCredito={fetchHistorialCredito}
        clientesApi={clientesApi}
      />
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title="Clientes"
        subtitle="Maestro de clientes y estado de crédito"
        eyebrow={<><Building2 className="w-3.5 h-3.5" /> Gestión comercial</>}
        action={
          (puedeInvitar || puedeCrear) && (
            <div className="flex items-center gap-2">
              {puedeInvitar && (
                <button onClick={() => setShowInvitar(true)} className="btn-ghost">
                  <UserPlus className="w-3.5 h-3.5" /> Invitar cliente
                </button>
              )}
              {puedeCrear && (
                <button onClick={() => setShowCrear(true)} className="btn-primary">
                  <Plus className="w-3.5 h-3.5" /> Nuevo cliente
                </button>
              )}
            </div>
          )
        }
      />

      {/* Filtros */}
      <div className="card p-3 mb-4 flex flex-wrap gap-2">
        {ESTADOS.map((e) => (
          <button
            key={e.key}
            onClick={() => setFiltro(e.key)}
            className={`px-3 py-2 rounded-full text-xs font-semibold border transition flex items-center gap-2 ${
              filtro === e.key
                ? 'bg-brand/10 text-brand border-brand/40'
                : 'bg-surface-sunken text-fg-muted border-border hover:border-brand/30'
            }`}
          >
            {e.label}
            <span className="bg-surface px-1.5 py-0.5 rounded-full font-mono text-[10px]">
              {conteos[e.key] || 0}
            </span>
          </button>
        ))}
      </div>

      {/* Búsqueda */}
      <div className="card p-3 mb-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por NIT, razón social o nombre comercial..."
            className="input pl-10"
          />
        </div>
      </div>

      {!hydrated ? (
        <div className="text-sm text-fg-muted text-center py-10">Cargando clientes...</div>
      ) : filtrados.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={busqueda ? 'Sin coincidencias' : 'Sin clientes registrados'}
          description={busqueda
            ? 'Prueba con otro NIT o nombre.'
            : 'Cuando contabilidad registre un cliente nuevo, aparecerá aquí.'
          }
        />
      ) : (
        <ul className="space-y-2">
          {filtrados.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => setClienteSeleccionado(c)}
                className="w-full text-left card hover:border-brand/40 transition p-4 flex items-center gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <EstadoBadge estado={c.estadoCredito} />
                    <span className="font-semibold truncate">{c.razonSocial}</span>
                    {c.nombreComercial && (
                      <span className="text-[11px] text-fg-muted truncate">· {c.nombreComercial}</span>
                    )}
                  </div>
                  <div className="text-[11px] text-fg-muted mt-1 flex flex-wrap gap-x-3">
                    <span className="font-mono">{c.tipoDoc} {c.numeroDoc}</span>
                    {c.tipoCliente && <span>· {c.tipoCliente}</span>}
                    {c.contactoPrincipalNombre && <span>· {c.contactoPrincipalNombre}</span>}
                    {c.estadoCredito === 'al_dia' && c.montoAprobado && (
                      <span className="text-emerald-600">· Cupo: {money(c.montoAprobado)}</span>
                    )}
                    {c.estadoCredito === 'suspendido' && c.fechaVencimientoCredito && (
                      <span className="text-red-600">· Suspendido</span>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {showCrear && (
        <ModalCrearCliente
          onCancel={() => setShowCrear(false)}
          onCrear={async (datos) => {
            const res = await crear(datos, currentUser);
            if (res.ok) setShowCrear(false);
            return res;
          }}
        />
      )}

      {showInvitar && (
        <ModalInvitarPortal
          open={showInvitar}
          onClose={() => setShowInvitar(false)}
          cliente={null}
          onInvitado={() => refresh?.()}
        />
      )}
    </div>
  );
}

function EstadoBadge({ estado }) {
  const map = {
    al_dia:      { label: 'Al día',       icon: CheckCircle2, className: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40' },
    en_proceso:  { label: 'En proceso',   icon: Clock,        className: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40' },
    suspendido:  { label: 'Suspendido',   icon: XCircle,      className: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40' },
    sin_credito: { label: 'Sin crédito',  icon: User,         className: 'bg-stone-200 text-stone-800 border-stone-300 dark:bg-stone-700 dark:text-stone-300 dark:border-stone-600' }
  }[estado] || { label: estado, icon: AlertTriangle, className: '' };
  const Icon = map.icon;
  return (
    <span className={`chip ${map.className}`}>
      <Icon className="w-3 h-3" /> {map.label}
    </span>
  );
}
