import {
  Armchair, Box, Boxes, GlassWater, Layers, Lamp,
  Package, Sofa, Sparkles, Table2
} from 'lucide-react';

/**
 * Silla de comedor / banquetes simple, line-art.
 * Lucide no trae una silla sin brazos, así que va custom.
 */
function DiningChair({ size = 24, strokeWidth = 1.75, className = '' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Respaldo (rectángulo vertical) */}
      <path d="M8 3 L8 13" />
      <path d="M16 3 L16 13" />
      <path d="M8 6 L16 6" />
      <path d="M8 9 L16 9" />
      {/* Asiento horizontal */}
      <path d="M6 13 L18 13" />
      {/* Patas */}
      <path d="M8 13 L8 21" />
      <path d="M16 13 L16 21" />
    </svg>
  );
}

/**
 * Mapa de categoría → icono lineal.
 * Si la categoría no está en el mapa, devuelve un genérico (Package).
 */
const MAP = {
  poltronas:          Armchair,
  poltrona:           Armchair,
  puff:               Box,
  sofas:              Sofa,
  sofás:              Sofa,
  sofa:               Sofa,
  mesas:              Table2,
  mesa:               Table2,
  'barras y counter': GlassWater,
  barras:             GlassWater,
  silletería:         DiningChair,
  silleteria:         DiningChair,
  silla:              DiningChair,
  sillas:             DiningChair,
  accesorios:         Sparkles,
  accesorio:          Sparkles,
  separadores:        Layers,
  separador:          Layers,
  'mobiliario lounge': Lamp,
  lounge:             Lamp,
  set:                Boxes,
  sets:               Boxes,
  combo:              Boxes,
  combos:             Boxes
};

function normalize(s) {
  return (s || '').toLowerCase().trim()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')  // strip accents
    .normalize('NFC');
}

/**
 * Renderiza el icono de una categoría con estilo line-art en color brand.
 * Acepta `nombre` (lo busca en el map) o `size` (default 24).
 */
export function CategoryIcon({ nombre, size = 24, className = '', strokeWidth = 1.75 }) {
  const key = normalize(nombre);
  let Icon = MAP[key];
  if (!Icon) {
    // Fuzzy: matchea por contención (ej. "set & combos" → "set").
    // Keys más largos primero para preferir el match más específico.
    const keys = Object.keys(MAP).sort((a, b) => b.length - a.length);
    for (const k of keys) {
      const nk = normalize(k);
      if (key === nk || key.includes(nk) || nk.includes(key)) { Icon = MAP[k]; break; }
    }
  }
  if (!Icon) Icon = Package;
  return <Icon size={size} strokeWidth={strokeWidth} className={className} />;
}
