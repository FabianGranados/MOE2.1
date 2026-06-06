import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Building2, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Mail, Phone, User } from 'lucide-react';
import { supabase } from '../../data/supabase.js';
import { cambiarPasswordPropia } from '../../data/clienteAcciones.js';

export function MiCuentaView({ currentUser }) {
  const [cliente, setCliente] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cambiando, setCambiando] = useState(false);
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busyPwd, setBusyPwd] = useState(false);

  const guardarPassword = async () => {
    if (pwd.length < 8) { toast.error('La contraseña debe tener al menos 8 caracteres'); return; }
    if (pwd !== pwd2) { toast.error('Las contraseñas no coinciden'); return; }
    setBusyPwd(true);
    const res = await cambiarPasswordPropia(pwd);
    setBusyPwd(false);
    if (!res.ok) { toast.error('No se pudo cambiar', { description: res.error }); return; }
    toast.success('Contraseña actualizada');
    setCambiando(false); setPwd(''); setPwd2(''); setShowPwd(false);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!supabase || !currentUser?.clienteId) { setLoading(false); return; }
      const { data, error } = await supabase
        .from('clientes')
        .select('*')
        .eq('id', currentUser.clienteId)
        .maybeSingle();
      if (mounted) {
        if (error) console.warn('[MiCuenta] error:', error.message);
        setCliente(data || null);
        setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [currentUser?.clienteId]);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Mi cuenta</h1>
        <p className="text-xs text-fg-muted mt-0.5">
          Tus datos registrados en Decolounge. Si algo no está al día, escríbele a tu comercial.
        </p>
      </div>

      {loading ? (
        <div className="card p-6 text-center text-xs text-fg-muted">Cargando...</div>
      ) : !cliente ? (
        <div className="card p-6 text-center">
          <Building2 className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Tu cuenta aún no está vinculada</div>
          <div className="text-xs text-fg-muted">
            Pídele a tu comercial que asocie tu acceso con el cliente correspondiente.
          </div>
        </div>
      ) : (
        <div className="card p-5 space-y-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-1">
              Identidad
            </div>
            <div className="text-sm font-semibold">{cliente.razon_social || '—'}</div>
            <div className="text-[11px] text-fg-muted mt-0.5">
              {cliente.tipo_doc || 'NIT'} {cliente.numero_doc || '—'}
              {cliente.tipo_cliente ? ` · ${cliente.tipo_cliente}` : ''}
            </div>
            {cliente.nombre_comercial && (
              <div className="text-[11px] text-fg-muted mt-0.5">{cliente.nombre_comercial}</div>
            )}
          </div>

          {(cliente.contacto_principal_nombre || cliente.contacto_principal_email || cliente.contacto_principal_telefono) && (
            <div className="border-t border-border pt-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-2">
                Contacto principal
              </div>
              <div className="space-y-1 text-[12px]">
                {cliente.contacto_principal_nombre && (
                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-fg-muted" />
                    {cliente.contacto_principal_nombre}
                  </div>
                )}
                {cliente.contacto_principal_telefono && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-fg-muted" />
                    {cliente.contacto_principal_telefono}
                  </div>
                )}
                {cliente.contacto_principal_email && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-fg-muted" />
                    {cliente.contacto_principal_email}
                  </div>
                )}
              </div>
            </div>
          )}

          {cliente.representante_legal && (
            <div className="border-t border-border pt-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-2">
                Representante legal
              </div>
              <div className="text-[12px]">
                {cliente.representante_legal}
                {cliente.representante_legal_doc ? ` · ${cliente.representante_legal_doc}` : ''}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card p-4 bg-surface-sunken/30">
        <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-2">
          Acceso al portal
        </div>
        <div className="text-[12px]">{currentUser.email}</div>

        {!cambiando ? (
          <button
            onClick={() => setCambiando(true)}
            className="btn-ghost text-[12px] mt-3"
          >
            <KeyRound className="w-3.5 h-3.5" /> Cambiar contraseña
          </button>
        ) : (
          <div className="mt-3 space-y-2 max-w-xs">
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                placeholder="Nueva contraseña (mín. 8)"
                autoComplete="new-password"
                className="input pr-10"
                disabled={busyPwd}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-subtle hover:text-fg"
                aria-label={showPwd ? 'Ocultar' : 'Mostrar'}
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <input
              type={showPwd ? 'text' : 'password'}
              value={pwd2}
              onChange={(e) => setPwd2(e.target.value)}
              placeholder="Repite la contraseña"
              autoComplete="new-password"
              className="input"
              disabled={busyPwd}
              onKeyDown={(e) => e.key === 'Enter' && guardarPassword()}
            />
            <div className="flex gap-2">
              <button
                onClick={() => { setCambiando(false); setPwd(''); setPwd2(''); setShowPwd(false); }}
                className="btn-ghost flex-1 text-[12px]"
                disabled={busyPwd}
              >
                Cancelar
              </button>
              <button onClick={guardarPassword} className="btn-primary flex-1 text-[12px]" disabled={busyPwd}>
                {busyPwd ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                Guardar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
