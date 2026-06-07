import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Users, UserPlus, Search, KeyRound, Pencil, Power, Copy, Check } from 'lucide-react';
import { PageHeader } from '../shared/PageHeader.jsx';
import { EmptyState } from '../shared/EmptyState.jsx';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputEmail, InputTel } from '../shared/Inputs.jsx';
import { ROLES } from '../../constants.js';
import {
  fetchUsuarios, crearUsuario, actualizarUsuario, setActivoUsuario, resetPasswordUsuario, mensajeError
} from '../../data/usuarios.js';

const ROLES_DIRCOM = ['direccion_comercial', 'asesor_comercial'];
// Roles de equipo que puede asignar la Gerencia (clientes se gestionan aparte).
const ROLES_EQUIPO = Object.keys(ROLES).filter((r) => r !== 'cliente');

function genPassword() {
  const base = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 10 }, () => base[Math.floor(Math.random() * base.length)]).join('');
}

export function UsuariosView({ currentUser }) {
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null); // { tipo:'crear'|'editar'|'clave', usuario? }
  const [busy, setBusy] = useState(false);

  const esGerencia = currentUser.rol === 'gerencia_general';
  const rolesAsignables = esGerencia ? ROLES_EQUIPO : ROLES_DIRCOM;

  // ¿Sobre qué usuarios puede actuar este director?
  const puedeGestionar = (u) =>
    esGerencia ? true : ROLES_DIRCOM.includes(u.role_id);

  const recargar = async () => {
    setLoading(true);
    const data = await fetchUsuarios();
    setUsuarios(data.filter((u) => u.role_id !== 'cliente'));
    setLoading(false);
  };
  useEffect(() => { recargar(); }, []);

  const filtrados = useMemo(() => {
    const q = search.trim().toLowerCase();
    return usuarios.filter((u) =>
      !q || u.nombre.toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q) || (u.alias || '').toLowerCase().includes(q)
    );
  }, [usuarios, search]);

  const handleResultado = (res, okMsg) => {
    if (res?.ok) { toast.success(okMsg); setModal(null); recargar(); }
    else toast.error(mensajeError(res?.error));
  };

  const guardarCrear = async (datos) => {
    setBusy(true);
    const res = await crearUsuario(datos);
    setBusy(false);
    handleResultado(res, 'Usuario creado.');
  };
  const guardarEditar = async (datos) => {
    setBusy(true);
    const res = await actualizarUsuario(datos);
    setBusy(false);
    handleResultado(res, 'Usuario actualizado.');
  };
  const guardarClave = async (id, password) => {
    setBusy(true);
    const res = await resetPasswordUsuario(id, password);
    setBusy(false);
    handleResultado(res, 'Contraseña actualizada.');
  };
  const toggleActivo = async (u) => {
    const res = await setActivoUsuario(u.id, !u.activo);
    if (res?.ok) { toast.success(u.activo ? 'Usuario desactivado.' : 'Usuario activado.'); recargar(); }
    else toast.error(mensajeError(res?.error));
  };

  return (
    <div>
      <PageHeader
        eyebrow={<><Users className="w-3 h-3" /> {esGerencia ? 'Gerencia' : 'Dirección Comercial'}</>}
        title="Gestión de usuarios"
        subtitle={esGerencia ? 'Crea y administra las cuentas del equipo.' : 'Crea y administra a los comerciales del equipo.'}
        action={
          <button className="btn-primary" onClick={() => setModal({ tipo: 'crear' })}>
            <UserPlus className="w-4 h-4" /> Nuevo usuario
          </button>
        }
      />

      <div className="relative mb-4 max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nombre o correo…" className="input pl-9" />
      </div>

      {loading ? (
        <div className="py-10 text-center text-[12px] text-fg-muted">Cargando…</div>
      ) : filtrados.length === 0 ? (
        <EmptyState icon={Users} title="Sin usuarios" description="No hay usuarios que coincidan con la búsqueda." />
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {filtrados.map((u) => {
            const gestionable = puedeGestionar(u);
            return (
              <div key={u.id} className={`px-4 py-3 flex items-center gap-3 ${!u.activo ? 'opacity-60' : ''}`}>
                <span className={`w-9 h-9 rounded-full grid place-items-center text-[11px] font-bold text-white flex-shrink-0 ${ROLES[u.role_id]?.accent || 'bg-stone-500'}`}>
                  {(u.alias || u.nombre || '?').slice(0, 2).toUpperCase()}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-fg truncate">{u.nombre}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-sunken text-fg-muted font-semibold">{ROLES[u.role_id]?.short || u.role_id}</span>
                    {!u.activo && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-red-500/15 text-red-600 dark:text-red-400 font-semibold">Inactivo</span>}
                  </div>
                  <div className="text-[11px] text-fg-muted truncate">{u.email}{u.telefono ? ` · ${u.telefono}` : ''}</div>
                </div>
                {gestionable ? (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button className="btn-ghost text-[11px]" onClick={() => setModal({ tipo: 'editar', usuario: u })} title="Editar">
                      <Pencil className="w-3.5 h-3.5" /> Editar
                    </button>
                    <button className="btn-ghost text-[11px]" onClick={() => setModal({ tipo: 'clave', usuario: u })} title="Resetear contraseña">
                      <KeyRound className="w-3.5 h-3.5" /> Clave
                    </button>
                    <button className={`btn-ghost text-[11px] ${u.activo ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`} onClick={() => toggleActivo(u)} title={u.activo ? 'Desactivar' : 'Activar'}>
                      <Power className="w-3.5 h-3.5" /> {u.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </div>
                ) : (
                  <span className="text-[10px] text-fg-subtle flex-shrink-0">Solo Gerencia</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {modal?.tipo === 'crear' && (
        <FormUsuario
          titulo="Nuevo usuario"
          rolesAsignables={rolesAsignables}
          busy={busy}
          onClose={() => setModal(null)}
          onGuardar={guardarCrear}
          conPassword
        />
      )}
      {modal?.tipo === 'editar' && (
        <FormUsuario
          titulo="Editar usuario"
          usuario={modal.usuario}
          rolesAsignables={rolesAsignables}
          busy={busy}
          onClose={() => setModal(null)}
          onGuardar={(d) => guardarEditar({ id: modal.usuario.id, ...d })}
        />
      )}
      {modal?.tipo === 'clave' && (
        <FormClave
          usuario={modal.usuario}
          busy={busy}
          onClose={() => setModal(null)}
          onGuardar={(pw) => guardarClave(modal.usuario.id, pw)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
function FormUsuario({ titulo, usuario, rolesAsignables, conPassword, busy, onClose, onGuardar }) {
  const [d, setD] = useState({
    email: usuario?.email || '',
    nombre: usuario?.nombre || '',
    alias: usuario?.alias || '',
    telefono: usuario?.telefono || '',
    role_id: usuario?.role_id || rolesAsignables[0],
    password: conPassword ? genPassword() : ''
  });
  const [err, setErr] = useState('');
  const set = (patch) => setD((p) => ({ ...p, ...patch }));

  const submit = () => {
    setErr('');
    if (conPassword && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return setErr('Correo inválido.');
    if (!d.nombre.trim()) return setErr('Falta el nombre.');
    if (conPassword && d.password.length < 6) return setErr('La contraseña debe tener al menos 6 caracteres.');
    const payload = conPassword
      ? { email: d.email.trim(), nombre: d.nombre.trim(), alias: d.alias.trim(), telefono: d.telefono.trim(), role_id: d.role_id, password: d.password }
      : { nombre: d.nombre.trim(), alias: d.alias.trim(), telefono: d.telefono.trim(), role_id: d.role_id };
    onGuardar(payload);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={titulo}
      subtitle={usuario ? usuario.email : 'El usuario podrá entrar de inmediato.'}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn-primary" onClick={submit} disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </>
      }
    >
      <div className="p-5 space-y-3">
        {conPassword && (
          <Fld label="Correo (será su usuario)" required>
            <InputEmail value={d.email} onChange={(v) => set({ email: v })} />
          </Fld>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Fld label="Nombre completo" required>
            <input className="input" value={d.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Nombre Apellido" />
          </Fld>
          <Fld label="Alias (corto)">
            <input className="input" value={d.alias} onChange={(e) => set({ alias: e.target.value.toUpperCase() })} placeholder="JOHANNA" />
          </Fld>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Fld label="Teléfono">
            <InputTel value={d.telefono} onChange={(v) => set({ telefono: v })} />
          </Fld>
          <Fld label="Rol" required>
            <select className="input" value={d.role_id} onChange={(e) => set({ role_id: e.target.value })}>
              {rolesAsignables.map((r) => <option key={r} value={r}>{ROLES[r]?.label || r}</option>)}
            </select>
          </Fld>
        </div>
        {conPassword && (
          <Fld label="Contraseña inicial" required hint="Se la puedes compartir; podrá cambiarla luego.">
            <div className="flex gap-2">
              <input className="input font-mono" value={d.password} onChange={(e) => set({ password: e.target.value })} />
              <button type="button" className="btn-ghost text-[11px]" onClick={() => set({ password: genPassword() })}>Generar</button>
            </div>
          </Fld>
        )}
        {err && <div className="text-[11px] text-red-600 dark:text-red-400">{err}</div>}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
function FormClave({ usuario, busy, onClose, onGuardar }) {
  const [pw, setPw] = useState(genPassword());
  const [copiado, setCopiado] = useState(false);
  const copiar = () => { navigator.clipboard?.writeText(pw); setCopiado(true); setTimeout(() => setCopiado(false), 1500); };

  return (
    <Modal
      open
      onClose={onClose}
      title="Resetear contraseña"
      subtitle={usuario.nombre}
      size="sm"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn-primary" onClick={() => onGuardar(pw)} disabled={busy || pw.length < 6}>{busy ? 'Guardando…' : 'Cambiar contraseña'}</button>
        </>
      }
    >
      <div className="p-5 space-y-3">
        <Fld label="Nueva contraseña" hint="Cópiala y entrégasela al usuario.">
          <div className="flex gap-2">
            <input className="input font-mono" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button type="button" className="btn-ghost text-[11px]" onClick={() => setPw(genPassword())}>Generar</button>
            <button type="button" className="btn-ghost text-[11px]" onClick={copiar}>{copiado ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}</button>
          </div>
        </Fld>
        {pw.length < 6 && <div className="text-[11px] text-red-600 dark:text-red-400">Mínimo 6 caracteres.</div>}
      </div>
    </Modal>
  );
}
