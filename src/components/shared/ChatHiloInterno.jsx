import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Send } from 'lucide-react';
import { fetchHiloInterno, enviarInterno, marcarLeidosInterno, suscribirInternos } from '../../data/mensajesInternos.js';

function horaCorta(iso) {
  try { return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  catch { return ''; }
}

/** Hilo DM interno entre el usuario actual y `otroId`. Mismo look que ChatHilo. */
export function ChatHiloInterno({ otroId, currentUser, placeholder, fill = false, onLeido }) {
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState('');
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const finRef = useRef(null);
  const cu = currentUser?.id;

  const scrollAbajo = () => setTimeout(() => finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);
  const marcar = () => marcarLeidosInterno(otroId, cu).then(() => onLeido?.());

  useEffect(() => {
    if (!otroId || !cu) { setCargando(false); return undefined; }
    let vivo = true;
    setCargando(true);
    fetchHiloInterno(otroId, cu).then((m) => {
      if (!vivo) return;
      setMensajes(m); setCargando(false); marcar(); scrollAbajo();
    });
    const off = suscribirInternos(cu, (nuevo) => {
      if (nuevo.deId !== otroId) return;
      setMensajes((prev) => (prev.some((x) => x.id === nuevo.id) ? prev : [...prev, nuevo]));
      marcar(); scrollAbajo();
    });
    return () => { vivo = false; off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otroId, cu]);

  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando || !otroId) return;
    setEnviando(true);
    const res = await enviarInterno(otroId, t, currentUser);
    setEnviando(false);
    if (!res.ok) { toast.error('No se pudo enviar', { description: res.error }); return; }
    setTexto('');
    setMensajes((prev) => [...prev, res.data]);
    scrollAbajo();
  };

  return (
    <div className={`flex flex-col border border-border rounded-xl overflow-hidden bg-surface ${fill ? 'h-full' : ''}`}>
      <div className="p-3 space-y-2 overflow-y-auto flex-1 min-h-0" style={fill ? { minHeight: 120 } : { maxHeight: 300, minHeight: 120 }}>
        {cargando ? (
          <div className="text-center text-[11px] text-fg-muted py-6">Cargando…</div>
        ) : mensajes.length === 0 ? (
          <div className="text-center text-[11px] text-fg-muted py-6">Aún no hay mensajes. Escribe el primero 👇</div>
        ) : mensajes.map((m) => {
          const mio = m.deId === cu;
          return (
            <div key={m.id} className={`flex ${mio ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-1.5 ${mio ? 'bg-brand text-white rounded-br-sm' : 'bg-surface-sunken text-fg rounded-bl-sm'}`}>
                <div className="text-[12.5px] whitespace-pre-wrap break-words">{m.texto}</div>
                <div className={`text-[9px] mt-0.5 text-right ${mio ? 'text-white/70' : 'text-fg-subtle'}`}>{horaCorta(m.creadoEn)}</div>
              </div>
            </div>
          );
        })}
        <div ref={finRef} />
      </div>

      <div className="p-2 border-t border-border flex items-end gap-2">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          placeholder={placeholder || 'Escribe un mensaje…'}
          rows={1}
          className="input resize-none flex-1 text-[13px] py-2"
        />
        <button onClick={enviar} disabled={enviando || !texto.trim()} className="btn-primary px-3 py-2">
          {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
