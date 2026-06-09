import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, MessageCircle, Send } from 'lucide-react';
import { fetchHilo, enviarMensaje, marcarLeidos, suscribirHilo } from '../../data/mensajes.js';

function horaCorta(iso) {
  try {
    return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

/**
 * Hilo de chat estilo WhatsApp para un par (comercial, cliente). UNA sola
 * conversación sin importar la cotización. En vivo vía Supabase Realtime;
 * marca leídos al abrir y al recibir.
 *
 * Props:
 *  - comercialId, clienteEmail: definen el hilo.
 *  - currentUser: para denormalizar autor y saber qué mensajes son míos.
 *  - canal: 'cliente' (default) | 'interno'.
 *  - titulo, placeholder: textos.
 *  - alturaMax: alto máximo de la zona de mensajes (px).
 *  - onLeido: callback opcional cuando se marcan leídos (refresca badges).
 */
export function ChatHilo({
  comercialId, clienteEmail, currentUser, canal = 'cliente', area = 'comercial',
  placeholder, titulo = 'Mensajes', alturaMax = 300, fill = false, onLeido
}) {
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState('');
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const finRef = useRef(null);

  const scrollAbajo = () => setTimeout(() => finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);
  const marcar = () => marcarLeidos({ comercialId, clienteEmail, area, canal }, currentUser).then(() => onLeido?.());

  const habilitado = !!clienteEmail && (area === 'contabilidad' || !!comercialId);

  useEffect(() => {
    if (!habilitado) { setCargando(false); return undefined; }
    let vivo = true;
    setCargando(true);
    fetchHilo(comercialId, clienteEmail, area, canal).then((m) => {
      if (!vivo) return;
      setMensajes(m);
      setCargando(false);
      marcar();
      scrollAbajo();
    });
    const off = suscribirHilo(comercialId, clienteEmail, area, canal, (nuevo) => {
      setMensajes((prev) => (prev.some((x) => x.id === nuevo.id) ? prev : [...prev, nuevo]));
      if (nuevo.autorId !== currentUser?.id) marcar();
      scrollAbajo();
    });
    return () => { vivo = false; off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comercialId, clienteEmail, area, canal]);

  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando || !habilitado) return;
    setEnviando(true);
    const res = await enviarMensaje({ comercialId, clienteEmail, area, canal, texto: t }, currentUser);
    setEnviando(false);
    if (!res.ok) { toast.error('No se pudo enviar', { description: res.error }); return; }
    setTexto('');
    setMensajes((prev) => (prev.some((x) => x.id === res.data.id) ? prev : [...prev, res.data]));
    scrollAbajo();
  };

  return (
    <div className={`flex flex-col border border-border rounded-xl overflow-hidden bg-surface ${fill ? 'h-full' : ''}`}>
      {titulo && (
        <div className="px-3 py-2 border-b border-border flex items-center gap-2 bg-surface-sunken/50">
          <MessageCircle className="w-4 h-4 text-brand" />
          <span className="text-[12px] font-semibold">{titulo}</span>
        </div>
      )}

      <div className="p-3 space-y-2 overflow-y-auto flex-1 min-h-0" style={fill ? { minHeight: 120 } : { maxHeight: alturaMax, minHeight: 120 }}>
        {!habilitado ? (
          <div className="text-center text-[11px] text-fg-muted py-6">
            Aún no hay una conversación disponible.
          </div>
        ) : cargando ? (
          <div className="text-center text-[11px] text-fg-muted py-6">Cargando…</div>
        ) : mensajes.length === 0 ? (
          <div className="text-center text-[11px] text-fg-muted py-6">
            Aún no hay mensajes. Escribe el primero 👇
          </div>
        ) : (
          mensajes.map((m) => {
            const mio = m.autorId === currentUser?.id;
            return (
              <div key={m.id} className={`flex ${mio ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-1.5 ${mio ? 'bg-brand text-white rounded-br-sm' : 'bg-surface-sunken text-fg rounded-bl-sm'}`}>
                  {!mio && m.autorNombre && (
                    <div className="text-[10px] font-semibold opacity-70 mb-0.5">{m.autorNombre}</div>
                  )}
                  <div className="text-[12.5px] whitespace-pre-wrap break-words">{m.texto}</div>
                  <div className={`text-[9px] mt-0.5 text-right ${mio ? 'text-white/70' : 'text-fg-subtle'}`}>{horaCorta(m.creadoEn)}</div>
                </div>
              </div>
            );
          })
        )}
        <div ref={finRef} />
      </div>

      <div className="p-2 border-t border-border flex items-end gap-2">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          placeholder={placeholder || 'Escribe un mensaje…'}
          rows={1}
          disabled={!habilitado}
          className="input resize-none flex-1 text-[13px] py-2"
        />
        <button onClick={enviar} disabled={enviando || !texto.trim() || !habilitado} className="btn-primary px-3 py-2">
          {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
