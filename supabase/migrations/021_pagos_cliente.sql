-- =====================================================================
-- MOE · Migración 021 · Cliente puede registrar pagos desde el portal
--
-- Permite que el usuario con role_id='cliente' inserte filas en
-- public.pagos para SUS cotizaciones (las que tienen contacto_email
-- igual a su email de login).
--
-- Reglas de seguridad:
--   · El cliente sólo puede insertar pagos para cotizaciones que le
--     pertenecen (mismo filtro de SELECT)
--   · El pago entra como estado='pendiente' y validado=false; el
--     cliente NO puede marcar su propio pago como validado
--   · Storage del comprobante: el cliente sube el archivo al bucket
--     comprobantes-pagos. Las RLS de storage.objects permiten al
--     authenticated insertar y leer en ese bucket; la verificación de
--     pertenencia se hace a nivel del INSERT en public.pagos
--
-- IMPORTANTE: crear el bucket "comprobantes-pagos" manualmente en
-- Supabase Dashboard → Storage → New bucket:
--   · Name: comprobantes-pagos
--   · Public bucket: NO
--   · File size limit: 10 MB
--   · Allowed MIME types: image/*
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Policy INSERT en public.pagos para rol cliente
-- ---------------------------------------------------------------------
drop policy if exists pagos_insert_cliente on public.pagos;
create policy pagos_insert_cliente on public.pagos
  for insert with check (
    public.my_role() = 'cliente'
    and exists (
      select 1 from public.cotizaciones c
      where c.id = cotizacion_id
        and c.contacto_email is not null
        and lower(c.contacto_email) = public.email_cliente_logueado()
    )
    -- Cliente NO puede pre-validar su propio pago
    and coalesce(estado, 'pendiente') = 'pendiente'
    and coalesce(validado, false) = false
    and validado_en is null
  );

-- ---------------------------------------------------------------------
-- 2) Policies storage.objects para el bucket comprobantes-pagos
-- ---------------------------------------------------------------------
-- INSERT: cualquier authenticated puede subir al bucket
drop policy if exists "Cliente sube comprobante" on storage.objects;
create policy "Cliente sube comprobante" on storage.objects
  for insert with check (
    bucket_id = 'comprobantes-pagos'
    and auth.role() = 'authenticated'
  );

-- SELECT: authenticated puede leer (signed URLs permiten compartir)
drop policy if exists "Authenticated lee comprobantes" on storage.objects;
create policy "Authenticated lee comprobantes" on storage.objects
  for select using (
    bucket_id = 'comprobantes-pagos'
    and auth.role() = 'authenticated'
  );

-- =====================================================================
-- Validación:
--   Como cliente, intenta insertar un pago de prueba:
--     insert into public.pagos (cotizacion_id, monto, fecha, metodo, estado)
--     values ('<cotizacion-id>', 1000, current_date, 'Test', 'pendiente');
--   Debe funcionar si la cotización tiene contacto_email = tu email.
-- =====================================================================
