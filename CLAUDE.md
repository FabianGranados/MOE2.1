# CLAUDE.md · MOE (Decolounge)

> Documento orientado a Claude Code para arrancar una sesión nueva sin tener que reconstruir contexto. Si trabajas con MOE, **lee esto primero**.

---

## 1. ¿Qué es MOE?

ERP operativo de **Decolounge S.A.S** (alquiler de mobiliario y montaje de eventos en Bogotá, Colombia). Reemplaza un mosaico de archivos en Excel/Drive con un sistema integrado que cubre:

1. **Comercial** — leads, cotizaciones, versiones, ventas, pérdidas, comisiones
2. **Clientes y cartera** — maestro de clientes, crédito, cuentas por cobrar, cobranza
3. **Portal Cliente** — el cliente externo entra al sistema, ve sus cotizaciones, las acepta, firma OS y registra pagos
4. **Operativo** — Remisión de Pedido (handoff a logística), bodega, daños
5. **Inventario individual con serial** — gestionable 100% por bodega
6. **Contable** — validación de pagos, conciliación, facturas, gastos
7. **Control** — Órdenes de Trabajo (OT) y de Servicio (OS), aprobaciones, segregación de funciones (anti-fraude)
8. **Estratégico** — dashboard de gerencia, KPIs transversales

11 roles con RBAC reforzado por RLS de Postgres. Sólo modo producción (Supabase) está siendo usado activamente.

## 2. Empresa y datos clave

- **Razón social activa**: Decolounge S.A.S — **NIT 901473035-5**
- "Logiq" se menciona en algunos bancos pero **aún no tiene NIT propio** (futuro)
- "Bre-B" (que aparece en el listado de bancos como **BRE-B DECO/LOGIQ**) **NO es una empresa**, es un **método de pago** colombiano. Sólo se usa como opción en el dropdown
- **Facturas se emiten siempre desde Decolounge S.A.S**
- Bancos disponibles: BANCOLOMBIA DECO, BANCOLOMBIA LOGIQ, DAVIVIENDA DECO, DAVIVIENDA LOGIQ, BRE-B DECO, BRE-B LOGIQ, NEQUI, DAVIPLATA, OTRO

## 3. Stack técnico

- **Vite + React 18** (sin TypeScript todavía)
- **Tailwind CSS** con design tokens (CSS vars) para tema claro/oscuro
- **Framer Motion** transiciones · **Recharts** gráficas · **Sonner** toasts · **Lucide** iconos · **jsPDF** PDFs
- **Supabase** (Postgres + Auth + RLS + Storage + Edge Functions) en producción
- **Vercel** deploy (auto-redeploy en cada push a `main`, ~30s)
- URL producción: `https://moe-three-swart.vercel.app`

### Branding (decisión vigente)

- Magenta corporativo: `#E200CD` (token `brand`)
- Medianoche: `#121A4A` (token `ink`)
- Tipografías: **Hanken Grotesk** (UI), **Bodoni Moda** (display/marca)
- **Sin emojis decorativos en UI**. Nada de manitos saludando 👋, no muñecos en chips/cards. Si un módulo necesita ícono, va con **lucide-react** (line-art) o SVG custom en estilo line-art (ver `CategoryIcon.jsx`).

