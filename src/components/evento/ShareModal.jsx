import { useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, Loader2, MessageCircle, Printer, Share2 } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { money, fmtFechaCorta, fmtFechaLarga } from '../../utils/format.js';
import { aplicaIva, calcItemTotal, calcTotal } from '../../utils/calculos.js';
import { FRANJAS, TEXTO_LEGAL_REMISION } from '../../constants.js';
import { descargarCotizacionPDF } from './pdfCotizacion.js';

const resumenHorario = (h) => {
  if (!h) return '—';
  if (h.tipo === 'cerrado') return h.hora ? `${h.hora} h (cerrado)` : 'cerrado';
  return `abierto · ${FRANJAS[h.franja] || ''}`;
};
const resumenFechaHora = (b) => (b?.fecha ? `${fmtFechaCorta(b.fecha)} · ${resumenHorario(b)}` : '—');

const esRemision = (ev) => (ev.tipoDocumento || 'COTIZACION') === 'REMISION';
const tituloDoc  = (ev) => (esRemision(ev) ? 'REMISIÓN' : 'COTIZACIÓN');

const generarTextoWhatsApp = (ev) => {
  const lineas = [];
  lineas.push(`🎉 *${tituloDoc(ev)} DECOLOUNGE*`);
  lineas.push(`N° ${ev.numeroEvento}-${ev.version}`);
  lineas.push('');
  if (ev.razonSocial) lineas.push(`👤 *Cliente:* ${ev.razonSocial}`);
  if (ev.numeroDocId) lineas.push(`🪪 *${ev.tipoDocId || 'Doc'}:* ${ev.numeroDocId}`);
  if (ev.contactoNombre) lineas.push(`📞 *Contacto:* ${ev.contactoNombre}`);
  if (ev.fechaEvento) lineas.push(`📅 *Fecha:* ${fmtFechaLarga(ev.fechaEvento)}`);
  if (ev.horarioEvento && (ev.horarioEvento.hora || ev.horarioEvento.franja)) {
    lineas.push(`🕒 *Horario:* ${resumenHorario(ev.horarioEvento)}`);
  }
  if (ev.direccion || ev.ciudad) {
    const partes = [ev.direccion, ev.ciudad].filter(Boolean).join(', ');
    lineas.push(`📍 *Dirección:* ${partes}`);
  }
  if (ev.montaje?.fecha) lineas.push(`🚚 *Montaje:* ${resumenFechaHora(ev.montaje)}`);
  if (ev.desmontaje?.fecha) lineas.push(`📤 *Desmontaje:* ${resumenFechaHora(ev.desmontaje)}`);
  lineas.push('');
  lineas.push(`📦 *PRODUCTOS*`);
  (ev.items || []).forEach((it) => {
    lineas.push(`• ${it.nombre}`);
    lineas.push(`   ${it.cantidad} × ${it.dias}d = *${money(calcItemTotal(it))}*`);
  });
  lineas.push('');
  const sufijoIva = aplicaIva(ev) ? ' (IVA incluido)' : ' (sin IVA)';
  lineas.push(`💰 *TOTAL: ${money(calcTotal(ev))}*${sufijoIva}`);
  lineas.push(`💳 ${ev.formaPago}`);
  if (esRemision(ev)) {
    lineas.push('');
    lineas.push(`ℹ️ _${TEXTO_LEGAL_REMISION}_`);
  }
  lineas.push('');
  lineas.push(`_Por: ${ev.comercial}_ · _Decolounge_ ✨`);
  return lineas.join('\n');
};


export function ShareModal({ open, ev, onClose }) {
  const [copiado, setCopiado] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [pdfError, setPdfError] = useState('');

  if (!ev) return null;

  const texto = generarTextoWhatsApp(ev);

  const compartirWhatsApp = () =>
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');

  const copiarTexto = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {}
  };

  const handlePdf = async () => {
    setDescargando(true);
    setPdfError('');
    const res = await descargarCotizacionPDF(ev);
    if (!res.ok) setPdfError(res.error || 'No se pudo generar el PDF.');
    setDescargando(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Share2 className="w-5 h-5 text-emerald-600" /> Compartir cotización
        </span>
      }
      subtitle={`${ev.numeroEvento}-${ev.version} · ${ev.razonSocial || 'Sin nombre'}`}
    >
      <div className="p-5 space-y-4">
        {(() => {
          const sinFoto = (ev.items || []).filter((it) => !it.foto || !String(it.foto).startsWith('data:image'));
          if (sinFoto.length === 0) return null;
          return (
            <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg p-3 text-[11px] text-amber-900 dark:text-amber-300 flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <div>
                <strong>{sinFoto.length} producto{sinFoto.length !== 1 ? 's' : ''} sin foto.</strong> El PDF mostrará un placeholder "SIN FOTO".
                Para evitar confusiones con el cliente, sube la foto desde el <strong>Catálogo</strong> antes de compartir.
                <div className="mt-1 text-[10px] text-amber-800 dark:text-amber-400/80">
                  Faltan foto: {sinFoto.map((it) => it.nombre).slice(0, 3).join(', ')}{sinFoto.length > 3 && ` y ${sinFoto.length - 3} más`}
                </div>
              </div>
            </div>
          );
        })()}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            onClick={compartirWhatsApp}
            className="flex flex-col items-center gap-1 p-4 border-2 border-emerald-200 dark:border-emerald-500/30 hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-xl transition active:scale-95"
          >
            <MessageCircle className="w-6 h-6 text-emerald-600" />
            <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">WhatsApp</span>
            <span className="text-[9px] text-fg-muted">Enviar chat</span>
          </button>
          <button
            onClick={copiarTexto}
            className="flex flex-col items-center gap-1 p-4 border-2 border-border hover:border-fg rounded-xl transition active:scale-95"
          >
            {copiado ? <CheckCircle2 className="w-6 h-6 text-emerald-600" /> : <Copy className="w-6 h-6 text-fg" />}
            <span className="text-xs font-semibold">{copiado ? '¡Copiado!' : 'Copiar texto'}</span>
            <span className="text-[9px] text-fg-muted">Pegar donde quieras</span>
          </button>
          <button
            onClick={handlePdf}
            disabled={descargando}
            className="flex flex-col items-center gap-1 p-4 border-2 border-brand/20 hover:border-brand hover:bg-brand-softer rounded-xl transition active:scale-95 disabled:opacity-60"
          >
            {descargando ? (
              <Loader2 className="w-6 h-6 text-brand animate-spin" />
            ) : (
              <Printer className="w-6 h-6 text-brand" />
            )}
            <span className="text-xs font-semibold text-brand">{descargando ? 'Generando...' : 'Descargar PDF'}</span>
            <span className="text-[9px] text-fg-muted">Archivo .pdf</span>
          </button>
        </div>

        {pdfError && (
          <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg p-2.5 text-[11px] text-amber-900 dark:text-amber-300 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            <span>{pdfError}</span>
          </div>
        )}

        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-2 flex items-center justify-between">
            <span>Vista previa del mensaje</span>
            <span className="text-[9px] font-normal normal-case text-fg-subtle">{texto.length} caracteres</span>
          </div>
          <div className="bg-surface-sunken border border-border rounded-xl p-4 max-h-60 overflow-y-auto">
            <pre className="text-[11px] font-mono whitespace-pre-wrap text-fg leading-relaxed">{texto}</pre>
          </div>
        </div>
      </div>
    </Modal>
  );
}
