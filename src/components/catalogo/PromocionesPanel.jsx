import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CalendarClock, Image as ImageIcon, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Confirm } from '../shared/Confirm.jsx';
import { PromoBanner, PROMO_TEMAS } from '../shared/PromoBanner.jsx';
import { promoVigente } from '../../data/promociones.js';
import { subirFotoCatalogo } from '../../data/catalogo.js';
import { fmtFechaCorta } from '../../utils/format.js';

const COLORES = [
  { key: 'magenta', label: 'Magenta' }, { key: 'dorado', label: 'Dorado' },
  { key: 'verde', label: 'Verde' }, { key: 'azul', label: 'Azul' },
  { key: 'morado', label: 'Morado' }, { key: 'oscuro', label: 'Oscuro' }
];

const VACIA = {
  titulo: '', descripcion: '', etiqueta: '', ctaTexto: '',
  color: 'magenta', imagenUrl: '', orden: 0, activa: true,
  vigenciaDesde: '', vigenciaHasta: ''
};

export function PromocionesPanel({ promosApi, currentUser }) {
  const { promos, hydrated, guardar, eliminar } = promosApi;
  const [editando, setEditando] = useState(null);   // objeto promo | null
  const [borrar, setBorrar] = useState(null);       // promo a borrar | null

  return (
    <div>
      <div className="card p-3 mb-4 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[11px] text-fg-muted flex-1 min-w-[220px]">
          Estas promociones aparecen en el <strong>panel derecho del portal del cliente</strong>.
          Aprovecha fechas (Mes del Padre, Mundial…) con vigencia y se ocultan solas al vencer.
        </p>
        <button onClick={() => setEditando({ ...VACIA })} className="btn-primary">
          <Plus className="w-4 h-4" /> Nueva promoción
        </button>
      </div>

      {!hydrated ? (
        <div className="text-fg-muted text-sm py-12 text-center">Cargando…</div>
      ) : promos.length === 0 ? (
        <div className="card p-10 text-center text-fg-muted text-sm">
          Aún no hay promociones. Crea la primera para que tus clientes la vean.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {promos.map((p) => {
            const vigente = promoVigente(p);
            return (
              <div key={p.id} className="card overflow-hidden flex flex-col">
                <div className="p-3">
                  <PromoBanner promo={p} compact />
                </div>
                <div className="px-3 pb-3 mt-auto space-y-2">
                  <div className="flex items-center gap-2 text-[10px]">
                    <span className={`chip ${p.activa ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30' : 'bg-stone-500/15 text-fg-muted border-border'}`}>
                      {p.activa ? 'Activa' : 'Inactiva'}
                    </span>
                    {!vigente && p.activa && (
                      <span className="chip bg-amber-500/15 text-amber-600 border-amber-500/30">Fuera de vigencia</span>
                    )}
                  </div>
                  {(p.vigenciaDesde || p.vigenciaHasta) && (
                    <div className="text-[10px] text-fg-subtle flex items-center gap-1">
                      <CalendarClock className="w-3 h-3" />
                      {p.vigenciaDesde ? fmtFechaCorta(p.vigenciaDesde) : '—'} → {p.vigenciaHasta ? fmtFechaCorta(p.vigenciaHasta) : '—'}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => setEditando(p)} className="btn-ghost text-[11px] flex-1">
                      <Pencil className="w-3.5 h-3.5" /> Editar
                    </button>
                    <button onClick={() => setBorrar(p)} className="btn-ghost text-[11px] text-red-500 hover:text-red-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <EditorPromo
        promo={editando}
        onClose={() => setEditando(null)}
        onSave={guardar}
        currentUser={currentUser}
      />

      <Confirm
        open={!!borrar}
        title="¿Eliminar promoción?"
        description={borrar ? `"${borrar.titulo}" dejará de mostrarse al cliente.` : ''}
        confirmLabel="Eliminar"
        onCancel={() => setBorrar(null)}
        onConfirm={async () => {
          const res = await eliminar(borrar.id, currentUser);
          setBorrar(null);
          if (res.ok) toast.success('Promoción eliminada');
          else toast.error('No se pudo eliminar', { description: res.error });
        }}
      />
    </div>
  );
}

function EditorPromo({ promo, onClose, onSave, currentUser }) {
  const [form, setForm] = useState(promo || VACIA);
  const [busy, setBusy] = useState(false);
  const [subiendo, setSubiendo] = useState(false);

  // Carga el registro cada vez que se abre (nueva o edición).
  useEffect(() => { if (promo) setForm(promo); }, [promo]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const subirImagen = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendo(true);
    const res = await subirFotoCatalogo(file);
    setSubiendo(false);
    if (res.ok) set('imagenUrl', res.url);
    else toast.error('No se pudo subir la imagen', { description: res.error });
  };

  const guardar = async () => {
    if (!form.titulo?.trim()) { toast.error('Ponle un título a la promoción'); return; }
    setBusy(true);
    const res = await onSave(form, currentUser);
    setBusy(false);
    if (res.ok) { toast.success('Promoción guardada'); onClose(); }
    else toast.error('No se pudo guardar', { description: res.error });
  };

  return (
    <Modal
      open={!!promo}
      onClose={onClose}
      title={promo?.id ? 'Editar promoción' : 'Nueva promoción'}
      subtitle="Se muestra en el panel derecho del portal del cliente"
      size="2xl"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost">Cancelar</button>
          <button onClick={guardar} disabled={busy} className="btn-primary">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Guardar
          </button>
        </div>
      }
    >
      <div className="grid md:grid-cols-2 gap-5">
        {/* Formulario */}
        <div className="space-y-3">
          <Campo label="Título">
            <input className="input" value={form.titulo} onChange={(e) => set('titulo', e.target.value)} placeholder="Mes del Padre" />
          </Campo>
          <Campo label="Descripción">
            <textarea className="input min-h-[60px]" value={form.descripcion} onChange={(e) => set('descripcion', e.target.value)} placeholder="5% de descuento en compras mayores a $2.000.000" />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Etiqueta (badge)">
              <input className="input" value={form.etiqueta} onChange={(e) => set('etiqueta', e.target.value)} placeholder="5% OFF" />
            </Campo>
            <Campo label="Texto del botón">
              <input className="input" value={form.ctaTexto} onChange={(e) => set('ctaTexto', e.target.value)} placeholder="Escríbele a tu comercial" />
            </Campo>
          </div>

          <Campo label="Color">
            <div className="flex flex-wrap gap-1.5">
              {COLORES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => set('color', c.key)}
                  className={`w-8 h-8 rounded-full bg-gradient-to-br ${PROMO_TEMAS[c.key].grad} ${form.color === c.key ? 'ring-2 ring-offset-2 ring-brand ring-offset-surface-elev' : ''}`}
                  title={c.label}
                />
              ))}
            </div>
          </Campo>

          <div className="grid grid-cols-2 gap-3">
            <Campo label="Vigente desde">
              <input type="date" className="input" value={form.vigenciaDesde || ''} onChange={(e) => set('vigenciaDesde', e.target.value)} />
            </Campo>
            <Campo label="Vigente hasta">
              <input type="date" className="input" value={form.vigenciaHasta || ''} onChange={(e) => set('vigenciaHasta', e.target.value)} />
            </Campo>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <Campo label="Orden">
              <input type="number" className="input" value={form.orden} onChange={(e) => set('orden', e.target.value)} />
            </Campo>
            <label className="flex items-center gap-2 text-xs text-fg-muted cursor-pointer pb-2">
              <input type="checkbox" checked={form.activa} onChange={(e) => set('activa', e.target.checked)} />
              Activa
            </label>
          </div>

          <Campo label="Imagen de fondo (opcional)">
            <div className="flex items-center gap-2">
              <label className="btn-ghost text-[11px] cursor-pointer">
                {subiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />} Subir
                <input type="file" accept="image/*" className="hidden" onChange={subirImagen} />
              </label>
              {form.imagenUrl && (
                <button onClick={() => set('imagenUrl', '')} className="text-[11px] text-red-500 hover:underline">Quitar</button>
              )}
            </div>
          </Campo>
        </div>

        {/* Vista previa en vivo */}
        <div>
          <div className="text-[10px] uppercase tracking-wide text-fg-subtle font-semibold mb-2">Vista previa</div>
          <PromoBanner promo={form} />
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
