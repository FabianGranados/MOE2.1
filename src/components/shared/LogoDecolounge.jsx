/**
 * Logo oficial de Decolounge.
 * Por ahora usa el SVG en /public/decolounge-logo.svg (placeholder con
 * los colores oficiales). Cuando se suba el logo PNG/SVG oficial al
 * mismo path, todo el sistema lo recoge sin más cambios.
 */
export function LogoDecolounge({ size = 40, className = '', alt = 'Decolounge' }) {
  return (
    <img
      src="/decolounge-logo.svg"
      alt={alt}
      width={size}
      height={size}
      className={`select-none ${className}`}
      draggable={false}
    />
  );
}
