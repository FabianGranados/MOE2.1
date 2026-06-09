-- =====================================================================
-- MOE · Migración 058 · Conciliación bancaria
--
-- Para cruzar el extracto del banco contra los pagos ya registrados se marca
-- cada pago como "conciliado". Aplica a los pagos de eventos (tabla pagos) y a
-- los abonos de cartera (tabla cartera_abonos). El extracto subido se trabaja
-- en sesión; lo que persiste es qué pago quedó conciliado.
-- =====================================================================

alter table public.pagos
  add column if not exists conciliado    boolean not null default false,
  add column if not exists conciliado_en timestamptz;

alter table public.cartera_abonos
  add column if not exists conciliado    boolean not null default false,
  add column if not exists conciliado_en timestamptz;
