import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle, ArrowRight, CheckCircle2, Download, FileText, Loader2,
  ShoppingCart, TrendingUp, Upload, X
} from 'lucide-react';
import { money } from '../../utils/format.js';
import {
  parsearCSV,
  validarCotizaciones, validarPagos, validarGastos,
  importarCotizaciones, importarPagos, importarGastos,
  contarHistorico, descargarPlantilla
} from '../../data/importHistorico.js';

const TABS = [
  { key: 'cotizaciones', label: '1. Cotizaciones (ventas)', Icon: TrendingUp,
    columnas: [
      'numero', 'version', 'fecha_evento', 'razon_social', 'nit_cliente',
      'tipo_persona', 'tipo_evento', 'comercial_alias',
      'total_vendido', 'estado', 'ciudad', 'direccion',
      'contacto_nombre', 'contacto_telefono', 'contacto_email',
      'numero_factura', 'fecha_factura', 'monto_facturado'
    ],
    ejemplo: {
      numero: 'HIST-2024-001', version: '1', fecha_evento: '2024-03-15',
      razon_social: 'HOTEL CASA DANN CARLTON', nit_cliente: '860005555-1',
      tipo_persona: 'JURIDICA', tipo_evento: 'Corporativo',
      comercial_alias: 'Paola', total_vendido: '5000000', estado: 'VENDIDO',
      ciudad: 'Bogotá', direccion: 'Carrera 10 #100-25',
      contacto_nombre: 'Catalina Gomez', contacto_telefono: '3001234567',
      contacto_email: 'eventos@hotel.com',
      numero_factura: 'FAC-2024-042', fecha_factura: '2024-03-20',
      monto_facturado: '5000000'
    },
    obligatorios: ['fecha_evento', 'razon_social', 'total_vendido'] },
  { key: 'pagos', label: '2. Pagos cobrados', Icon: CheckCircle2,
    columnas: ['numero_cotizacion', 'fecha', 'monto', 'metodo', 'banco', 'referencia'],
    ejemplo: {
      numero_cotizacion: 'HIST-2024-001', fecha: '2024-02-15',
      monto: '2500000', metodo: 'Transferencia',
      banco: 'BANCOLOMBIA DECO', referencia: '1234567890'
    },
    obligatorios: ['numero_cotizacion', 'fecha', 'monto'] },
  { key: 'gastos', label: '3. Gastos / egresos', Icon: ShoppingCart,
    columnas: [
      'fecha_pago', 'concepto', 'descripcion',
      'proveedor_nombre', 'proveedor_nit', 'monto',
      'categoria', 'centro_costos', 'numero_cotizacion', 'banco_origen'
    ],
    ejemplo: {
      fecha_pago: '2024-03-10', concepto: '100 sillas Tiffany',
      descripcion: '', proveedor_nombre: 'Mobiliario ABC',
      proveedor_nit: '900123456-7', monto: '800000',
      categoria: 'Materia prima', centro_costos: 'EVENTO',
      numero_cotizacion: 'HIST-2024-001', banco_origen: 'BANCOLOMBIA DECO'
    },
    obligatorios: ['fecha_pago', 'concepto', 'monto'] }
];

