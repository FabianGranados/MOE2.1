-- =====================================================================
-- MOE · Migración 014 · Estado de pagos para validación contable
--
-- Hasta ahora los pagos sólo tenían un boolean `validado`. Ahora
-- contabilidad necesita 4 estados claros para procesar los soportes
-- recibidos del comercial:
--   · pendiente   → registrado, nadie lo ha revisado todavía (default)
--   · validado    → contabilidad confirmó en el banco
--   · rechazado   → contabilidad confirmó que NO entró (soporte falso o malo)
--   · en_espera   → contabilidad no tiene info suficiente para decidir
--
-- También guardamos motivo cuando se rechaza o queda en espera.
-- =====================================================================

alter table public.pagos
  add column if not exists estado text not null default 'pendiente'
    check (estado in ('pendiente', 'validado', 'rechazado', 'en_espera')),
  add column if not exists motivo_resolucion text;

-- Backfill: los pagos que ya tenían validado=true se marcan como 'validado'
update public.pagos
set estado = 'validado'
where validado = true and estado = 'pendiente';

-- Índice para que la consulta de "pagos por validar" sea rápida
create index if not exists idx_pagos_estado on public.pagos (estado);

-- =====================================================================
-- RLS · sólo contabilidad y roles superiores pueden cambiar el estado
-- =====================================================================
-- (Las policies de SELECT no cambian; quedan iguales que en 001/002)

drop policy if exists pagos_update on public.pagos;
create policy pagos_update on public.pagos
  for update using (
    public.my_role() in (
      'gerencia_general',
      'contador_externo',
      'asistente_contable',
      'coord_admin_financiero'
    )
  );

-- =====================================================================
-- Validación rápida
--   select estado, count(*) from public.pagos group by estado;
-- =====================================================================