### Cómo correrlo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/
```

### Modos de operación

- **Producción** (modo único en uso): Supabase. El fallback URL/key en `src/data/supabase.js` apunta al proyecto `galjspyrjymlybrltitc`. Consola dice `[MOE] Supabase activo ✓`.
- **Demo (localStorage)**: existe como código pero no se usa.

---

## 4. Roles del sistema

11 roles definidos. Cada uno tiene su flujo, vista de sidebar específica, y reglas RLS en Postgres. Esta tabla es la **brújula maestra**.

| Rol DB | Nombre operativo | Función central | Aterrizaje |
|---|---|---|---|
| `gerencia_general` | Gerencia | Visión global · aprueba excepciones · 1ra autoridad | Dashboard gerencia |
| `direccion_comercial` | Dirección Comercial | Coordina al equipo de asesores · ve todas las cotizaciones de su área | Leads |
| `asesor_comercial` | Asesor / Comercial | Crea cotizaciones · vende · gestiona clientes · cobra | HOY |
| `coord_admin_control` (CAC) | CAC | **NO toca bancos**. Controla compras (necesidad, precio justo). Crea/aprueba/rechaza OTs. Aprueba pagos en calendario. 2da autoridad | Pendiente UI propia |
| `coord_admin_financiero` | Financiera | **Ejecutor financiero**. Quien finalmente paga en el banco. Define NITs no-comisionables | Gastos / Finanzas |
| `asistente_contable` | Contabilidad | Sube pagos · valida pagos cliente · revisa documentos proveedores · NO ve comisiones | Validación de pagos |
| `contador_externo` | Contador Externo | Verifica trabajo del auxiliar · presenta impuestos a la DIAN · alcance a definir | Pendiente UI |
| `jefe_bodega` | Bodega | Gestiona inventario individual con serial, daños, compras urgentes | **Inventario** |
| `coord_logistica` | Logística | Programa rutas · supervisa montajes · coord. vehículos | Logística |
| `logistico_campo` | Logístico Campo | Conductores/auxiliares · firman en sitio · suben fotos. **Pendiente** | — |
| `rrhh_sst` | RRHH/SST | Contratos · vacaciones · SST. **Pendiente** | — |
| `cliente` | Cliente | Portal externo — ve cotizaciones, acepta, firma OS, registra pagos | **Mi Panel** |

---

## 5. Workflows de negocio (las cadenas importantes)

### 5.1 Ciclo de venta con portal cliente (camino canónico)

```
1. Asesor crea cotización (wizard: Cliente → Logística → Productos)
2. Asesor "Finaliza" la cotización → bloqueada (versión 260XXX-1)
3. Comercial invita al cliente al portal (ModalInvitarPortal genera email + password)
4. Cliente entra al portal → ve "Mi Panel" → ve la cotización
5. Cliente "Acepta" la cotización desde el portal (firma digital simple)
6. Se genera la Orden de Servicio (OS) — documento legal de la operación
7. Cliente paga el inicial desde el portal (sube comprobante)
8. Contabilidad valida el pago contra extracto
9. Comercial crea Remisión de Pedido → bodega + logística la ven
10. Cliente paga saldo
11. Contabilidad valida → cuando suma ≥ total efectivo, cotización comisiona
12. Cierre de mes (último día) → snapshot inmutable
```

### 5.2 Ciclo de venta sin portal (camino tradicional)

```
1. Asesor crea cotización · Finaliza
2. Asesor "Marca vendida" desde Leads → ModalVender (registra pago inicial con foto soporte)
3. Cotización pasa a VENDIDO
4. Asesor crea Remisión de Pedido → finaliza
5. Cliente paga · Comercial registra pagos parciales
6. Contabilidad valida cada pago
7. Cuando validados ≥ total → cotización comisiona
```

**Versionado**: cambio en una cotización finalizada → nueva versión (260001-2, -3...). Sólo la versión más alta cuenta para comisión. Productos NUEVOS → cotización nueva con número distinto (no versión).

### 5.3 Comisiones (regla Decolounge — sistema progresivo)

- **Mes contable**: mes del **evento** (no venta ni pago)
- **Plazo límite de cobro**: último día del 2do mes después del evento. Si no pagó al 100% en ese plazo → comercial pierde la comisión
- **Sólo cuentan pagos validados** (`estado = 'validado'`)
- **NITs no-comisionables**: clientes que también son proveedores
- **No se comisionan**: transporte, montaje, desmontaje
- **Tramos progresivos** (tabla `rangos_comision`, configurable):
  - V < $40.000.000 → 0
  - V ≤ $70.000.000 → V × 1.5%
  - V > $70.000.000 → $1.050.000 + (V − $70M) × 2%
- **Descuentos especiales**: editables sólo por gerencia y dirección comercial, con audit log; bajan base de comisión

### 5.4 Flujo de OT (Orden de Trabajo) — pendiente UI

Hoy se hace por correo. El sistema lo va a centralizar.

```
1. Comercial necesita comprar algo para un evento (servicio/decoración/alquiler externo)
2. Comercial envía solicitud a Contabilidad (cotización proveedor + contexto)
3. Contabilidad revisa documentación legal del proveedor (RUT, Cám. Comercio, certif. bancaria)
   · Si proveedor = cliente y tiene mora → rechaza
