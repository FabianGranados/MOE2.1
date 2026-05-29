-- =====================================================================
-- MOE · Migración 011 · Contador atómico para numero de cotización
--
-- Problema: la función next_cotizacion_numero() actual hace
--   select max(numero) → +1
-- Eso tiene una ventana de carrera microscópica: si dos asesores crean
-- una cotización en el mismo instante, ambos leen el mismo max y
-- intentan insertar el mismo numero+version. Uno pierde con duplicate
-- key violation.
--
-- Solución: una tabla `counters` con UPSERT atómico via
-- ON CONFLICT DO UPDATE ... RETURNING. Postgres garantiza que el
-- contador se incrementa una sola vez por llamada concurrente.
-- =====================================================================

-- 1) Tabla de contadores (key=value)
create table if not exists public.counters (
  key        text primary key,
  value      integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 2) Sembrar el contador del año actual con el max actual de cotizaciones,
--    para que la primera llamada devuelva max+1 (sin saltarse números).
insert into public.counters (key, value)
select 'cot_' || to_char(now(), 'YY'),
       coalesce(
         max(
           coalesce(
             nullif(substring(numero from 3), '')::integer,
             0
           )
         ),
         0
       )
from public.cotizaciones
where numero like to_char(now(), 'YY') || '%'
on conflict (key) do nothing;

-- 3) Reescribir la función: ahora hace INCR atómico contra counters
create or replace function public.next_cotizacion_numero()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  yy       text := to_char(now(), 'YY');
  k        text := 'cot_' || yy;
  next_val integer;
begin
  insert into public.counters (key, value, updated_at)
  values (k, 1, now())
  on conflict (key) do update
    set value = counters.value + 1,
        updated_at = now()
  returning value into next_val;

  return yy || lpad(next_val::text, 4, '0');
end;
$$;

-- 4) Permisos: cualquier authenticated puede llamarla
grant execute on function public.next_cotizacion_numero() to authenticated;

-- =====================================================================
-- Validación
--   select public.next_cotizacion_numero(); -- debe devolver el siguiente
--   select * from public.counters;          -- ver el estado del contador
-- =====================================================================
