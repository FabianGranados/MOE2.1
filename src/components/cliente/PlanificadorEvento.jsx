import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, AlertTriangle, CalendarDays, CheckCircle2, Truck, Wrench } from 'lucide-react';

// ---------- helpers de fecha (sin líos de zona horaria) ----------
function parseYMD(s) {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function ymd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function addDays(s, n) {
  const d = parseYMD(s);
  if (!d) return '';
  d.setDate(d.getDate() + n);
  return ymd(d);
}
const HOY = ymd(new Date());
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_SEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
function fmtDia(s) {
  const d = parseYMD(s);
  if (!d) return '';
  return `${DIAS_SEM[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
}

// ---------- calendario de mes ----------
function Calendario({ value, rangoFin, onPick }) {
  const inicial = parseYMD(value) || new Date();
  const [cursor, setCursor] = useState(new Date(inicial.getFullYear(), inicial.getMonth(), 1));

  const celdas = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const primer = new Date(year, month, 1);
    const offset = (primer.getDay() + 6) % 7; // lunes primero
    const dias = new Date(year, month + 1, 0).getDate();
    const arr = [];
    for (let i = 0; i < offset; i++) arr.push(null);
    for (let d = 1; d <= dias; d++) arr.push(ymd(new Date(year, month, d)));
    return arr;
  }, [cursor]);

  const cambiarMes = (delta) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1));
  const mesActual = cursor.getFullYear() === new Date().getFullYear() && cursor.getMonth() <= new Date().getMonth();

  return (
    <div className="rounded-xl border border-border p-3 bg-surface">
      <div className="flex items-center justify-between mb-2">
        <button type="button" onClick={() => cambiarMes(-1)} disabled={mesActual}
          className="btn-icon disabled:opacity-30 disabled:cursor-default"><ChevronLeft className="w-4 h-4" /></button>
        <div className="text-[13px] font-semibold capitalize">{MESES[cursor.getMonth()]} {cursor.getFullYear()}</div>
        <button type="button" onClick={() => cambiarMes(1)} className="btn-icon"><ChevronRight className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-fg-subtle font-semibold mb-1">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <div key={i}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {celdas.map((s, i) => {
          if (!s) return <div key={i} />;
          const pasado = s < HOY;
          const esInicio = s === value;
          const enRango = value && rangoFin && s > value && s <= rangoFin;
          return (
            <button
              key={i}
              type="button"
              disabled={pasado}
              onClick={() => onPick(s)}
              className={`h-9 rounded-lg text-[12px] font-medium transition ${
                esInicio ? 'bg-brand text-white font-bold'
                : enRango ? 'bg-brand/15 text-brand'
                : pasado ? 'text-fg-subtle/40 cursor-default'
                : 'text-fg hover:bg-surface-sunken'
              }`}
            >
              {parseYMD(s).getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- selector de hora estilo cine ----------
const FRANJAS = [
  { key: 'manana', label: 'Mañana', detail: '9am – 12m' },
  { key: 'tarde', label: 'Tarde', detail: '1pm – 4pm' }
];
// Horas exactas (cuesta +): las 24 horas. Algunos eventos montan o
// desmontan de madrugada (2–3 am), así que deben estar todas disponibles.
const HORAS = Array.from({ length: 24 }, (_, h) => {
  const hh = String(h).padStart(2, '0') + ':00';
  const ampm = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return { value: hh, label: `${h12}:00 ${ampm}` };
});

function SelectorHora({ opcion, hora, onChange }) {
  const exacta = opcion === 'cerrado';
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        {FRANJAS.map((f) => {
          const activo = opcion === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => onChange({ opcion: activo ? '' : f.key, hora: '' })}
              className={`rounded-lg border px-2 py-1.5 text-center transition ${activo ? 'border-brand bg-brand/10' : 'border-border hover:border-fg-subtle'}`}
            >
              <div className={`text-[12px] font-semibold ${activo ? 'text-fg' : 'text-fg-muted'}`}>{f.label}</div>
              <div className="text-[9px] text-fg-subtle">{f.detail}</div>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onChange({ opcion: exacta ? '' : 'cerrado' })}
          className={`rounded-lg border px-2 py-1.5 text-center transition ${exacta ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/10' : 'border-border hover:border-fg-subtle'}`}
        >
          <div className={`text-[12px] font-semibold ${exacta ? 'text-fg' : 'text-fg-muted'}`}>Hora exacta</div>
          <div className="text-[9px] text-fg-subtle">cuesta +</div>
        </button>
      </div>

      {exacta && (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {HORAS.map((h) => {
              const activo = hora === h.value;
              return (
                <button
                  key={h.value}
                  type="button"
                  onClick={() => onChange({ opcion: 'cerrado', hora: h.value })}
                  className={`rounded-lg border py-1.5 text-[11px] font-semibold transition ${activo ? 'border-brand bg-brand text-white' : 'border-border text-fg-muted hover:border-fg-subtle'}`}
                >
                  {h.label}
                </button>
              );
            })}
          </div>
          <div className="text-[10px] text-amber-700 dark:text-amber-400 flex gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            <span>La <strong>hora exacta</strong> tiene un <strong>costo adicional</strong> que confirma tu comercial. Si te sirve una franja (mañana o tarde), va <strong>incluida</strong>.</span>
          </div>
        </>
      )}
    </div>
  );
}

// ---------- bloque montaje / desmontaje ----------
function BloqueLogistica({ Icon, titulo, sub, fecha, opcionFecha, fechaDefault, fechaAlterna, labelDefault, labelAlterna, opcion, hora, onChange, nota }) {
  const [verCal, setVerCal] = useState(false);
  const esOtra = fecha && fecha !== fechaDefault && fecha !== fechaAlterna;
  return (
    <div className="rounded-lg border border-border p-2.5 space-y-2">
      <div className="text-[11px] font-semibold text-fg flex items-center gap-1.5">
        <Icon className="w-3.5 h-3.5 text-brand" /> {titulo}
        <span className="text-fg-subtle font-normal">· {sub}</span>
      </div>
      {/* Atajos de fecha estilo cine */}
      <div className="flex flex-wrap gap-1.5">
        <ChipFecha activo={fecha === fechaDefault} onClick={() => { onChange({ fecha: fechaDefault }); setVerCal(false); }}>
          {labelDefault} · {fmtDia(fechaDefault)}
        </ChipFecha>
        {fechaAlterna && (
          <ChipFecha activo={fecha === fechaAlterna} onClick={() => { onChange({ fecha: fechaAlterna }); setVerCal(false); }}>
            {labelAlterna} · {fmtDia(fechaAlterna)}
          </ChipFecha>
        )}
        <ChipFecha activo={esOtra || verCal} onClick={() => setVerCal((v) => !v)}>
          {esOtra ? `Otra · ${fmtDia(fecha)}` : 'Otra fecha'}
        </ChipFecha>
      </div>
      {(verCal || esOtra) && (
        <input type="date" min={HOY} value={fecha || ''} onChange={(e) => onChange({ fecha: e.target.value })} className="input" />
      )}
      <SelectorHora opcion={opcion} hora={hora} onChange={onChange} />
      {nota && (
        <div className={`text-[10px] flex gap-1.5 ${nota.tono === 'warn' ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
          {nota.tono === 'warn'
            ? <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            : <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />}
          <span>{nota.texto}</span>
        </div>
      )}
    </div>
  );
}

function ChipFecha({ activo, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${activo ? 'border-brand bg-brand/10 text-fg' : 'border-border text-fg-muted hover:border-fg-subtle'}`}
    >
      {children}
    </button>
  );
}

/**
 * Planificador del evento: día (calendario), días de alquiler (rango
 * automático) y logística de montaje/desmontaje con horarios estilo cine.
 * Escribe sobre los mismos campos del formulario del cotizador, así que el
 * envío al comercial no cambia.
 */
export function PlanificadorEvento({ form, set, dias, onDias, mostrarDias = true, mostrarFecha = true }) {
  const inicio = form.fechaEvento;
  // El día de inicio YA cuenta como día 1, así que el fin es inicio + (días - 1).
  // 3 días desde el miércoles = mié, jue, vie (no hasta el sábado).
  const fin = inicio ? addDays(inicio, Math.max(0, (dias || 1) - 1)) : '';
  const montajeDefault = inicio ? addDays(inicio, -1) : '';
  const desmontajeDefault = fin ? addDays(fin, 1) : '';

  // Aviso sobre el montaje un día antes: la tarde no suele tener costo
  // (sujeto a disponibilidad); la mañana cuenta como un día más de alquiler.
  const montajeEsDiaAntes = form.montajeFecha && form.montajeFecha === montajeDefault;
  const notaMontaje =
    montajeEsDiaAntes && form.montajeOpcion === 'tarde'
      ? { tono: 'ok', texto: 'Montar en la tarde del día anterior normalmente no tiene costo extra (sujeto a disponibilidad).' }
      : montajeEsDiaAntes && form.montajeOpcion === 'manana'
        ? { tono: 'warn', texto: 'Montar en la mañana del día anterior suele contar como un día adicional de alquiler. Tu comercial lo confirma.' }
        : null;

  // Defaults de montaje/desmontaje cuando ya hay fecha y aún no se han tocado.
  useEffect(() => {
    if (inicio && !form.montajeFecha) set({ montajeFecha: montajeDefault });
    if (fin && !form.desmontajeFecha) set({ desmontajeFecha: desmontajeDefault });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicio, fin]);

  const DIAS_RAPIDOS = [1, 2, 3, 4, 5];

  return (
    <div className="space-y-3">
      {/* Día del evento */}
      {mostrarFecha && (
      <div>
        <div className="text-[11px] font-semibold text-fg mb-1.5 flex items-center gap-1.5">
          <CalendarDays className="w-3.5 h-3.5 text-brand" /> ¿Qué día es tu evento?
        </div>
        <Calendario value={inicio} rangoFin={fin} onPick={(s) => set({ fechaEvento: s })} />
      </div>
      )}

      {/* Días de alquiler */}
      {mostrarDias && (
      <div>
        <div className="text-[11px] font-semibold text-fg mb-1.5">¿Cuántos días lo necesitas?</div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {DIAS_RAPIDOS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onDias(n)}
              className={`w-9 h-9 rounded-lg text-[13px] font-bold border transition ${dias === n ? 'border-brand bg-brand text-white' : 'border-border text-fg-muted hover:border-fg-subtle'}`}
            >
              {n}
            </button>
          ))}
          <input
            type="number"
            min={1}
            inputMode="numeric"
            value={dias}
            onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v) && v >= 1) onDias(v); }}
            onFocus={(e) => e.target.select()}
            className="w-14 h-9 text-center text-[13px] font-bold border border-border rounded-lg bg-transparent focus:outline-none focus:border-brand [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            aria-label="Días"
          />
          <span className="text-[11px] text-fg-muted">día{dias !== 1 ? 's' : ''}</span>
        </div>
      </div>
      )}

      {/* Resumen del rango */}
      {mostrarFecha && inicio && (
        <div className="rounded-lg bg-brand/5 border border-brand/20 p-2.5 text-[12px] text-fg">
          Tu evento: <strong className="capitalize">{fmtDia(inicio)}</strong>
          {dias > 0 && fin !== inicio && <> → <strong className="capitalize">{fmtDia(fin)}</strong></>}
          <span className="text-fg-muted"> · {dias} día{dias !== 1 ? 's' : ''} de alquiler</span>
        </div>
      )}

      {/* Logística */}
      {inicio && (
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted pt-1">Montaje y recogida</div>
          <BloqueLogistica
            Icon={Wrench}
            titulo="Montaje" sub="cuándo armamos"
            fecha={form.montajeFecha} fechaDefault={montajeDefault} fechaAlterna={inicio}
            labelDefault="Un día antes" labelAlterna="El mismo día"
            opcion={form.montajeOpcion} hora={form.montajeHora}
            nota={notaMontaje}
            onChange={(p) => set({
              montajeFecha: p.fecha ?? form.montajeFecha,
              montajeOpcion: p.opcion ?? form.montajeOpcion,
              montajeHora: 'hora' in p ? p.hora : form.montajeHora
            })}
          />
          <BloqueLogistica
            Icon={Truck}
            titulo="Recogida" sub="cuándo desmontamos"
            fecha={form.desmontajeFecha} fechaDefault={desmontajeDefault} fechaAlterna={fin}
            labelDefault="Al día siguiente" labelAlterna="El último día"
            opcion={form.desmontajeOpcion} hora={form.desmontajeHora}
            onChange={(p) => set({
              desmontajeFecha: p.fecha ?? form.desmontajeFecha,
              desmontajeOpcion: p.opcion ?? form.desmontajeOpcion,
              desmontajeHora: 'hora' in p ? p.hora : form.desmontajeHora
            })}
          />
        </div>
      )}
    </div>
  );
}

// Tipos de evento para el desplegable (revisables con el negocio).
export const TIPOS_EVENTO = [
  'Evento corporativo',
  'Evento empresarial',
  'Evento social / familiar',
  'Boda',
  'Cumpleaños',
  'Grado',
  'Lanzamiento de marca',
  'Feria / Stand comercial',
  'Evento institucional / académico',
  'Otro'
];