4. Si pasa → envía a CAC
5. CAC revisa necesidad, precio razonable, cláusulas → APRUEBA o RECHAZA
6. Si aprueba → genera OT formal (PDF)
7. Comercial la envía al proveedor
8. Proveedor radica factura con número de OT
9. Contabilidad sube pago al calendario
10. CAC vuelve a aprobar (factura coincide con OT)
11. Financiera paga en banco
```

- Compras > $2.000.000 requieren **además** aprobación de Gerencia
- Almacenes (sin proveedor formal): NO van con OT pero sí con cotización aprobada por CAC
- Bodega puede iniciar compras urgentes (ej. pintura un lunes)
- Pagos a proveedores se ejecutan los **viernes**

### 5.5 Pagos del cliente — validación con segregación

```
1. Cliente paga (transferencia, efectivo, portal)
2. Comercial o cliente (vía portal) registra el pago con monto, fecha, banco, foto comprobante
3. Pago queda con estado = 'pendiente'
4. Contabilidad ve los pendientes en "Validación de pagos"
5. Contabilidad confirma en extracto → APRUEBA o RECHAZA (con motivo)
6. Sólo cuando todos los pagos validados suman ≥ total efectivo → cotización pagada 100%
```

Ni asesor ni cliente pueden validar. Audit log captura quién validó y cuándo.

### 5.6 Inventario (bodega)

- Cada unidad física tiene su **serial único** (ej. `PC-001`, `SM-003`)
- Tabla productos (modelos) + tabla items (unidades individuales) + categorías + movimientos
- Bodega puede:
  - Crear/editar producto (con foto)
  - Agregar items individuales con serial
  - Cambiar estado de items: `disponible / asignado / en_evento / en_mantenimiento / dañado / baja`
  - Asignar ubicación física
  - Importar inventario masivo desde CSV (dos modos auto-detectados)
  - Cambio de estado masivo
  - Eliminar items
- Inventario inicial Decolounge cargado: 1361 items en 60 productos · 8 categorías

---

## 6. Reglas de negocio específicas (Decolounge)

- **NIT no-comisionable**: clientes que también son proveedores → no generan comisión. Financiera los marca
- **Hoteles y casas de eventos**: tienen sus propios términos de pago, gestionado desde Cartera
- **Descuentos sobre precios base**: el precio en cotización es editable por el comercial. Aprobación interna manual
- **Eventos típicamente por día/evento**, sin lógica diferenciada
- **Bre-B**: método de pago colombiano, NO es empresa. Aparece como banco/método en dropdowns

---

## 7. Estado de la migración

### ✅ Migraciones aplicadas (en orden)

| # | Archivo | Contenido |
|---|---|---|
| 001 | `001_init.sql` | Schema base: roles, usuarios, cotizaciones, items, pagos, productos, audit_log, workflows |
| 002 | `002_rls.sql` | RLS por rol con helpers `security definer` |
| 003 | `003_seeds.sql` | 11 roles + 5 productos demo |
| 004 | `004_fix_coord_comercial.sql` | Rename rol + workflow_types |
| 005a | `005a_financiero.sql` | Empresas, bancos, gastos, retiros (schema) |
| 005b | `005b_logistica.sql` | Vehículos, rutas, remisiones, daños (schema) |
| 005c | `005c_inventario.sql` | Inventario v1 (deprecado por 028) |
| 006 | `006_usuarios_temporada.sql` | Script para crear usuarios |
| 007 | `007_remisiones.sql` | Campos operativos + addendum |
| 008 | `008_backfill_comercial_id.sql` | Fix comercial_id huérfano |
| 009 | `009_rls_remisiones_alias.sql` | Tolerancia por alias en RLS |
| 010 | `010_next_cotizacion_numero.sql` | Función siguiente número |
| 011 | `011_contador_atomico.sql` | Contador atómico anti-race |
| 012 | `012_fix_remisiones_update_policy.sql` | Separar USING y WITH CHECK |
| 013 | `013_comisiones_sistema.sql` | Sistema completo de comisiones |
| 014 | `014_pagos_estado.sql` | Campo estado en pagos |
| 015 | `015_clientes.sql` | Maestro de clientes + crédito |
| 016 | `016_clientes_documentos.sql` | Adjuntos por cliente |
| 017 | `017_portal_cliente.sql` | Acceso al portal por email |
| 018 | `018_ordenes_servicio.sql` | OS al aceptar cotización |
| 019 | `019_aceptar_cotizacion_cliente.sql` | RPC SECURITY DEFINER para aceptar desde portal |
| 020 | `020_rls_cliente_por_email.sql` | RLS para cliente externo (sólo sus cotizaciones) |
| 021 | `021_pagos_cliente.sql` | Cliente registra pagos desde el portal |
| 022 | `022_cobranza_notas.sql` | Notas de cobranza por cliente |
| 023 | `023_facturas.sql` | Vínculo cotización ↔ factura Sigo |
| 024 | `024_gastos.sql` | Gastos operativos (financiera) |
| 025 | `025_bodega.sql` | Schema de daños y pérdidas |
| 026 | `026_logistica.sql` | Programación de rutas |
| 027 | `027_import_historico.sql` | Endpoint de importación histórica |
| **028** | **`028_inventario.sql`** | **Inventario v2: categorías + productos + items con serial + movimientos** |

### 🗃️ Storage buckets (Supabase Storage)

- `documentos-clientes` (privado, 10MB max) — RUT, Cám. Comercio, etc.
- `comprobantes-pagos` (privado) — fotos de soportes de pago **+ fotos de productos** (reutilizado)
- URLs firmadas a 1h para docs, 5 años para fotos de productos

### ⚙️ Edge Functions

- `invitar-cliente-portal` — crea usuario + password en auth.users con rol `cliente`

### ✅ Módulos UI completos

- **Cotizaciones** (asesor) — wizard único, versionado, descuento especial con audit
- **Remisión de Pedido** — wizard + PDF + addendum inmutable
- **Comisiones** — dashboard asesor + equipo, rangos configurables, NITs bloqueados, cierre mes inmutable
- **Validación de pagos** (contabilidad)
- **Clientes** — maestro + documentos + crédito
- **Portal Cliente** (`Mi Panel`) — ver cotizaciones, aceptar, firmar OS, registrar pagos
- **ModalInvitarPortal** — comercial genera acceso al cliente, copia o envía por WhatsApp
- **Inventario** (bodega) — CRUD productos + items con serial + foto + import CSV + filtros por categoría con cards line-art
- **Gastos / Finanzas** (parcial)
- **Logística** (parcial)
- **Facturas Sigo** (parcial — vincular cotización ↔ número factura)

### ⏳ Pendiente (workstreams en orden sugerido)

**WS1: Cerrar comercial + contabilidad básica**
- Editar dirección/montaje/desmontaje en la Remisión post-finalizada (cambios último momento)
- Cartera completa: lista CxC, semáforo de mora, gestión de cobranza
- Vista enriquecida tipo Excel para contabilidad (factura + pagos parciales)
- Catálogo de productos a Supabase (UI desde localStorage)

**WS2: OTs + Calendario de pagos a proveedores**
- Tabla `ordenes_trabajo` con flujo de aprobaciones
- Pantalla CAC: OTs por aprobar + calendario pagos
- Pantalla Financiera: pagos a ejecutar viernes, presupuesto
- PDF de OT
- Umbral $2M → aprobación Gerencia
- Marcar NITs no-comisionables desde Financiera

**WS3: Bodega + Logística operativa avanzada**
- Armado de cargas por evento (asignar items a remisión)
- Programación de rutas (vehículos)
- Registro de daños vinculado a remisión
- Devoluciones (volver de evento → marcar items disponibles/dañados)

**WS4: Gerencia — dashboard transversal**
- KPIs: ventas mes, gastos mes, cartera total, flujo de caja
- Comparativos vs mes anterior
- Drill-down por comercial / cliente / evento

**WS5: Pase visual / branding final**
- Logo Decolounge real (reemplazar "D" placeholder)
- Aplicar magenta `#E200CD` + medianoche `#121A4A` consistentemente
- Hanken Grotesk + Bodoni Moda en todos los PDFs
- Favicon

