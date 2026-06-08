import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { OSForm } from './OSForm.jsx';
import { obtenerPorToken, firmarPorToken } from '../../data/ordenesServicio.js';
import { useTheme } from '../../hooks/useTheme.js';
import { LogoDecolounge } from '../shared/LogoDecolounge.jsx';

/**
 * Página pública /os/firma/:token
 * No requiere login. Usa funciones RPC SECURITY DEFINER para leer y firmar.
 */
export function FirmaOSPublica({ token }) {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [firmadaOk, setFirmadaOk] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const res = await obtenerPorToken(token);
      if (!mounted) return;
      if (!res?.ok) {
        setError(res?.error || 'NO_ENCONTRADA');
      } else {
        setData(res);
      }
      setLoading(false);
    })();
    return () => { mounted = false; };
  }, [token]);

  const onSubmit = async (datos) => {
    const res = await firmarPorToken(token, datos);
    if (res?.ok) {
      setFirmadaOk(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    return res;
  };

  return (
    <div className={`min-h-screen ${theme === 'dark' ? 'dark' : ''} bg-surface-sunken`}>
      <div className="max-w-3xl mx-auto px-4 py-6">
        <Header />

        {loading && <Cargando />}

        {!loading && error && <ErrorView error={error} />}

        {!loading && !error && data && firmadaOk && <Gracias />}

        {!loading && !error && data && !firmadaOk && (
          data.os?.estado === 'firmada' ? (
            <YaFirmada osData={data} />
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              <OSForm
                cotizacion={data.cotizacion}
                items={data.items || []}
                tyc={data.tyc}
                osInicial={normalizarOS(data.os)}
                onSubmit={onSubmit}
              />
            </motion.div>
          )
        )}

        <Footer />
      </div>
    </div>
  );
}

function Header() {
  return (
    <header className="mb-5 flex items-center gap-3">
      <LogoDecolounge size={44} />
      <div>
        <div className="text-sm font-semibold tracking-tight font-serif">Decolounge S.A.S.</div>
        <div className="text-[10px] text-fg-muted uppercase tracking-[0.15em]">Orden de Servicio</div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="mt-10 pt-4 border-t border-border text-[10px] text-fg-subtle text-center space-y-0.5">
      <div>DECOLOUNGE SAS · NIT 901473035-5 · Alquiler de Mobiliario para Eventos</div>
      <div>(+57) 300 3108492 · (+57) 310 8609114 · (+57) 301 6003031</div>
      <div className="pt-1">© Decolounge 2026 — Todos los derechos reservados</div>
    </footer>
  );
}

function Cargando() {
  return (
    <div className="card p-8 text-center">
      <Loader2 className="w-6 h-6 animate-spin mx-auto text-fg-muted mb-2" />
      <div className="text-sm text-fg-muted">Cargando tu Orden de Servicio...</div>
    </div>
  );
}

function ErrorView({ error }) {
  const mensajes = {
    TOKEN_INVALIDO_O_EXPIRADO: 'Este enlace ya expiró o no es válido.',
    OS_NO_ENCONTRADA: 'No encontramos tu Orden de Servicio.',
    COTIZACION_NO_ENCONTRADA: 'No encontramos la cotización asociada.',
    NO_ENCONTRADA: 'No encontramos información para este enlace.'
  };
  return (
    <div className="card p-8 text-center border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10">
      <AlertCircle className="w-10 h-10 mx-auto text-amber-600 dark:text-amber-400 mb-2" />
      <div className="text-sm font-semibold text-amber-900 dark:text-amber-200 mb-1">
        Enlace no disponible
      </div>
      <div className="text-[12px] text-amber-800 dark:text-amber-300">
        {mensajes[error] || mensajes.NO_ENCONTRADA}
      </div>
      <div className="text-[11px] text-amber-800/70 dark:text-amber-300/70 mt-3">
        Comunícate con tu comercial en Decolounge para que te envíen un enlace nuevo.
      </div>
    </div>
  );
}

function Gracias() {
  return (
    <div className="card p-8 text-center border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10">
      <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-600 dark:text-emerald-400 mb-3" />
      <div className="text-lg font-bold text-emerald-900 dark:text-emerald-200 mb-2">
        ¡Orden de Servicio firmada!
      </div>
      <div className="text-[13px] text-emerald-800 dark:text-emerald-300 max-w-md mx-auto">
        Gracias. Recibimos tu firma y los datos finales del evento. Tu comercial los está revisando y te contactará si necesita confirmar algo.
      </div>
      <div className="text-[11px] text-emerald-800/70 dark:text-emerald-300/70 mt-4">
        Puedes cerrar esta página con tranquilidad.
      </div>
    </div>
  );
}

function YaFirmada({ osData }) {
  return (
    <div className="space-y-4">
      <div className="card p-5 border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 mb-1">
          <CheckCircle2 className="w-5 h-5" />
          <strong className="text-sm">Esta Orden de Servicio ya fue firmada</strong>
        </div>
        <div className="text-[12px] text-emerald-800 dark:text-emerald-300">
          Firmada por <strong>{osData.os?.firmado_por_nombre}</strong> el{' '}
          {osData.os?.firmado_en ? new Date(osData.os.firmado_en).toLocaleString('es-CO') : '—'}.
        </div>
        <div className="text-[11px] text-emerald-800/70 dark:text-emerald-300/70 mt-2">
          Si necesitas cambiar algo, comunícate con tu comercial en Decolounge.
        </div>
      </div>

      <OSForm
        cotizacion={osData.cotizacion}
        items={osData.items || []}
        tyc={osData.tyc}
        osInicial={normalizarOS(osData.os)}
        onSubmit={async () => ({ ok: false, error: 'OS_YA_FIRMADA' })}
        readonly
      />
    </div>
  );
}

// La RPC devuelve los campos snake_case del row. Mapeamos a camelCase
// para que el formulario los use sin tocar.
function normalizarOS(row) {
  if (!row) return null;
  return {
    id: row.id,
    estado: row.estado,
    recepcionNombre: row.recepcion_nombre || '',
    recepcionNombre2: row.recepcion_nombre2 || '',
    recepcionTelefono1: row.recepcion_telefono1 || '',
    recepcionTelefono2: row.recepcion_telefono2 || '',
    montajeFecha: row.montaje_fecha || '',
    montajeHorario: row.montaje_horario || '',
    montajeHorarioOtro: row.montaje_horario_otro || '',
    direccion: row.direccion || '',
    barrio: row.barrio || '',
    localidad: row.localidad || '',
    piso: row.piso || '',
    ascensor: row.ascensor == null ? null : !!row.ascensor,
    productosTexto: row.productos_texto || '',
    notasAcceso: row.notas_acceso || '',
    desmontajePersona: row.desmontaje_persona || '',
    desmontajePersona2: row.desmontaje_persona2 || '',
    desmontajeTelefono1: row.desmontaje_telefono1 || '',
    desmontajeTelefono2: row.desmontaje_telefono2 || '',
    desmontajeFecha: row.desmontaje_fecha || '',
    desmontajeHorario: row.desmontaje_horario || '',
    desmontajeHorarioOtro: row.desmontaje_horario_otro || '',
    aceptaTyc: !!row.acepta_tyc,
    aceptaCodeudor: !!row.acepta_codeudor,
    aceptaDatacredito: !!row.acepta_datacredito,
    firmadoPorNombre: row.firmado_por_nombre || '',
    firmadoEn: row.firmado_en
  };
}
