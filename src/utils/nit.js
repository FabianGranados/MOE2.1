// =====================================================================
// MOE · Dígito de verificación del NIT (algoritmo oficial DIAN, Colombia)
// =====================================================================

/**
 * Calcula el dígito de verificación (DV) de un NIT colombiano.
 * Recibe el número base (con o sin separadores) y devuelve un solo dígito
 * como string, o '' si no hay número válido.
 *
 *   calcularDV('901473603') === '9'
 */
export function calcularDV(nitBase) {
  const s = String(nitBase || '').replace(/\D/g, '');
  if (!s) return '';
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  let suma = 0;
  for (let i = 0; i < s.length; i++) {
    suma += parseInt(s[s.length - 1 - i], 10) * pesos[i];
  }
  const r = suma % 11;
  return r > 1 ? String(11 - r) : String(r);
}
