import { useMemo } from 'react';
import { Ruler } from 'lucide-react';

// Dimensiones disponibles. El usuario elige cuáles aplican por producto.
const DIMS = [
  { key: 'alto',        label: 'Alto' },
  { key: 'ancho',       label: 'Ancho' },
  { key: 'profundidad', label: 'Profundidad' },
  { key: 'diametro',    label: 'Diámetro' }
];

const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

/**
 * Selector de medidas estructuradas (cm). `value` = { alto, ancho,
 * profundidad, diametro } (números o null). Tú eliges qué medidas usar con los
 * chips: al activarlas aparece su campo; al desactivarlas se borran.
 */
export function MedidasSelector({ value = {}, onChange }) {
  // Una dimensión está "activa" si tiene un valor numérico.
  const activas = useMemo(() => {
    const s = {};
    DIMS.forEach((d) => { s[d.key] = value[d.key] != null && value[d.key] !== ''; });
    return s;
  }, [value]);

  const toggle = (key) => {
    if (activas[key]) onChange({ ...value, [key]: null });        // apagar → borra
    else onChange({ ...value, [key]: value[key] ?? 0 });          // prender → muestra el campo
  };
  const setVal = (key, v) => onChange({ ...value, [key]: v === '' ? '' : Number(v) });

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-fg-muted">
        <Ruler className="w-3.5 h-3.5 text-brand" /> ¿Qué medidas tiene? (elige las que apliquen)
      </div>

      {/* Chips para elegir las dimensiones */}
      <div className="flex flex-wrap gap-1.5">
        {DIMS.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => toggle(d.key)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
              activas[d.key]
                ? 'bg-brand text-white border-brand'
                : 'bg-surface text-fg-muted border-border hover:border-border-strong'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* Inputs solo de las dimensiones activas */}
      {DIMS.some((d) => activas[d.key]) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {DIMS.filter((d) => activas[d.key]).map((d) => (
            <label key={d.key} className="block">
              <span className="text-[10px] uppercase tracking-wider font-bold text-fg-subtle">{d.label}</span>
              <div className="relative">
                <input
                  type="number" min="0" step="0.5" inputMode="decimal"
                  value={value[d.key] ?? ''}
                  onChange={(e) => setVal(d.key, e.target.value)}
                  placeholder="0"
                  className="input pr-9"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-fg-subtle">cm</span>
              </div>
            </label>
          ))}
        </div>
      )}

      <div className="text-[10.5px] text-fg-muted">
        Vista: <strong>{formatMedidas(value) || 'sin medidas'}</strong>
      </div>
    </div>
  );
}

// Texto legible de las medidas. Acepta el valor del selector
// ({alto,ancho,profundidad,diametro}) o un producto ({medidaAlto,...}).
export function formatMedidas(m) {
  if (!m) return '';
  const partes = [];
  const d = num(m.diametro ?? m.medidaDiametro);
  const a = num(m.alto ?? m.medidaAlto);
  const an = num(m.ancho ?? m.medidaAncho);
  const p = num(m.profundidad ?? m.medidaProfundidad);
  if (d) partes.push(`Ø ${d}`);
  if (a) partes.push(`alto ${a}`);
  if (an) partes.push(`ancho ${an}`);
  if (p) partes.push(`prof ${p}`);
  return partes.length ? `${partes.join(' · ')} cm` : '';
}
