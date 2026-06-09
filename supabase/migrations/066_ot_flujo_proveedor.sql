-- =====================================================================
-- OT v2 · Flujo asíncrono comercial → contabilidad → CAC
-- =====================================================================

-- Proveedores: 3er documento (certificación bancaria) + permitir que el
-- comercial proponga un proveedor nuevo (se crea en pendiente_verificacion;
-- aprobarlo sigue siendo solo de contabilidad/CAC vía la policy de update).
alter table public.proveedores add column if not exists cert_bancaria_url text;

drop policy if exists proveedores_insert on public.proveedores;
create policy proveedores_insert on public.proveedores for insert with check (
  public.my_role() in ('gerencia_general','coord_admin_control','coord_admin_financiero',
    'asistente_contable','contador_externo','direccion_comercial','asesor_comercial')
);

-- OT: nuevo estado pendiente_proveedor (la OT espera a que el proveedor quede
-- aprobado; avanza sola a pendiente_cac cuando contabilidad lo aprueba).
alter table public.ordenes_trabajo drop constraint if exists ordenes_trabajo_estado_check;
alter table public.ordenes_trabajo add constraint ordenes_trabajo_estado_check
  check (estado in ('borrador','pendiente_proveedor','pendiente_cac','aprobada','rechazada','anulada'));

-- Auto-avance: contabilidad debe poder actualizar la OT al aprobar el proveedor.
drop policy if exists ot_update on public.ordenes_trabajo;
create policy ot_update on public.ordenes_trabajo for update using (
  public.my_role() in ('gerencia_general','coord_admin_control','direccion_comercial',
    'asesor_comercial','coord_admin_financiero','asistente_contable','contador_externo')
);
