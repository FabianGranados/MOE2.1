import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Download, FileText, Loader2, Upload, X } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { parsearCSV, descargarPlantilla } from '../../data/importHistorico.js';
import {
  crearProducto, crearItemsLote, importarInventarioConSeriales
} from '../../data/inventario.js';

const COLUMNAS_TEMPLATE = [
  'categoria', 'nombre', 'codigo_base', 'color', 'material', 'medidas',
  'descripcion', 'cantidad_inicial', 'ubicacion'
];

const EJEMPLO_TEMPLATE = {
  categoria: 'Poltronas', nombre: 'Poltrona California blanca',
  codigo_base: 'POL-CAL', color: 'Blanco', material: 'Cuero sintético',
  medidas: '100x80x70 cm', descripcion: 'Estilo lounge moderna',
  cantidad_inicial: '12', ubicacion: 'Bodega A · fila 3'
};

const COLUMNAS_SERIALES = ['categoria', 'producto', 'codigo_serial', 'estado', 'ubicacion'];
const EJEMPLO_SERIALES = {
  categoria: 'Poltronas', producto: 'POLTRONA CALIFORNIA',
  codigo_serial: 'PC-001', estado: 'disponible', ubicacion: 'BOD1-MOD5'
};

export function ModalImportarInventario({ open, onClose, categorias, currentUser, onImportado }) {
  const [archivo, setArchivo] = useState(null);
  const [filas, setFilas] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [modo, setModo] = useState(null); // 'plantilla' | 'seriales' | null
  const [errores, setErrores] = useState([]);
  const [importando, setImportando] = useState(false);
  const [progreso, setProgreso] = useState({ actual: 0, total: 0, label: '' });
  const [resultado, setResultado] = useState(null);

  const handleArchivo = async (file) => {
    setArchivo(file);
    setResultado(null);
    setProgreso({ actual: 0, total: 0, label: '' });
    const texto = await file.text();
    const { headers: hdrs, rows } = parsearCSV(texto);
    setHeaders(hdrs);
    setFilas(rows);

    let modoDetectado = null;
    if (hdrs.includes('codigo_serial')) modoDetectado = 'seriales';
    else if (hdrs.includes('cantidad_inicial')) modoDetectado = 'plantilla';
    setModo(modoDetectado);

    setErrores(validar(rows, categorias, modoDetectado));
  };

  const reset = () => {
    setArchivo(null); setFilas([]); setHeaders([]); setModo(null);
    setErrores([]); setResultado(null); setProgreso({ actual: 0, total: 0, label: '' });
  };

  const catMap = {};
  categorias.forEach((c) => { catMap[c.nombre.toLowerCase()] = c.id; });

  const handleImportar = async () => {
    if (!filas.length || !modo) return;
    setImportando(true);
    setResultado(null);

    if (modo === 'seriales') {
      const onProg = (actual, total, label) => setProgreso({ actual, total, label });
      const res = await importarInventarioConSeriales(filas, catMap, currentUser, onProg);
      setImportando(false);
      setResultado({ tipo: 'seriales', ...res });
      toast.success(`${res.productos_creados + res.productos_existentes} productos · ${res.items_creados} items importados`, {
        description: res.errores.length > 0 ? `${res.errores.length} con errores` : 'Sin errores'
      });
      if (onImportado) await onImportado();
      return;
    }

    // modo 'plantilla'
    const ok = []; const errs = [];
    setProgreso({ actual: 0, total: filas.length, label: '' });
    for (let i = 0; i < filas.length; i++) {
      const f = filas[i];
      const catId = catMap[(f.categoria || '').trim().toLowerCase()];
      setProgreso({ actual: i + 1, total: filas.length, label: f.nombre || '' });
      if (!catId) {
        errs.push({ fila: i + 2, mensaje: `Categoría "${f.categoria}" no existe.` });
        continue;
      }
      const resProd = await crearProducto({
        categoriaId: catId, nombre: f.nombre, codigoBase: f.codigo_base,
        color: f.color, material: f.material, medidas: f.medidas, descripcion: f.descripcion
      }, currentUser);
      if (!resProd.ok) {
        errs.push({ fila: i + 2, mensaje: `Producto "${f.nombre}": ${resProd.error}` });
        continue;
      }
      const cantidad = Number(f.cantidad_inicial);
      if (cantidad > 0 && f.codigo_base) {
        const resItems = await crearItemsLote({
          productoId: resProd.data.id, codigoBase: f.codigo_base.toUpperCase(),
          cantidad, estadoInicial: 'disponible', ubicacion: f.ubicacion || null
        }, currentUser);
        if (!resItems.ok) errs.push({ fila: i + 2, mensaje: `Items de "${f.nombre}": ${resItems.error}` });
      }
      ok.push(resProd.data.id);
    }
    setImportando(false);
    setResultado({ tipo: 'plantilla', ok: ok.length, errores: errs });
    toast.success(`${ok.length} de ${filas.length} productos importados`, {
      description: errs.length > 0 ? `${errs.length} con errores` : 'Sin errores'
    });
    if (onImportado) await onImportado();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={<span className="flex items-center gap-2"><Upload className="w-5 h-5 text-brand" /> Importar inventario desde CSV</span>}
    >
      <div className="space-y-3 p-1">
        <div className="card p-3 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 text-[12px]">
          <strong>📌 Dos formatos soportados (auto-detectados):</strong>
          <div className="mt-2 space-y-1 text-blue-800/80 dark:text-blue-200/80">
            <div>
              <strong>A) Por seriales</strong> (preserva códigos físicos existentes) — columnas:
              <code className="ml-1 text-[10px] bg-white/40 dark:bg-black/20 px-1 rounded">categoria, producto, codigo_serial, estado, ubicacion</code>
              <span className="block text-[10px] ml-3 text-fg-muted mt-0.5">Una fila por item físico. Agrupa por producto automáticamente. Útil para tu Excel original con códigos PC-001, PDA-001, etc.</span>
            </div>
            <div>
              <strong>B) Por plantilla</strong> (auto-genera N seriales) — columnas:
              <code className="ml-1 text-[10px] bg-white/40 dark:bg-black/20 px-1 rounded">categoria, nombre, codigo_base, ..., cantidad_inicial, ubicacion</code>
              <span className="block text-[10px] ml-3 text-fg-muted mt-0.5">Una fila por producto, MOE crea N items con códigos auto-numerados.</span>
            </div>
          </div>
        </div>

        <div className="card p-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-[12px]">Plantillas descargables:</div>
          <div className="flex gap-2">
            <button onClick={() => descargarPlantilla('plantilla_seriales', COLUMNAS_SERIALES, EJEMPLO_SERIALES)} className="btn-ghost text-[11px]">
              <Download className="w-3.5 h-3.5" /> Por seriales
            </button>
            <button onClick={() => descargarPlantilla('plantilla_simple', COLUMNAS_TEMPLATE, EJEMPLO_TEMPLATE)} className="btn-ghost text-[11px]">
              <Download className="w-3.5 h-3.5" /> Por plantilla
            </button>
          </div>
        </div>

        {!archivo ? (
          <label className="block">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => e.target.files?.[0] && handleArchivo(e.target.files[0])}
              className="hidden"
            />
            <div className="border-2 border-dashed border-border hover:border-brand/50 rounded-xl p-8 text-center cursor-pointer transition">
              <Upload className="w-8 h-8 mx-auto text-fg-subtle mb-2" />
              <div className="text-sm font-semibold">Subir CSV de inventario</div>
              <div className="text-[10px] text-fg-subtle mt-1">Auto-detecta el formato según los headers</div>
            </div>
          </label>
        ) : (
          <>
            <div className="flex items-center justify-between p-2 rounded-lg border border-border bg-surface-sunken/30">
              <div className="flex items-center gap-2 text-[12px] min-w-0">
                <FileText className="w-4 h-4 text-brand flex-shrink-0" />
                <span className="font-semibold truncate">{archivo.name}</span>
                <span className="text-fg-subtle text-[11px]">· {filas.length} filas</span>
                {modo && (
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    modo === 'seriales' ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                    : 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-500/30'
                  }`}>
                    Modo: {modo === 'seriales' ? 'Por seriales' : 'Por plantilla'}
                  </span>
                )}
              </div>
              <button onClick={reset} className="text-fg-muted hover:text-red-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {!modo && (
              <div className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/40 dark:bg-red-500/5 text-[12px]">
                <strong className="text-red-700 dark:text-red-300">Formato no reconocido</strong>
                <p className="mt-1">El CSV debe tener una columna <code>codigo_serial</code> (modo por seriales) o <code>cantidad_inicial</code> (modo por plantilla).</p>
                <p className="mt-1">Headers detectados: <code>{headers.join(', ')}</code></p>
              </div>
            )}

            {errores.length > 0 && (
              <details className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/40 dark:bg-red-500/5">
                <summary className="text-[12px] font-semibold text-red-700 dark:text-red-300 cursor-pointer">
                  {errores.length} filas con errores de validación
                </summary>
                <ul className="mt-2 space-y-0.5 text-[11px] max-h-60 overflow-y-auto">
                  {errores.slice(0, 50).map((e, i) => (
                    <li key={i}>Fila {e.fila}: {e.mensaje}</li>
                  ))}
                  {errores.length > 50 && <li className="text-fg-subtle">... y {errores.length - 50} más</li>}
                </ul>
              </details>
            )}

            {modo && !resultado && (
              <button
                onClick={handleImportar}
                disabled={importando || filas.length === 0}
                className="btn-primary w-full justify-center text-base py-3"
              >
                {importando ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Importando {progreso.actual} de {progreso.total}{progreso.label ? ` · ${progreso.label}` : ''}...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    {modo === 'seriales'
                      ? `Importar ${filas.length} items (preserva seriales)`
                      : `Importar ${filas.length} productos`}
                  </>
                )}
              </button>
            )}

            {resultado && (
              <div className={`card p-4 ${resultado.errores.length === 0 ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10' : 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10'}`}>
                <div className="flex items-center gap-2 mb-1">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <strong className="text-sm">
                    {resultado.tipo === 'seriales' ? (
                      <>
                        {resultado.productos_creados} nuevos + {resultado.productos_existentes} existentes ·{' '}
                        {resultado.items_creados} items creados
                      </>
                    ) : (
                      <>{resultado.ok} de {filas.length} productos importados</>
                    )}
                    {resultado.errores.length > 0 && ` · ${resultado.errores.length} con error`}
                  </strong>
                </div>
                {resultado.errores.length > 0 && (
                  <details className="mt-2">
                    <summary className="text-[11px] cursor-pointer text-fg-muted">Ver errores</summary>
                    <ul className="mt-1 text-[11px] space-y-0.5 max-h-40 overflow-y-auto">
                      {resultado.errores.map((e, i) => (
                        <li key={i}>
                          {e.fila ? `Fila ${e.fila}: ` : `${e.producto}: `}{e.mensaje}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <button onClick={reset} className="btn-ghost text-[11px] mt-3">
                  Importar otro archivo
                </button>
              </div>
            )}
          </>
        )}

        <button onClick={onClose} className="btn-ghost w-full">Cerrar</button>
      </div>
    </Modal>
  );
}

function validar(filas, categorias, modo) {
  if (!modo) return [];
  const catNombres = new Set(categorias.map((c) => c.nombre.toLowerCase()));
  const errs = [];
  filas.forEach((f, i) => {
    const errsFila = [];
    if (!f.categoria?.trim()) errsFila.push('falta categoria');
    else if (!catNombres.has(f.categoria.trim().toLowerCase())) {
      errsFila.push(`categoria "${f.categoria}" no existe`);
    }
    if (modo === 'seriales') {
      if (!f.producto?.trim()) errsFila.push('falta producto');
      if (!f.codigo_serial?.trim()) errsFila.push('falta codigo_serial');
    } else {
      if (!f.nombre?.trim()) errsFila.push('falta nombre');
    }
    if (errsFila.length) errs.push({ fila: i + 2, mensaje: errsFila.join(' · ') });
  });
  return errs;
}
