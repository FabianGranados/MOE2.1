import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileText, Loader2, ChevronDown } from 'lucide-react';
import { Fld } from '../shared/Fld.jsx';
import { fmtFechaLarga, money } from '../../utils/format.js';

const HORARIOS = [
  { value: '9-12',  label: '9:00 a.m. a 12:00 p.m.' },
  { value: '13-16', label: '1:00 p.m. a 4:00 p.m.' },
  { value: 'otro',  label: 'Otro' }
];

const VACIA = {
  recepcionNombre: '',
  recepcionTelefono1: '',
  recepcionTelefono2: '',
  montajeFecha: '',
  montajeHorario: '',
  montajeHorarioOtro: '',
  direccion: '',
  barrio: '',
  localidad: '',
  piso: '',
  ascensor: null,
  productosTexto: '',
  desmontajePersona: '',
  desmontajeTelefono1: '',
  desmontajeTelefono2: '',
  desmontajeFecha: '',
  desmontajeHorario: '',
  desmontajeHorarioOtro: '',
  aceptaTyc: false,
  aceptaCodeudor: false,
  aceptaDatacredito: false,
  firmadoPorNombre: ''
};

// La cotización guarda el horario como { tipo: 'abierto'|'cerrado', franja, hora }.
// El form de la OS lo expresa como '9-12' | '13-16' | 'otro' (+ otro libre).
// Esta función mapea de uno a otro para pre-llenar la OS con lo que ya
// quedó pactado en la cotización; el cliente puede confirmar o cambiar.
function inferirHorarioOS(bloque) {
  if (!bloque) return { horario: '', otro: '' };
  const { tipo, franja, hora } = bloque;
  if (tipo === 'cerrado' && hora) {
    return { horario: 'otro', otro: hora };
  }
  if (tipo === 'abierto') {
    if (franja === 'manana') return { horario: '9-12', otro: '' };
    if (franja === 'tarde')  return { horario: '13-16', otro: '' };
  }
  return { horario: '', otro: '' };
}

// Construye un patch de pre-llenado a partir de la cotización (acepta
// tanto snake_case del RPC público como camelCase del adapter interno).
function prefillFromCotizacion(cot) {
  if (!cot) return {};
  const montaje = cot.montaje || {};
  const desmontaje = cot.desmontaje || {};
  const hm = inferirHorarioOS(montaje);
  const hd = inferirHorarioOS(desmontaje);
  return {
    montajeFecha: montaje.fecha || '',
    montajeHorario: hm.horario,
    montajeHorarioOtro: hm.otro,
    direccion: cot.direccion || '',
    desmontajeFecha: desmontaje.fecha || '',
    desmontajeHorario: hd.horario,
    desmontajeHorarioOtro: hd.otro
  };
}

/**
 * Formulario reutilizable para llenar y firmar una OS.
 * Lo usan tanto el portal del cliente como la página pública /os/firma/:token
 *
 * Props:
 *   · cotizacion       → datos de la cotización (readonly resumen arriba)
 *   · items            → productos de la cotización (texto pre-llenado)
 *   · tyc              → { id, version, texto }
 *   · osInicial        → OS existente (con datos parciales si hay borrador)
 *   · onSubmit(datos)  → función async que firma. Debe devolver { ok, error? }
 *   · readonly         → true si la OS ya está firmada (sólo muestra)
 */