**WS6: Contador externo + DIAN**
- Reportes para declaración de impuestos
- Plan único de cuentas
- Reunión con contador antes de diseñar
- Exports a Sigo (CSV/Excel)

**WS7: Logístico de campo + RRHH**
- App mobile para conductores
- Firma digital en sitio
- Foto montaje
- Reporte de daños en campo
- RRHH: contratos, vacaciones, SST

---

## 8. Decisiones de UX / Arquitectura

- **Wizard único** en cotización y remisión (no tabs). Aprendizaje: las tabs daban libertad sin guía
- **Cotización inmutable** después de finalizada. Cambios → nueva versión
- **Persistencia con audit obligatorio** en cambios sensibles
- **Sin botones delete** en operaciones contables. Correcciones = asientos compensatorios (futuro)
- **Cierre de mes inmutable** en comisiones
- **Segregación de funciones**: quien crea ≠ quien aprueba ≠ quien ejecuta
- **Optimistic loading + cache localStorage** para perfil de usuario
- **Banner persistente si autosave falla** — nunca dejar al usuario pensando que guardó cuando no
- **Sin emojis en UI**. Categorías y secciones usan lucide-react o SVG custom line-art. Saludos: "Bienvenido, {nombre}" (sin manitos)
- **Filtros de categoría = cards grandes** (no chips chiquitos tipo juguete). Ver `InventarioView.jsx`
- **Iconos por categoría**: ver `src/components/inventario/CategoryIcon.jsx`. Mapea nombre de categoría → componente lucide (`Armchair` para Poltronas, `Box` para Puff, `Sofa`, `Table2`, `GlassWater` para barras, `Sparkles` para accesorios, `Layers` para separadores, `Lamp` para lounge). Para Silletería usa SVG custom `DiningChair` (silla sin brazos, distinta de Armchair)

