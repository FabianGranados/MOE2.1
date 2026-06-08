import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileText, Loader2, ChevronDown } from 'lucide-react';
import { Fld } from '../shared/Fld.jsx';
import { fmtFechaLarga, money } from '../../utils/format.js';

const HORARIOS = [
  { value: '9-12',  label: '9:00 a.m. a 12:00 p.m.' },
  { value: '13-16', label: '1:00 p.m. a 4:00 p.m.' },
  { value: 'otro',  label: 'Otro' }
];

// Etiqueta legible del horario pactado en la cotización (solo lectura en la OS).
function horarioLabelOS(val, otro) {
  if (val === 'otro') return otro ? `${otro} · horario cerrado` : 'Horario cerrado';
  const h = HORARIOS.find((x) => x.value === val);
  return h ? h.label : 'Según tu cotización';
}

const VACIA = {
  recepcionNombre: '',
  recepcionNombre2: '',
  recepcionTelefono1: '',
  recepcionTelefono2: '',
  montajeFecha: '',
  montajeHorario: '',
  montajeHorarioOtro: '',
  direccion: '',
  barrio: '',
  piso: '',
  ascensor: null,
  productosTexto: '',
  notasAcceso: '',
  desmontajePersona: '',
  desmontajePersona2: '',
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
    // Logística necesita DOS contactos en sitio (por si uno no contesta).
    if (!datos.recepcionNombre?.trim()) e.recepcionNombre = 'Requerido';
    if (!datos.recepcionTelefono1?.trim()) e.recepcionTelefono1 = 'Requerido';
    if (!datos.recepcionNombre2?.trim()) e.recepcionNombre2 = 'Requerido';
    if (!datos.recepcionTelefono2?.trim()) e.recepcionTelefono2 = 'Requerido';
    // Fecha y horario de montaje vienen FIJOS de la cotización (no se editan).
    if (!datos.direccion?.trim()) e.direccion = 'Requerido';
    if (!datos.barrio?.trim()) e.barrio = 'Requerido';
    if (datos.ascensor == null) e.ascensor = 'Indique sí o no';
    if (!datos.piso?.trim()) e.piso = 'Requerido';
    if (!datos.productosTexto?.trim()) e.productosTexto = 'Confirme los productos';
    if (!datos.desmontajePersona?.trim()) e.desmontajePersona = 'Requerido';
    if (!datos.desmontajeTelefono1?.trim()) e.desmontajeTelefono1 = 'Requerido';
    if (!datos.desmontajePersona2?.trim()) e.desmontajePersona2 = 'Requerido';
    if (!datos.desmontajeTelefono2?.trim()) e.desmontajeTelefono2 = 'Requerido';
    // Fecha y horario de desmontaje vienen FIJOS de la cotización (no se editan).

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

      <Seccion titulo="¿Quién recibe en sitio? (montaje)">
        <p className="text-[11px] text-fg-muted -mt-1">
          Registra una persona <strong>principal</strong> y una de <strong>respaldo</strong>, cada una con su celular. Si el día del montaje la principal no contesta o tiene el teléfono apagado, logística llama de inmediato a la de respaldo para no frenar la entrega.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Persona principal · nombre" error={errores.recepcionNombre}>
            <input
              className="input"
              value={datos.recepcionNombre}
              onChange={(e) => set({ recepcionNombre: e.target.value })}
              placeholder="Nombre y apellido"
            />
          </Fld>
          <Fld label="Persona principal · celular (WhatsApp)" error={errores.recepcionTelefono1}>
            <input
              className="input"
              value={datos.recepcionTelefono1}
              onChange={(e) => set({ recepcionTelefono1: e.target.value })}
              inputMode="tel"
              placeholder="3xx xxx xxxx"
            />
          </Fld>
          <Fld label="Persona de respaldo · nombre" error={errores.recepcionNombre2}>
            <input
              className="input"
              value={datos.recepcionNombre2}
              onChange={(e) => set({ recepcionNombre2: e.target.value })}
              placeholder="Nombre y apellido"
            />
          </Fld>
          <Fld label="Persona de respaldo · celular (WhatsApp)" error={errores.recepcionTelefono2}>
            <input
              className="input"
              value={datos.recepcionTelefono2}
              onChange={(e) => set({ recepcionTelefono2: e.target.value })}
              inputMode="tel"
              placeholder="3xx xxx xxxx"
            />
          </Fld>
        </div>
      </Seccion>

      <Seccion titulo="Fecha y horario de montaje">
        <div className="grid sm:grid-cols-2 gap-3">
          <DatoFijo label="Fecha del montaje" valor={datos.montajeFecha ? fmtFechaLarga(datos.montajeFecha) : 'Según tu cotización'} />
          <DatoFijo label="Horario" valor={horarioLabelOS(datos.montajeHorario, datos.montajeHorarioOtro)} />
        </div>
        <NotaRevision />
      </Seccion>

      <Seccion titulo="Dirección del montaje y desmontaje">
        <Fld label="Dirección exacta" error={errores.direccion} hint="Número, carrera, calle, torre, apartamento">
          <input
            className="input"
            value={datos.direccion}
            onChange={(e) => set({ direccion: e.target.value })}
          />
        </Fld>
        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Barrio / sector" error={errores.barrio}>
            <input className="input" value={datos.barrio} onChange={(e) => set({ barrio: e.target.value })} />
          </Fld>
          <Fld label="Piso" error={errores.piso} hint="Ej. 1, 3, 7">
            <input className="input" value={datos.piso} onChange={(e) => set({ piso: e.target.value })} />
          </Fld>
          <Fld label="¿Hay ascensor?" error={errores.ascensor}>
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
        <Fld
          label="Indicaciones de acceso para logística (opcional)"
          hint="Parqueo, ascensor de servicio, horarios permitidos por la copropiedad, registro en portería, restricciones, etc."
        >
          <textarea
            rows={3}
            className="input resize-none"
            value={datos.notasAcceso}
            onChange={(e) => set({ notasAcceso: e.target.value })}
            placeholder="Ej: ingreso por sótano 2, registrar cédula en portería, montaje permitido solo hasta las 8 p.m., usar ascensor de servicio."
          />
        </Fld>
      </Seccion>

      <Seccion titulo="Productos contratados">
        <Fld label="Estos son los productos de tu cotización">
          <textarea
            rows={5}
            readOnly
            className="input resize-none bg-surface-sunken text-fg-muted cursor-default"
            value={datos.productosTexto}
          />
        </Fld>
        <NotaRevision texto="¿Quieres agregar o quitar productos? Pídele a tu comercial una nueva cotización; no se modifica aquí." />
      </Seccion>

      <Seccion titulo="¿Quién entrega al final? (desmontaje)">
        <p className="text-[11px] text-fg-muted -mt-1">
          Una persona <strong>principal</strong> y una de <strong>respaldo</strong> para el día del desmontaje. La segunda es por si la primera no puede estar o no contesta: así logística agiliza la devolución del material sin depender de un solo número.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Persona principal · nombre" error={errores.desmontajePersona}>
            <input
              className="input"
              value={datos.desmontajePersona}
              onChange={(e) => set({ desmontajePersona: e.target.value })}
              placeholder="Nombre y apellido"
            />
          </Fld>
          <Fld label="Persona principal · celular (WhatsApp)" error={errores.desmontajeTelefono1}>
            <input className="input" value={datos.desmontajeTelefono1} onChange={(e) => set({ desmontajeTelefono1: e.target.value })} inputMode="tel" placeholder="3xx xxx xxxx" />
          </Fld>
          <Fld label="Persona de respaldo · nombre" error={errores.desmontajePersona2}>
            <input
              className="input"
              value={datos.desmontajePersona2}
              onChange={(e) => set({ desmontajePersona2: e.target.value })}
              placeholder="Nombre y apellido"
            />
          </Fld>
          <Fld label="Persona de respaldo · celular (WhatsApp)" error={errores.desmontajeTelefono2}>
            <input className="input" value={datos.desmontajeTelefono2} onChange={(e) => set({ desmontajeTelefono2: e.target.value })} inputMode="tel" placeholder="3xx xxx xxxx" />
          </Fld>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <DatoFijo label="Fecha del desmontaje" valor={datos.desmontajeFecha ? fmtFechaLarga(datos.desmontajeFecha) : 'Según tu cotización'} />
          <DatoFijo label="Horario" valor={horarioLabelOS(datos.desmontajeHorario, datos.desmontajeHorarioOtro)} />
        </div>
        <NotaRevision />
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
            label="He leído y acepto los términos y condiciones del servicio, incluidas las condiciones de cancelación."
          />
          <Checkbox
            checked={datos.aceptaCodeudor}
            onChange={(v) => set({ aceptaCodeudor: v })}
            error={errores.aceptaCodeudor}
            disabled={!leidoContrato}
            label="Me hago responsable del mobiliario alquilado y asumo el costo de reparación o reposición por daño, pérdida o faltante mientras esté bajo mi cuidado."
          />
          <Checkbox
            checked={datos.aceptaDatacredito}
            onChange={(v) => set({ aceptaDatacredito: v })}
            error={errores.aceptaDatacredito}
            disabled={!leidoContrato}
            label="Autorizo a SOYEMPRESA S.A.S. el tratamiento de mis datos personales conforme a la Ley de Habeas Data, incluida su consulta en centrales de riesgo."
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

// Dato fijo (solo lectura) que viene de la cotización y no se puede cambiar.
function DatoFijo({ label, valor }) {
  return (
    <div>
      <label className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] uppercase tracking-wider font-semibold text-fg-muted">{label}</span>
      </label>
      <div className="input bg-surface-sunken text-fg cursor-default flex items-center">{valor}</div>
    </div>
  );
}

