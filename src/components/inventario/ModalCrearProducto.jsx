import { useState } from 'react';
import { toast } from 'sonner';
import { Camera, Loader2, Package, Plus, X } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';
import { crearProducto, subirFotoProducto } from '../../data/inventario.js';

export function ModalCrearProducto({ open, onClose, categorias, currentUser, onCreado }) {
  const [datos, setDatos] = useState({
    categoriaId: categorias[0]?.id || '',
    nombre: '',
    codigoBase: '',
    color: '',
    material: '',
    medidas: '',
    descripcion: '',
    notas: ''
  });
  const [archivo, setArchivo] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const set = (patch) => setDatos((p) => ({ ...p, ...patch }));
  const { isOver, dropProps } = useFileDrop((f) => handleFoto(f));

  const handleFoto = (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setErr('La foto no puede pesar más de 5 MB'); return; }
    setErr('');
    setArchivo(file);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result || '');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    setErr('');
    if (!datos.nombre.trim()) { setErr('Indica el nombre del producto'); return; }
    if (!datos.categoriaId) { setErr('Selecciona categoría'); return; }

    setBusy(true);

    // Si hay foto, subir primero
    let fotoUrl = null;
    if (archivo) {
      const up = await subirFotoProducto(archivo);
      if (!up.ok) {
        setBusy(false);
        setErr(`No se pudo subir la foto: ${up.error}`);
        return;
      }
      fotoUrl = up.url;
    }

    const res = await crearProducto({ ...datos, fotoUrl }, currentUser);
    setBusy(false);
    if (!res.ok) {
      setErr(res.error || 'No se pudo crear el producto');
      return;
    }
    toast.success(`Producto "${datos.nombre}" creado`, {
      description: 'Ahora puedes agregarle unidades (items) en su detalle.'
    });
    if (onCreado) await onCreado();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={<span className="flex items-center gap-2"><Package className="w-5 h-5 text-brand" /> Nuevo producto</span>}
    >
      <div className="space-y-3 p-1">
        <div className="grid sm:grid-cols-2 gap-3">
          <Fld label="Categoría">
            <select value={datos.categoriaId} onChange={(e) => set({ categoriaId: e.target.value })} className="input">
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.icono} {c.nombre}</option>)}
            </select>
          </Fld>
          <Fld label="Código base" hint="Prefijo para serials, ej. POL-CAL">
            <input
              type="text"
              value={datos.codigoBase}
              onChange={(e) => set({ codigoBase: e.target.value.toUpperCase() })}
              placeholder="POL-CAL"
              className="input font-mono uppercase"
            />
          </Fld>
        </div>

        <Fld label="Nombre del producto">
          <input
            type="text"
            value={datos.nombre}
            onChange={(e) => set({ nombre: e.target.value })}
            placeholder="Ej. Poltrona California blanca"
            className="input"
            autoFocus
          />
        </Fld>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fld label="Color">
            <input type="text" value={datos.color} onChange={(e) => set({ color: e.target.value })} placeholder="Blanco" className="input" />
          </Fld>
          <Fld label="Material">
            <input type="text" value={datos.material} onChange={(e) => set({ material: e.target.value })} placeholder="Cuero" className="input" />
          </Fld>
          <Fld label="Medidas">
            <input type="text" value={datos.medidas} onChange={(e) => set({ medidas: e.target.value })} placeholder="100x80x70 cm" className="input" />
          </Fld>
        </div>

        <Fld label="Foto del producto" hint="JPG, PNG o WebP, máx 5 MB">
          {!archivo ? (
            <label className="block" {...dropProps}>
              <input type="file" accept="image/*" onChange={(e) => handleFoto(e.target.files?.[0])} className="hidden" />
              <div className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                isOver ? 'border-brand bg-brand/5 ring-2 ring-brand/30' : 'border-border hover:border-brand/50'
              }`}>
                <Camera className="w-8 h-8 mx-auto text-fg-subtle mb-2" />
                <div className="text-[12px] font-semibold">{isOver ? 'Suelta la imagen aquí' : 'Subir o arrastrar foto'}</div>
                <div className="text-[10px] text-fg-subtle mt-0.5">Se usará en cotizaciones</div>
              </div>
            </label>
          ) : (
            <div className="relative">
              {preview && (
                <img src={preview} alt="" className="w-full max-h-48 object-contain rounded-xl border border-border bg-surface-sunken" />
              )}
              <button onClick={() => { setArchivo(null); setPreview(''); }} className="absolute top-2 right-2 bg-stone-900/80 text-white p-1.5 rounded-full">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </Fld>

        <Fld label="Descripción (opcional)">
          <textarea value={datos.descripcion} onChange={(e) => set({ descripcion: e.target.value })} rows={2} className="input resize-none" />
        </Fld>

        {err && (
          <div className="text-[12px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-2">
            {err}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1" disabled={busy}>Cancelar</button>
          <button onClick={handleSubmit} className="btn-primary flex-1 justify-center" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {busy ? 'Creando...' : 'Crear producto'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