---

## 9. Estructura del repo

```
src/
├── MOEApp.jsx                  · auth + providers + shell (root)
├── main.jsx
├── index.css                   · design tokens + Tailwind
├── constants.js                · ROLES, ESTADOS, USUARIOS demo, productos default
├── data/
│   ├── storage.js              · wrapper localStorage
│   ├── supabase.js             · cliente, flag supabaseEnabled
│   ├── audit.js                · audit log
│   ├── cotizaciones.js         · adapter cotizaciones
│   ├── remisiones.js           · adapter remisiones
│   ├── comisiones.js           · adapter rangos + NITs + liquidaciones
│   ├── clientes.js             · adapter clientes + documentos
│   ├── clienteAcciones.js      · invitar cliente al portal (Edge Function)
│   ├── pagos.js                · acciones individuales sobre pagos
│   ├── cobranza.js             · notas de cobranza
│   ├── facturas.js             · vínculo cotización ↔ Sigo
│   ├── gastos.js               · gastos operativos
│   ├── bodega.js               · daños / pérdidas
│   ├── logistica.js            · rutas / vehículos
│   ├── ordenesServicio.js      · OS al aceptar cotización
│   ├── importHistorico.js      · import histórico
│   └── inventario.js           · CRUD productos + items + import CSV + búsqueda global
├── hooks/
│   ├── useSession.js
│   ├── useCotizaciones.js
│   ├── useRemisiones.js
│   ├── useComisionesData.js
│   ├── useClientes.js
│   ├── usePersistedState.js, useTheme.js, useHotkey.js, useDirtyGuard.jsx
└── components/
    ├── shared/                 · Fld, Kpi, Modal, Avatar, Confirm, Stepper
    ├── auth/Login.jsx
    ├── shell/                  · Sidebar, Topbar, MobileNav, CommandPalette, PortalTopbar
    ├── hoy/                    · vista "HOY" (asesor)
    ├── dashboard/              · dashboard + tabs (gerencia/admin)
    ├── leads/                  · lista + modales vender/perder
    ├── evento/                 · EventForm wizard, Cotizador, ModalPago, TabPagos
    ├── remisiones/             · RemisionesView + Wizard + Detail + pdfRemision
    ├── pagos/                  · ValidacionPagosView (contabilidad)
    ├── comisiones/             · ComisionesView + modales
    ├── clientes/               · ClientesView + Detalle + ModalCrear + ModalInvitarPortal
    ├── cliente/                · MiPanelView (portal externo del cliente)
    ├── os/                     · Órdenes de Servicio
    ├── finanzas/               · gastos / finanzas
    ├── gerencia/               · dashboard transversal
    ├── bodega/                 · daños / pérdidas (pendiente)
    ├── logistica/              · rutas / vehículos (parcial)
    ├── inventario/             · InventarioView + ModalProductoDetalle + ModalImportar + CategoryIcon
    └── catalogo/

supabase/
├── README.md                   · guía de setup inicial
└── migrations/                 · 001 a 028 (orden importa)
```

