import { useEffect, useRef, useState } from 'react';
import { Loader2, Package, XCircle } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { InputMoney } from '../shared/InputMoney.jsx';
import { useFileDrop } from '../../hooks/useFileDrop.js';

const initial = {
  coleccionId: '', codigo: '', nombre: '', descripcion: '',
  precio: 0, fotoUrl: '', esPaquete: false, incluye: ''
};

export function FormProducto({ open, editando, colecciones = [], onCancel, onSave, subirFoto }) {
  const [data, setData] = useState(initial);
  const [err, setErr] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (open) {
      setData(editando
        ? {
            coleccionId: editando.coleccionId || '',
            codigo: editando.codigo || '',
            nombre: editando.nombre || '',
            descripcion: editando.descripcion || '',
            precio: editando.precio || 0,
            fotoUrl: editando.fotoUrl || editando.foto || '',
            esPaquete: !!editando.esPaquete,
            incluye: editando.incluye || ''
          }
        : { ...initial, coleccionId: colecciones[0]?.id || '' });
      setErr('');
    }
  }, [open, editando, colecciones]);

  const handleFile = async (f) => {
    if (!f) return;
    if (!f.type?.startsWith('image/')) return setErr('Sólo se aceptan imágenes');
    setErr('');
    setSubiendo(true);
    const res = await subirFoto(f);
    setSubiendo(false);
    if (!res.ok) return setErr(res.error || 'No se pudo subir la foto');
    setData((d) => ({ ...d, fotoUrl: res.url }));
  };
  const { isOver, dropProps } = useFileDrop((f) => handleFile(f));

  const submit = async () => {
    if (!data.nombre?.trim()) return setErr('Nombre obligatorio');
    if (!data.coleccionId) return setErr('Selecciona una colección');
    if (Number(data.precio) < 0) return setErr('Precio inválido');
    setGuardando(true);
    const res = await onSave({ ...data, precio: Number(data.precio) || 0 });
    setGuardando(false);
    if (res && !res.ok) setErr(res.error || 'No se pudo guardar');
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      size="lg"
      title={editando ? 'Editar producto' : 'Agregar producto'}
      footer={
        <>
          <button onClick={onCancel} className="btn-ghost" disabled={guardando}>Cancelar</button>
          <button onClick={submit} className="btn-dark" disabled={guardando || subiendo}>
            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        </>
      }
    >
      <div className="p-5 space-y-3">
        {/* Foto */}
        {data.fotoUrl ? (
          <div className="relative aspect-video rounded-xl overflow-hidden bg-surface-sunken">
            <img src={data.fotoUrl} alt="" className="w-full h-full object-cover" />
            <button
              onClick={() => setData((d) => ({ ...d, fotoUrl: '' }))}
              className="absolute top-2 right-2 p-1.5 bg-surface rounded-full shadow text-fg-muted"
            >
              <XCircle className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            {...dropProps}
            onClick={() => !subiendo && fileRef.current?.click()}
            disabled={subiendo}
            className={`w-full py-6 border-2 border-dashed rounded-xl text-xs transition ${
              isOver ? 'border-brand bg-brand/5 text-brand ring-2 ring-brand/30' : 'border-border text-fg-muted hover:bg-surface-sunken'
            }`}
          >
            {subiendo ? (
              <span className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Subiendo...</span>
            ) : (
              <>📷 {isOver ? 'Suelta la imagen aquí' : 'Subir o arrastrar foto'}</>
            )}
          </button>
        )}
        <input ref={fileRef} type="file" accept="image/*" onChange={(e) => handleFile(e.target.files?.[0])} className="hidden" />

        <Fld label="Colección" required>
          <select value={data.coleccionId} onChange={(e) => setData({ ...data, coleccionId: e.target.value })} className="input">
            <option value="">— Selecciona —</option>
            {colecciones.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </Fld>
        <Fld label="Nombre" required>
          <input value={data.nombre} onChange={(e) => setData({ ...data, nombre: e.target.value })} className="input" placeholder="Ej. Sofá Chesterfield blanco" />
        </Fld>
        <div className="grid grid-cols-2 gap-3">
          <Fld label="Código (opcional)">
            <input value={data.codigo} onChange={(e) => setData({ ...data, codigo: e.target.value.toUpperCase() })} className="input font-mono" />
          </Fld>
          <Fld label="Precio (por día/evento)" required>
            <InputMoney value={data.precio} onChange={(v) => setData({ ...data, precio: v })} className="input font-mono" />
          </Fld>
        </div>
        <Fld label="Descripción (opcional)">
          <textarea value={data.descripcion} onChange={(e) => setData({ ...data, descripcion: e.target.value })} rows={2} className="input resize-none" placeholder="Material, color, medidas..." />
        </Fld>

        {/* Paquete */}
        <div className="rounded-xl border border-border p-3 bg-surface-sunken/40">
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input type="checkbox" checked={data.esPaquete} onChange={(e) => setData({ ...data, esPaquete: e.target.checked })} className="rounded" />
            <Package className="w-3.5 h-3.5 text-brand" />
            Es un paquete (ej. juego de sala completo)
          </label>
          {data.esPaquete && (
            <div className="mt-2">
              <textarea
                value={data.incluye}
                onChange={(e) => setData({ ...data, incluye: e.target.value })}
                rows={3}
                className="input resize-none text-xs"
                placeholder="¿Qué incluye? Ej. 1 sofá 3 puestos, 2 poltronas, 1 mesa de centro, 2 mesas auxiliares"
              />
            </div>
          )}
        </div>

        {err && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg p-3 text-xs text-red-800 dark:text-red-300">
            {err}
          </div>
        )}
      </div>
    </Modal>
  );
}
