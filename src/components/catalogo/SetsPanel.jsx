import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Boxes, Image as ImageIcon, Loader2, Minus, Package, Pencil, Plus, Search, Trash2, X
} from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Confirm } from '../shared/Confirm.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { money } from '../../utils/format.js';
import { subirFotoSet, fetchDisponibilidad } from '../../data/sets.js';

export function SetsPanel({ catalogoApi, currentUser }) {
  const { sets, catalogo, colecciones, guardarSet, eliminarSet, hydrated } = catalogoApi;
  const [editando, setEditando] = useState(null);   // set | {} (nuevo) | null
  const [borrar, setBorrar] = useState(null);

  return (
    <div>
      <div className="card p-3 mb-4 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[11px] text-fg-muted flex-1 min-w-[240px]">
          Un <strong>set</strong> (ej. "Set Bilbao") se vende como un solo ítem con un precio.
          El cliente lo ve completo; en remisión/bodega se abre en sus piezas. Las piezas
          se jalan del <strong>inventario</strong>.
        </p>
        <button onClick={() => setEditando({})} className="btn-primary">
          <Plus className="w-4 h-4" /> Nuevo set
        </button>
      </div>

      {!hydrated ? (
        <div className="text-fg-muted text-sm py-12 text-center">Cargando…</div>
      ) : sets.length === 0 ? (
        <div className="card p-10 text-center text-fg-muted text-sm">
          <Boxes className="w-8 h-8 mx-auto mb-3 opacity-40" />
          Aún no hay sets. Crea el primero combinando piezas del inventario.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sets.map((s) => (
            <div key={s.id} className="card overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-surface-sunken relative overflow-hidden">
                {s.foto
                  ? <img src={s.foto} alt={s.nombre} className="w-full h-full object-cover" />
                  : <div className="w-full h-full flex items-center justify-center text-fg-subtle"><Boxes className="w-8 h-8" /></div>}
                {!s.publicado && (
                  <span className="absolute top-2 left-2 chip bg-stone-700/90 text-white border-transparent">Oculto</span>
                )}
                <span className={`absolute bottom-2 left-2 chip border-transparent text-white ${s.disponible > 0 ? 'bg-emerald-600/90' : 'bg-red-600/90'}`}>
                  {s.disponible > 0 ? `${s.disponible} disponibles` : 'Agotado'}
                </span>
              </div>
              <div className="p-3 flex flex-col flex-1">
                <h4 className="text-sm font-semibold text-fg leading-tight">{s.nombre}</h4>
                <div className="text-[11px] text-fg-muted mt-0.5">{s.piezas.length} pieza{s.piezas.length !== 1 ? 's' : ''}</div>
                <div className="text-base font-bold font-mono text-fg mt-1">{s.precio > 0 ? money(s.precio) : 'Sin precio'}</div>
                <div className="flex items-center gap-1.5 mt-3">
                  <button onClick={() => setEditando(s)} className="btn-ghost text-[11px] flex-1">
                    <Pencil className="w-3.5 h-3.5" /> Editar
                  </button>
                  <button onClick={() => setBorrar(s)} className="btn-ghost text-[11px] text-red-500 hover:text-red-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <EditorSet
        set={editando}
        catalogo={catalogo}
        colecciones={colecciones}
        onClose={() => setEditando(null)}
        onSave={guardarSet}
        currentUser={currentUser}
      />

      <Confirm
        open={!!borrar}
        title="¿Eliminar set?"
        description={borrar ? `"${borrar.nombre}" dejará de mostrarse en el catálogo.` : ''}
        confirmLabel="Eliminar"
        onCancel={() => setBorrar(null)}
        onConfirm={async () => {
          const res = await eliminarSet(borrar.id, currentUser);
          setBorrar(null);
          if (res.ok) toast.success('Set eliminado');
          else toast.error('No se pudo eliminar', { description: res.error });
        }}
      />
    </div>
  );
}

const VACIO = { nombre: '', precio: 0, descripcion: '', coleccionId: '', publicado: true, fotoUrl: '' };

export function EditorSet({ set, catalogo, colecciones, onClose, onSave, currentUser }) {
  const abierto = !!set;
  const [form, setForm] = useState(VACIO);
  const [piezas, setPiezas] = useState([]);   // [{ productoId, nombre, foto, cantidad }]
  const [busca, setBusca] = useState('');
  const [busy, setBusy] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [disp, setDisp] = useState({});       // productoId → disponibles

  // Carga el set al abrir + trae disponibilidad de inventario.
  useEffect(() => {
    if (!set) return;
    setForm({
      id: set.id,
      nombre: set.nombre || '',
      precio: set.precio || 0,
      descripcion: set.descripcion || '',
      coleccionId: set.coleccionId || '',
      publicado: set.publicado !== false,
      fotoUrl: set.fotoUrl || set.foto || ''
    });
    setPiezas((set.piezas || []).map((p) => ({
      productoId: p.productoId, nombre: p.nombre, foto: p.foto, cantidad: p.cantidad
    })));
    setBusca('');
    fetchDisponibilidad().then(setDisp);
  }, [set]);

  const set2 = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const yaElegidas = useMemo(() => new Set(piezas.map((p) => p.productoId)), [piezas]);
  const resultados = useMemo(() => {
    if (!busca.trim()) return [];
    const q = busca.toLowerCase();
    return catalogo
      .filter((p) => !yaElegidas.has(p.id) && `${p.nombre} ${p.codigo}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [busca, catalogo, yaElegidas]);

  const agregarPieza = (p) => {
    setPiezas((prev) => [...prev, { productoId: p.id, nombre: p.nombre, foto: p.foto, cantidad: 1 }]);
    setBusca('');
  };
  const cambiarCant = (id, delta) => setPiezas((prev) =>
    prev.map((p) => p.productoId === id ? { ...p, cantidad: Math.max(1, p.cantidad + delta) } : p));
  const quitarPieza = (id) => setPiezas((prev) => prev.filter((p) => p.productoId !== id));

  // Stock del set = mínimo de floor(disponible / cantidad).
  const dispSet = useMemo(() => {
    if (piezas.length === 0) return 0;
    return Math.min(...piezas.map((p) => Math.floor((disp[p.productoId] ?? 0) / p.cantidad)));
  }, [piezas, disp]);

  const subirImagen = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendo(true);
    const res = await subirFotoSet(file);
    setSubiendo(false);
    if (res.ok) set2('fotoUrl', res.url);
    else toast.error('No se pudo subir la imagen', { description: res.error });
  };

  const guardar = async () => {
    if (!form.nombre.trim()) { toast.error('Ponle nombre al set'); return; }
    if (piezas.length === 0) { toast.error('Agrega al menos una pieza'); return; }
    setBusy(true);
    const res = await onSave(form, piezas.map((p) => ({ productoId: p.productoId, cantidad: p.cantidad })), currentUser);
    setBusy(false);
    if (res.ok) { toast.success('Set guardado'); onClose(); }
    else toast.error('No se pudo guardar', { description: res.error });
  };

  return (
    <Modal
      open={abierto}
      onClose={onClose}
      title={form.id ? 'Editar set' : 'Nuevo set'}
      subtitle="Combo de piezas del inventario con un precio"
      size="2xl"
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className={`text-[11px] font-semibold ${dispSet > 0 ? 'text-emerald-600' : 'text-red-500'}`}>
            {piezas.length === 0 ? 'Sin piezas' : dispSet > 0 ? `Se pueden armar ${dispSet} set(s) hoy` : 'Sin stock para armar'}
          </span>
          <div className="flex gap-2">
            <button onClick={onClose} className="btn-ghost">Cancelar</button>
            <button onClick={guardar} disabled={busy} className="btn-primary">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Guardar
            </button>
          </div>
        </div>
      }
    >
      <div className="grid md:grid-cols-2 gap-5">
        {/* Datos del set */}
        <div className="space-y-3">
          <Campo label="Nombre del set">
            <input className="input" value={form.nombre} onChange={(e) => set2('nombre', e.target.value)} placeholder="Set Bilbao" />
          </Campo>
          <Campo label="Precio (al cliente)">
            <InputMoney value={form.precio} onChange={(v) => set2('precio', v)} />
          </Campo>
          <Campo label="Descripción (opcional)">
            <textarea className="input min-h-[56px]" value={form.descripcion} onChange={(e) => set2('descripcion', e.target.value)} placeholder="Ideal para salas lounge de 20 personas…" />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Colección (opcional)">
              <select className="input" value={form.coleccionId} onChange={(e) => set2('coleccionId', e.target.value)}>
                <option value="">Sin colección</option>
                {colecciones.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </Campo>
            <label className="flex items-center gap-2 text-xs text-fg-muted cursor-pointer pb-2 self-end">
              <input type="checkbox" checked={form.publicado} onChange={(e) => set2('publicado', e.target.checked)} />
              Mostrar al cliente
            </label>
          </div>
          <Campo label="Foto del set">
            <div className="flex items-center gap-2">
              {form.fotoUrl && <img src={form.fotoUrl} alt="" className="w-14 h-14 rounded-lg object-cover border border-border" />}
              <label className="btn-ghost text-[11px] cursor-pointer">
                {subiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />} Subir
                <input type="file" accept="image/*" className="hidden" onChange={subirImagen} />
              </label>
              {form.fotoUrl && <button onClick={() => set2('fotoUrl', '')} className="text-[11px] text-red-500 hover:underline">Quitar</button>}
            </div>
          </Campo>
        </div>

        {/* Piezas del set */}
        <div className="space-y-2">
          <label className="block text-[11px] font-semibold text-fg-muted">Piezas (desde inventario)</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
            <input className="input pl-8" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pieza del inventario…" />
            {resultados.length > 0 && (
              <div className="absolute z-10 left-0 right-0 mt-1 card p-1 shadow-pop max-h-56 overflow-y-auto">
                {resultados.map((p) => (
                  <button key={p.id} onClick={() => agregarPieza(p)} className="w-full flex items-center gap-2 p-1.5 rounded-lg hover:bg-surface-sunken text-left">
                    <span className="w-8 h-8 rounded bg-surface-sunken overflow-hidden flex-shrink-0">
                      {p.foto ? <img src={p.foto} alt="" className="w-full h-full object-cover" /> : <Package className="w-4 h-4 m-2 text-fg-subtle" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[12px] font-medium truncate">{p.nombre}</span>
                      <span className="block text-[10px] text-fg-subtle">{disp[p.id] ?? 0} disponibles</span>
                    </span>
                    <Plus className="w-4 h-4 text-brand" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {piezas.length === 0 ? (
            <div className="text-[11px] text-fg-subtle py-6 text-center border border-dashed border-border rounded-lg">
              Aún sin piezas. Búscalas arriba y agrégalas.
            </div>
          ) : (
            <ul className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
              {piezas.map((p) => {
                const d = disp[p.productoId] ?? 0;
                const falta = d < p.cantidad;
                return (
                  <li key={p.productoId} className="flex items-center gap-2 card p-2">
                    <span className="w-9 h-9 rounded bg-surface-sunken overflow-hidden flex-shrink-0">
                      {p.foto ? <img src={p.foto} alt="" className="w-full h-full object-cover" /> : <Package className="w-4 h-4 m-2.5 text-fg-subtle" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[12px] font-medium truncate">{p.nombre}</span>
                      <span className={`block text-[10px] ${falta ? 'text-red-500' : 'text-fg-subtle'}`}>{d} disponibles</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => cambiarCant(p.productoId, -1)} className="w-6 h-6 rounded border border-border flex items-center justify-center hover:bg-surface-sunken"><Minus className="w-3 h-3" /></button>
                      <span className="w-7 text-center text-[12px] font-bold tabular-nums">{p.cantidad}</span>
                      <button onClick={() => cambiarCant(p.productoId, 1)} className="w-6 h-6 rounded border border-border flex items-center justify-center hover:bg-surface-sunken"><Plus className="w-3 h-3" /></button>
                    </div>
                    <button onClick={() => quitarPieza(p.productoId)} className="text-fg-subtle hover:text-red-500"><X className="w-4 h-4" /></button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Campo({ label, children }) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-fg-muted mb-1">{label}</label>
      {children}
    </div>
  );
}
