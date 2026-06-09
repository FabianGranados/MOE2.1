import { useEffect, useState } from 'react';
import { Ruler } from 'lucide-react';

// Dimensiones disponibles. El usuario elige cuáles aplican por producto.
const DIMS = [
  { key: 'largo',       label: 'Largo' },
  { key: 'ancho',       label: 'Ancho' },
  { key: 'alto',        label: 'Alto' },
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
  // Qué dimensiones están "activas" (campo visible) se guarda aparte del valor,
  // para que borrar el número NO apague el chip ni esconda el campo.
  const [activas, setActivas] = useState(() => {
    const s = {};
    DIMS.forEach((d) => { s[d.key] = value[d.key] != null && value[d.key] !== ''; });
    return s;
  });

  // Si llega un valor nuevo desde afuera (al abrir un producto con medidas),
  // activamos esas dimensiones (solo agrega, no apaga lo que el usuario abrió).
  useEffect(() => {
    setActivas((prev) => {
      const next = { ...prev };
      let cambio = false;
      DIMS.forEach((d) => {
        if (value[d.key] != null && value[d.key] !== '' && !next[d.key]) { next[d.key] = true; cambio = true; }
      });
      return cambio ? next : prev;
    });
  }, [value]);

  const toggle = (key) => {
    if (activas[key]) {
      setActivas((p) => ({ ...p, [key]: false }));
      onChange({ ...value, [key]: null });          // apagar → borra el valor
    } else {
      setActivas((p) => ({ ...p, [key]: true }));    // prender → muestra el campo vacío
      if (value[key] == null || value[key] === '') onChange({ ...value, [key]: '' });
    }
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
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {DIMS.filter((d) => activas[d.key]).map((d) => (
            <label key={d.key} className="block">
              <span className="text-[10px] uppercase tracking-wider font-bold text-fg-subtle">{d.label} (cm)</span>
              <input
                type="number" min="0" step="0.5" inputMode="decimal"
                value={value[d.key] ?? ''}
                onChange={(e) => setVal(d.key, e.target.value)}
                placeholder="0"
                className="input mt-0.5 tabular-nums"
              />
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
  const l = num(m.largo ?? m.medidaLargo);
  const an = num(m.ancho ?? m.medidaAncho);
  const a = num(m.alto ?? m.medidaAlto);
  const p = num(m.profundidad ?? m.medidaProfundidad);
  if (d) partes.push(`Ø ${d}`);
  if (l) partes.push(`largo ${l}`);
  if (an) partes.push(`ancho ${an}`);
  if (a) partes.push(`alto ${a}`);
  if (p) partes.push(`prof ${p}`);
  return partes.length ? `${partes.join(' · ')} cm` : '';
}
