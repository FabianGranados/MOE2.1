import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Image as ImageIcon, Loader2, Minus, Package, Plus, Search } from 'lucide-react';
import { InputMoney } from '../shared/InputMoney.jsx';
import { subirFotoSet } from '../../data/sets.js';

// Disponibilidad del set = cuántos combos completos se arman hoy.
export function dispDeSet(piezas, disp) {
  if (!piezas?.length) return 0;
  return Math.min(...piezas.map((p) => Math.floor((disp[p.productoId] ?? 0) / p.cantidad)));
}

// Campos del set, reutilizados por "Nuevo producto" (modo set) y el editor.
// productos: [{ id, nombre, foto, codigo, categoriaId }]  ·  categorias: [{ id, nombre }]
// disp: { productoId: disponibles }
export function SetFields({ form, setForm, piezas, setPiezas, productos, categorias, disp }) {
  const [catFiltro, setCatFiltro] = useState('todas');
  const [busca, setBusca] = useState('');
  const [subiendo, setSubiendo] = useState(false);

  const set2 = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const elegidas = useMemo(() => new Map(piezas.map((p) => [p.productoId, p])), [piezas]);

  // Lista de piezas candidatas: TODAS las del filtro (el stock NO bloquea).
  const lista = useMemo(() => {
    let l = productos || [];
    if (catFiltro !== 'todas') l = l.filter((p) => p.categoriaId === catFiltro);
    if (busca.trim()) {
      const q = busca.toLowerCase();
      l = l.filter((p) => `${p.nombre} ${p.codigo || ''}`.toLowerCase().includes(q));
    }
    return l.slice(0, 300);
  }, [productos, catFiltro, busca]);

  const agregar = (p) => setPiezas((prev) =>
    prev.some((x) => x.productoId === p.id)
      ? prev
      : [...prev, { productoId: p.id, nombre: p.nombre, foto: p.foto, cantidad: 1 }]);
  const cambiarCant = (id, delta) => setPiezas((prev) =>
    prev.map((p) => p.productoId === id ? { ...p, cantidad: Math.max(1, p.cantidad + delta) } : p));
  const quitar = (id) => setPiezas((prev) => prev.filter((p) => p.productoId !== id));

  const subirImagen = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendo(true);
    const res = await subirFotoSet(file);
    setSubiendo(false);
    if (res.ok) set2('fotoUrl', res.url);
    else toast.error('No se pudo subir la imagen', { description: res.error });
  };

  return (
    <div className="grid md:grid-cols-2 gap-5">
      {/* Datos del set */}
      <div className="space-y-3">
        <Campo label="Nombre del set">
          <input className="input" value={form.nombre} onChange={(e) => set2('nombre', e.target.value)} placeholder="Set Bilbao" />
        </Campo>
        <Campo label="Precio (al cliente)">
          <InputMoney value={form.precio} onChange={(v) => set2('precio', v)} />
        </Campo>
        <Campo label="Categoría">
          <select className="input" value={form.coleccionId || ''} onChange={(e) => set2('coleccionId', e.target.value)}>
            <option value="">Sin categoría</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </Campo>
        <Campo label="Descripción (opcional)">
          <textarea className="input min-h-[56px]" value={form.descripcion} onChange={(e) => set2('descripcion', e.target.value)} placeholder="Ideal para salas lounge de 20 personas…" />
        </Campo>
        <div className="flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-fg-muted cursor-pointer">
            <input type="checkbox" checked={form.publicado !== false} onChange={(e) => set2('publicado', e.target.checked)} />
            Mostrar al cliente
          </label>
          <div className="flex items-center gap-2">
            {form.fotoUrl && <img src={form.fotoUrl} alt="" className="w-10 h-10 rounded-lg object-cover border border-border" />}
            <label className="btn-ghost text-[11px] cursor-pointer">
              {subiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />} Foto
              <input type="file" accept="image/*" className="hidden" onChange={subirImagen} />
            </label>
            {form.fotoUrl && <button onClick={() => set2('fotoUrl', '')} className="text-[11px] text-red-500 hover:underline">Quitar</button>}
          </div>
        </div>
      </div>

      {/* Selector de piezas: filtra por categoría y muestra TODAS */}
      <div className="space-y-2">
        <label className="block text-[11px] font-semibold text-fg-muted">Piezas del set (desde inventario)</label>
        <div className="flex gap-2">
          <select className="input w-auto text-[12px]" value={catFiltro} onChange={(e) => setCatFiltro(e.target.value)}>
            <option value="todas">Todas</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
            <input className="input pl-8" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pieza…" />
          </div>
        </div>

        {/* Seleccionadas */}
        {piezas.length > 0 && (
          <ul className="space-y-1.5">
            {piezas.map((p) => {
              const d = disp[p.productoId] ?? 0;
              return (
                <li key={p.productoId} className="flex items-center gap-2 card p-1.5 bg-brand/5">
                  <span className="w-8 h-8 rounded bg-surface-sunken overflow-hidden flex-shrink-0">
                    {p.foto ? <img src={p.foto} alt="" className="w-full h-full object-cover" /> : <Package className="w-4 h-4 m-2 text-fg-subtle" />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[12px] font-medium truncate">{p.nombre}</span>
                    <span className="block text-[10px] text-fg-subtle">{d} en bodega</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button onClick={() => cambiarCant(p.productoId, -1)} className="w-6 h-6 rounded border border-border flex items-center justify-center hover:bg-surface-sunken"><Minus className="w-3 h-3" /></button>
                    <span className="w-7 text-center text-[12px] font-bold tabular-nums">{p.cantidad}</span>
                    <button onClick={() => cambiarCant(p.productoId, 1)} className="w-6 h-6 rounded border border-border flex items-center justify-center hover:bg-surface-sunken"><Plus className="w-3 h-3" /></button>
                  </div>
                  <button onClick={() => quitar(p.productoId)} className="text-fg-subtle hover:text-red-500 px-1">✕</button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Catálogo de piezas para elegir */}
        <div className="border border-border rounded-lg max-h-64 overflow-y-auto divide-y divide-border">
          {lista.length === 0 ? (
            <div className="text-[11px] text-fg-subtle py-6 text-center">Sin piezas en este filtro.</div>
          ) : lista.map((p) => {
            const ya = elegidas.has(p.id);
            const d = disp[p.id] ?? 0;
            return (
              <button
                key={p.id}
                onClick={() => agregar(p)}
                disabled={ya}
                className={`w-full flex items-center gap-2 p-1.5 text-left transition ${ya ? 'opacity-40 cursor-default' : 'hover:bg-surface-sunken'}`}
              >
                <span className="w-8 h-8 rounded bg-surface-sunken overflow-hidden flex-shrink-0">
                  {p.foto ? <img src={p.foto} alt="" className="w-full h-full object-cover" /> : <Package className="w-4 h-4 m-2 text-fg-subtle" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[12px] font-medium truncate">{p.nombre}</span>
                  <span className="block text-[10px] text-fg-subtle">{d} en bodega</span>
                </span>
                {ya ? <span className="text-[10px] text-emerald-600 font-semibold pr-1">Agregada</span> : <Plus className="w-4 h-4 text-brand" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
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
