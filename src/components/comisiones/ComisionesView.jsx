import { useMemo, useState } from 'react';
import {
  AlertTriangle, Ban, CheckCircle2, Clock, DollarSign, Hash,
  Lock, Settings, TrendingUp, Users
} from 'lucide-react';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { fmtFechaCorta, money } from '../../utils/format.js';
import {
  calcularComisionMensual, resumenPorComercial,
  TRAMOS_DEFAULT, plazoMaximoCobro
} from '../../utils/comisiones.js';
import { ModalConfigRangos } from './ModalConfigRangos.jsx';
import { ModalNitsBloqueados } from './ModalNitsBloqueados.jsx';
import { ModalCerrarMes } from './ModalCerrarMes.jsx';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
               'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function ComisionesView({ events, currentUser, comisionesData }) {
  const {
    rangos = TRAMOS_DEFAULT,
    nitsBloqueados = [],
    liquidaciones = [],
    comerciales = [],
    guardarRangos,
    agregarNit,
    quitarNit,
    cerrarMes
  } = comisionesData || {};

  const ahora = useMemo(() => new Date(), []);
  const [anio, setAnio] = useState(ahora.getFullYear());
  const [mes, setMes] = useState(ahora.getMonth() + 1);
  const [showConfigRangos, setShowConfigRangos] = useState(false);
  const [showNits, setShowNits] = useState(false);
  const [showCerrarMes, setShowCerrarMes] = useState(false);

  const nitsSet = useMemo(
    () => new Set(nitsBloqueados.map((n) => String(n.numero_doc).trim())),
    [nitsBloqueados]
  );

  const liquidacionEsteMes = useMemo(
    () => liquidaciones.filter((l) => l.anio === anio && l.mes === mes),
    [liquidaciones, anio, mes]
  );
  const mesYaLiquidado = liquidacionEsteMes.length > 0;

  const esAsesor = currentUser.rol === 'asesor_comercial';
  const esDireccionOGerencia = ['gerencia_general', 'direccion_comercial'].includes(currentUser.rol);
  const puedeEditar = esDireccionOGerencia;
  const puedeCerrarMes = ['gerencia_general', 'direccion_comercial', 'contador_externo', 'asistente_contable'].includes(currentUser.rol);

  const miCalculo = useMemo(() => {
    if (!esAsesor) return null;
    return calcularComisionMensual({
      comercialId: currentUser.id,
      comercialAlias: currentUser.alias,
      anio, mes,
      cotizaciones: events,
      tramos: rangos,
      nitsBloqueados: nitsSet,
      fechaActual: ahora
    });
  }, [esAsesor, currentUser, anio, mes, events, rangos, nitsSet, ahora]);

  const resumenes = useMemo(() => {
    if (esAsesor) return [];
    return resumenPorComercial({
      anio, mes,
      cotizaciones: events,
      comerciales,
      tramos: rangos,
      nitsBloqueados: nitsSet,
      fechaActual: ahora
    });
  }, [esAsesor, anio, mes, events, comerciales, rangos, nitsSet, ahora]);

  const resumenesConEventos = useMemo(() => {
    if (esAsesor) return [];
    return comerciales.map((u) => {
      const calc = calcularComisionMensual({
        comercialId: u.id, comercialAlias: u.alias,
        anio, mes, cotizaciones: events,
        tramos: rangos, nitsBloqueados: nitsSet,
        fechaActual: ahora
      });
      return {
        comercial: u, V: calc.V, comision: calc.comision,
        eventosIds: calc.detalles.filter((d) => d.estado === 'pagada').map((d) => d.cotizacion.id)
      };
    });
  }, [esAsesor, comerciales, anio, mes, events, rangos, nitsSet, ahora]);

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title="Comisiones"
        subtitle={esAsesor ? 'Tu acumulado del mes y eventos pendientes' : 'Por comercial · tramos progresivos'}
        eyebrow={<><DollarSign className="w-3.5 h-3.5" /> Cierre mensual</>}
        action={
          <div className="flex gap-2 flex-wrap">
            {puedeEditar && (
              <>
                <button onClick={() => setShowConfigRangos(true)} className="btn-ghost">
                  <Settings className="w-3.5 h-3.5" /> Tramos
                </button>
                <button onClick={() => setShowNits(true)} className="btn-ghost">
                  <Ban className="w-3.5 h-3.5" /> NITs ({nitsBloqueados.length})
                </button>
              </>
            )}
            {puedeCerrarMes && !mesYaLiquidado && !esAsesor && (
              <button onClick={() => setShowCerrarMes(true)} className="btn-dark">
                <Lock className="w-3.5 h-3.5" /> Cerrar mes
              </button>
            )}
          </div>
        }
      />

      <div className="card p-4 mb-5 flex flex-wrap items-center gap-3">
        <div className="text-xs font-semibold text-fg-muted uppercase tracking-wider">Período</div>
        <select value={mes} onChange={(e) => setMes(Number(e.target.value))} className="input max-w-[140px]">
          {MESES.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
        </select>
        <select value={anio} onChange={(e) => setAnio(Number(e.target.value))} className="input max-w-[110px]">
          {[ahora.getFullYear() - 1, ahora.getFullYear(), ahora.getFullYear() + 1].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        {mesYaLiquidado && (
          <span className="chip bg-stone-100 text-stone-800 border-stone-300 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700">
            <Lock className="w-3 h-3" /> Mes liquidado
          </span>
        )}
      </div>

      {esAsesor && miCalculo && (
        <DashboardAsesor calc={miCalculo} tramos={rangos} esLiquidado={mesYaLiquidado} liquidacion={liquidacionEsteMes[0]} />
      )}

      {!esAsesor && (
        <DashboardEquipo resumenes={resumenes} tramos={rangos} esLiquidado={mesYaLiquidado} liquidaciones={liquidacionEsteMes} />
      )}

      <ModalConfigRangos
        open={showConfigRangos}
        rangosActuales={rangos}
        onClose={() => setShowConfigRangos(false)}
        onSave={async (nuevos, motivo) => {
          await guardarRangos(nuevos, currentUser, motivo);
          setShowConfigRangos(false);
        }}
      />

      <ModalNitsBloqueados
        open={showNits}
        nits={nitsBloqueados}
        onClose={() => setShowNits(false)}
        onAgregar={async (nit, razon, motivo) => agregarNit(nit, razon, motivo, currentUser)}
        onQuitar={async (id) => quitarNit(id)}
        readonly={!['gerencia_general', 'direccion_comercial', 'coord_admin_control', 'coord_admin_financiero'].includes(currentUser.rol)}
      />

      <ModalCerrarMes
        open={showCerrarMes}
        anio={anio} mes={mes}
        resumenes={resumenesConEventos}
        rangos={rangos}
        onClose={() => setShowCerrarMes(false)}
        onConfirm={async () => {
          await cerrarMes(anio, mes, resumenesConEventos, currentUser);
          setShowCerrarMes(false);
        }}
      />
    </div>
  );
}

