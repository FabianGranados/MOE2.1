import { Sparkles } from 'lucide-react';

// Temas de color para las promociones. clase de degradado + color de texto.
export const PROMO_TEMAS = {
  magenta: { grad: 'from-fuchsia-600 to-pink-500',   texto: 'text-white',      badge: 'bg-white/20 text-white' },
  dorado:  { grad: 'from-amber-400 to-yellow-300',   texto: 'text-stone-900',  badge: 'bg-black/15 text-stone-900' },
  verde:   { grad: 'from-emerald-600 to-teal-500',   texto: 'text-white',      badge: 'bg-white/20 text-white' },
  azul:    { grad: 'from-blue-600 to-indigo-500',    texto: 'text-white',      badge: 'bg-white/20 text-white' },
  morado:  { grad: 'from-violet-600 to-purple-500',  texto: 'text-white',      badge: 'bg-white/20 text-white' },
  oscuro:  { grad: 'from-stone-800 to-stone-900',    texto: 'text-white',      badge: 'bg-white/15 text-white' }
};

export const PROMO_TAMANOS = [
  { key: 'normal',     label: 'Normal',     hint: 'Banner estándar' },
  { key: 'alta',       label: 'Alta',       hint: 'Más alta, tipo Instagram' },
  { key: 'extra_alta', label: 'Extra alta', hint: 'Máximo protagonismo' }
];

export function PromoBanner({ promo, compact = false }) {
  const tema = PROMO_TEMAS[promo.color] || PROMO_TEMAS.magenta;
  const tamano = promo.tamano || 'normal';
  const tall = tamano !== 'normal';

  const altura = {
    normal: '',
    alta: compact ? 'min-h-[180px]' : 'min-h-[300px]',
    extra_alta: compact ? 'min-h-[240px]' : 'min-h-[440px]'
  }[tamano];

  const textoBlanco = !!promo.imagenUrl || tall;  // sobre imagen/poster siempre blanco

  return (
    <div className={`relative overflow-hidden rounded-2xl shadow-sm bg-gradient-to-br ${tema.grad} ${tema.texto} ${altura} flex flex-col ${tall ? 'justify-end' : ''}`}>
      {promo.imagenUrl && (
        <>
          <img src={promo.imagenUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
          <div className={`absolute inset-0 ${tall ? 'bg-gradient-to-t from-black/75 via-black/25 to-black/5' : 'bg-gradient-to-br from-black/55 to-black/25'}`} />
        </>
      )}
      {/* Poster oscuro sin imagen: degradado al pie para que el texto resalte */}
      {!promo.imagenUrl && tall && (
        <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
      )}

      <div className={`relative ${compact ? 'p-3' : 'p-4'}`}>
        {promo.etiqueta && (
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full mb-2 ${textoBlanco ? 'bg-white/25 text-white' : tema.badge}`}>
            <Sparkles className="w-2.5 h-2.5" /> {promo.etiqueta}
          </span>
        )}
        <div className={`font-serif font-semibold leading-tight ${compact ? 'text-[15px]' : tall ? 'text-xl' : 'text-lg'} ${textoBlanco ? 'text-white' : ''}`}>
          {promo.titulo}
        </div>
        {promo.descripcion && (
          <p className={`mt-1 leading-snug ${compact ? 'text-[11px]' : 'text-xs'} ${textoBlanco ? 'text-white/85' : 'opacity-90'}`}>
            {promo.descripcion}
          </p>
        )}
        {promo.ctaTexto && (
          <div className={`mt-2.5 inline-block text-[11px] font-bold px-3 py-1.5 rounded-full ${textoBlanco ? 'bg-white text-stone-900' : 'bg-white/90 text-stone-900'}`}>
            {promo.ctaTexto}
          </div>
        )}
      </div>
    </div>
  );
}