// Aviso de que esta OS es para revisar; los cambios van por nueva cotización.
function NotaRevision({ texto = 'La fecha y el horario vienen de tu cotización y no se cambian aquí. Si necesitas otro horario, solicita una nueva cotización a tu comercial.' }) {
  return (
    <p className="text-[11px] text-fg-muted bg-surface-sunken/60 border border-border rounded-lg px-2.5 py-2">
      ℹ️ {texto}
    </p>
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
        <Linea label="Recibe (principal)" valor={`${datos.recepcionNombre} · ${datos.recepcionTelefono1}`} />
        <Linea label="Recibe (respaldo)" valor={`${datos.recepcionNombre2} · ${datos.recepcionTelefono2}`} />
        <Linea label="Fecha montaje" valor={datos.montajeFecha} />
        <Linea label="Horario montaje" valor={datos.montajeHorario === 'otro' ? datos.montajeHorarioOtro : datos.montajeHorario} />
        <Linea label="Dirección" valor={`${datos.direccion} · ${datos.barrio}`} />
        <Linea label="Piso · Ascensor" valor={`${datos.piso} · ${datos.ascensor ? 'Sí' : 'No'}`} />
        {datos.notasAcceso && <Linea label="Acceso" valor={datos.notasAcceso} />}
        <Linea label="Entrega (principal)" valor={`${datos.desmontajePersona} · ${datos.desmontajeTelefono1}`} />
        <Linea label="Entrega (respaldo)" valor={`${datos.desmontajePersona2} · ${datos.desmontajeTelefono2}`} />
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
