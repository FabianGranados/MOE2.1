-- =====================================================================
-- MOE · Migración 060 · Canales por área en el chat del cliente
--
-- El cliente elige con qué ÁREA habla: 'comercial' (su asesor) o
-- 'contabilidad' (bandeja del equipo). El resto de roles quedan fuera del
-- chat del cliente. Cada hilo = (cliente, área). Lo existente queda como
-- 'comercial' (default al agregar la columna).
-- =====================================================================

alter table public.mensajes
  add column if not exists area text not null default 'comercial'
    check (area in ('comercial', 'contabilidad'));

create index if not exists idx_mensajes_area_hilo
  on public.mensajes (area, cliente_email, creado_en);
