import {
  Armchair, Box, Coffee, GlassWater, Layers, Lamp,
  Package, Sofa, Sparkles, Table2
} from 'lucide-react';

/**
 * Mapa de categoría → icono lineal de lucide-react.
 * Si la categoría no está en el mapa, devuelve un genérico (Package).
 * El icono se renderiza con stroke y color brand (line-art style).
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
  silletería:         Armchair,
  silleteria:         Armchair,
  silla:              Armchair,
  sillas:             Armchair,
  accesorios:         Sparkles,
  accesorio:          Sparkles,
  separadores:        Layers,
  separador:          Layers,
  'mobiliario lounge': Lamp,
  lounge:             Lamp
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
  // Tambien intenta con la version sin acentos del map keys
  let Icon = MAP[key];
  if (!Icon) {
    // intentar matchear key normalizado vs keys del map normalizados
    for (const k of Object.keys(MAP)) {
      if (normalize(k) === key) { Icon = MAP[k]; break; }
    }
  }
  if (!Icon) Icon = Package;
  return <Icon size={size} strokeWidth={strokeWidth} className={className} />;
}