---

## 10. Convenciones de código

- **Idioma**: código en inglés, UI y commits en español. Comentarios cortos cuando aclaran un POR QUÉ no obvio
- **Commits**: Conventional Commits con scope, en español. Trailer obligatorio:
  ```
  https://claude.ai/code/session_<id>
  ```
- **Branch default**: `main`. Trabaja directo sobre `main`
- **Nunca** `--no-verify`, `--force`, `reset --hard` sin permiso explícito
- **Nuevo módulo persistido**: sigue el patrón `cotizaciones.js` → adapter con `fetchAll` / `upsert` / `delete` + hook drop-in
- **No introducir dependencias** nuevas sin discutirlo
- **No crear archivos `.md` nuevos** salvo si el usuario lo pide
- **Roles con permiso para acción X**: usar `Set` en constantes (O(1))
- **RLS siempre**: cualquier tabla nueva activa RLS + policies por rol
- **Audit log obligatorio** para cambios sensibles
- **No emojis en código fuente** (ni en UI ni en strings de mensajes WhatsApp/email)
- **Iconos siempre lucide-react o SVG custom line-art** — nunca emojis

---

## 11. Datos sensibles

- El fallback de `supabase.js` contiene la **anon key** (pública por diseño, RLS protege). **Nunca commitear** la `service_role` key
- `.env.local` está en `.gitignore`

---

## 12. Usuarios en producción (Supabase)