function DashboardAsesor({ calc, tramos, esLiquidado, liquidacion }) {
  const { V, comision, detalles } = calc;
  const pagadas = detalles.filter((d) => d.estado === 'pagada');
  const pendientes = detalles.filter((d) => d.estado === 'pendiente');
  const perdidas = detalles.filter((d) => d.estado === 'perdida');

  let proximoTramo = null;
  if (V < tramos.umbral_minimo) {
    proximoTramo = { label: 'Activar comisión', faltan: tramos.umbral_minimo - V };
  } else if (V <= tramos.tramo1_hasta) {
    proximoTramo = { label: `Pasar al tramo ${tramos.tramo2_porcentaje}%`, faltan: tramos.tramo1_hasta - V + 1 };
  }

  return (
    <div className="space-y-5">
      {esLiquidado && liquidacion && (
        <div className="card bg-stone-50 dark:bg-stone-800/30 border-stone-300 dark:border-stone-700 p-4 flex items-center gap-3">
          <Lock className="w-5 h-5 text-stone-700 dark:text-stone-300" />
          <div className="flex-1">
            <div className="text-sm font-bold">Mes liquidado</div>
            <div className="text-xs text-fg-muted">
              Tu comisión definitiva: <strong>{money(liquidacion.comision_calculada)}</strong> sobre V = {money(liquidacion.v_total)}
            </div>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        <KpiCard icon={TrendingUp} label="Tu acumulado (V)" value={money(V)} subtitle={`Tramos: ${tramos.tramo1_porcentaje}% / ${tramos.tramo2_porcentaje}%`} tone="brand" />
        <KpiCard icon={DollarSign} label="Comisión proyectada" value={money(comision)} subtitle={V < tramos.umbral_minimo ? `Umbral mínimo: ${money(tramos.umbral_minimo)}` : 'Si todo pagado hoy'} tone={comision > 0 ? 'success' : 'muted'} />
        <KpiCard icon={Clock} label="Pendientes de pago" value={pendientes.length} subtitle={pendientes.length > 0 ? 'Gestiona cobros antes del plazo' : 'Sin pendientes'} tone={pendientes.length > 0 ? 'warning' : 'muted'} />
      </div>

      {!esLiquidado && proximoTramo && proximoTramo.faltan > 0 && (
        <div className="card p-4 bg-gradient-to-r from-brand/5 to-violet-500/5 border-brand/20 flex items-center gap-3">
          <TrendingUp className="w-5 h-5 text-brand" />
          <div className="flex-1">
            <div className="text-sm font-bold">Te faltan <span className="text-brand">{money(proximoTramo.faltan)}</span></div>
            <div className="text-xs text-fg-muted">para {proximoTramo.label}</div>
          </div>
        </div>
      )}

      {pendientes.length > 0 && (
        <Section icon={Clock} titulo="Pendientes de cobro" color="amber" hint="Por urgencia · contacta clientes antes del plazo">
          <ul className="space-y-2">
            {pendientes.sort((a, b) => (a.diasRestantes || 999) - (b.diasRestantes || 999)).map((d) => (
              <ItemCotizacion key={d.cotizacion.id} detalle={d} mostrarUrgencia />
            ))}
          </ul>
        </Section>
      )}

      {pagadas.length > 0 && (
        <Section icon={CheckCircle2} titulo="Pagadas al 100% — suman a V" color="emerald">
          <ul className="space-y-2">{pagadas.map((d) => <ItemCotizacion key={d.cotizacion.id} detalle={d} />)}</ul>
        </Section>
      )}

      {perdidas.length > 0 && (
        <Section icon={AlertTriangle} titulo="Comisión perdida" color="red" hint="Plazo vencido · ya no aplican">
          <ul className="space-y-2">{perdidas.map((d) => <ItemCotizacion key={d.cotizacion.id} detalle={d} />)}</ul>
        </Section>
      )}

      {detalles.length === 0 && (
        <EmptyState icon={DollarSign} title="Sin eventos este mes" description="Cuando tengas eventos vendidos cuya fecha caiga en este mes, aparecerán acá." />
      )}
    </div>
  );
}

function DashboardEquipo({ resumenes, tramos, esLiquidado, liquidaciones }) {
  const totalV = resumenes.reduce((s, r) => s + r.V, 0);
  const totalComision = resumenes.reduce((s, r) => s + r.comision, 0);
  const activos = resumenes.filter((r) => r.V > 0);

  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-4 gap-4">
        <KpiCard icon={Users}      label="Comerciales" value={resumenes.length} subtitle={`${activos.length} con ventas`} />
        <KpiCard icon={TrendingUp} label="V total"     value={money(totalV)}    subtitle="Suma de bases" />
        <KpiCard icon={DollarSign} label="A pagar"     value={money(totalComision)} subtitle="Si liquido hoy" tone="brand" />
        <KpiCard icon={Lock} label="Liquidaciones" value={liquidaciones.length} subtitle={esLiquidado ? 'Cerrado' : 'Abierto'} tone={esLiquidado ? 'success' : 'muted'} />
      </div>

      <Section icon={Users} titulo="Comerciales del mes">
        {resumenes.length === 0 ? (
          <EmptyState icon={Users} title="Sin comerciales" description="No hay asesores activos." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-fg-muted uppercase tracking-wider">
                  <th className="py-2 px-3">Comercial</th>
                  <th className="py-2 px-3 text-right">V acumulado</th>
                  <th className="py-2 px-3 text-right">Comisión</th>
                  <th className="py-2 px-3 text-center">Pagados</th>
                  <th className="py-2 px-3 text-center">Pendientes</th>
                  <th className="py-2 px-3 text-center">Perdidos</th>
                </tr>
              </thead>
              <tbody>
                {resumenes.sort((a, b) => b.V - a.V).map((r) => (
                  <tr key={r.comercial.id} className="border-t border-border hover:bg-surface-sunken">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{r.comercial.nombre}</div>
                      <div className="text-[10px] text-fg-subtle">{r.comercial.alias}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{money(r.V)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">{money(r.comision)}</td>
                    <td className="py-2.5 px-3 text-center text-emerald-600">{r.eventosPagados || 0}</td>
                    <td className="py-2.5 px-3 text-center text-amber-600">{r.eventosPendientes || 0}</td>
                    <td className="py-2.5 px-3 text-center text-red-600">{r.eventosPerdidos || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section icon={Hash} titulo="Tramos vigentes">
        <div className="text-xs text-fg-muted space-y-1">
          <div>· V &lt; <strong className="font-mono">{money(tramos.umbral_minimo)}</strong> → <strong>$0</strong></div>
          <div>· V hasta <strong className="font-mono">{money(tramos.tramo1_hasta)}</strong> → <strong>{tramos.tramo1_porcentaje}%</strong> sobre V</div>
          <div>· V superior → <strong className="font-mono">{money(tramos.tramo1_hasta * tramos.tramo1_porcentaje / 100)}</strong> + <strong>{tramos.tramo2_porcentaje}%</strong> sobre el excedente</div>
        </div>
      </Section>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, subtitle, tone = 'muted' }) {
  const toneClass = {
    brand:   'border-brand/30 bg-brand/5',
    success: 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10',
    warning: 'border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10',
    muted:   ''
  }[tone] || '';
  return (
    <div className={`card p-4 ${toneClass}`}>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-4 h-4 text-fg-muted" />
        <div className="text-[10px] uppercase tracking-wider text-fg-muted font-bold">{label}</div>
      </div>
      <div className="text-2xl font-bold font-mono">{value}</div>
      {subtitle && <div className="text-[11px] text-fg-muted mt-1">{subtitle}</div>}
    </div>
  );
}

function Section({ icon: Icon, titulo, hint, color = 'default', children }) {
  const ringColor = {
    amber: 'text-amber-600', emerald: 'text-emerald-600',
    red: 'text-red-600', default: 'text-fg-muted'
  }[color];
  return (
    <section>
      <div className="mb-2 flex items-center gap-2">
        <Icon className={`w-4 h-4 ${ringColor}`} />
        <h2 className="text-sm font-bold">{titulo}</h2>
        {hint && <span className="text-[11px] text-fg-subtle ml-auto">{hint}</span>}
      </div>
      <div className="card p-4">{children}</div>
    </section>
  );
}

function ItemCotizacion({ detalle, mostrarUrgencia }) {
  const ev = detalle.cotizacion;
  const plazo = plazoMaximoCobro(ev.fechaEvento);
  const urgenciaColor = (() => {
    if (!mostrarUrgencia) return '';
    const d = detalle.diasRestantes;
    if (d === null || d === undefined) return '';
    if (d <= 15) return 'border-l-4 border-red-500';
    if (d <= 45) return 'border-l-4 border-amber-500';
    return 'border-l-4 border-emerald-500';
  })();

  return (
    <li className={`flex items-center gap-3 p-3 rounded-lg bg-surface-sunken/40 ${urgenciaColor}`}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-mono px-1.5 py-0.5 bg-surface border border-border rounded">
            {ev.numeroEvento}-{ev.version || 1}
          </span>
          <span className="font-semibold text-sm truncate">{ev.razonSocial || 'Sin nombre'}</span>
        </div>
        <div className="text-[11px] text-fg-muted mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
          {ev.fechaEvento && <span>📅 {fmtFechaCorta(ev.fechaEvento)}</span>}
          {plazo && <span>⏳ Plazo: {fmtFechaCorta(plazo.toISOString().slice(0, 10))}</span>}
          <span>{detalle.motivo}</span>
        </div>
      </div>
      <div className="text-right">
        <div className="font-mono font-bold text-sm">{money(detalle.base)}</div>
        {ev.descuentoAplicado > 0 && (
          <div className="text-[10px] text-amber-600">−{money(ev.descuentoAplicado)} desc</div>
        )}
      </div>
    </li>
  );
}
