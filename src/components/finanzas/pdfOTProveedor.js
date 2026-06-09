// =====================================================================
// MOE · PDF de la Orden de Trabajo (OT) a proveedor externo
// Réplica de la plantilla oficial de Decolounge. La envía CAC al proveedor
// tras aprobar; el proveedor radica su factura citando el N° de OT.
// =====================================================================

import { money, fmtFechaLarga } from '../../utils/format.js';
import { cargarLogoDecolounge, dibujarLogoMarca } from '../../utils/pdfBrand.js';

const cargarJsPDF = () =>
  import('jspdf').then((m) => ({ jsPDF: m.jsPDF || m.default.jsPDF }));

const MAGENTA = [226, 0, 205];
const MAGENTA_SOFT = [252, 231, 248];
const TINTA = [12, 11, 22];
const GRIS = [110, 105, 115];

export async function descargarOTProveedorPDF(ot) {
  try {
    const { jsPDF } = await cargarJsPDF();
    const logo = await cargarLogoDecolounge();
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 15;
    const W = pageW - margin * 2;
    let y = 16;

    // Banda superior + logo
    doc.setFillColor(...MAGENTA);
    doc.rect(0, 0, pageW, 6, 'F');
    dibujarLogoMarca(doc, logo, margin, y);
    doc.setTextColor(...TINTA);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
    doc.text('DECOLOUNGE S.A.S.', margin + 22, y + 7);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GRIS);
    doc.text('NIT 901.473.035-5', margin + 22, y + 12);
    doc.setTextColor(...GRIS); doc.setFontSize(9);
    doc.text('ORDEN DE TRABAJO', pageW - margin, y + 4, { align: 'right' });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...MAGENTA);
    doc.text(ot.numero || '—', pageW - margin, y + 11, { align: 'right' });
    y += 22;

    // Helpers de tabla -------------------------------------------------
    const labelW = 52;
    const seccion = (titulo) => {
      doc.setFillColor(...MAGENTA_SOFT);
      doc.rect(margin, y, W, 7, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...MAGENTA);
      doc.text(titulo, margin + W / 2, y + 4.8, { align: 'center' });
      y += 7;
    };
    const fila = (label, valor, { alto = 8 } = {}) => {
      const val = String(valor ?? '—') || '—';
      const lines = doc.splitTextToSize(val, W - labelW - 6);
      const h = Math.max(alto, lines.length * 4.5 + 3.5);
      doc.setDrawColor(225, 222, 228); doc.setLineWidth(0.2);
      doc.rect(margin, y, labelW, h);
      doc.rect(margin + labelW, y, W - labelW, h);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...GRIS);
      doc.text(label, margin + 3, y + 5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...TINTA);
      doc.text(lines, margin + labelW + 3, y + 5);
      y += h;
    };

    const fechaEmision = ot.aprobadoEn || ot.creadoEn;
    fila('No. DE OT (INTERNO)', ot.numero);
    fila('FECHA DE EMISIÓN', fechaEmision ? new Date(fechaEmision).toLocaleDateString('es-CO') : '—');

    // === DATOS PROVEEDOR ===
    seccion('DATOS PROVEEDOR');
    fila('RAZÓN SOCIAL / NOMBRE', ot.proveedorNombre);
    fila('NIT / CC', ot.proveedorNit);
    fila('No. COTIZACIÓN PROVEEDOR', ot.proveedorCotizacionNum);

    // === DETALLE AUTORIZACIÓN ===
    seccion('DETALLE AUTORIZACIÓN');
    fila('CONCEPTO Y/O OBSERVACIÓN', ot.concepto || (ot.renglones || []).map((r) => `${r.cantidadTercerizada} ${r.nombre}`).join(', '), { alto: 14 });
    // Valor destacado
    doc.setDrawColor(225, 222, 228); doc.setLineWidth(0.2);
    doc.rect(margin, y, labelW, 11); doc.rect(margin + labelW, y, W - labelW, 11);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...GRIS);
    doc.text('VALOR TOTAL AUTORIZADO', margin + 3, y + 6.5);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...MAGENTA);
    doc.text(money(ot.totalCompra), pageW - margin - 4, y + 7.5, { align: 'right' });
    y += 11;
    fila('CONDICIONES DE PAGO', ot.condicionesPago || 'CONTADO');

    // === LOGÍSTICA DE EJECUCIÓN ===
    seccion('LOGÍSTICA DE EJECUCIÓN');
    fila('FECHA DE RECOGIDA', ot.fechaRecogida ? fmtFechaLarga(ot.fechaRecogida) : '—');
    if (ot.horaRecogida) fila('HORA DE RECOGIDA', ot.horaRecogida);
    fila('FECHA DE DEVOLUCIÓN', ot.fechaDevolucion ? fmtFechaLarga(ot.fechaDevolucion) : '—');
    if (ot.horaDevolucion) fila('HORA DE DEVOLUCIÓN', ot.horaDevolucion);
    fila('DIRECCIÓN / LUGAR', ot.direccion);
    fila('CONTACTO EN SITIO', [ot.contactoSitio, ot.contactoSitioCargo].filter(Boolean).join(' · '));
    if (ot.contactoSitioCel) fila('CELULAR', ot.contactoSitioCel);

    y += 4;

    // === TÉRMINOS Y CONDICIONES ===
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...GRIS);
    doc.text('TÉRMINOS Y CONDICIONES DEL SERVICIO', margin, y); y += 4.5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(80, 75, 85);
    const terminos = [
      'Esta Orden de Trabajo se emite desde la Coordinación Administrativa y de Control (C.A.C.) de DecoLounge S.A.S. para formalizar la contratación de los servicios/productos especificados, según la cotización adjunta provista por el proveedor.',
      `1. VINCULACIÓN DE LA OFERTA: este documento confirma oficialmente la cotización enviada por el proveedor. Cualquier modificación unilateral de precios, cantidades u horarios anula automáticamente esta orden.`,
      '2. CANALES DE COMUNICACIÓN: temas administrativos (pagos, facturación) con Contabilidad; temas operativos (ubicación, montaje, horarios) únicamente con el CONTACTO EN SITIO indicado arriba.',
      `3. REQUISITOS DE FACTURACIÓN: la factura electrónica DEBE citar el número de OT (${ot.numero}). Documentos sin esta referencia serán devueltos.`,
      '4. CUMPLIMIENTO Y CALIDAD: el pago final está sujeto al Recibo a Satisfacción del servicio. DecoLounge se reserva el derecho de aplicar glosas, descuentos o notas crédito por incumplimiento.',
      '5. CAMBIOS DE MUTUO ACUERDO: requerimientos adicionales durante el evento deben ser aprobados antes por el C.A.C.'
    ];
    terminos.forEach((t) => {
      const lines = doc.splitTextToSize(t, W);
      doc.text(lines, margin, y);
      y += lines.length * 3.4 + 1.5;
    });

    // Footer
    doc.setFontSize(7); doc.setTextColor(...GRIS);
    doc.text('Documento generado por MOE · Decolounge S.A.S. · NIT 901.473.035-5', pageW / 2, pageH - 8, { align: 'center' });

    const filename = `OT_${ot.numero}_${(ot.proveedorNombre || 'proveedor').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30)}.pdf`;
    // Descarga robusta: blob + enlace con `download`. Si el navegador (móvil)
    // no respeta `download`, abre en pestaña nueva en vez de dejar la app en
    // blanco. Evita el doc.save() que en algunos móviles reemplaza la página.
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return { ok: true };
  } catch (e) {
    console.error('Error generando PDF de OT:', e);
    return { ok: false, error: e?.message || 'No se pudo generar el PDF.' };
  }
}
