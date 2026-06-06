// =====================================================================
// MOE · Identidad de marca para PDFs (Decolounge)
//
// Fuente única de la paleta y el logo oficial para que TODOS los PDF
// (cotización, remisión, programación, orden de trabajo) se vean iguales.
// =====================================================================

// Paleta Decolounge · magenta de marca #E200CD
export const BRAND = {
  MAGENTA: [226, 0, 205],
  MAGENTA_SOFT: [255, 222, 248], // fondos suaves (observaciones)
  OSCURO: [28, 25, 23],
  GRIS: [120, 113, 108],
  FONDO: [250, 250, 249],
  BLANCO: [255, 255, 255]
};

// Carga el logo oficial como data URL para embeberlo en el PDF.
// Se cachea entre llamadas. Si falla, devuelve null (se usa el fallback).
let _logoCache;
export async function cargarLogoDecolounge() {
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

// Carga una imagen (URL http o data URL) como data URL base64 para embeberla
// en un PDF. jsPDF no puede meter URLs directamente, necesita el base64.
// Cachea por URL. Si falla (p.ej. CORS), devuelve null y el PDF usa el
// placeholder con el nombre del producto.
const _imgCache = new Map();
export async function cargarImagenComoDataURL(url) {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('data:image')) return url;
  if (_imgCache.has(url)) return _imgCache.get(url);
  let result = null;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      result = await new Promise((resolve) => {
        const r = new FileReader();
        r.onloadend = () => resolve(r.result);
        r.onerror = () => resolve(null);
        r.readAsDataURL(blob);
      });
    }
  } catch {
    result = null;
  }
  _imgCache.set(url, result);
  return result;
}

// Dibuja el logo oficial en (x, y). Si no cargó, cae a un cuadro magenta
// con la "D" para no dejar el encabezado vacío.
export function dibujarLogoMarca(doc, logo, x, y, size = 16) {
  if (logo) {
    try {
      doc.addImage(logo, 'PNG', x, y - 1, size, size);
      return;
    } catch {
      /* cae al fallback */
    }
  }
  doc.setFillColor(...BRAND.MAGENTA);
  doc.roundedRect(x, y, 14, 14, 2, 2, 'F');
  doc.setTextColor(...BRAND.BLANCO);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('D', x + 7, y + 10, { align: 'center' });
}