export function ImportarHistoricoView({ onReloadEvents }) {
  const [tab, setTab] = useState('cotizaciones');
  const [contadores, setContadores] = useState(null);
  const [archivo, setArchivo] = useState(null);
  const [filasParsed, setFilasParsed] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [validacion, setValidacion] = useState(null);
  const [importando, setImportando] = useState(false);
  const [progreso, setProgreso] = useState({ actual: 0, total: 0 });
  const [resultado, setResultado] = useState(null);

  const tabInfo = TABS.find((t) => t.key === tab);

  const reloadContadores = async () => {
    const c = await contarHistorico();
    if (c) setContadores(c);
  };

  useEffect(() => { reloadContadores(); }, []);

  const resetEstadoTab = () => {
    setArchivo(null);
    setFilasParsed([]);
    setHeaders([]);
    setValidacion(null);
    setResultado(null);
    setProgreso({ actual: 0, total: 0 });
  };

  const handleArchivo = async (file) => {
    setArchivo(file);
    setResultado(null);
    setValidacion(null);
    const texto = await file.text();
    const { headers: hdrs, rows } = parsearCSV(texto);
    setHeaders(hdrs);
    setFilasParsed(rows);

    // Validar según tab
    let v;
    if (tab === 'cotizaciones') v = validarCotizaciones(rows);
    else if (tab === 'pagos') v = validarPagos(rows);
    else v = validarGastos(rows);
    setValidacion(v);
  };

  const handleImportar = async () => {
    if (!validacion || validacion.validas.length === 0) return;
    setImportando(true);
    setResultado(null);
    setProgreso({ actual: 0, total: validacion.validas.length });

    const onProgress = (actual, total) => setProgreso({ actual, total });

    let res;
    if (tab === 'cotizaciones') res = await importarCotizaciones(validacion.validas, onProgress);
    else if (tab === 'pagos') res = await importarPagos(validacion.validas, onProgress);
    else res = await importarGastos(validacion.validas, onProgress);

    setImportando(false);
    setResultado(res);
    toast.success(`${res.ok} de ${validacion.validas.length} importadas`, {
      description: res.errores.length > 0 ? `${res.errores.length} con errores` : 'Sin errores'
    });
    await reloadContadores();
    if (onReloadEvents) await onReloadEvents();
  };

  const cambiarTab = (nuevoTab) => {
    setTab(nuevoTab);
    resetEstadoTab();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-serif font-semibold tracking-tight">Importar histórico</h1>
        <p className="text-xs text-fg-muted mt-0.5">
          Sube ventas, pagos y gastos de años anteriores (2024, 2025...) para que los KPIs
          y reportes muestren el histórico completo. Sólo gerencia/contabilidad/contador.
        </p>
      </div>

      {/* Estado actual */}
      {contadores && (
        <div className="grid grid-cols-3 gap-3">
          <ContadorBox
            label="Cotizaciones históricas"
            valor={contadores.cotizaciones}
            extra={`+ ${contadores.cotizaciones_app} del sistema`}
          />
          <ContadorBox
            label="Pagos históricos"
            valor={contadores.pagos}
            extra={`+ ${contadores.pagos_app} del sistema`}
          />
          <ContadorBox
            label="Gastos históricos"
            valor={contadores.gastos}
            extra={`+ ${contadores.gastos_app} del sistema`}
          />
        </div>
      )}

      {/* Banner explicativo */}
      <div className="card p-3 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 text-[12px]">
        <strong className="text-blue-900 dark:text-blue-200">📌 Cómo funciona:</strong>
        <ol className="mt-1 text-blue-800/90 dark:text-blue-200/80 space-y-0.5 list-decimal list-inside">
          <li>Importa las <strong>cotizaciones</strong> primero (cada una con su total).</li>
          <li>Luego los <strong>pagos cobrados</strong> (deben hacer referencia al número de cotización).</li>
          <li>Por último los <strong>gastos ejecutados</strong> (opcional vincularlos a una cotización).</li>
        </ol>
        <p className="mt-1 text-blue-800/80 dark:text-blue-200/70">
          Todo lo importado lleva una etiqueta de "histórico" — aparece en KPIs y reportes pero no en alertas operativas activas.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => {
          const { Icon } = t;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => cambiarTab(t.key)}
              className={`px-3 py-2 text-[12px] font-semibold transition border-b-2 -mb-px flex items-center gap-1.5 ${
                active ? 'border-brand text-brand' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Contenido del tab */}
      <div className="space-y-4">
        {/* Plantilla descargable */}
        <div className="card p-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-[12px]">
            <strong>Plantilla CSV</strong> con los headers y un ejemplo.
            Columnas obligatorias: <code className="text-[10px] bg-surface-sunken px-1 py-0.5 rounded">{tabInfo.obligatorios.join(', ')}</code>
          </div>
          <button
            onClick={() => descargarPlantilla(`plantilla_${tab}`, tabInfo.columnas, tabInfo.ejemplo)}
            className="btn-ghost text-[11px]"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar plantilla
          </button>
        </div>

        {/* Upload */}
        {!archivo ? (
          <label className="block">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => e.target.files?.[0] && handleArchivo(e.target.files[0])}
              className="hidden"
            />
            <div className="border-2 border-dashed border-border hover:border-brand/50 rounded-xl p-10 text-center cursor-pointer transition">
              <Upload className="w-10 h-10 mx-auto text-fg-subtle mb-2" />
              <div className="text-sm font-semibold">Subir CSV de {tabInfo.label.replace(/^\d+\.\s*/, '').toLowerCase()}</div>
              <div className="text-[11px] text-fg-subtle mt-1">Acepta separador coma (,) o punto y coma (;)</div>
            </div>
          </label>
        ) : (
          <>
            <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-surface-sunken/30">
              <div className="flex items-center gap-2 text-[12px] min-w-0">
                <FileText className="w-4 h-4 text-brand flex-shrink-0" />
                <span className="font-semibold truncate">{archivo.name}</span>
                <span className="text-fg-subtle text-[11px]">· {(archivo.size / 1024).toFixed(0)} KB · {filasParsed.length} filas</span>
              </div>
              <button onClick={resetEstadoTab} className="text-fg-muted hover:text-red-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {validacion && (
              <>
                {/* Stats */}
                <div className="grid grid-cols-3 gap-2">
                  <StatBox label="Total" valor={filasParsed.length} color="brand" />
                  <StatBox label="Válidas" valor={validacion.validas.length} color="success" />
                  <StatBox label="Con error" valor={validacion.errores.length} color={validacion.errores.length > 0 ? 'danger' : 'success'} />
                </div>

                {/* Headers detectados */}
                <div className="card p-3 text-[11px]">
                  <strong className="text-fg-muted">Columnas detectadas:</strong>{' '}
                  {headers.map((h) => {
                    const esperada = tabInfo.columnas.includes(h);
                    return (
                      <span key={h} className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono mr-1 mb-1 border ${
                        esperada ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                        : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/30'
                      }`}>
                        {h}{!esperada && ' (no se usa)'}
                      </span>
                    );
                  })}
                </div>

                {/* Errores */}
                {validacion.errores.length > 0 && (
                  <details className="card p-3 border-red-200 dark:border-red-500/30 bg-red-50/40 dark:bg-red-500/5">
                    <summary className="text-[12px] font-semibold text-red-700 dark:text-red-300 cursor-pointer">
                      {validacion.errores.length} filas con errores (clic para ver)
                    </summary>
                    <ul className="mt-2 space-y-1 text-[11px] max-h-60 overflow-y-auto">
                      {validacion.errores.slice(0, 50).map((e, i) => (
                        <li key={i} className="text-red-800 dark:text-red-300">
                          <strong>Fila {e.fila}:</strong> {e.mensaje}
                        </li>
                      ))}
                      {validacion.errores.length > 50 && (
                        <li className="text-fg-subtle">... y {validacion.errores.length - 50} más</li>
                      )}
                    </ul>
                  </details>
                )}

                {/* Preview de las primeras válidas */}
                {validacion.validas.length > 0 && (
                  <div className="card overflow-hidden">
                    <div className="px-3 py-2 border-b border-border text-[11px] font-semibold">
                      Preview · primeras {Math.min(5, validacion.validas.length)} filas a importar
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px]">
                        <thead className="bg-surface-sunken/50">
                          <tr>
                            {Object.keys(validacion.validas[0]).slice(0, 6).map((k) => (
                              <th key={k} className="px-2 py-1 text-left font-semibold text-fg-muted">{k}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {validacion.validas.slice(0, 5).map((r, i) => (
                            <tr key={i} className="border-t border-border">
                              {Object.keys(r).slice(0, 6).map((k) => (
                                <td key={k} className="px-2 py-1 truncate max-w-[140px]">{r[k]}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Botón importar */}
                {!resultado && (
                  <button
                    onClick={handleImportar}
                    disabled={importando || validacion.validas.length === 0}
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
                        Importar {validacion.validas.length} {validacion.validas.length === 1 ? 'fila' : 'filas'}
                      </>
                    )}
                  </button>
                )}

                {/* Resultado */}
                {resultado && (
                  <div className={`card p-4 ${resultado.errores.length === 0 ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10' : 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10'}`}>
                    <div className="flex items-center gap-2 mb-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      <strong className="text-sm">
                        {resultado.ok} importadas
                        {resultado.errores.length > 0 && ` · ${resultado.errores.length} con error`}
                      </strong>
                    </div>
                    {resultado.errores.length > 0 && (
                      <details>
                        <summary className="text-[11px] text-fg-muted cursor-pointer">Ver errores</summary>
                        <ul className="mt-2 space-y-0.5 text-[11px] max-h-60 overflow-y-auto">
                          {resultado.errores.map((e, i) => (
                            <li key={i}>Fila {e.fila}: {e.mensaje}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <button onClick={resetEstadoTab} className="btn-ghost text-[11px] mt-3">
                      Importar otro archivo
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ContadorBox({ label, valor, extra }) {
  return (
    <div className="card p-3">
      <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{valor}</div>
      {extra && <div className="text-[10px] text-fg-subtle">{extra}</div>}
    </div>
  );
}

function StatBox({ label, valor, color }) {
  const cls = {
    brand: 'text-brand',
    success: 'text-emerald-600 dark:text-emerald-400',
    danger: 'text-red-600 dark:text-red-400'
  }[color];
  return (
    <div className="card p-2 text-center">
      <div className="text-[9px] uppercase tracking-wider text-fg-muted">{label}</div>
      <div className={`text-lg font-bold tabular-nums ${cls}`}>{valor}</div>
    </div>
  );
}
