import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, FileSpreadsheet, Link2, Upload } from 'lucide-react';
import { money, fmtFechaCorta } from '../../utils/format.js';
import { parseExtracto, fetchPagosConciliables, marcarConciliado } from '../../data/conciliacion.js';

/**
 * Conciliación bancaria: sube el extracto (CSV) y cruza cada movimiento contra
 * los pagos ya registrados (eventos + cartera) del mismo monto. Al conciliar,
 * el pago queda marcado como conciliado.
 */
export function ConciliacionBancaria() {
  const [movs, setMovs] = useState([]);          // movimientos del extracto
  const [conciliados, setConciliados] = useState({}); // idx → etiqueta conciliada
  const [pagos, setPagos] = useState([]);         // pagos sin conciliar (candidatos)
  const [cargando, setCargando] = useState(true);
  const fileRef = useRef(null);

  const reloadPagos = async () => { setCargando(true); setPagos(await fetchPagosConciliables()); setCargando(false); };
  useEffect(() => { reloadPagos(); }, []);

  const subir = (file) => {
    if (!file) return;
    const r = new FileReader();
    r.onload = (e) => {
      const m = parseExtracto(String(e.target.result || ''));
      if (m.length === 0) { toast.error('No se encontraron movimientos', { description: 'Revisa que el CSV tenga columnas de fecha y valor.' }); return; }
      setMovs(m); setConciliados({});
      toast.success(`${m.length} movimientos cargados`);
    };
    r.readAsText(file, 'utf-8');
  };

  // Candidato disponible para un monto (no usado por otro movimiento ya conciliado).
  const candidatoDe = (valor) => pagos.find((p) => p.monto === valor);

  const conciliar = async (idx, valor) => {
    const cand = candidatoDe(valor);
    if (!cand) return;
    const res = await marcarConciliado(cand.tipo, cand.id);
    if (!res.ok) return toast.error('No se pudo conciliar', { description: res.error });
    setPagos((prev) => prev.filter((p) => !(p.id === cand.id && p.tipo === cand.tipo)));
    setConciliados((prev) => ({ ...prev, [idx]: cand.etiqueta }));
    toast.success('Movimiento conciliado');
  };

  const kpis = useMemo(() => {
    const conc = Object.keys(conciliados).length;
    const conCoinc = movs.filter((m, i) => conciliados[i] || candidatoDe(m.valor)).length;
    return { total: movs.length, conciliados: conc, sinCoincidencia: movs.length - conCoinc, pagosSinConciliar: pagos.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movs, conciliados, pagos]);

  return (
    <div className="space-y-4">
      {/* Subir extracto */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1">
          <div className="text-sm font-semibold flex items-center gap-1.5"><FileSpreadsheet className="w-4 h-4 text-brand" /> Extracto del banco (CSV)</div>
          <div className="text-[11px] text-fg-muted mt-0.5">Columnas esperadas: <span className="font-mono">fecha</span>, <span className="font-mono">valor</span> (o monto/crédito), opcional <span className="font-mono">descripción</span> y <span className="font-mono">referencia</span>.</div>
        </div>
        <button onClick={() => fileRef.current?.click()} className="btn-primary text-[12px]">
          <Upload className="w-4 h-4" /> Subir extracto
        </button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={(e) => subir(e.target.files?.[0])} className="hidden" />
      </div>

      {/* KPIs */}
      {movs.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label="Movimientos" valor={kpis.total} />
          <Kpi label="Conciliados" valor={kpis.conciliados} tono="emerald" />
          <Kpi label="Sin coincidencia" valor={kpis.sinCoincidencia} tono="amber" />
          <Kpi label="Pagos sin conciliar" valor={kpis.pagosSinConciliar} tono="indigo" />
        </div>
      )}

      {/* Lista de movimientos */}
      {movs.length === 0 ? (
        <div className="card p-10 text-center">
          <FileSpreadsheet className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
          <div className="text-sm font-semibold mb-1">Sube el extracto para empezar a cruzar</div>
          <div className="text-xs text-fg-muted">
            Hay <strong>{cargando ? '…' : pagos.length}</strong> pago(s) registrado(s) sin conciliar esperando coincidencia.
          </div>
        </div>
      ) : (
        <div className="card divide-y divide-border overflow-hidden">
          {movs.map((m, i) => {
            const yaConc = conciliados[i];
            const cand = !yaConc && candidatoDe(m.valor);
            return (
              <div key={i} className="px-3 py-2.5 flex items-center gap-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold tabular-nums">{money(m.valor)}</div>
                  <div className="text-[11px] text-fg-muted truncate">
                    {m.fecha ? fmtFechaCorta(m.fecha) : '—'}{m.descripcion ? ` · ${m.descripcion}` : ''}{m.referencia ? ` · ${m.referencia}` : ''}
                  </div>
                </div>

                {yaConc ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-4 h-4" /> Conciliado · {yaConc}
                  </div>
                ) : cand ? (
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    <span className="text-[11px] text-fg-muted truncate max-w-[220px]">↔ {cand.etiqueta}</span>
                    <button onClick={() => conciliar(i, m.valor)} className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1">
                      <Link2 className="w-3.5 h-3.5" /> Conciliar
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">Sin coincidencia</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, valor, tono = 'muted' }) {
  const t = {
    emerald: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400',
    indigo: 'text-[#4D23B8] dark:text-purple-300',
    muted: 'text-fg'
  }[tono];
  return (
    <div className="card p-4 text-center">
      <div className={`text-2xl font-bold tabular-nums ${t}`}>{valor}</div>
      <div className="text-[10px] uppercase tracking-wider font-bold text-fg-muted mt-0.5">{label}</div>
    </div>
  );
}