export function OSForm({ cotizacion, items = [], tyc, osInicial, onSubmit, readonly = false }) {
  const productosPrellenados = useMemo(() => {
    if (!items?.length) return '';
    return items
      .map((it) => `${it.cantidad}× ${it.nombre}${(it.dias || 1) > 1 ? ` (${it.dias} días)` : ''}`)
      .join('\n');
  }, [items]);

  // Merge inteligente: arranca de VACIA, aplica prefill de la cotización
  // (fechas, horarios, dirección pactadas) y encima los datos guardados
  // de osInicial — pero SÓLO si no están vacíos, para no pisar el
  // prefill con strings "" que vienen de una OS recién creada.
  const [datos, setDatos] = useState(() => {
    const base = { ...VACIA, ...prefillFromCotizacion(cotizacion) };
    if (osInicial) {
      Object.keys(osInicial).forEach((k) => {
        const v = osInicial[k];
        if (v !== '' && v !== null && v !== undefined) base[k] = v;
      });
    }
    if (!base.productosTexto) base.productosTexto = productosPrellenados;
    return base;
  });

  const [errores, setErrores] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Contrato: se ve corto, el cliente lo despliega y debe deslizarlo hasta el
  // final para habilitar las casillas de aceptación.
  const [verContrato, setVerContrato] = useState(false);
  const [leidoContrato, setLeidoContrato] = useState(!tyc?.texto);
  const contratoRef = useRef(null);

  const onScrollContrato = (e) => {
    const el = e.target;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) setLeidoContrato(true);
  };

  // Si el contrato no alcanza a tener scroll (texto corto), se da por leído al
  // desplegarlo, para no dejar al cliente trabado.
  useEffect(() => {
    if (verContrato && contratoRef.current) {
      const el = contratoRef.current;
      if (el.scrollHeight - el.clientHeight < 24) setLeidoContrato(true);
    }
  }, [verContrato]);

  useEffect(() => {
    if (osInicial && !datos.id) {
      setDatos((p) => ({ ...p, ...osInicial, productosTexto: osInicial.productosTexto || productosPrellenados }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [osInicial?.id]);

  const set = (patch) => setDatos((p) => ({ ...p, ...patch }));

  const validar = () => {
    const e = {};
    if (!datos.recepcionNombre?.trim()) e.recepcionNombre = 'Requerido';
    if (!datos.recepcionTelefono1?.trim()) e.recepcionTelefono1 = 'Requerido';
    if (!datos.recepcionTelefono2?.trim()) e.recepcionTelefono2 = 'Requerido';
    if (!datos.montajeFecha) e.montajeFecha = 'Requerido';
    if (!datos.montajeHorario) e.montajeHorario = 'Requerido';
    if (datos.montajeHorario === 'otro' && !datos.montajeHorarioOtro?.trim()) e.montajeHorarioOtro = 'Indique el horario';
    if (!datos.direccion?.trim()) e.direccion = 'Requerido';
    if (!datos.barrio?.trim()) e.barrio = 'Requerido';
    if (!datos.localidad?.trim()) e.localidad = 'Requerido';
    if (datos.ascensor == null) e.ascensor = 'Indique sí o no';
    if (!datos.piso?.trim()) e.piso = 'Requerido';
    if (!datos.productosTexto?.trim()) e.productosTexto = 'Confirme los productos';
    if (!datos.desmontajePersona?.trim()) e.desmontajePersona = 'Requerido';
    if (!datos.desmontajeTelefono1?.trim()) e.desmontajeTelefono1 = 'Requerido';
    if (!datos.desmontajeTelefono2?.trim()) e.desmontajeTelefono2 = 'Requerido';
    if (!datos.desmontajeFecha) e.desmontajeFecha = 'Requerido';
    if (!datos.desmontajeHorario) e.desmontajeHorario = 'Requerido';
    if (datos.desmontajeHorario === 'otro' && !datos.desmontajeHorarioOtro?.trim()) e.desmontajeHorarioOtro = 'Indique el horario';

    if (!datos.aceptaTyc) e.aceptaTyc = 'Debe aceptar';
    if (!datos.aceptaCodeudor) e.aceptaCodeudor = 'Debe aceptar';
    if (!datos.aceptaDatacredito) e.aceptaDatacredito = 'Debe aceptar';
    if (!datos.firmadoPorNombre?.trim()) e.firmadoPorNombre = 'Escriba su nombre completo';

    return e;
  };

  const onFirmar = async () => {
    setErr('');
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length) {
      setErr('Revisa los campos marcados en rojo.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setBusy(true);
    const res = await onSubmit(datos);
    setBusy(false);
    if (!res?.ok) {
      setErr(`No se pudo firmar: ${res?.error || 'sin detalle'}`);
    }
  };

  if (readonly) {
    return <OSResumenFirmada datos={datos} cotizacion={cotizacion} tyc={tyc} />;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <Header cotizacion={cotizacion} />

      {err && (
        <div className="card border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 p-3">
          <strong className="text-xs text-red-900 dark:text-red-300">{err}</strong>
        </div>
      )}

      <Seccion titulo="Datos del responsable de recepción (montaje)">
        <Fld label="Persona responsable" error={errores.recepcionNombre}>
          <input
            className="input"
            value={datos.recepcionNombre}
            onChange={(e) => set({ recepcionNombre: e.target.value })}
            placeholder="Quién recibe en sitio"
          />
        </Fld>
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Teléfono 1 · WhatsApp" error={errores.recepcionTelefono1}>
            <input
              className="input"
              value={datos.recepcionTelefono1}
              onChange={(e) => set({ recepcionTelefono1: e.target.value })}
              inputMode="tel"
              placeholder="3xx xxx xxxx"
            />
          </Fld>
          <Fld label="Teléfono 2 · WhatsApp" error={errores.recepcionTelefono2}>
            <input
              className="input"
              value={datos.recepcionTelefono2}
              onChange={(e) => set({ recepcionTelefono2: e.target.value })}
              inputMode="tel"
              placeholder="Alterno"
            />
          </Fld>
        </div>
      </Seccion>

      <Seccion titulo="Fecha y horario de montaje">
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Fecha del montaje" error={errores.montajeFecha}>
            <input
              type="date"
              className="input"
              value={datos.montajeFecha}
              onChange={(e) => set({ montajeFecha: e.target.value })}
            />
          </Fld>
          <Fld label="Horario" error={errores.montajeHorario} hint="Fuera del horario laboral aplica costo adicional">
            <select
              className="input"
              value={datos.montajeHorario}
              onChange={(e) => set({ montajeHorario: e.target.value, montajeHorarioOtro: e.target.value !== 'otro' ? '' : datos.montajeHorarioOtro })}
            >
              <option value="">— Seleccione —</option>
              {HORARIOS.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
            </select>
          </Fld>
        </div>
        {datos.montajeHorario === 'otro' && (
          <Fld label="Especifique el horario de montaje" error={errores.montajeHorarioOtro}>
            <input
              className="input"
              value={datos.montajeHorarioOtro}
              onChange={(e) => set({ montajeHorarioOtro: e.target.value })}
              placeholder="Ej. 6:00 p.m. a 8:00 p.m."
            />
          </Fld>
        )}
      </Seccion>

      <Seccion titulo="Dirección del montaje y desmontaje">
        <Fld label="Dirección exacta" error={errores.direccion} hint="Número, carrera, calle, torre, apartamento">
          <input
            className="input"
            value={datos.direccion}
            onChange={(e) => set({ direccion: e.target.value })}
          />
        </Fld>
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Barrio" error={errores.barrio}>
            <input className="input" value={datos.barrio} onChange={(e) => set({ barrio: e.target.value })} />
          </Fld>
          <Fld label="Localidad" error={errores.localidad}>
            <input className="input" value={datos.localidad} onChange={(e) => set({ localidad: e.target.value })} />
          </Fld>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Piso" error={errores.piso} hint="Ej. 1, 3, 7">
            <input className="input" value={datos.piso} onChange={(e) => set({ piso: e.target.value })} />
          </Fld>
          <Fld label="¿El lugar cuenta con ascensor?" error={errores.ascensor}>
            <div className="flex gap-3 items-center pt-2">
              <label className="flex items-center gap-1.5 text-sm">
                <input type="radio" checked={datos.ascensor === true} onChange={() => set({ ascensor: true })} />
                Sí
              </label>
              <label className="flex items-center gap-1.5 text-sm">
                <input type="radio" checked={datos.ascensor === false} onChange={() => set({ ascensor: false })} />
                No
              </label>
            </div>
          </Fld>
        </div>
      </Seccion>

      <Seccion titulo="Productos contratados">
        <Fld
          label="Confirme los productos y cantidades"
          error={errores.productosTexto}
          hint="Si necesita agregar o quitar artículos, solicite la modificación de su cotización ANTES de firmar."
        >
          <textarea
            rows={5}
            className="input resize-none"
            value={datos.productosTexto}
            onChange={(e) => set({ productosTexto: e.target.value })}
          />
        </Fld>
      </Seccion>

      <Seccion titulo="Responsable y horario del desmontaje">
        <Fld label="Persona responsable del desmontaje" error={errores.desmontajePersona}>
          <input
            className="input"
            value={datos.desmontajePersona}
            onChange={(e) => set({ desmontajePersona: e.target.value })}
          />
        </Fld>
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Teléfono 1 · WhatsApp" error={errores.desmontajeTelefono1}>
            <input className="input" value={datos.desmontajeTelefono1} onChange={(e) => set({ desmontajeTelefono1: e.target.value })} inputMode="tel" />
          </Fld>
          <Fld label="Teléfono 2 · WhatsApp" error={errores.desmontajeTelefono2}>
            <input className="input" value={datos.desmontajeTelefono2} onChange={(e) => set({ desmontajeTelefono2: e.target.value })} inputMode="tel" />
          </Fld>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Fecha del desmontaje" error={errores.desmontajeFecha}>
            <input
              type="date"
              className="input"
              value={datos.desmontajeFecha}
              onChange={(e) => set({ desmontajeFecha: e.target.value })}
            />
          </Fld>
          <Fld label="Horario" error={errores.desmontajeHorario}>
            <select
              className="input"
              value={datos.desmontajeHorario}
              onChange={(e) => set({ desmontajeHorario: e.target.value, desmontajeHorarioOtro: e.target.value !== 'otro' ? '' : datos.desmontajeHorarioOtro })}
            >
              <option value="">— Seleccione —</option>
              {HORARIOS.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
            </select>
          </Fld>
        </div>
        {datos.desmontajeHorario === 'otro' && (
          <Fld label="Especifique el horario de desmontaje" error={errores.desmontajeHorarioOtro}>
            <input
              className="input"
              value={datos.desmontajeHorarioOtro}
              onChange={(e) => set({ desmontajeHorarioOtro: e.target.value })}
            />
          </Fld>
        )}
      </Seccion>

      <Seccion titulo="Contrato de servicio">
        {tyc?.texto ? (
          <div className="space-y-2">
            {!verContrato ? (
              <>
                <button
                  type="button"
                  onClick={() => setVerContrato(true)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-sunken/40 py-3 text-sm font-medium hover:border-border-strong transition"
                >
                  <FileText className="w-4 h-4" />
                  Leer el contrato completo
                  <ChevronDown className="w-4 h-4" />
                  {tyc?.version && <span className="text-fg-subtle text-[10px]">v{tyc.version}</span>}
                </button>
                <p className="text-[11px] text-fg-muted">
                  Es un solo documento. Ábrelo, deslízalo hasta el final y luego marca las casillas.
                </p>
              </>
            ) : (
              <>
                <div
                  ref={contratoRef}
                  onScroll={onScrollContrato}
                  className="border border-border rounded-xl p-4 bg-surface-sunken/40 max-h-72 overflow-y-auto text-[12px] leading-relaxed whitespace-pre-wrap"
                >
                  {tyc.texto}
                </div>
                {leidoContrato ? (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Leíste el contrato. Ya puedes aceptar.
                  </p>
                ) : (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Desliza hasta el final del contrato para habilitar la aceptación.
                  </p>
                )}
              </>
            )}
          </div>
        ) : (
          <p className="text-[12px] text-fg-muted">Al firmar aceptas el contrato de servicio vigente.</p>
        )}

        <div className={`space-y-2.5 pt-2 transition ${leidoContrato ? '' : 'opacity-50 pointer-events-none'}`}>
          <Checkbox
            checked={datos.aceptaTyc}
            onChange={(v) => set({ aceptaTyc: v })}
            error={errores.aceptaTyc}
            disabled={!leidoContrato}
            label="Acepto los términos y condiciones del servicio."
          />
          <Checkbox
            checked={datos.aceptaCodeudor}
            onChange={(v) => set({ aceptaCodeudor: v })}
            error={errores.aceptaCodeudor}
            disabled={!leidoContrato}
            label="Acepto constituirme como codeudor solidario de las obligaciones del contrato."
          />
          <Checkbox
            checked={datos.aceptaDatacredito}
            onChange={(v) => set({ aceptaDatacredito: v })}
            error={errores.aceptaDatacredito}
            disabled={!leidoContrato}
            label="Autorizo la consulta y el reporte en Datacrédito (centrales de riesgo)."
          />
        </div>
      </Seccion>

      <Seccion titulo="Firma">
        <Fld
          label="Escriba su nombre completo como firma"
          error={errores.firmadoPorNombre}
          hint="Al firmar, queda registrado timestamp, IP y dispositivo. Esta firma es legalmente válida."
        >
          <input
            className="input text-base"
            value={datos.firmadoPorNombre}
            onChange={(e) => set({ firmadoPorNombre: e.target.value })}
            placeholder="Tu nombre y apellido"
          />
        </Fld>
      </Seccion>

      <div className="sticky bottom-4 z-10">
        <button
          onClick={onFirmar}
          disabled={busy}
          className="btn-primary w-full justify-center text-base py-3"
        >
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
          {busy ? 'Firmando...' : 'Firmar y enviar Orden de Servicio'}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Componentes internos
// ---------------------------------------------------------------------

function Header({ cotizacion }) {
  if (!cotizacion) return null;
  return (
    <div className="card p-4 bg-surface-sunken/40">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">Orden de Servicio</div>
        <span className="font-mono text-[11px] px-2 py-0.5 bg-surface border border-border rounded">
          Cotización {cotizacion.numero}-{cotizacion.version}
        </span>
      </div>
      <div className="text-sm font-semibold">{cotizacion.razon_social || cotizacion.razonSocial || '—'}</div>
      <div className="text-[11px] text-fg-muted mt-0.5">
        {cotizacion.tipo_doc_id || cotizacion.tipoDocId} {cotizacion.numero_doc_id || cotizacion.numeroDocId}
        {(cotizacion.tipo_evento || cotizacion.tipoEvento) && ` · ${cotizacion.tipo_evento || cotizacion.tipoEvento}`}
      </div>
      {(cotizacion.fecha_evento || cotizacion.fechaEvento) && (
        <div className="text-[11px] text-fg-muted">
          📅 {fmtFechaLarga(cotizacion.fecha_evento || cotizacion.fechaEvento)}
        </div>
      )}
    </div>
  );
}

function Seccion({ titulo, children }) {
  return (
    <div className="card p-4 space-y-3">
      <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">
        {titulo}
      </div>
      {children}
    </div>
  );
}

function Checkbox({ checked, onChange, label, error, disabled = false }) {
  return (
    <label className={`flex items-start gap-2.5 p-2 rounded-lg border transition ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'} ${
      error
        ? 'border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10'
        : checked
          ? 'border-brand/40 bg-brand/5'
          : 'border-border hover:border-border-strong'
    }`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 flex-shrink-0"
      />
      <span className="text-[12px] leading-snug">{label}</span>
    </label>
  );
}

function OSResumenFirmada({ datos, cotizacion, tyc }) {
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="card p-4 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-5 h-5" />
          <strong>Orden de Servicio firmada</strong>
        </div>
        <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-1">
          Firmada por <strong>{datos.firmadoPorNombre}</strong> el {datos.firmadoEn ? new Date(datos.firmadoEn).toLocaleString('es-CO') : '—'}
          {tyc?.version && ` · T&C v${tyc.version}`}
        </div>
      </div>
      <Header cotizacion={cotizacion} />
      <div className="card p-4 text-[12px] space-y-1">
        <Linea label="Persona que recibe" valor={datos.recepcionNombre} />
        <Linea label="Teléfonos recepción" valor={`${datos.recepcionTelefono1} · ${datos.recepcionTelefono2}`} />
        <Linea label="Fecha montaje" valor={datos.montajeFecha} />
        <Linea label="Horario montaje" valor={datos.montajeHorario === 'otro' ? datos.montajeHorarioOtro : datos.montajeHorario} />
        <Linea label="Dirección" valor={`${datos.direccion} · ${datos.barrio} · ${datos.localidad}`} />
        <Linea label="Piso · Ascensor" valor={`${datos.piso} · ${datos.ascensor ? 'Sí' : 'No'}`} />
        <Linea label="Persona desmontaje" valor={datos.desmontajePersona} />
        <Linea label="Teléfonos desmontaje" valor={`${datos.desmontajeTelefono1} · ${datos.desmontajeTelefono2}`} />
        <Linea label="Fecha desmontaje" valor={datos.desmontajeFecha} />
        <Linea label="Horario desmontaje" valor={datos.desmontajeHorario === 'otro' ? datos.desmontajeHorarioOtro : datos.desmontajeHorario} />
        <div className="border-t border-border mt-3 pt-3">
          <div className="text-[10px] uppercase tracking-wider text-fg-muted mb-1">Productos</div>
          <pre className="text-[12px] whitespace-pre-wrap font-sans">{datos.productosTexto}</pre>
        </div>
      </div>
    </div>
  );
}

function Linea({ label, valor }) {
  return (
    <div className="grid grid-cols-3 gap-3 py-1 border-b border-border last:border-0">
      <div className="text-fg-muted">{label}</div>
      <div className="col-span-2 font-medium">{valor || '—'}</div>
    </div>
  );
}
