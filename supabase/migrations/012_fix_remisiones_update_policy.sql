-- =====================================================================
-- MOE · Migración 012 · Fix RLS UPDATE de remisiones — separar USING y WITH CHECK
--
-- Bug: la policy remisiones_update de 009 sólo tenía `USING` con la
-- condición `remisiones.finalizada = false`. Postgres usa el mismo
-- expression como `WITH CHECK` cuando no se especifica uno separado.
--
-- Al finalizar (UPDATE finalizada = true), Postgres evalúa:
--   · USING sobre el row VIEJO → finalizada=false → pasa
--   · WITH CHECK sobre el row NUEVO → finalizada=true → FALLA
-- y devuelve "new row violates row-level security policy".
--
-- Fix: separamos las dos expresiones.
--   · USING: el row VIEJO debe estar sin finalizar (para evitar que un
--     asesor toque una remisión ya finalizada)
--   · WITH CHECK: el row NUEVO sólo necesita seguir siendo de su
--     cotización — el campo finalizada puede cambiar libremente.
-- =====================================================================

drop policy if exists remisiones_update on public.remisiones;

create policy remisiones_update on public.remisiones
  for update
  using (
    -- Puede editar el row si...
    public.my_role() = 'gerencia_general'
    or (
      -- ...la remisión todavía NO está finalizada Y es suya
      remisiones.finalizada = false
      and (
        public.my_role() = 'direccion_comercial'
        or (
          public.my_role() = 'asesor_comercial'
          and exists (
            select 1 from public.cotizaciones c
            where c.id = remisiones.cotizacion_id
              and (
                c.comercial_id = auth.uid()
                or upper(trim(c.comercial_alias)) = upper(trim(public.my_alias()))
              )
          )
        )
      )
    )
  )
  with check (
    -- El row resultante (después del update) debe seguir siendo del usuario.
    -- No condicionamos `finalizada` acá porque justamente lo que estamos
    -- haciendo al finalizar es cambiar finalizada de false a true.
    public.my_role() in ('gerencia_general', 'direccion_comercial')
    or (
      public.my_role() = 'asesor_comercial'
      and exists (
        select 1 from public.cotizaciones c
        where c.id = remisiones.cotizacion_id
          and (
            c.comercial_id = auth.uid()
            or upper(trim(c.comercial_alias)) = upper(trim(public.my_alias()))
          )
      )
    )
  );

-- =====================================================================
-- Validación
--   select policyname, cmd, qual, with_check
--     from pg_policies
--     where tablename = 'remisiones' and policyname = 'remisiones_update';
-- Debe mostrar `qual` (USING) y `with_check` distintos.
-- =====================================================================