| Email | Rol | Notas |
|---|---|---|
| admin@decolounge.com.co | gerencia_general | Fabian Granados |
| gerencia@decolounge.com.co | gerencia_general | (alterno) |
| cordicomercial@decolounge.com.co | direccion_comercial | Johanna Ruiz |
| asesor1@decolounge.com.co | asesor_comercial | Ammy Castro |
| comercial@decolounge.com.co | asesor_comercial | Laura Martinez |
| comercial1@decolounge.com.co | asesor_comercial | **Paola Castro (la que más probamos)** |
| comercial2@decolounge.com.co | asesor_comercial | Ammy Garzon |
| comercial3@decolounge.com.co | asesor_comercial | Luciana Ramirez |
| contabilidad@decolounge.com.co | asistente_contable | Contabilidad |
| cac@decolounge.com.co | coord_admin_control | CAC (UI pendiente) |
| financiero@decolounge.com.co | coord_admin_financiero | Financiero |
| contador@decolounge.com.co | contador_externo | Contador (UI pendiente) |
| bodega@decolounge.com.co | jefe_bodega | **Bodega (inventario activo)** |
| logistica@decolounge.com.co | coord_logistica | Logística |

**Contraseña común para testing**: `Decolounge2026`.

---

## 13. Atajos de teclado

- `⌘K` / `Ctrl+K` — command palette
- `⌘N` / `Ctrl+N` — nueva cotización
- `Esc` — cerrar modal

---

## 14. Anti-fraude: principios de diseño

1. **Quien crea ≠ quien aprueba ≠ quien ejecuta**
   - Pagos cliente: asesor/cliente registra → contabilidad valida
   - Pagos proveedor: contabilidad sube → CAC aprueba → financiera paga
2. **Inmutabilidad acumulativa**: meses cerrados no se editan
3. **Trazabilidad obligatoria**: cada movimiento en audit_log con autor + timestamp + motivo
4. **Verificación cruzada**: extracto bancario vs pagos registrados
5. **Sin botones delete** en datos contables; eliminación = asiento de reversa firmado
6. **Umbrales con escalado**: > $2M de compra requiere gerencia además de CAC
7. **RLS reforzada en DB**: aunque la UI falle, Postgres no deja al cliente ver cotizaciones ajenas (filtrado por email del cliente)

---

## 15. Cómo trabajamos las iteraciones con Fabián

- Prefiere **bloques pequeños** que pueda probar entre uno y otro
- **Nada se toca en BD** sin que Fabián corra el SQL en SQL Editor de Supabase (no hay acceso directo desde Claude)
  - Si una migración falla a la mitad, dar el SQL en **un solo bloque con `DROP TABLE IF EXISTS CASCADE` + recreate**, no migraciones nuevas que dependen de estado parcial
- **Antes de codear cambios estructurales** preguntar con tabla de pros/contras
- **Push frecuente a `main`** → Vercel redeploya en 30s
- Para pruebas: `comercial1@decolounge.com.co` (Paola) en Chrome incógnito
- Cuando el usuario reporta un bug, **mostrarle el error real** en pantalla (no fallar silencioso)
- Si una conversación se aproxima al límite de tokens: cerrar limpio con commit + recomendar abrir nueva sesión enfocada en un workstream

---

## 16. Aprendizajes operativos (cosas que ya aprendimos a la mala)

- **CSVs**: detectar separador (`,` vs `;`) automáticamente — Excel en español usa `;`
- **Importaciones bulk**: preservar el código serial original del cliente (PC-001, SM-003) en vez de regenerar. Si el cliente lleva años usando esos códigos, regenerar rompe su mundo
- **Categorías con tildes**: normalizar con `NFD` + strip diacríticos antes de comparar (ver `CategoryIcon.normalize`)
- **Migraciones idempotentes**: usar `if not exists`, pero si ya hay estado parcial, dar SQL de DROP+CREATE en un solo bloque
- **Storage buckets**: reutilizar `comprobantes-pagos` para fotos de producto (un bucket más simple que mantener)
- **Edge Functions** para operaciones que requieren `service_role` (crear usuarios, etc.)
- **RLS de cliente externo**: filtrar por `auth.email() = contacto_email` en cotizaciones — no por ID de usuario
