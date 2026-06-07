import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Fila con scroll horizontal + flechas ‹ › que aparecen solo cuando hay más
 * contenido del que cabe. Pensado para gente que no entiende que una barra se
 * arrastra: las flechas hacen evidente que se puede navegar de lado.
 *
 * El contenido va como children (normalmente un contenedor flex con items
 * `flex-shrink-0`). `className` se aplica al contenedor con scroll.
 */
export function ScrollRow({ children, className = '', step = 260 }) {
  const ref = useRef(null);
  const [izq, setIzq] = useState(false);
  const [der, setDer] = useState(false);

  const calc = () => {
    const el = ref.current;
    if (!el) return;
    setIzq(el.scrollLeft > 4);
    setDer(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    calc();
    const el = ref.current;
    if (!el) return undefined;
    el.addEventListener('scroll', calc, { passive: true });
    window.addEventListener('resize', calc);
    return () => {
      el.removeEventListener('scroll', calc);
      window.removeEventListener('resize', calc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recalcula cuando cambian los hijos (cambió el filtro, llegó el catálogo…).
  useEffect(() => { calc(); });

  const mover = (dir) => ref.current?.scrollBy({ left: dir * step, behavior: 'smooth' });

  const Flecha = ({ lado, Icon }) => (
    <button
      type="button"
      onClick={() => mover(lado === 'izq' ? -1 : 1)}
      aria-label={lado === 'izq' ? 'Ver anteriores' : 'Ver siguientes'}
      className={`absolute ${lado === 'izq' ? 'left-0' : 'right-0'} top-1/2 -translate-y-1/2 z-10 w-8 h-8 flex items-center justify-center rounded-full bg-white shadow-md ring-1 ring-stone-200 text-stone-600 hover:bg-stone-50 active:scale-90 transition`}
    >
      <Icon className="w-4 h-4" />
    </button>
  );

  return (
    <div className="relative">
      {izq && <Flecha lado="izq" Icon={ChevronLeft} />}
      <div ref={ref} className={`overflow-x-auto scrollbar-thin ${className}`}>
        {children}
      </div>
      {der && <Flecha lado="der" Icon={ChevronRight} />}
    </div>
  );
}
