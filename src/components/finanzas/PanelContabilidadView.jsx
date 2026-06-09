import { useEffect, useMemo, useState } from 'react';
import {
  Banknote, Building2, CalendarDays, ChevronRight, ClipboardList, Loader2,
  Receipt, ShieldCheck, ShoppingCart, Truck
} from 'lucide-react';
import { fetchProveedores, docsProveedor } from '../../data/proveedores.js';
import { fetchOTs } from '../../data/ordenesTrabajo.js';
import { fetchCarteraManual } from '../../data/carteraManual.js';

// Panel de inicio para Contabilidad: accesos directos a lo que gestiona a
// diario, con contadores en vivo. Una sola pantalla, un toque a cada cosa.
export function PanelContabilidadView({ currentUser, events, onNavigate }) {
  const [provs, setProvs] = useState([]);
  const [ots, setOts] = useState([]);
  const [cartera, setCartera] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true);
      const [p, o, c] = await Promise.all([fetchProveedores(), fetchOTs(), fetchCarteraManual()]);
      if (!vivo) return;
      setProvs(p); setOts(o); setCartera(c); setCargando(false);
    })();
    return () => { vivo = false; };
  }, []);

  const pagosPend = useMemo(() => {
    let n = 0;
    (events || []).forEach((ev) => (ev.pagos || []).forEach((p) => {
      const estado = p.estado || (p.validado ? 'validado' : 'pendiente');
      if (estado === 'pendiente') n++;
    }));
    return n;
  }, [events]);

  const provPend = provs.filter((p) => p.estado === 'pendiente_verificacion').length;
  const provSinDocs = provs.filter((p) => p.estado === 'aprobado' && !docsProveedor(p).completos).length;
  const otEsperando = ots.filter((o) => o.estado === 'pendiente_proveedor').length;
  const carteraAbierta = cartera.filter((c) => c.estado !== 'pagada').length;

  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';

  const acciones = [
    { count: pagosPend, label: 'Pagos por verificar', sub: 'Soportes de clientes por validar', Icon: ShieldCheck, color: 'brand', go: () => onNavigate('pagos') },
    { count: provPend, label: 'Proveedores por verificar', sub: provSinDocs ? `${provSinDocs} aprobados sin documentos al día` : 'Revisa RUT, cámara y cuenta', Icon: Truck, color: 'amber', go: () => onNavigate('proveedores') },
    { count: otEsperando, label: 'Órdenes esperando proveedor', sub: 'Crea/aprueba el proveedor y avanzan solas', Icon: ClipboardList, color: 'orange', go: () => onNavigate('gastos', 'ot') },
    { count: carteraAbierta, label: 'Cuentas por cobrar', sub: 'Cartera con saldo abierto', Icon: Banknote, color: 'indigo', go: () => onNavigate('cartera') }
  ];

  const accesos = [
    { label: 'Facturas', Icon: Receipt, go: () => onNavigate('facturas') },
    { label: 'Calendario de pagos', Icon: CalendarDays, go: () => onNavigate('calendario') },
    { label: 'Compras y gastos', Icon: ShoppingCart, go: () => onNavigate('gastos') },
    { label: 'Clientes', Icon: Building2, go: () => onNavigate('clientes') }
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-serif font-semibold tracking-tight">{saludo}, {(currentUser?.nombre || '').split(' ')[0]}</h1>
        <p className="text-xs text-fg-muted mt-0.5">Esto es lo que espera tu gestión hoy.</p>
      </div>

      {cargando ? (
        <div className="card p-12 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-fg-muted mb-2" /><div className="text-[12px] text-fg-muted">Cargando tu panel…</div></div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {acciones.map((a) => <ActionCard key={a.label} {...a} />)}
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mb-2">Accesos rápidos</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {accesos.map((a) => (
                <button key={a.label} onClick={a.go}
                  className="card p-4 flex flex-col items-center gap-2 text-center hover:border-brand/40 hover:bg-brand/5 transition group">
                  <a.Icon className="w-6 h-6 text-fg-muted group-hover:text-brand transition" />
                  <span className="text-[12px] font-semibold">{a.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const COLORES = {
  brand:  { ic: 'text-brand', bg: 'bg-brand/10', num: 'text-brand' },
  amber:  { ic: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10', num: 'text-amber-600 dark:text-amber-400' },
  orange: { ic: 'text-orange-600 dark:text-orange-400', bg: 'bg-orange-500/10', num: 'text-orange-600 dark:text-orange-400' },
  indigo: { ic: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-500/10', num: 'text-indigo-600 dark:text-indigo-400' }
};

function ActionCard({ count, label, sub, Icon, color, go }) {
  const c = COLORES[color] || COLORES.brand;
  const activo = count > 0;
  return (
    <button onClick={go}
      className={`card p-4 text-left flex items-center gap-3 transition hover:border-brand/40 ${activo ? '' : 'opacity-70'}`}>
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${c.bg}`}>
        <Icon className={`w-6 h-6 ${c.ic}`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className={`text-2xl font-bold tabular-nums ${activo ? c.num : 'text-fg-subtle'}`}>{count}</span>
          <span className="text-[13px] font-semibold truncate">{label}</span>
        </div>
        <div className="text-[11px] text-fg-muted truncate">{activo ? sub : 'Todo al día 🎉'}</div>
      </div>
      <ChevronRight className="w-4 h-4 text-fg-subtle flex-shrink-0" />
    </button>
  );
}
