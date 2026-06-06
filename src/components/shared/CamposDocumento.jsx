import { Fld } from './Fld.jsx';
import { calcularDV } from '../../utils/nit.js';
import { TIPOS_DOCUMENTO } from '../../constants.js';

/**
 * Captura de identidad compartida (mismo flujo para el autorregistro del
 * cliente y para el registro que hace el comercial): tipo de documento +
 * número + dígito de verificación. Si es NIT, el DV se calcula solo.
 *
 * Controlado: recibe { tipoDoc, numeroDoc } y reporta cambios por onChange,
 * incluyendo el `dv` ya calculado para que el padre lo guarde.
 *
 * @param {object}   props
 * @param {string}   props.tipoDoc
 * @param {string}   props.numeroDoc
 * @param {Function} props.onChange  (patch) => void   patch: {tipoDoc?, numeroDoc?, dv?}
 * @param {boolean} [props.disabled]
 * @param {boolean} [props.incluirTipoSelect=true]
 */
export function CamposDocumento({ tipoDoc, numeroDoc, onChange, disabled, incluirTipoSelect = true }) {
  const esNIT = tipoDoc === 'NIT';
  const dv = esNIT ? calcularDV(numeroDoc) : '';

  const cambiarTipo = (t) => onChange({ tipoDoc: t, dv: t === 'NIT' ? calcularDV(numeroDoc) : '' });
  const cambiarNumero = (v) => onChange({ numeroDoc: v, dv: esNIT ? calcularDV(v) : '' });

  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {incluirTipoSelect && (
        <Fld label="Tipo de documento" required>
          <select
            value={tipoDoc || ''}
            onChange={(e) => cambiarTipo(e.target.value)}
            className="input"
            disabled={disabled}
          >
            <option value="">Selecciona…</option>
            {TIPOS_DOCUMENTO.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Fld>
      )}

      {esNIT ? (
        <Fld label="NIT" required>
          <div className="flex gap-2">
            <input
              value={numeroDoc || ''}
              onChange={(e) => cambiarNumero(e.target.value)}
              placeholder="901473603"
              inputMode="numeric"
              className="input flex-1"
              disabled={disabled}
            />
            <input
              value={dv}
              readOnly
              tabIndex={-1}
              placeholder="DV"
              title="Dígito de verificación (calculado automáticamente)"
              className="input w-16 text-center bg-surface-sunken font-mono font-semibold"
            />
          </div>
        </Fld>
      ) : (
        tipoDoc ? (
          <Fld label="Número de documento" required>
            <input
              value={numeroDoc || ''}
              onChange={(e) => cambiarNumero(e.target.value)}
              placeholder="Número"
              className="input"
              disabled={disabled}
            />
          </Fld>
        ) : null
      )}
    </div>
  );
}
