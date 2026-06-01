-- =====================================================================
-- MOE · Migración 023 · Registro de facturas Sigo en cotizaciones
--
-- MOE NO emite facturas — eso lo hace Sigo afuera. Esta migración sólo
-- agrega los campos para REGISTRAR la factura que ya emitieron en Sigo,
-- para que MOE pueda:
--   · Cruzar cotización ↔ factura ↔ pagos
--   · Avisar a contabilidad qué falta facturar
--   · Generar reportes para el contador externo (formato DIAN)
--
-- Modelo: una factura por cotización (1:1). Si Decolounge llega a
-- necesitar facturas partidas, se ampliará el modelo después.
-- =====================================================================

alter table public.cotizaciones
  add column if not exists numero_factura text,
  add column if not exists fecha_factura date,
  add column if not exists monto_facturado numeric(14,2),
  add column if not exists factura_anulada boolean default false,
  add column if not exists factura_anulada_motivo text,
  add column if not exists factura_anulada_en timestamptz,
  add column if not exists factura_registrada_por uuid references public.usuarios(id),
  add column if not exists factura_registrada_en timestamptz;

-- Índice para buscar rápido por número de factura
create index if not exists idx_cotizaciones_numero_factura
  on public.cotizaciones (numero_factura)
  where numero_factura is not null;

-- Unicidad por número de factura (cuando existe) - así Sigo y MOE
-- tienen la misma fuente de verdad
create unique index if not exists idx_cotizaciones_numero_factura_unique
  on public.cotizaciones (numero_factura)
  where numero_factura is not null and factura_anulada = false;

comment on column public.cotizaciones.numero_factura is
  'Número de factura que emitió Sigo. MOE sólo lo registra.';
comment on column public.cotizaciones.fecha_factura is
  'Fecha en que Sigo emitió la factura.';
comment on column public.cotizaciones.monto_facturado is
  'Monto exacto que aparece en la factura Sigo (puede diferir del total cotizado si hubo descuento, retenciones, etc.).';

-- =====================================================================
-- Validación:
--   select count(*) from public.cotizaciones where numero_factura is not null;
-- =====================================================================
