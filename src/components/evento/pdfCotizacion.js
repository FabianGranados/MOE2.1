// =====================================================================
// MOE · Generador de PDF de cotización
//
// Extraído de ShareModal para que tanto la pantalla del comercial como
// el portal del cliente puedan generar el mismo PDF oficial.
// =====================================================================

import { aplicaIva, calcIva, calcItemTotal, calcProductos, calcTotal, calcTransporte, calcDescuentoMonto, calcDescuentoPct } from '../../utils/calculos.js';
import { fmtFecha, fmtFechaCorta, fmtFechaLarga, money } from '../../utils/format.js';
import { FRANJAS, POLITICAS_COTIZACION, TEXTO_LEGAL_REMISION, TIPOS_DOCUMENTO_ID } from '../../constants.js';
import { cargarLogoDecolounge, dibujarLogoMarca, cargarImagenComoDataURL } from '../../utils/pdfBrand.js';

const resumenHorario = (h) => {
  if (!h) return '—';
  if (h.tipo === 'cerrado') return h.hora ? `${h.hora} h (cerrado)` : 'cerrado';
  return `abierto · ${FRANJAS[h.franja] || ''}`;
};
const resumenFechaHora = (b) => (b?.fecha ? `${fmtFechaCorta(b.fecha)} · ${resumenHorario(b)}` : '—');

const esRemision = (ev) => (ev.tipoDocumento || 'COTIZACION') === 'REMISION';
const tituloDoc  = (ev) => (esRemision(ev) ? 'REMISIÓN' : 'COTIZACIÓN');

const cargarJsPDF = () =>
  import('jspdf').then((m) => ({ jsPDF: m.jsPDF || m.default.jsPDF }));

// Dibuja un furgón lineal (vector) dentro de la casilla de la foto, para las
// líneas de servicio (transporte) que no tienen imagen.
function dibujarFurgon(doc, x, y, s) {
  doc.setFillColor(245, 245, 244);
  doc.roundedRect(x, y, s, s, 1, 1, 'F');
  doc.setDrawColor(226, 0, 205);
  doc.setLineWidth(0.5);
  const cx = x + s * 0.5;
  const baseY = y + s * 0.64;
  const totalW = s * 0.74;
  const left = cx - totalW / 2;
  const bodyH = s * 0.26;
  const top = baseY - bodyH;
  const cargoW = totalW * 0.6;
  // caja de carga
  doc.roundedRect(left, top, cargoW, bodyH, 0.5, 0.5, 'S');
  // cabina (frente) con techo inclinado
  const cabX = left + cargoW;
  const cabW = totalW - cargoW;
  const cabTop = top + bodyH * 0.4;
  doc.line(cabX, top, cabX + cabW * 0.5, cabTop);
  doc.line(cabX + cabW * 0.5, cabTop, cabX + cabW, cabTop);
  doc.line(cabX + cabW, cabTop, cabX + cabW, baseY);
  doc.line(left, baseY, cabX + cabW, baseY);
  // ruedas
  const r = s * 0.085;
  doc.setFillColor(226, 0, 205);
  doc.circle(left + cargoW * 0.35, baseY, r, 'F');
  doc.circle(cabX + cabW * 0.45, baseY, r, 'F');
}

