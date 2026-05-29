-- =====================================================================
-- MOE · Migración 016 · Documentos del cliente (Cámara, RUT, etc.)
--
-- Permite adjuntar los documentos básicos que se piden al crear una
-- empresa cliente: Cámara de Comercio, RUT, cédula del representante
-- legal, certificación bancaria, otros.
--
-- Los archivos se suben a Supabase Storage al bucket
-- "documentos-clientes" (debe crearse manualmente, ver instrucciones).
-- Esta tabla guarda los metadatos: tipo, nombre, ruta, fecha vigencia.
-- =====================================================================

create table if not exists public.clientes_documentos (
  id                uuid primary key default uuid_generate_v4(),
  cliente_id        uuid not null references public.clientes(id) on delete cascade,
  tipo              text not null check (tipo in (
    'camara_comercio',
    'rut',
    'cedula_rep_legal',
    'certif_bancaria',
    'otro'
  )),
  nombre_archivo    text not null,           -- nombre original del archivo
  ruta_storage      text not null,           -- ruta en el bucket (clienteId/tipo/timestamp_filename)
  fecha_vigencia    date,                    -- algunos docs expiran (Cámara dura ~30 días)
  notas             text,
  subido_por        uuid references public.usuarios(id),
  subido_por_nombre text,
  subido_en         timestamptz not null default now()
);

create index if not exists idx_clientes_docs_cliente on public.clientes_documentos (cliente_id);
create index if not exists idx_clientes_docs_tipo on public.clientes_documentos (tipo);

-- ---------------------------------------------------------------------
-- RLS de la tabla
-- ---------------------------------------------------------------------
alter table public.clientes_documentos enable row level security;

drop policy if exists clientes_docs_select on public.clientes_documentos;
create policy clientes_docs_select on public.clientes_documentos
  for select using (auth.uid() is not null);

drop policy if exists clientes_docs_insert on public.clientes_documentos;
create policy clientes_docs_insert on public.clientes_documentos
  for insert with check (
    public.my_role() in (
      'gerencia_general',
      'direccion_comercial',
      'asistente_contable',
      'contador_externo',
      'coord_admin_control',
      'coord_admin_financiero'
    )
  );

drop policy if exists clientes_docs_delete on public.clientes_documentos;
create policy clientes_docs_delete on public.clientes_documentos
  for delete using (
    public.my_role() in (
      'gerencia_general',
      'asistente_contable',
      'contador_externo',
      'coord_admin_financiero'
    )
  );

-- ---------------------------------------------------------------------
-- Policies del bucket de Storage 'documentos-clientes'
-- (El bucket se crea manualmente desde Supabase Studio → Storage)
-- ---------------------------------------------------------------------
-- Estas policies permiten:
--   · Lectura a cualquier autenticado
--   · Escritura a contabilidad, admin, gerencia, dirección comercial
--   · Borrado a gerencia y contabilidad

drop policy if exists "documentos_clientes_select" on storage.objects;
create policy "documentos_clientes_select" on storage.objects
  for select using (
    bucket_id = 'documentos-clientes'
    and auth.uid() is not null
  );

drop policy if exists "documentos_clientes_insert" on storage.objects;
create policy "documentos_clientes_insert" on storage.objects
  for insert with check (
    bucket_id = 'documentos-clientes'
    and public.my_role() in (
      'gerencia_general',
      'direccion_comercial',
      'asistente_contable',
      'contador_externo',
      'coord_admin_control',
      'coord_admin_financiero'
    )
  );

drop policy if exists "documentos_clientes_delete" on storage.objects;
create policy "documentos_clientes_delete" on storage.objects
  for delete using (
    bucket_id = 'documentos-clientes'
    and public.my_role() in (
      'gerencia_general',
      'asistente_contable',
      'contador_externo',
      'coord_admin_financiero'
    )
  );

-- =====================================================================
-- Validación
--   select count(*) from public.clientes_documentos;  -- 0
-- =====================================================================
