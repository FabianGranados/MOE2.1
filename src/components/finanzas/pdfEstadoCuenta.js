// =====================================================================
// MOE · PDF de Estado de Cuenta del cliente
//
// Resumen de cobranza: las cuentas por cobrar del cliente con su deuda,
// abonos aplicados y saldo, más los totales. Para imprimir o enviar.
// =====================================================================

import { fmtFechaCorta, money } from '../../utils/format.js';
import { cargarLogoDecolounge, dibujarLogoMarca } from '../../utils/pdfBrand.js';

const cargarJsPDF = () => import('jspdf').then((m) => ({ jsPDF: m.jsPDF || m.default.jsPDF }));

export async function generarEstadoCuentaPDF(cliente, estado) {
  const { jsPDF } = await cargarJsPDF();
  const logo = await cargarLogoDecolounge();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = 20;

  // Banda + logo
  doc.setFillColor(226, 0, 205);
  doc.rect(0, 0, pageW, 8, 'F');
  dibujarLogoMarca(doc, logo, margin, y);
  doc.setTextColor(28, 25, 23);
  doc.setFontSize(18); doc.setFont('helvetica', 'bold');
  doc.text('DECOLOUNGE', margin + 21, y + 8);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(120, 113, 108);
  doc.text('Estado de cuenta · Cartera', margin + 21, y + 13);

  doc.setFontSize(8); doc.setTextColor(120, 113, 108);
  doc.text('EMITIDO', pageW - margin, y + 4, { align: 'right' });
  doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(28, 25, 23);
  doc.text(fmtFechaCorta(new Date().toISOString().slice(0, 10)), pageW - margin, y + 10, { align: 'right' });

  y += 22;
  doc.setDrawColor(226, 0, 205); doc.setLineWidth(0.8);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  // Cliente
  doc.setFontSize(13); doc.setFont('helvetica', 'bold'); doc.setTextColor(28, 25, 23);
  doc.text(cliente.nombre || 'Cliente', margin, y);
  y += 5;
  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(90, 85, 80);
  const sub = [
    cliente.numeroDoc ? `NIT/Doc: ${cliente.numeroDoc}` : '',
    cliente.contacto ? `Contacto: ${cliente.contacto}` : '',
    cliente.telefono ? `Tel: ${cliente.telefono}` : ''
  ].filter(Boolean).join('   ·   ');
  if (sub) { doc.text(sub, margin, y); y += 6; }
  y += 2;

  // Tabla
  const cols = [
    { t: 'Factura / Concepto', x: margin, w: 56, align: 'left' },
    { t: 'Vence', x: margin + 58, w: 22, align: 'left' },
    { t: 'Deuda', x: margin + 96, w: 26, align: 'right' },
    { t: 'Abonado', x: margin + 126, w: 26, align: 'right' },
    { t: 'Saldo', x: margin + 156, w: 24, align: 'right' }
  ];
  const headerRow = (yy) => {
    doc.setFillColor(245, 245, 244);
    doc.rect(margin, yy - 4, pageW - margin * 2, 7, 'F');
    doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(110, 105, 100);
    cols.forEach((c) => doc.text(c.t.toUpperCase(), c.align === 'right' ? c.x + c.w : c.x, yy, { align: c.align }));
  };
  headerRow(y); y += 6;

  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
  (estado.cuentas || []).forEach((c) => {
    if (y > pageH - 40) { doc.addPage(); y = 20; headerRow(y); y += 6; doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); }
    const ref = c.numeroFactura || c.numeroCotizacion || c.concepto || 'Cuenta';
    const saldada = c.saldo <= 0;
    doc.setTextColor(40, 36, 33);
    doc.text(String(ref).slice(0, 34), cols[0].x, y);
    doc.setTextColor(110, 105, 100);
    doc.text(c.fechaVencimiento ? fmtFechaCorta(c.fechaVencimiento) : '—', cols[1].x, y);
    doc.setTextColor(40, 36, 33);
    doc.text(money(c.monto), cols[2].x + cols[2].w, y, { align: 'right' });
    doc.setTextColor(16, 122, 87);
    doc.text(c.abonado ? money(c.abonado) : '—', cols[3].x + cols[3].w, y, { align: 'right' });
    doc.setTextColor(saldada ? 16 : 180, saldada ? 122 : 90, saldada ? 87 : 20);
    doc.text(saldada ? 'Saldada' : money(c.saldo), cols[4].x + cols[4].w, y, { align: 'right' });
    y += 5.5;
    doc.setDrawColor(235, 233, 231); doc.setLineWidth(0.1);
    doc.line(margin, y - 2, pageW - margin, y - 2);
  });

  // Totales
  y += 3;
  doc.setFillColor(250, 245, 250);
  doc.roundedRect(margin, y - 4, pageW - margin * 2, 12, 2, 2, 'F');
  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(60, 55, 50);
  doc.text('TOTALES', cols[0].x, y + 3);
  doc.text(money(estado.totales.deuda), cols[2].x + cols[2].w, y + 3, { align: 'right' });
  doc.setTextColor(16, 122, 87);
  doc.text(money(estado.totales.abonado), cols[3].x + cols[3].w, y + 3, { align: 'right' });
  doc.setTextColor(226, 0, 205); doc.setFontSize(10);
  doc.text(money(estado.totales.saldo), cols[4].x + cols[4].w, y + 3, { align: 'right' });
  y += 16;

  doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(28, 25, 23);
  doc.text(`Saldo total pendiente: ${money(estado.totales.saldo)}`, margin, y);

  // Footer
  doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(150, 145, 140);
  doc.text('Documento informativo de cartera generado por MOE · Decolounge.', margin, pageH - 12);

  doc.save(`estado_cuenta_${(cliente.nombre || 'cliente').replace(/[^a-z0-9]+/gi, '_').slice(0, 30)}.pdf`);
}
