// =====================================================================
// MOE · PDF de la Programación de un carro (logística)
//
// Hoja para el jefe de cuadrilla / conductor con la programación del
// día: vehículo, cuadrilla, hora de citación y la secuencia de
// montajes / desmontajes con cliente, contacto, items y dirección.
// =====================================================================

import { fmtFechaLarga } from '../../utils/format.js';

const cargarJsPDF = () => import('jspdf').then((m) => ({ jsPDF: m.jsPDF || m.default.jsPDF }));

const SERVICIOS = new Set(['transporte', 'montaje', 'desmontaje', 'servicio', 'servicios', 'logistica']);
const TIPO_LABEL = { entrega: 'MONTAJE', recogida: 'DESMONTAJE' };

function hora12(t) {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  const ap = h < 12 ? 'AM' : 'PM';
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m || 0).padStart(2, '0')} ${ap}`;
}

function descItems(ev) {
  return (ev.items || [])
    .filter((it) => !SERVICIOS.has((it.categoria || '').toLowerCase()))
    .map((it) => `${it.cantidad} ${it.nombre}`)
    .join(', ');
}

export async function generarProgramacionPDF({ ruta, paradas, cuadrilla, veh, eventosMap, remisionesMap, fecha }) {
  const { jsPDF } = await cargarJsPDF();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = 0;

  // Banda superior
  doc.setFillColor(225, 29, 72);
  doc.rect(0, 0, pageW, 10, 'F');
  y = 20;

  doc.setTextColor(20, 20, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('PROGRAMACIÓN', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(fmtFechaLarga(fecha), pageW - margin, y, { align: 'right' });
  y += 9;

  // Caja de vehículo + cuadrilla
  doc.setDrawColor(210, 210, 210);
  doc.setFillColor(247, 247, 247);
  doc.roundedRect(margin, y, pageW - margin * 2, 24, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(veh?.placa || '—', margin + 4, y + 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const sub = [veh ? `${veh.marca || ''} ${veh.modelo || ''}`.trim() : '', ruta.horaSalidaEstimada ? `Citación: ${hora12(ruta.horaSalidaEstimada)}` : '']
    .filter(Boolean).join('   ·   ');
  if (sub) doc.text(sub, margin + 4, y + 17);
  const nombres = (cuadrilla?.miembros || []).map((m) => m.nombre).filter(Boolean).join(', ');
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  const cuadTxt = cuadrilla ? `${cuadrilla.nombre}: ${nombres}` : 'Sin cuadrilla asignada';
  doc.text(doc.splitTextToSize(cuadTxt, pageW - margin * 2 - 70), margin + 70, y + 8);
  doc.setTextColor(20, 20, 20);
  y += 30;

  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text('Hacer chequeo diario del vehículo antes de salir.', margin, y);
  doc.setTextColor(20, 20, 20);
  y += 7;

  // Paradas
  paradas.forEach((p, i) => {
    const rem = remisionesMap[p.remisionId];
    const ev = rem ? eventosMap[rem.cotizacionId] : null;
    if (!ev) return;
    const info = p.tipo === 'recogida' ? ev.desmontaje : ev.montaje;
    const cerrada = info?.tipo === 'cerrado';

    if (y > pageH - 35) { doc.addPage(); y = 20; }

    // separador
    doc.setDrawColor(225, 225, 225);
    doc.line(margin, y, pageW - margin, y);
    y += 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    const titulo = `${i + 1}. ${TIPO_LABEL[p.tipo]}${cerrada ? ' · HORA CERRADA' : ''}${info?.hora ? ' · ' + hora12(info.hora) : ''}`;
    if (cerrada) doc.setTextColor(180, 83, 9);
    doc.text(titulo, margin, y);
    doc.setTextColor(20, 20, 20);
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const contacto = [ev.razonSocial, ev.contactoNombre, ev.contactoTelefono].filter(Boolean).join('  ·  ');
    if (contacto) { doc.text(doc.splitTextToSize(contacto, pageW - margin * 2), margin, y); y += 5; }
    const items = descItems(ev);
    if (items) {
      doc.setTextColor(70, 70, 70);
      const lines = doc.splitTextToSize(items, pageW - margin * 2);
      doc.text(lines, margin, y); y += lines.length * 4.5;
      doc.setTextColor(20, 20, 20);
    }
    if (ev.direccion) {
      doc.setFont('helvetica', 'bold');
      doc.text(doc.splitTextToSize(`Dirección: ${ev.direccion}`, pageW - margin * 2), margin, y);
      doc.setFont('helvetica', 'normal');
      y += 5;
    }
    y += 3;
  });

  doc.save(`Programacion_${veh?.placa || 'carro'}_${fecha}.pdf`);
}
