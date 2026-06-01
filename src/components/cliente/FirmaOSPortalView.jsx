import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { OSForm } from '../os/OSForm.jsx';
import { fetchByCotizacion, firmarComoUsuario } from '../../data/ordenesServicio.js';
import { supabase } from '../../data/supabase.js';

/**
 * Vista que envuelve OSForm dentro del portal del cliente (logueado).
 * Carga la OS, los items y los T&C vigentes; firma usando RLS directa
 * (no usa el token público — el cliente está logueado).
 */
export function FirmaOSPortalView({ evento, currentUser, onBack, onFirmada }) {
  const [loading, setLoading] = useState(true);
  const [os, setOs] = useState(null);
  const [items, setItems] = useState([]);
  const [tyc, setTyc] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        // Cargar OS de esta cotización
        const osActual = await fetchByCotizacion(evento.id, evento.version || 1);
        if (!mounted) return;
        if (!osActual) {
          setError('Tu comercial todavía no ha generado tu Orden de Servicio. Cuando esté lista te aparecerá acá.');
          setLoading(false);
          return;
        }
        setOs(osActual);

        // Cargar items para pre-llenar productos
        const { data: itemsData } = await supabase
          .from('cotizacion_items')
          .select('nombre, cantidad, dias')
          .eq('cotizacion_id', evento.id);
        if (mounted) setItems(itemsData || []);

        // Cargar T&C vigentes
        const { data: tycData } = await supabase
          .from('terminos_condiciones')
          .select('id, version, texto')
          .eq('vigente', true)
          .maybeSingle();
        if (mounted) setTyc(tycData || null);
      } catch (e) {
        console.warn('[FirmaOSPortalView]', e);
        if (mounted) setError('No pudimos cargar tu Orden de Servicio. Reintenta más tarde.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [evento.id, evento.version]);

  const onSubmit = async (datos) => {
    const res = await firmarComoUsuario(os.id, datos, currentUser);
    if (res?.ok) {
      toast.success('¡Orden de Servicio firmada!', {
        description: 'Decolounge recibió tu firma. Tu comercial revisará los datos.'
      });
      if (onFirmada) onFirmada(res.data);
    }
    return res;
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={onBack} className="btn-icon flex-shrink-0">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight truncate">
            Firmar Orden de Servicio
          </h1>
          <p className="text-xs text-fg-muted mt-0.5">
            Cotización {evento.numeroEvento}-{evento.version}
          </p>
        </div>
      </div>

      {loading && (
        <div className="card p-8 text-center">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-fg-muted mb-2" />
          <div className="text-sm text-fg-muted">Cargando tu Orden de Servicio...</div>
        </div>
      )}

      {!loading && error && (
        <div className="card p-8 text-center border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10">
          <div className="text-sm text-amber-900 dark:text-amber-200">{error}</div>
        </div>
      )}

      {!loading && !error && os && os.estado === 'firmada' && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div className="card p-5 border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 mb-4">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5" />
              <strong className="text-sm">Esta Orden de Servicio ya fue firmada</strong>
            </div>
            <div className="text-[12px] text-emerald-800 dark:text-emerald-300 mt-1">
              Firmada por <strong>{os.firmadoPorNombre}</strong> el{' '}
              {os.firmadoEn ? new Date(os.firmadoEn).toLocaleString('es-CO') : '—'}.
            </div>
          </div>
          <OSForm
            cotizacion={cotizacionShape(evento)}
            items={items}
            tyc={tyc}
            osInicial={os}
            onSubmit={async () => ({ ok: false, error: 'OS_YA_FIRMADA' })}
            readonly
          />
        </motion.div>
      )}

      {!loading && !error && os && os.estado === 'pendiente_llenar' && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          <OSForm
            cotizacion={cotizacionShape(evento)}
            items={items}
            tyc={tyc}
            osInicial={os}
            onSubmit={onSubmit}
          />
        </motion.div>
      )}
    </div>
  );
}

// El OSForm acepta tanto el shape camelCase del adapter como el snake_case
// del RPC público. Acá normalizamos el evento (camelCase del adapter) a un
// objeto que el header de OSForm entiende.
function cotizacionShape(evento) {
  return {
    numero: evento.numeroEvento,
    version: evento.version,
    razon_social: evento.razonSocial,
    tipo_doc_id: evento.tipoDocId,
    numero_doc_id: evento.numeroDocId,
    tipo_evento: evento.tipoEvento,
    fecha_evento: evento.fechaEvento,
    direccion: evento.direccion,
    montaje: evento.montaje,
    desmontaje: evento.desmontaje
  };
}
