// =====================================================================
// MOE · PDF de la Programación de un carro (logística)
//
// Hoja para el jefe de cuadrilla / conductor con la programación del
// día: vehículo, cuadrilla, hora de citación y la secuencia de
// montajes / desmontajes con cliente, contacto, items y dirección.
// Diseño simple con identidad Decolounge (banda + logo + colores).
// =====================================================================

import { fmtFechaLarga } from '../../utils/format.js';

const cargarJsPDF = () => import('jspdf').then((m) => ({ jsPDF: m.jsPDF || m.default.jsPDF }));

const SERVICIOS = new Set(['transporte', 'montaje', 'desmontaje', 'servicio', 'servicios', 'logistica']);
const TIPO_LABEL = { entrega: 'MONTAJE', recogida: 'DESMONTAJE' };

// Paleta Decolounge (magenta de marca #E200CD)
const MAGENTA = [226, 0, 205];
const OSCURO = [28, 25, 23];
const GRIS = [120, 113, 108];
const FONDO = [250, 250, 249];
const MAGENTA_SOFT = [255, 222, 248]; // brand-soft, fondo de observaciones

// Carga el logo oficial como data URL para embeberlo en el PDF.
// Se cachea entre llamadas. Si falla, devuelve null (header usa fallback).
let _logoCache;
async function cargarLogo() {
  if (_logoCache !== undefined) return _logoCache;
  try {
    const res = await fetch('/logo_decolounge_transparente.png');
    const blob = await res.blob();
    _logoCache = await new Promise((resolve) => {
      const r = new FileReader();
      r.onloadend = () => resolve(r.result);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    _logoCache = null;
  }
  return _logoCache;
}

function hora12(t) {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  const ap = h < 12 ? 'AM' : 'PM';
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m || 0).padStart(2, '0')} ${ap}`;
}

function itemsMobiliario(ev) {
  return (ev.items || []).filter((it) => it.nombre && !SERVICIOS.has((it.categoria || '').toLowerCase()));
}

export async function generarProgramacionPDF({ ruta, paradas, cuadrilla, extraPersonal = [], veh, eventosMap, remisionesMap, fecha }) {
  const { jsPDF } = await cargarJsPDF();
  const logo = await cargarLogo();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = 20;

  const nuevaPaginaSiHaceFalta = (alto) => {
    if (y + alto > pageH - 15) { doc.addPage(); y = 20; }
  };

  // ---- Encabezado con identidad Decolounge ----
  doc.setFillColor(...MAGENTA);
  doc.rect(0, 0, pageW, 8, 'F');

  if (logo) {
    doc.addImage(logo, 'PNG', margin, y - 1, 16, 16);
  } else {
    // Fallback si el logo no cargó
    doc.setFillColor(...MAGENTA);
    doc.roundedRect(margin, y, 14, 14, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('D', margin + 7, y + 10, { align: 'center' });
  }

  doc.setTextColor(...OSCURO);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('DECOLOUNGE', margin + 21, y + 7);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...GRIS);
  doc.text('Programación de logística', margin + 21, y + 12);

  doc.setFontSize(8);
  doc.text('PROGRAMACIÓN', pageW - margin, y + 4, { align: 'right' });
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...OSCURO);
  doc.text(fmtFechaLarga(fecha), pageW - margin, y + 10, { align: 'right' });

  y += 22;
  doc.setDrawColor(...MAGENTA);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageW - margin, y);
  y += 7;

  // ---- Caja vehículo + cuadrilla ----
  const nombres = (cuadrilla?.miembros || []).map((m) => m.nombre).filter(Boolean).join(', ');
  let cuadTxt = cuadrilla ? `${cuadrilla.nombre}: ${nombres}` : 'Sin cuadrilla asignada';
  if (extraPersonal && extraPersonal.length) cuadTxt += `\nPersonal: ${extraPersonal.join(', ')}`;
  const cuadLines = doc.splitTextToSize(cuadTxt, pageW - margin * 2 - 75);
  const cajaH = Math.max(22, 12 + cuadLines.length * 4);

  doc.setFillColor(...FONDO);
  doc.setDrawColor(220, 218, 216);
  doc.roundedRect(margin, y, pageW - margin * 2, cajaH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...OSCURO);
  doc.text(veh?.placa || '—', margin + 5, y + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  const sub = [veh ? `${veh.marca || ''} ${veh.modelo || ''}`.trim() : '', ruta.horaSalidaEstimada ? `Citación ${hora12(ruta.horaSalidaEstimada)}` : '']
    .filter(Boolean).join('   ·   ');
  if (sub) doc.text(sub, margin + 5, y + 18);
  doc.setFontSize(9);
  doc.setTextColor(...OSCURO);
  doc.text(cuadLines, margin + 75, y + 8);
  y += cajaH + 5;

  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  doc.text('Hacer chequeo diario del vehículo antes de salir.', margin, y);
  doc.setTextColor(...OSCURO);
  y += 7;

  // ---- Paradas ----
  paradas.forEach((p, i) => {
    const rem = remisionesMap[p.remisionId];
    const ev = rem ? eventosMap[rem.cotizacionId] : null;
    if (!ev) return;
    const info = p.tipo === 'recogida' ? ev.desmontaje : ev.montaje;
    const cerrada = info?.tipo === 'cerrado';
    const items = itemsMobiliario(ev);

    nuevaPaginaSiHaceFalta(24 + items.length * 4.5);

    // Título de la parada (chip magenta con el número)
    doc.setFillColor(...MAGENTA);
    doc.circle(margin + 2.5, y - 1, 2.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(String(i + 1), margin + 2.5, y + 0.3, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(cerrada ? 180 : OSCURO[0], cerrada ? 83 : OSCURO[1], cerrada ? 9 : OSCURO[2]);
    const titulo = `${TIPO_LABEL[p.tipo]}${cerrada ? ' · HORA CERRADA' : ''}${info?.hora ? ' · ' + hora12(info.hora) : ''}`;
    doc.text(titulo, margin + 7, y + 1);
    doc.setTextColor(...OSCURO);
    y += 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(doc.splitTextToSize(ev.razonSocial || 'Sin cliente', pageW - margin * 2), margin + 7, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    const contacto = [ev.contactoNombre, ev.contactoTelefono].filter(Boolean).join('  ·  ');
    if (contacto) { doc.text(contacto, margin + 7, y); y += 4.5; }
    if (ev.direccion) {
      doc.setTextColor(...OSCURO);
      doc.setFont('helvetica', 'bold');
      // Sin emoji: Helvetica (fuente estándar de jsPDF) no tiene glifos de emoji
      // y los renderiza como bytes basura (ej. "Ø=ÜÍ"). Usamos un rótulo de texto.
      doc.text(doc.splitTextToSize(`Dirección: ${ev.direccion}`, pageW - margin * 2 - 7), margin + 7, y);
      doc.setFont('helvetica', 'normal');
      y += 5;
    }

    // Mobiliario en lista vertical
    doc.setTextColor(...OSCURO);
    doc.setFontSize(9);
    if (items.length === 0) {
      doc.setTextColor(...GRIS);
      doc.text('Sin mobiliario listado', margin + 7, y); y += 4.5;
      doc.setTextColor(...OSCURO);
    } else {
      items.forEach((it) => {
        nuevaPaginaSiHaceFalta(5);
        doc.text(`•  ${it.cantidad}  ${it.nombre}`, margin + 9, y);
        y += 4.5;
      });
    }
    y += 4;
  });

  // ---- Observaciones de la cuadrilla (justo debajo de la programación) ----
  const notas = (ruta.notas || '').trim();
  if (notas) {
    doc.setFontSize(10);
    const notasLines = doc.splitTextToSize(notas, pageW - margin * 2 - 10);
    const boxH = 11 + notasLines.length * 5;
    y += 2;
    nuevaPaginaSiHaceFalta(boxH);
    doc.setFillColor(...MAGENTA_SOFT);
    doc.setDrawColor(...MAGENTA);
    doc.setLineWidth(0.4);
    doc.roundedRect(margin, y, pageW - margin * 2, boxH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...MAGENTA);
    doc.text('OBSERVACIONES', margin + 5, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...OSCURO);
    doc.text(notasLines, margin + 5, y + 12);
    y += boxH + 4;
  }

  doc.save(`Programacion_${veh?.placa || 'carro'}_${fecha}.pdf`);
}