export async function descargarCotizacionPDF(ev) {
  try {
    const { jsPDF } = await cargarJsPDF();
    const logo = await cargarLogoDecolounge();
    // Precarga las fotos de los productos como base64 (jsPDF no embebe URLs).
    const urlsFotos = [...new Set((ev.items || []).map((it) => it.foto).filter(Boolean))];
    const fotoMap = {};
    await Promise.all(urlsFotos.map(async (u) => { fotoMap[u] = await cargarImagenComoDataURL(u); }));
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 15;
    let y = 20;
    // Salta de página si no caben `need` mm antes del pie.
    const ensureSpace = (need) => { if (y + need > pageH - 16) { doc.addPage(); y = 20; } };

    doc.setFillColor(226, 0, 205);
    doc.rect(0, 0, pageW, 8, 'F');

    dibujarLogoMarca(doc, logo, margin, y);

    doc.setTextColor(28, 25, 23);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('DECOLOUNGE', margin + 21, y + 8);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 113, 108);
    doc.text('Alquiler de mobiliario para eventos', margin + 21, y + 13);

    doc.setFontSize(8);
    doc.setTextColor(120, 113, 108);
    doc.text(tituloDoc(ev), pageW - margin, y + 4, { align: 'right' });
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(28, 25, 23);
    doc.text(`${ev.numeroEvento}-${ev.version}`, pageW - margin, y + 10, { align: 'right' });
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 113, 108);
    doc.text(fmtFecha(ev.fechaCreacion), pageW - margin, y + 15, { align: 'right' });

    y += 22;
    doc.setDrawColor(226, 0, 205);
    doc.setLineWidth(0.8);
    doc.line(margin, y, pageW - margin, y);
    y += 8;

    const docLabel = TIPOS_DOCUMENTO_ID[ev.tipoDocId]?.label || ev.tipoDocId || '—';
    const campos = [
      ['CLIENTE', ev.razonSocial || '—'],
      [docLabel.toUpperCase(), ev.numeroDocId || '—'],
      ['TIPO CLIENTE', ev.tipoCliente || '—'],
      ['CONTACTO', ev.contactoNombre || '—'],
      ['TELÉFONO', ev.contactoTelefono || '—'],
      ['EMAIL', ev.contactoEmail || '—'],
      ['FECHA EVENTO', ev.fechaEvento ? fmtFechaLarga(ev.fechaEvento) : '—'],
      ['HORARIO EVENTO', resumenHorario(ev.horarioEvento)],
      ['TIPO EVENTO', ev.tipoEvento || '—'],
      ['DIRECCIÓN', ev.direccion || '—'],
      ['CIUDAD', ev.ciudad || '—'],
      ['MONTAJE', resumenFechaHora(ev.montaje)],
      ['DESMONTAJE', resumenFechaHora(ev.desmontaje)],
      ['COMERCIAL', ev.comercial || '—'],
      ['FORMA DE PAGO', ev.formaPago || '—']
    ];
    const filasCampos = Math.ceil(campos.length / 2);
    const altoCampos = 6 + filasCampos * 7 + 3;
    doc.setFillColor(250, 250, 249);
    doc.roundedRect(margin, y, pageW - margin * 2, altoCampos, 2, 2, 'F');
    const colW = (pageW - margin * 2) / 2;
    campos.forEach((c, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = margin + 4 + col * colW;
      const yy = y + 6 + row * 7;
      doc.setFontSize(6.5);
      doc.setTextColor(120, 113, 108);
      doc.setFont('helvetica', 'bold');
      doc.text(c[0], x, yy);
      doc.setFontSize(9);
      doc.setTextColor(28, 25, 23);
      doc.setFont('helvetica', 'normal');
      const val = doc.splitTextToSize(String(c[1]), colW - 8);
      doc.text(val[0] || '', x, yy + 3.5);
    });
    y += altoCampos + 6;

    const personasMontaje = (ev.personasMontaje || []).filter((p) => p?.nombre);
    const personasDesmontaje = (ev.personasDesmontaje || []).filter((p) => p?.nombre);
    if (personasMontaje.length > 0 || personasDesmontaje.length > 0) {
      const altoPers = 8 + Math.max(personasMontaje.length, personasDesmontaje.length, 1) * 4 + 4;
      doc.setFillColor(250, 250, 249);
      doc.roundedRect(margin, y, pageW - margin * 2, altoPers, 2, 2, 'F');
      const colPW = (pageW - margin * 2) / 2;
      doc.setFontSize(6.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(120, 113, 108);
      doc.text('RECIBEN EN MONTAJE', margin + 4, y + 5);
      doc.text('ENTREGAN EN DESMONTAJE', margin + 4 + colPW, y + 5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(28, 25, 23);
      personasMontaje.forEach((p, i) => {
        const txt = `${p.nombre}${p.celular ? ` · ${p.celular}` : ''}`;
        const line = doc.splitTextToSize(txt, colPW - 8);
        doc.text(line[0] || '', margin + 4, y + 10 + i * 4);
      });
      personasDesmontaje.forEach((p, i) => {
        const txt = `${p.nombre}${p.celular ? ` · ${p.celular}` : ''}`;
        const line = doc.splitTextToSize(txt, colPW - 8);
        doc.text(line[0] || '', margin + 4 + colPW, y + 10 + i * 4);
      });
      y += altoPers + 6;
    }

    doc.setFillColor(28, 25, 23);
    doc.rect(margin, y, pageW - margin * 2, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('PRODUCTO', margin + 3 + 20, y + 5.5);
    doc.text('CANT', pageW - 70, y + 5.5, { align: 'center' });
    doc.text('DÍAS', pageW - 50, y + 5.5, { align: 'center' });
    doc.text('SUBTOTAL', pageW - margin - 3, y + 5.5, { align: 'right' });
    y += 8;

    const FILA_H = 22;
    const FOTO_S = 18;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(28, 25, 23);
    (ev.items || []).forEach((it, idx) => {
      if (y + FILA_H > 275) { doc.addPage(); y = 20; }

      if (idx % 2 === 0) {
        doc.setFillColor(250, 250, 249);
        doc.rect(margin, y, pageW - margin * 2, FILA_H, 'F');
      }

      const fotoX = margin + 2;
      const fotoY = y + 2;
      let fotoOk = false;
      const fotoData = it.foto ? fotoMap[it.foto] : null;
      if (fotoData && typeof fotoData === 'string' && fotoData.startsWith('data:image')) {
        try {
          const fmt = fotoData.includes('image/png') ? 'PNG' : 'JPEG';
          doc.addImage(fotoData, fmt, fotoX, fotoY, FOTO_S, FOTO_S, undefined, 'FAST');
          fotoOk = true;
        } catch {
          fotoOk = false;
        }
      }
      if (!fotoOk) {
        const esServicio = it.categoria === 'Servicios' || it.codigo === 'SERVICIO' || /transporte/i.test(it.nombre || '');
        if (esServicio) {
          dibujarFurgon(doc, fotoX, fotoY, FOTO_S);
          fotoOk = true;
        }
      }
      if (!fotoOk) {
        doc.setDrawColor(226, 0, 205);
        doc.setLineWidth(0.2);
        doc.roundedRect(fotoX, fotoY, FOTO_S, FOTO_S, 1, 1, 'S');
        doc.setFontSize(6);
        doc.setTextColor(87, 83, 78);
        doc.setFont('helvetica', 'bold');
        const raw = it.nombre || 'Producto';
        const lines = doc.splitTextToSize(raw, FOTO_S - 2);
        const maxLines = Math.min(lines.length, 4);
        const lineH = 2.2;
        const startY = fotoY + FOTO_S / 2 - ((maxLines - 1) * lineH) / 2 + 0.7;
        for (let i = 0; i < maxLines; i++) {
          doc.text(lines[i], fotoX + FOTO_S / 2, startY + i * lineH, { align: 'center' });
        }
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(28, 25, 23);
      }

      const textX = margin + 3 + FOTO_S + 3;
      const nombreLineas = doc.splitTextToSize(it.nombre, 85);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text(nombreLineas.slice(0, 2), textX, y + 6);
      doc.setFontSize(7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(120, 113, 108);
      doc.text(`${it.codigo || ''} · ${it.categoria || ''}`, textX, y + FILA_H - 4);
      doc.setTextColor(28, 25, 23);

      const yCenter = y + FILA_H / 2 + 1;
      doc.setFontSize(9);
      doc.text(String(it.cantidad), pageW - 70, yCenter, { align: 'center' });
      doc.text(String(it.dias), pageW - 50, yCenter, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(money(calcItemTotal(it)), pageW - margin - 3, yCenter, { align: 'right' });
      doc.setFont('helvetica', 'normal');

      y += FILA_H;
    });
    y += 5;

    const llevaIva = aplicaIva(ev);
    const llevaTransp = calcTransporte(ev) > 0;
    const montoDesc = calcDescuentoMonto(ev);
    const llevaDesc = montoDesc > 0;
    const totalesAlto = 14 + (llevaDesc ? 6 : 0) + (llevaTransp ? 6 : 0) + (llevaIva ? 6 : 0) + 8;
    ensureSpace(totalesAlto + 8);
    doc.setFillColor(245, 245, 244);
    doc.roundedRect(pageW - 90, y, 75, totalesAlto, 2, 2, 'F');
    let ty = y + 6;

    doc.setFontSize(9);
    doc.setTextColor(120, 113, 108);
    doc.text('Productos:', pageW - 85, ty);
    doc.setTextColor(28, 25, 23);
    doc.text(money(calcProductos(ev)), pageW - margin - 3, ty, { align: 'right' });

    if (llevaDesc) {
      ty += 6;
      doc.setTextColor(120, 113, 108);
      doc.text(`Descuento ${calcDescuentoPct(ev)}%:`, pageW - 85, ty);
      doc.setTextColor(22, 163, 74);
      doc.text(`-${money(montoDesc)}`, pageW - margin - 3, ty, { align: 'right' });
    }

    if (llevaTransp) {
      ty += 6;
      doc.setTextColor(120, 113, 108);
      doc.text('Transporte:', pageW - 85, ty);
      doc.setTextColor(28, 25, 23);
      doc.text(money(calcTransporte(ev)), pageW - margin - 3, ty, { align: 'right' });
    }

    if (llevaIva) {
      ty += 6;
      doc.setTextColor(120, 113, 108);
      doc.text('IVA 19%:', pageW - 85, ty);
      doc.setTextColor(28, 25, 23);
      doc.text(money(calcIva(ev)), pageW - margin - 3, ty, { align: 'right' });
    }

    ty += 4;
    doc.setDrawColor(28, 25, 23);
    doc.setLineWidth(0.5);
    doc.line(pageW - 85, ty, pageW - margin - 3, ty);

    ty += 6;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(6, 95, 70);
    doc.text('TOTAL:', pageW - 85, ty);
    doc.text(money(calcTotal(ev)), pageW - margin - 3, ty, { align: 'right' });

    y += totalesAlto + 6;

    if (esRemision(ev)) {
      const rHeight = 16;
      ensureSpace(rHeight + 4);
      doc.setFillColor(255, 251, 235);
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, y, pageW - margin * 2, rHeight, 2, 2, 'FD');
      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(146, 64, 14);
      doc.text('IMPORTANTE · DOCUMENTO NO VÁLIDO COMO FACTURA', margin + 3, y + 5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80, 50, 20);
      const legalLines = doc.splitTextToSize(TEXTO_LEGAL_REMISION, pageW - margin * 2 - 6);
      doc.text(legalLines.slice(0, 2), margin + 3, y + 9);
      y += rHeight + 4;
    }

    if (ev.comentarios) {
      const coment = doc.splitTextToSize(ev.comentarios, pageW - margin * 2 - 6);
      const lineH = 4;
      const boxH = 9 + coment.length * lineH + 2;
      ensureSpace(boxH + 4);
      doc.setFillColor(255, 251, 235);
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, y, pageW - margin * 2, boxH, 2, 2, 'FD');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(146, 64, 14);
      doc.text('OBSERVACIONES', margin + 3, y + 5.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(41, 37, 36);
      doc.text(coment, margin + 3, y + 11, { lineHeightFactor: 1.3 });
      y += boxH + 4;
    }

    // POLÍTICAS Y CONDICIONES (sólo en cotización; la remisión tiene su propio texto legal)
    if (!esRemision(ev)) {
      ensureSpace(14);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(28, 25, 23);
      doc.text('POLÍTICAS Y CONDICIONES', margin, y);
      y += 4;
      doc.setDrawColor(226, 0, 205);
      doc.setLineWidth(0.4);
      doc.line(margin, y, pageW - margin, y);
      y += 5;

      POLITICAS_COTIZACION.forEach((p) => {
        const cuerpo = doc.splitTextToSize(p.texto, pageW - margin * 2);
        ensureSpace(5 + cuerpo.length * 3.6 + 4);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(226, 0, 205);
        doc.text(p.titulo, margin, y);
        y += 4;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(41, 37, 36);
        doc.text(cuerpo, margin, y);
        y += cuerpo.length * 3.6 + 4;
      });
    }

    // Barra de marca + pie + número en TODAS las páginas (consistencia).
    const totalPaginas = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPaginas; i++) {
      doc.setPage(i);
      doc.setFillColor(226, 0, 205);
      doc.rect(0, 0, pageW, 8, 'F');
      doc.setFontSize(7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(120, 113, 108);
      doc.text('Decolounge · Bogotá, Colombia · Cotización válida por 15 días · Precios por día de alquiler', pageW / 2, pageH - 8, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text('Gracias por confiar en nosotros', pageW / 2, pageH - 4, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(150, 145, 140);
      doc.text(`Página ${i} de ${totalPaginas}`, pageW - margin, pageH - 4, { align: 'right' });
    }

    const fileName = `Cotizacion_${ev.numeroEvento}-${ev.version}_${(ev.razonSocial || 'cliente').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30)}.pdf`;
    doc.save(fileName);
    return { ok: true };
  } catch (e) {
    console.error('Error generando PDF:', e);
    return { ok: false, error: e?.message || 'No se pudo generar el PDF.' };
  }
}
