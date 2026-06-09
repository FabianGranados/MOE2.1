-- =====================================================================
-- MOE · Migración 059 · Notas crédito + recordatorios de cobro
--
-- Nota crédito: ajuste que reduce la deuda de una cuenta (devolución,
-- descuento, anulación parcial), distinto de un abono (pago real). Se modela
-- como un movimiento de cartera_abonos con tipo='nota_credito' y estado
-- 'aplicado' (no pasa por validación bancaria ni por conciliación).
--
-- Recordatorio: próximo contacto de cobro agendado por cuenta.
-- =====================================================================

alter table public.cartera_abonos
  add column if not exists tipo text not null default 'abono'
    check (tipo in ('abono', 'nota_credito'));

alter table public.cartera_manual
  add column if not exists recordatorio_fecha date,
  add column if not exists recordatorio_nota  text;
