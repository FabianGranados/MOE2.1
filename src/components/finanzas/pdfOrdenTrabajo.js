// =====================================================================
// MOE · Generador de PDF de Orden de Trabajo (OT)
//
// Documento formal que CAC envía al proveedor con la aprobación de
// compra. El proveedor radica su factura usando el N° de OT como
// referencia.
// =====================================================================

import { money, fmtFechaLarga, fmtFechaCorta } from '../../utils/format.js';

const cargarJsPDF = () =>
  import('jspdf').then((m) => ({ jsPDF: m.jsPDF || m.default.jsPDF }));

const ROLES_TXT = {
  gerencia_general: 'Gerencia',
  direccion_comercial: 'Dirección Comercial',
  asesor_comercial: 'Asesor Comercial',
  coord_admin_control: 'CAC',
  coord_admin_financiero: 'Financiera',
  asistente_contable: 'Contabilidad',
  contador_externo: 'Contador Externo',
  jefe_bodega: 'Bodega',
  coord_logistica: 'Logística'
};

const TIPOS_LABEL = {
  aprobacion_cac: 'Aprobación CAC',
  aprobacion_gerencia: 'Aprobación Gerencia',
  programacion_pago: 'Programación de pago',
  verificacion_pre_pago: 'Verificación pre-pago',
  ejecucion_pago: 'Ejecución de pago',
  conciliacion: 'Conciliación bancaria'
};

