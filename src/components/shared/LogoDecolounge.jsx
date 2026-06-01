/**
 * Logo oficial de Decolounge.
 * Apunta a /public/decolounge-logo.png. Para cambiarlo, reemplaza ese
 * archivo en el repo y todo el sistema lo recoge sin más cambios.
 */
export function LogoDecolounge({ size = 40, className = '', alt = 'Decolounge' }) {
  return (
    <img
      src="/logo_decolounge_transparente.png"
      alt={alt}
      width={size}
      height={size}
      className={`select-none ${className}`}
      draggable={false}
    />
  );
}
