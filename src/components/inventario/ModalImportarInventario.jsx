import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Download, FileText, Loader2, Upload, X } from 'lucide-react';
import { Modal } from '../shared/Modal.jsx';
import { Fld } from '../shared/Fld.jsx';
import { parsearCSV, descargarPlantilla } from '../../data/importHistorico.js';
import { crearProducto, crearItemsLote } from '../../data/inventario.js';

const COLUMNAS_TEMPLATE = [
  'categoria', 'nombre', 'codigo_base', 'color', 'material', 'medidas',
  'descripcion', 'cantidad_inicial', 'ubicacion'
];

const EJEMPLO_TEMPLATE = {
  categoria: 'Poltronas',
  nombre: 'Poltrona California blanca',
  codigo_base: 'POL-CAL',
  color: 'Blanco',
  material: 'Cuero sintético',
  medidas: '100x80x70 cm',
  descripcion: 'Estilo lounge moderna',
  cantidad_inicial: '12',
  ubicacion: 'Bodega A · fila 3'
};

/**
 * Importar inventario desde CSV.
 * Crea productos + items en lote. Acepta CSV con columnas:
 *   categoria, nombre, codigo_base, color, material, medidas,
 *   descripcion, cantidad_inicial, ubicacion
 */
export function ModalImportarInventario({ open, onClose, categorias, currentUser, onImportado }) {
  const [archivo, setArchivo] = useState(null);
  const [filas, setFilas] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [errores, setErrores] = useState([]);
  const [importando, setImportando] = useState(false);
  const [progreso, setProgreso] = useState({ actual: 0, total: 0 });
  const [resultado, setResultado] = useState(null);

  const handleArchivo = async (file) => {
    setArchivo(file);
    setResultado(null);
    const texto = await file.text();
    const { headers: hdrs, rows } = parsearCSV(texto);
    setHeaders(hdrs);
    setFilas(rows);
    setErrores(validar(rows, categorias));
  };

  const handleImportar = async () => {
    if (!filas.length) return;
    setImportando(true);
    setResultado(null);
    const ok = []; const errs = [];
    setProgreso({ actual: 0, total: filas.length });

    // Map de categorías por nombre (insensible)
    const catMap = {};
    categorias.forEach((c) => { catMap[c.nombre.toLowerCase()] = c.id; });

    for (let i = 0; i < filas.length; i++) {
      const f = filas[i];
      const catNombre = (f.categoria || '').trim().toLowerCase();
      const categoriaId = catMap[catNombre];
      if (!categoriaId) {
        errs.push({ fila: i + 2, mensaje: `Categoría "${f.categoria}" no existe. Créala primero.` });
        setProgreso({ actual: i + 1, total: filas.length });
        continue;
      }
      // Crear producto
      const resProd = await crearProducto({
        categoriaId,
        nombre: f.nombre,
        codigoBase: f.codigo_base,
        color: f.color,
        material: f.material,
        medidas: f.medidas,
        descripcion: f.descripcion
      }, currentUser);
      if (!resProd.ok) {
        errs.push({ fila: i + 2, mensaje: `Producto "${f.nombre}": ${resProd.error}` });
        setProgreso({ actual: i + 1, total: filas.length });
        continue;
      }
      // Crear items
      const cantidad = Number(f.cantidad_inicial);
      if (cantidad > 0 && f.codigo_base) {
        const resItems = await crearItemsLote({
          productoId: resProd.data.id,
          codigoBase: f.codigo_base.toUpperCase(),
          cantidad,
          estadoInicial: 'disponible',
          ubicacion: f.ubicacion || null
        }, currentUser);
        if (!resItems.ok) {
          errs.push({ fila: i + 2, mensaje: `Items de "${f.nombre}": ${resItems.error}` });
        }
      }
      ok.push(resProd.data.id);
      setProgreso({ actual: i + 1, total: filas.length });
    }

    setImportando(false);
    setResultado({ ok: ok.length, errores: errs });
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
          <strong>📌 Antes de importar:</strong>
          <ul className="mt-1 space-y-0.5 list-disc list-inside text-blue-800/80 dark:text-blue-200/80">
            <li>Las <strong>categorías</strong> deben existir antes (créalas con el botón "Categorías" si faltan)</li>
            <li>Cada fila crea 1 producto + N items con seriales auto-numerados (CÓDIGO-001, -002...)</li>
            <li>Los items quedan en estado <strong>disponible</strong> en la ubicación indicada</li>
            <li>Los CSV exportados desde Excel pueden usar coma (,) o punto y coma (;)</li>
          </ul>
        </div>

        <div className="card p-3 flex items-center justify-between gap-3">
          <div className="text-[12px]">
            <strong>Plantilla CSV</strong> con columnas y ejemplo.
          </div>
          <button
            onClick={() => descargarPlantilla('plantilla_inventario', COLUMNAS_TEMPLATE, EJEMPLO_TEMPLATE)}
            className="btn-ghost text-[11px]"
          >
            <Download className="w-3.5 h-3.5" /> Descargar plantilla
          </button>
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
            </div>
          </label>
        ) : (
          <>
            <div className="flex items-center justify-between p-2 rounded-lg border border-border bg-surface-sunken/30">
              <div className="flex items-center gap-2 text-[12px] min-w-0">
                <FileText className="w-4 h-4 text-brand flex-shrink-0" />
                <span className="font-semibold truncate">{archivo.name}</span>
                <span className="text-fg-subtle text-[11px]">· {filas.length} filas</span>
              </div>
              <button onClick={() => { setArchivo(null); setFilas([]); setResultado(null); }} className="text-fg-muted hover:text-red-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errores.length > 0 && (
              <details className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/40 dark:bg-red-500/5">
                <summary className="text-[12px] font-semibold text-red-700 dark:text-red-300 cursor-pointer">
                  {errores.length} filas con errores de validación
                </summary>
                <ul className="mt-2 space-y-0.5 text-[11px]">
                  {errores.slice(0, 20).map((e, i) => (
                    <li key={i}>Fila {e.fila}: {e.mensaje}</li>
                  ))}
                </ul>
              </details>
            )}

            {filas.length > 0 && !resultado && (
              <button
                onClick={handleImportar}
                disabled={importando || filas.length === 0}
                className="btn-primary w-full justify-center text-base py-3"
              >
                {importando ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Importando {progreso.actual} de {progreso.total}...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    Importar {filas.length} productos
                  </>
                )}
              </button>
            )}

            {resultado && (
              <div className={`card p-4 ${resultado.errores.length === 0 ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10' : 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10'}`}>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <strong className="text-sm">
                    {resultado.ok} productos importados
                    {resultado.errores.length > 0 && ` · ${resultado.errores.length} con error`}
                  </strong>
                </div>
                {resultado.errores.length > 0 && (
                  <details className="mt-2">
                    <summary className="text-[11px] cursor-pointer text-fg-muted">Ver errores</summary>
                    <ul className="mt-1 text-[11px] space-y-0.5 max-h-40 overflow-y-auto">
                      {resultado.errores.map((e, i) => <li key={i}>Fila {e.fila}: {e.mensaje}</li>)}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </>
        )}

        <button onClick={onClose} className="btn-ghost w-full">Cerrar</button>
      </div>
    </Modal>
  );
}

function validar(filas, categorias) {
  const catNombres = new Set(categorias.map((c) => c.nombre.toLowerCase()));
  const errs = [];
  filas.forEach((f, i) => {
    const errsFila = [];
    if (!f.nombre?.trim()) errsFila.push('falta nombre');
    if (!f.categoria?.trim()) errsFila.push('falta categoria');
    else if (!catNombres.has(f.categoria.trim().toLowerCase())) {
      errsFila.push(`categoria "${f.categoria}" no existe`);
    }
    if (errsFila.length) errs.push({ fila: i + 2, mensaje: errsFila.join(' · ') });
  });
  return errs;
}
