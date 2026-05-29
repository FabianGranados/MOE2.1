-- =====================================================================
-- MOE · Migración 015 · Módulo de Clientes y crédito
--
-- Centraliza la información de clientes que hoy vive cruzada entre
-- el Excel "CLIENTES_CREDITO_DECOLOUNGE" y los datos manuales en
-- cada cotización. Permite:
--   · Buscar cliente por NIT desde la cotización (autocompletar)
--   · Saber el estado del crédito antes de aceptar venta a crédito
--   · Trazar cambios de cupo y estado con audit completo
-- =====================================================================

-- ---------------------------------------------------------------------
-- TABLA clientes
-- ---------------------------------------------------------------------
create table if not exists public.clientes (
  id                          uuid primary key default uuid_generate_v4(),

  -- Identidad
  numero_doc                  text not null,
  tipo_doc                    text not null default 'NIT',
  razon_social                text not null,
  nombre_comercial            text,
  tipo_cliente                text,   -- Hotel | Agencia de Eventos | Planeador | Cliente Final

  -- Contactos
  contacto_principal_nombre   text,
  contacto_principal_telefono text,
  contacto_principal_email    text,
  contacto_cartera_nombre     text,
  contacto_cartera_telefono   text,
  contacto_cartera_email      text,
  representante_legal         text,
  representante_legal_doc     text,

  -- Crédito
  estado_credito              text not null default 'sin_credito'
    check (estado_credito in ('sin_credito', 'en_proceso', 'al_dia', 'suspendido')),
  monto_aprobado              numeric(14,2),
  nivel_riesgo                text check (nivel_riesgo in ('bajo', 'medio', 'alto')),
  documentos_al_dia           boolean default false,
  quien_aprueba               text check (quien_aprueba in ('Soyempresa', 'Gerencia', 'Admin Financiera')),
  fecha_creacion_credito      date,
  fecha_vencimiento_credito   date,

  -- Notas
  comentarios                 text,

  -- Auditoría
  creado_por                  uuid references public.usuarios(id),
  creado_en                   timestamptz not null default now(),
  actualizado_por             uuid references public.usuarios(id),
  actualizado_en              timestamptz,

  activo                      boolean default true,

  unique (numero_doc)
);

create index if not exists idx_clientes_razon on public.clientes (razon_social);
create index if not exists idx_clientes_estado on public.clientes (estado_credito);

-- ---------------------------------------------------------------------
-- TABLA clientes_credito_historial (audit de cambios de crédito)
-- ---------------------------------------------------------------------
create table if not exists public.clientes_credito_historial (
  id               uuid primary key default uuid_generate_v4(),
  cliente_id       uuid not null references public.clientes(id) on delete cascade,
  campo            text not null,             -- 'estado_credito' | 'monto_aprobado' | 'nivel_riesgo' | etc.
  valor_anterior   text,
  valor_nuevo      text,
  motivo           text not null,
  cambiado_por     uuid references public.usuarios(id),
  cambiado_por_nombre text,
  cambiado_en      timestamptz not null default now()
);

create index if not exists idx_clientes_credito_hist_cliente
  on public.clientes_credito_historial (cliente_id);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.clientes enable row level security;
alter table public.clientes_credito_historial enable row level security;

-- Lectura: cualquier rol autenticado lee. El comercial necesita ver el
-- cliente para autocompletar y para ver el estado del crédito.
drop policy if exists clientes_select on public.clientes;
create policy clientes_select on public.clientes
  for select using (auth.uid() is not null);

-- INSERT: contabilidad, admin, dirección comercial, gerencia. El asesor
-- comercial NO crea clientes — sólo los selecciona; si no existe, pide
-- a contabilidad que lo cree.
drop policy if exists clientes_insert on public.clientes;
create policy clientes_insert on public.clientes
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

-- UPDATE: contabilidad, admin, gerencia. Dirección comercial puede ajustar
-- contactos comerciales pero el cupo de crédito lo manejan contabilidad y
-- gerencia. (Por simplicidad de RLS, todos los autorizados pueden hacer
-- UPDATE; el control fino lo hace la UI.)
drop policy if exists clientes_update on public.clientes;
create policy clientes_update on public.clientes
  for update using (
    public.my_role() in (
      'gerencia_general',
      'asistente_contable',
      'contador_externo',
      'coord_admin_control',
      'coord_admin_financiero',
      'direccion_comercial'
    )
  );

-- Historial: lectura para todos autenticados, insert sólo cuando se
-- modifica un cliente desde la app autorizada.
drop policy if exists clientes_credito_hist_select on public.clientes_credito_historial;
create policy clientes_credito_hist_select on public.clientes_credito_historial
  for select using (auth.uid() is not null);

drop policy if exists clientes_credito_hist_insert on public.clientes_credito_historial;
create policy clientes_credito_hist_insert on public.clientes_credito_historial
  for insert with check (
    public.my_role() in (
      'gerencia_general',
      'asistente_contable',
      'contador_externo',
      'coord_admin_control',
      'coord_admin_financiero'
    )
  );

-- =====================================================================
-- Validación
--   select count(*) from public.clientes;          -- 0
--   select count(*) from public.clientes_credito_historial;  -- 0
-- =====================================================================
