-- =====================================================================
-- MOE · Migración 053 · Cartera manual · campos de la "Hoja 2" del Excel
--
-- La cartera manual se gestiona como el Excel de cobranza: por factura, con
-- su cotización, contacto, fechas de factura/pago. El "estado de cartera"
-- (al día / vencida) y los "días en mora" se calculan en la app a partir de
-- la fecha de vencimiento; "saldada SÍ/NO" = estado pagada/pendiente.
-- =====================================================================

alter table public.cartera_manual
  add column if not exists numero_factura    text,
  add column if not exists numero_cotizacion text,
  add column if not exists contacto_nombre   text,
  add column if not exists email             text,
  add column if not exists fecha_factura     date,
  add column if not exists fecha_pago        date;  -- cuándo se saldó
