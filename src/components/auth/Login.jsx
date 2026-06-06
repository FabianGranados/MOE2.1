import { useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { AlertCircle, CheckCircle2, ChevronRight, Eye, EyeOff, KeyRound, Loader2, Mail, Sparkles, UserPlus } from 'lucide-react';
import { Avatar } from '../shared/Avatar.jsx';
import { LogoDecolounge } from '../shared/LogoDecolounge.jsx';
import { Modal } from '../shared/Modal.jsx';
import { RegistroCliente } from './RegistroCliente.jsx';
import { supabaseEnabled } from '../../data/supabase.js';
import { pedirResetPassword } from '../../data/clienteAcciones.js';

// Atajos visibles SOLO en modo demo (localStorage). Cuando MOE corre contra
// Supabase real, las contraseñas reales viven en auth.users y los atajos
// hardcoded sólo confunden, así que se ocultan.
const DEMOS = [
  { rol: 'Gerencia',         email: 'admin@decolounge.com.co',          pass: 'demo1234', color: 'bg-stone-900' },
  { rol: 'Dir. Comercial',   email: 'cordicomercial@decolounge.com.co', pass: 'demo1234', color: 'bg-rose-600' },
  { rol: 'Asesor Comercial', email: 'asesor1@decolounge.com.co',        pass: 'demo1234', color: 'bg-pink-500' }
];

export function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showReset, setShowReset] = useState(false);
  const [showRegistro, setShowRegistro] = useState(false);

  const handleSubmit = async () => {
    if (!email || !password) return;
    setLoading(true);
    setError('');
    const res = await onLogin(email, password);
    if (!res.ok) setError(res.error || 'Error al iniciar sesión');
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-surface-sunken via-surface to-surface-sunken relative overflow-hidden">
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-brand/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-violet-500/10 rounded-full blur-3xl pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-md"
      >
        <div className="text-center mb-8">
          <div className="inline-flex mb-4 shadow-pop rounded-full">
            <LogoDecolounge size={64} />
          </div>
          <h1 className="text-2xl font-serif font-semibold tracking-tight">MOE · Decolounge</h1>
          <p className="text-sm text-fg-muted mt-1">Master Operativo de Eventos</p>
        </div>

        <div className="card p-7 shadow-elev">
          <h2 className="text-lg font-semibold">Bienvenido</h2>
          <p className="text-xs text-fg-muted mb-5">Ingresa con tu correo corporativo</p>

          <div className="space-y-3">
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                placeholder="tu@decolounge.co"
                className="input pl-10"
              />
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
              <input
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                placeholder="••••••••"
                className="input pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-subtle hover:text-fg"
                aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-xs text-red-800 dark:text-red-300"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}

            <button
              onClick={handleSubmit}
              disabled={loading || !email || !password}
              className="btn-dark w-full py-2.5 mt-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (
                <>Iniciar sesión <ChevronRight className="w-4 h-4" /></>
              )}
            </button>

            {supabaseEnabled && (
              <button
                type="button"
                onClick={() => setShowReset(true)}
                className="text-[11px] text-fg-muted hover:text-fg mt-2 mx-auto block transition"
              >
                ¿Olvidaste tu contraseña?
              </button>
            )}
          </div>

          {supabaseEnabled && (
            <div className="mt-5 pt-4 border-t border-border text-center">
              <p className="text-[11px] text-fg-muted mb-2">¿Eres cliente nuevo?</p>
              <button
                type="button"
                onClick={() => setShowRegistro(true)}
                className="btn-ghost w-full text-[12px]"
              >
                <UserPlus className="w-4 h-4" /> Crear cuenta
              </button>
            </div>
          )}
        </div>

        <ModalOlvideContrasena
          open={showReset}
          onClose={() => setShowReset(false)}
          emailInicial={email}
        />

        <RegistroCliente open={showRegistro} onClose={() => setShowRegistro(false)} />

        {!supabaseEnabled && (
          <div className="mt-5 card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-[11px] font-semibold text-fg-muted">Acceso rápido (demo)</span>
            </div>
            <div className="p-2">
              {DEMOS.map((u) => (
                <button
                  key={u.email}
                  onClick={() => {
                    setEmail(u.email);
                    setPassword(u.pass);
                  }}
                  className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-surface-sunken text-left transition"
                >
                  <Avatar name={u.rol} size="sm" color={u.color} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-fg">{u.rol}</div>
                    <div className="text-[10px] text-fg-subtle font-mono">{u.email}</div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-fg-subtle" />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="text-center mt-5 text-[10px] text-fg-subtle">
          v1.0 · Protegido por Decolounge
        </div>
      </motion.div>
    </div>
  );
}

function ModalOlvideContrasena({ open, onClose, emailInicial }) {
  const [email, setEmail] = useState(emailInicial || '');
  const [busy, setBusy] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [err, setErr] = useState('');

  const handleClose = () => {
    setEmail(emailInicial || '');
    setBusy(false);
    setEnviado(false);
    setErr('');
    onClose();
  };

  const handleSubmit = async () => {
    setErr('');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErr('Ingresa un correo válido');
      return;
    }
    setBusy(true);
    const res = await pedirResetPassword(email);
    setBusy(false);
    if (!res?.ok) {
      setErr(res?.error || 'No se pudo enviar el correo');
      return;
    }
    setEnviado(true);
    toast.success('Correo enviado', { description: 'Revisa tu bandeja de entrada.' });
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="sm"
      title={
        <span className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-brand" /> Restablecer contraseña
        </span>
      }
    >
      {!enviado ? (
        <div className="space-y-3 p-1">
          <p className="text-[12px] text-fg-muted">
            Ingresa tu correo y te enviaremos un enlace para crear una nueva contraseña.
          </p>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
            className="input"
            disabled={busy}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          />
          {err && (
            <div className="text-[11px] text-red-600 dark:text-red-400">{err}</div>
          )}
          <div className="flex gap-2 pt-1">
            <button onClick={handleClose} className="btn-ghost flex-1" disabled={busy}>
              Cancelar
            </button>
            <button onClick={handleSubmit} className="btn-primary flex-1" disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
              Enviar enlace
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 p-1">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5" />
            <strong className="text-sm">Correo enviado</strong>
          </div>
          <p className="text-[12px] text-fg-muted">
            Si el correo <strong>{email}</strong> está registrado, recibirás en unos
            minutos un enlace para restablecer tu contraseña. Revisa también la carpeta
            de spam.
          </p>
          <button onClick={handleClose} className="btn-primary w-full">
            Entendido
          </button>
        </div>
      )}
    </Modal>
  );
}