export async function descargarOrdenTrabajoPDF(solicitud, aprobaciones = []) {
  try {
    const { jsPDF } = await cargarJsPDF();
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 15;
    let y = 18;

    // Banda superior magenta
    doc.setFillColor(226, 0, 205);
    doc.rect(0, 0, pageW, 6, 'F');

    // Logo placeholder + nombre empresa
    doc.setFillColor(18, 26, 74);  // medianoche
    doc.roundedRect(margin, y, 16, 16, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('D', margin + 8, y + 11, { align: 'center' });

    doc.setTextColor(12, 11, 22);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('DECOLOUNGE S.A.S.', margin + 22, y + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 113, 108);
    doc.text('NIT 901473035-5 · Alquiler de mobiliario para eventos', margin + 22, y + 13);

    // Título derecho: ORDEN DE TRABAJO + número
    doc.setFontSize(9);
    doc.setTextColor(120, 113, 108);
    doc.text('ORDEN DE TRABAJO', pageW - margin, y + 4, { align: 'right' });
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(226, 0, 205);
    doc.text(solicitud.numero, pageW - margin, y + 11, { align: 'right' });
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 113, 108);
    const aprobCAC = aprobaciones.find((a) => a.tipo === 'aprobacion_cac' && a.resultado === 'aprobado');
    const fechaAprob = aprobCAC?.creadoEn ? new Date(aprobCAC.creadoEn) : new Date();
    doc.text(`Aprobada: ${fechaAprob.toLocaleDateString('es-CO')}`, pageW - margin, y + 16, { align: 'right' });

    y += 24;
    doc.setDrawColor(226, 0, 205);
    doc.setLineWidth(0.6);
    doc.line(margin, y, pageW - margin, y);
    y += 8;

    // === PROVEEDOR ===
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(120, 113, 108);
    doc.text('PROVEEDOR', margin, y);
    y += 5;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(12, 11, 22);
    doc.text(solicitud.proveedorNombre || '—', margin, y);
    if (solicitud.proveedorNit) {
      y += 5;
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(120, 113, 108);
      doc.text(`NIT/CC: ${solicitud.proveedorNit}`, margin, y);
    }
    y += 8;

    // === CONCEPTO ===
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(120, 113, 108);
    doc.text('CONCEPTO', margin, y);
    y += 5;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(12, 11, 22);
    const conceptoLines = doc.splitTextToSize(solicitud.concepto, pageW - margin * 2);
    doc.text(conceptoLines, margin, y);
    y += conceptoLines.length * 5;

    if (solicitud.descripcion) {
      y += 1;
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80, 75, 90);
      const descLines = doc.splitTextToSize(solicitud.descripcion, pageW - margin * 2);
      doc.text(descLines, margin, y);
      y += descLines.length * 4.5;
    }
    y += 4;

    // === MONTO AUTORIZADO (destacado) ===
    doc.setFillColor(255, 240, 252);  // brand-softer
    doc.setDrawColor(226, 0, 205);
    doc.setLineWidth(0.4);
    doc.roundedRect(margin, y, pageW - margin * 2, 16, 2, 2, 'FD');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(165, 12, 151);
    doc.text('MONTO AUTORIZADO', margin + 4, y + 6);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(165, 12, 151);
    doc.text(money(solicitud.monto), pageW - margin - 4, y + 11, { align: 'right' });
    y += 22;

    // === Datos en 2 columnas ===
    const colW = (pageW - margin * 2) / 2;
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(120, 113, 108);
    doc.text('CATEGORÍA', margin, y);
    doc.text('CENTRO DE COSTOS', margin + colW, y);
    y += 4;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(12, 11, 22);
    doc.text(solicitud.categoria || '—', margin, y);
    doc.text(
      solicitud.centroCostosTipo === 'EVENTO' ? `Evento ${solicitud.cotizacionId?.slice(0, 8) || ''}` : 'Gasto general',
      margin + colW, y
    );
    y += 6;

    if (solicitud.fechaNecesaria || solicitud.urgente) {
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(120, 113, 108);
      doc.text('PAGO REQUERIDO', margin, y);
      y += 4;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(12, 11, 22);
      doc.text(
        solicitud.fechaNecesaria ? fmtFechaLarga(solicitud.fechaNecesaria) : '—',
        margin, y
      );
      if (solicitud.urgente) {
        doc.setTextColor(220, 38, 38);
        doc.setFont('helvetica', 'bold');
        doc.text('⚡ URGENTE', margin + colW, y);
      }
      y += 8;
    }

    // === SOLICITANTE ===
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(120, 113, 108);
    doc.text('SOLICITANTE', margin, y);
    y += 4;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(12, 11, 22);
    doc.text(
      `${solicitud.solicitanteNombre} (${ROLES_TXT[solicitud.solicitanteRol] || solicitud.solicitanteRol || '—'})`,
      margin, y
    );
    if (solicitud.creadoEn) {
      const f = new Date(solicitud.creadoEn);
      doc.setFontSize(8);
      doc.setTextColor(120, 113, 108);
      doc.text(`Solicitado: ${f.toLocaleDateString('es-CO')} ${f.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}`, margin, y + 5);
    }
    y += 12;

    // === APROBACIONES (solo las relevantes para OT: CAC y Gerencia) ===
    const aprobsRelevantes = aprobaciones.filter(
      (a) => ['aprobacion_cac', 'aprobacion_gerencia'].includes(a.tipo) && a.resultado === 'aprobado'
    );

    if (aprobsRelevantes.length > 0) {
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(120, 113, 108);
      doc.text('APROBACIONES', margin, y);
      y += 5;
      doc.setFillColor(248, 246, 252);
      doc.roundedRect(margin, y, pageW - margin * 2, aprobsRelevantes.length * 9 + 4, 2, 2, 'F');
      y += 5;
      aprobsRelevantes.forEach((a) => {
        const fecha = a.creadoEn ? new Date(a.creadoEn).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '—';
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(5, 150, 105);
        doc.text('✓', margin + 4, y);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(12, 11, 22);
        doc.text(TIPOS_LABEL[a.tipo] || a.tipo, margin + 9, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(120, 113, 108);
        doc.setFontSize(8);
        doc.text(`${a.aprobadorNombre || '—'} · ${fecha}`, pageW - margin - 4, y, { align: 'right' });
        y += 7;
      });
      y += 5;
    }

    // === CONDICIONES PARA EL PROVEEDOR ===
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.3);
    const condY = y;
    doc.roundedRect(margin, condY, pageW - margin * 2, 26, 2, 2, 'FD');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(146, 64, 14);
    doc.text('CONDICIONES PARA EL PROVEEDOR', margin + 4, condY + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(80, 50, 20);
    const condText = [
      `• El proveedor debe radicar la factura usando como referencia el número ${solicitud.numero}.`,
      `• La factura debe coincidir con el monto autorizado: ${money(solicitud.monto)}.`,
      `• Cualquier variación debe ser aprobada previamente por escrito.`,
      `• El pago se ejecutará según el calendario interno (típicamente los viernes).`
    ];
    condText.forEach((t, i) => {
      doc.text(t, margin + 4, condY + 10 + i * 4);
    });
    y += 30;

    // === FOOTER ===
    doc.setFontSize(7);
    doc.setTextColor(120, 113, 108);
    doc.text(
      'Documento generado por MOE — Master Operativo de Eventos · Decolounge S.A.S.',
      pageW / 2, pageH - 10, { align: 'center' }
    );
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Decolounge S.A.S. · NIT 901473035-5 · Bogotá, Colombia`,
      pageW / 2, pageH - 6, { align: 'center' }
    );

    // Guardar
    const filename = `OT_${solicitud.numero}_${(solicitud.proveedorNombre || 'proveedor').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30)}.pdf`;
    doc.save(filename);
    return { ok: true };
  } catch (e) {
    console.error('Error generando PDF OT:', e);
    return { ok: false, error: e?.message || 'No se pudo generar el PDF.' };
  }
}
