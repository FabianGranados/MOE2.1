// ---------------------------------------------------------------------
// Compresión de imágenes en el navegador (sin dependencias).
// Redimensiona y reencoda a WebP para que las fotos no pesen tanto.
// Si algo falla, devuelve el archivo original (nunca bloquea la subida).
// ---------------------------------------------------------------------

export async function comprimirImagen(file, { maxLado = 1280, calidad = 0.82 } = {}) {
  if (!file || !file.type?.startsWith('image/')) return file;
  // SVG/GIF no se tocan (vector / animación).
  if (/svg|gif/.test(file.type)) return file;
  if (typeof document === 'undefined') return file;

  try {
    const bitmap = await cargarBitmap(file);
    const ladoMax = Math.max(bitmap.width, bitmap.height) || 1;
    const escala = Math.min(1, maxLado / ladoMax);
    const width = Math.max(1, Math.round(bitmap.width * escala));
    const height = Math.max(1, Math.round(bitmap.height * escala));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', calidad));
    if (!blob) return file;
    // Si no redimensionamos y la versión WebP quedó más pesada, deja la original.
    if (escala === 1 && blob.size >= file.size) return file;

    const nombre = (file.name || 'foto').replace(/\.[^.]+$/, '') + '.webp';
    return new File([blob], nombre, { type: 'image/webp' });
  } catch {
    return file;
  }
}

async function cargarBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch { /* fallback abajo */ }
  }
  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
