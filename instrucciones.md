# Instrucciones · MOE (Decolounge)

> Documento maestro del proyecto MOE (antes `CLAUDE.md`). Sirve para arrancar una sesión nueva sin reconstruir contexto. Si trabajas con MOE, **lee esto primero**.

---

## 1. ¿Qué es MOE?

ERP operativo de **Decolounge S.A.S** (alquiler de mobiliario y montaje de eventos en Bogotá, Colombia). Reemplaza un mosaico de archivos en Excel/Drive con un sistema integrado que cubre:

1. **Comercial** — leads, cotizaciones, versiones, ventas, pérdidas, comisiones
2. **Clientes y cartera** — maestro de clientes, crédito, cuentas por cobrar
3. **Operativo** — Remisión de Pedido (handoff a logística), bodega, daños
4. **Contable** — validación de pagos, conciliación, calendario de pagos a proveedores
5. **Control** — Órdenes de Trabajo (OT), aprobaciones, segregación de funciones (anti-fraude)
6. **Estratégico** — dashboard de gerencia, KPIs transversales

11 roles con RBAC reforzado por RLS de Postgres. Solo modo producción (Supabase) está siendo usado activamente.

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
- **Supabase** (Postgres + Auth + RLS + Storage) en producción
- **Vercel** deploy (auto-redeploy en cada push a `main`, ~30s)
- URL producción: `https://moe-three-swart.vercel.app`

### Cómo correrlo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/
```

### Modos de operación

- **Producción** (modo único en uso): Supabase. El fallback URL/key en `src/data/supabase.js` apunta al proyecto `galjspyrjymlybrltitc`. Consola dice `[MOE] Supabase activo ✓`.
- **Demo (localStorage)**: existe como código pero no se usa. Si `supabaseEnabled === false` cae a localStorage con usuarios hardcoded en `constants.js`.

---

## 4. Roles del sistema

11 roles definidos. Cada uno tiene su flujo, vista de sidebar específica, y reglas RLS en Postgres. Esta tabla es la **brújula maestra** — cuando construyas algo, sabe a qué rol sirve.

| Rol DB | Nombre operativo | Función central | Quién puede actuar sobre qué |
|---|---|---|---|
| `gerencia_general` | Gerencia | Visión global · aprueba excepciones · 1ra autoridad | Todo |
| `direccion_comercial` | Dirección Comercial | Coordina al equipo de asesores · ve todas las cotizaciones de su área | Todo lo comercial · puede aplicar descuentos · ve comisiones |
| `asesor_comercial` | Asesor / Comercial | Crea cotizaciones · vende · gestiona clientes · cobra | Sólo sus propias cotizaciones (RLS) · ve su comisión |
| `coord_admin_control` (CAC) | CAC | **NO toca bancos**. Controla compras (necesidad, precio justo, servicio prestado) + control de empleados (horas extras, horarios). **Crea/aprueba/rechaza OTs (Órdenes de Trabajo)**. **Aprueba pagos en calendario**. 2da autoridad después de gerencia. | OTs · Aprobaciones de pago · Control de equipo |
| `coord_admin_financiero` | Financiera | **Ejecutor financiero**. Quien finalmente paga en el banco. Fiscaliza a contabilidad/CAC/contador externo. Sube los pagos que la cadena aprobó. Define NITs no-comisionables (cliente=proveedor) | Pagos efectivos · gastos · flujo de caja · presupuesto |
| `asistente_contable` | Contabilidad / Auxiliar | Sube pagos al calendario · valida que la plata entró en banco · revisa documentación de proveedores · día a día contable · **NO ve comisiones** | Validación de pagos · Clientes · Cartera |
| `contador_externo` | Contador Externo | Verifica trabajo del auxiliar · presenta impuestos a la DIAN · necesita visión de ventas+facturas+remisiones · alcance a definir cuando se reúna con él | Comisiones · Reportes · Información contable (visión amplia) |
| `coord_admin_control` (mismo) | — | — | (ver arriba) |
| `jefe_bodega` | Bodega | Arma cargas · valida inventario · gestiona daños · puede solicitar compras urgentes | Remisiones (lectura) · inventario · daños |
| `coord_logistica` | Logística | Programa rutas · supervisa montajes · coord. vehículos · supervisa logísticos de campo | Remisiones (lectura) · rutas · vehículos |
| `logistico_campo` | Logístico Campo | Conductores/auxiliares · firman en sitio · suben fotos · reportan daños. **Pendiente de implementar** | (Pendiente) |
| `rrhh_sst` | RRHH/SST | Contratos · vacaciones · seguridad y salud. **Pendiente de implementar** | (Pendiente) |
| `cliente` | Cliente | Portal externo para que el cliente vea su cotización/remisión. **Pendiente** | (Pendiente) |

---

## 5. Workflows de negocio (las cadenas importantes)

### 5.1 Ciclo de venta (cotización → cobro → comisión)

```
1. Asesor crea cotización (wizard: Cliente → Logística → Productos)
2. Asesor "Finaliza" la cotización → queda bloqueada (versión 260XXX-1)
3. Asesor "Marca vendida" desde Leads → ModalVender (registra pago inicial con foto soporte)
4. Cotización pasa a estado VENDIDO
5. Asesor crea la Remisión de Pedido (wizard: Resumen → Personas → Notas) → finaliza
6. La Remisión es visible en tiempo real para Bodega y Logística
7. Cliente paga (total o saldo restante)
8. Contabilidad valida cada pago contra extracto bancario → marca como "validado"
9. Cuando pagos validados ≥ total efectivo → la cotización suma a la comisión del comercial
10. Al cierre de mes (último día), Gerencia/Contabilidad "Cierra mes" → snapshot inmutable
```

**Versionado**: si el cliente cambia algo de la cotización, se crea **nueva versión** (260001-2, -3...). La nueva arranca **DESDE CERO** o copia datos (según decisión vigente en código). Sólo la versión más alta cuenta para comisión.

**Cliente quiere agregar productos NUEVOS** (no cambiar los existentes): se crea **cotización NUEVA con número distinto** (no versión).

### 5.2 Comisiones (regla de Decolounge — sistema progresivo)

- **Mes contable**: el mes del **evento** (no el de venta ni el de pago). Evento del 31-mayo cuenta para mayo aunque pague el 5-junio.
- **Plazo límite de cobro**: último día del 2do mes después del evento. Evento 31-mayo → hasta 31-julio. Si no pagó al 100% en ese plazo → **el comercial pierde la comisión** definitivamente (no arrastra).
- **Sólo cuentan pagos validados por contabilidad** (`estado = 'validado'`).
- **NITs no-comisionables**: clientes que también son proveedores de Decolounge → marcados por Financiera, no comisionan a nadie.
- **No se comisionan**: transporte, montaje, desmontaje (categorías de servicios).
- **Tramos progresivos** (vienen de tabla `rangos_comision`, configurable):
  - V < $40.000.000 → comisión 0
  - V ≤ $70.000.000 → V × 1.5%
  - V > $70.000.000 → $1.050.000 + (V − $70M) × 2%
- **Descuentos especiales**: editables después de finalizar (sólo gerencia y dirección comercial), bajan tanto el "total a cobrar" como la base de comisión.

### 5.3 Flujo de OT (Orden de Trabajo) — el módulo más complejo pendiente

**Hoy se hace por correo. El sistema lo va a centralizar.**

```
1. Comercial necesita comprar algo para un evento (servicio, decoración, alquiler externo)
2. Comercial envía solicitud a Contabilidad (cotización del proveedor + contexto del evento)
3. Contabilidad revisa:
   · Documentación legal del proveedor (RUT, Cámara de Comercio, certif. bancaria)
   · ¿El proveedor también es CLIENTE? Si sí, ¿tiene facturas en mora? (sin no estar al día, rechaza)
4. Si pasa contabilidad → envía a CAC
5. CAC revisa:
   · Necesidad real del servicio
   · Precio razonable comparado con histórico
   · Cláusulas del contrato/proforma
6. CAC decide:
   · RECHAZA → vuelve al comercial con motivo
   · APRUEBA → crea la OT formalmente (PDF descargable)
7. Comercial recibe la OT → la envía al proveedor por correo
8. Proveedor radica su factura con el número de OT como referencia
9. Contabilidad recibe factura, sube el pago al calendario
10. CAC vuelve a aprobar (segunda revisión: factura coincide con OT)
11. Financiera entra al banco y paga
```

**Reglas adicionales:**
- Compras > **$2.000.000** requieren **además** aprobación de Gerencia
- **Compras en almacenes** (sin proveedor formal): **NO van con OT** pero sí con cotización aprobada por CAC
- **Bodega puede iniciar compras urgentes** (ej. pintura un lunes) — mismo flujo, sólo cambia el originador
- **Calendario de pago a proveedores**: los **viernes**, con excepciones comunes para urgencias

### 5.4 Pagos del cliente — validación con segregación

```
1. Cliente paga (transferencia, efectivo, etc.)
2. Comercial registra el pago en la cotización: monto, fecha, banco, foto comprobante
3. Pago queda con estado = 'pendiente'
4. Contabilidad ve los pagos pendientes en su pantalla "Validación de pagos"
5. Contabilidad confirma en extracto bancario que la plata entró
6. Contabilidad → APRUEBA (estado='validado') o RECHAZA (estado='rechazado', con motivo)
7. Sólo cuando todos los pagos suman ≥ total efectivo → cotización pagada al 100%
```

**Importante**: ni asesor ni nadie distinto a contabilidad puede validar. El botón ni aparece para otros roles. Audit log captura quién validó y cuándo.

---

## 6. Reglas de negocio específicas (Decolounge)

- **NIT no-comisionable**: clientes que también son proveedores → no generan comisión. Financiera los marca en una lista. Cuando el comercial mete ese NIT en una cotización, el sistema lo detecta y excluye.
- **Hoteles y casas de eventos**: tienen sus propios términos (días de pago específicos, etc.). Eso se gestiona desde el módulo de Cartera, no requiere lógica especial en el sistema.
- **Descuentos sobre precios base**: el precio en la cotización es **editable** por el comercial. No hay descuentos pre-aprobados. Cada caso lo aprueba/rechaza el departamento encargado vía proceso interno.
- **Eventos típicamente por día**: el alquiler se cobra "por evento" o "por día", sin lógica diferenciada en sistema.
- **Bre-B**: método de pago colombiano, NO es una empresa. Aparece como banco/método en dropdowns.

---

## 7. Estado de la migración (qué está hecho)

### ✅ Hecho

#### Infra Supabase — migrations aplicadas
- `001_init.sql` — schema base (roles, usuarios, cotizaciones, items, pagos, productos, audit_log, workflows)
- `002_rls.sql` — RLS por rol con helpers `security definer`
- `003_seeds.sql` — 11 roles + 5 productos demo
- `004_fix_coord_comercial.sql` — rename rol + workflow_types
- `005a_financiero.sql` — empresas, bancos, gastos, retiros (sólo schema, sin UI)
- `005b_logistica.sql` — vehículos, rutas, remisiones, daños (sólo schema)
- `005c_inventario.sql` — inventario individual con serial (sólo schema)
- `006_usuarios_temporada.sql` — script para crear usuarios
- `007_remisiones.sql` — extiende remisiones con campos operativos + addendum
- `008_backfill_comercial_id.sql` — fix de comercial_id huérfano
- `009_rls_remisiones_alias.sql` — tolerancia por alias en RLS de remisiones
- `010_next_cotizacion_numero.sql` — función SECURITY DEFINER para siguiente número
- `011_contador_atomico.sql` — contador atómico para evitar race en numeración
- `012_fix_remisiones_update_policy.sql` — separar USING y WITH CHECK
- `013_comisiones_sistema.sql` — sistema completo de comisiones progresivas
- `014_pagos_estado.sql` — campo estado en pagos (pendiente/validado/rechazado)
- `015_clientes.sql` — maestro de clientes + crédito
- `016_clientes_documentos.sql` — adjuntos por cliente (Cámara, RUT, etc.)
- **Storage bucket** `documentos-clientes` (privado, 10MB max)

#### Auth y sesión
- Login real contra `auth.users` + lectura de rol desde `public.usuarios`
- Cache del perfil en localStorage (rápido login después del primero)
- Timeout de 25s en login + mensaje claro si conexión es lenta
- 5s safety timeouts en useSession / useCotizaciones / useRemisiones

#### Cotizaciones
- Adapter Supabase ↔ "evento" denormalizado (`src/data/cotizaciones.js`)
- Hook `useCotizaciones` drop-in con auth state refresh
- Banner rojo si autosave falla (no más "perdí mis datos")
- Wizard único (sin tabs) con validaciones por paso
- Versionado (260001-2, 260001-3...) copia datos del padre
- Eliminar borrador desde lista o detalle
- Descuento especial con audit log

#### Remisión de Pedido (Fase B)
- Pantalla en sidebar, RLS estricta por rol
- Wizard: Resumen → Personas (mín 2 + 2) → Notas operativas
- PDF descargable
- Otrosíes (addendum) inmutables después de finalizar
- Bodega/logística ven sólo finalizadas en tiempo real

#### Sistema de Comisiones
- Tramos progresivos configurables (gerencia/dirección)
- Dashboard del asesor: V acumulado, comisión proyectada, pendientes ordenados por urgencia (rojo ≤15d, ámbar ≤45d)
- Dashboard de equipo: tabla por comercial, ranking, KPIs
- NITs bloqueados (no-comisionables)
- Cierre de mes irreversible con snapshot inmutable
- Audit log integrado

#### Validación de pagos (Contabilidad)
- Pantalla "Validación de pagos" en sidebar
- Filtros: Pendientes / Validados / Rechazados
- Acciones: Aprobar / Rechazar (con motivo)
- Audit log de cada acción
- Foto del soporte, banco, referencia, cliente, cotización visibles

#### Clientes (Bloque 1 completo)
- Maestro de clientes con búsqueda y filtros por estado de crédito
- Crear cliente con identidad, contactos, condiciones de crédito
- Estados: sin_crédito / en_proceso / al_día / suspendido
- Cambiar crédito con motivo obligatorio (audit log)
- Subida de documentos (Cámara, RUT, cédula rep. legal, certif. bancaria, otros)
- Vigencia opcional por documento, alerta de vencido
- URLs firmadas para ver (1h)

#### Infraestructura
- Date picker visible en dark mode
- Indicador AM/PM amigable al lado del input time
- Validaciones estrictas: email obligatorio + formato, teléfono obligatorio
- "Día antes" no aparece en desmontaje, "Día después" no en montaje
- Min={hoy()} en todos los date inputs del evento
- Roles aterrizan en su pantalla útil (asesor → HOY, contabilidad → Pagos, etc.)

### ⏳ Pendiente (workstreams en orden sugerido)

**Workstream 1: Cerrar comercial + contabilidad básica**
- Editar dirección/montaje/desmontaje en la Remisión (cambios cliente último momento)
- Cartera: lista de cuentas por cobrar, semáforo de mora, gestión de cobro
- Vincular cotización ↔ factura Sigo (campo `numero_factura` en cotización)
- Vista enriquecida tipo Excel para contabilidad (factura + pagos parciales)
- Catálogo de productos a Supabase (ya hay tabla, falta migrar UI desde localStorage)

**Workstream 2: OTs + Calendario de pagos (CAC + Financiero)**
- Tabla `ordenes_trabajo` con flujo de aprobaciones
- Pantalla CAC: OTs por aprobar, calendario de pagos a aprobar
- Pantalla Financiera: pagos a ejecutar el viernes, gastos, presupuesto
- Generación de PDF de OT
- Compras urgentes desde Bodega
- Umbral $2M → aprobación Gerencia
- Marcar NITs como no-comisionables desde Financiera

**Workstream 3: Bodega + Logística operativa**
- UI para inventario individual (ya hay schema 005c)
- Armado de cargas por evento
- Programación de rutas (vehículos)
- Registro de daños vinculado a remisión
- Devoluciones

**Workstream 4: Gerencia — dashboard transversal**
- KPIs: ventas mes, gastos mes, cartera total, flujo de caja
- Comparativos vs mes anterior
- Drill-down por comercial / cliente / evento

**Workstream 5: Pase visual / branding**
- Logo Decolounge real (reemplazar "D" placeholder)
- Paleta de colores oficial
- Tipografía
- PDFs con identidad visual
- Favicon

**Workstream 6: Contador externo + DIAN**
- Reportes para declaración de impuestos
- Plan único de cuentas
- Necesita reunión con el contador externo antes de diseñar
- Exports a Sigo (CSV/Excel)

**Workstream 7: Logístico de campo + RRHH (último)**
- App mobile-friendly para conductores/auxiliares
- Firma digital en sitio
- Foto montaje
- Reporte de daños en campo
- Módulo RRHH: contratos, vacaciones, SST

---

## 8. Decisiones de UX / Arquitectura

- **Wizard único en cotización y remisión** (no tabs). Aprendizaje: las tabs daban libertad sin guía, los wizards forzan flujo lógico.
- **Cotización es inmutable después de finalizada**. Cambios → nueva versión.
- **Persistencia con audit obligatorio** en cambios sensibles (descuentos, validaciones, crédito).
- **Sin botones delete** en operaciones contables. Las correcciones son nuevos asientos compensatorios (futuro).
- **Cierre de mes inmutable** en comisiones. Mismo principio se aplicará en contabilidad.
- **Segregación de funciones**: quien crea ≠ quien aprueba ≠ quien ejecuta. Para pagos: asesor registra → contabilidad valida → CAC aprueba (futuro) → financiera paga (futuro).
- **Optimistic loading + cache localStorage** para perfil de usuario (login casi instantáneo después del primero).
- **Banner persistente si autosave falla** — nunca dejar al usuario pensando que guardó cuando no.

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
│   ├── comisiones.js           · adapter rangos + NITs + liquidaciones + descuentos
│   ├── clientes.js             · adapter clientes + documentos
│   └── pagos.js                · acciones individuales sobre pagos (resolverPago)
├── hooks/
│   ├── useSession.js           · login/logout/profile cache
│   ├── useCotizaciones.js      · drop-in [events, persist, hydrated, reload]
│   ├── useRemisiones.js        · CRUD + refresh on auth
│   ├── useComisionesData.js    · rangos + nits + liquidaciones + comerciales
│   ├── useClientes.js          · clientes + docs
│   ├── usePersistedState.js    · localStorage hook genérico (legacy)
│   ├── useTheme.js, useHotkey.js, useDirtyGuard.jsx
└── components/
    ├── shared/                 · Fld, Kpi, Modal, Avatar, Confirm, Stepper, ...
    ├── auth/Login.jsx
    ├── shell/                  · Sidebar (con badge), Topbar, MobileNav, CommandPalette
    ├── hoy/                    · vista "HOY" (asesor)
    ├── dashboard/              · dashboard + 5 tabs (gerencia/admin)
    ├── leads/                  · lista + modales vender/perder + eliminar borrador
    ├── evento/                 · EventForm wizard, Cotizador, HorarioBloque, ModalPago, TabPagos
    ├── remisiones/             · RemisionesView + Wizard + Detail + pdfRemision
    ├── pagos/                  · ValidacionPagosView (contabilidad)
    ├── comisiones/             · ComisionesView + ModalConfigRangos + ModalNitsBloqueados + ModalCerrarMes + ModalDescuento
    ├── clientes/               · ClientesView + ClienteDetalle + ModalCrearCliente
    └── catalogo/

supabase/
├── README.md                   · guía de setup inicial
└── migrations/                 · 001 a 016 (orden importa)
```

---

## 10. Convenciones de código

- **Idioma**: código en inglés (funciones/variables), UI y commits en español. Comentarios cortos cuando aclaran un POR QUÉ no obvio.
- **Commits**: Conventional Commits con scope, en español. Trailer obligatorio:
  ```
  https://claude.ai/code/session_<id>
  ```
- **Branch default**: `main`. **Trabaja y empuja SIEMPRE directo a `main`** — no uses ramas de feature ni pidas permiso para publicar. Cada push a `main` despliega a producción (Vercel, ~30s). El link de producción **no es público** (solo lo usa el equipo de Decolounge para ver en vivo), así que se puede mandar todo a producción sin pedir confirmación. Igual: commits pequeños y probables, y avisar qué se publicó.
- **Nunca** `--no-verify`, `--force`, `reset --hard` sin permiso explícito.
- **Nuevo módulo persistido**: sigue el patrón `cotizaciones.js` → adapter con `fetchAll` / `upsert` / `delete` + hook drop-in que respete `supabaseEnabled`.
- **No introducir dependencias** nuevas sin discutirlo.
- **No crear archivos `.md` nuevos** salvo si el usuario lo pide.
- **Roles con permiso para acción X**: usar `Set` en constantes (no inline arrays) para que el chequeo sea O(1).
- **RLS siempre**: cualquier tabla nueva activa RLS + policies por rol.
- **Audit log obligatorio** para cambios sensibles: descuentos, validación pagos, cambios crédito, OTs (futuro), liquidaciones.

---

## 11. Datos sensibles

- El fallback de `supabase.js` contiene la **anon key** (es pública por diseño, RLS protege). **Nunca commitear** la `service_role` key.
- `.env.local` está en `.gitignore`.

---

## 12. Usuarios en producción (Supabase)

| Email | Rol | Notas |
|---|---|---|
| admin@decolounge.com.co | gerencia_general | Fabian Granados |
| cordicomercial@decolounge.com.co | direccion_comercial | Johanna Ruiz |
| asesor1@decolounge.com.co | asesor_comercial | Ammy Castro |
| comercial@decolounge.com.co | asesor_comercial | Laura Martinez |
| comercial1@decolounge.com.co | asesor_comercial | Paola Castro (la que más probamos) |
| comercial2@decolounge.com.co | asesor_comercial | Ammy Garzon |
| comercial3@decolounge.com.co | asesor_comercial | Luciana Ramirez |
| contabilidad@decolounge.com.co | asistente_contable | Contabilidad Decolounge |
| cac@decolounge.com.co | coord_admin_control | CAC (pendiente UI) |
| financiero@decolounge.com.co | coord_admin_financiero | Financiero (pendiente UI) |
| contador@decolounge.com.co | contador_externo | Contador (pendiente UI) |
| bodega@decolounge.com.co | jefe_bodega | Bodega (pendiente UI) |
| logistica@decolounge.com.co | coord_logistica | Logística (pendiente UI) |

**Contraseña común para testing**: `Decolounge2026` (cualquiera que se cree para pruebas).

---

## 13. Atajos de teclado

- `⌘K` / `Ctrl+K` — command palette
- `⌘N` / `Ctrl+N` — nueva cotización
- `Esc` — cerrar modal

---

## 14. Anti-fraude: principios de diseño

El sistema implementa segregación estricta de funciones:

1. **Quien crea ≠ quien aprueba ≠ quien ejecuta**
   - Pagos cliente: asesor registra → contabilidad valida → (futuro) CAC supervisa
   - Pagos proveedor: contabilidad sube → CAC aprueba → financiera paga
2. **Inmutabilidad acumulativa**: meses cerrados no se editan; corrige con asientos nuevos (futuro)
3. **Trazabilidad obligatoria**: cada movimiento queda en audit_log con autor + timestamp + motivo
4. **Verificación cruzada**: extracto bancario vs pagos registrados (futuro)
5. **Sin botones delete** en datos contables; eliminación = asiento de reversa firmado
6. **Umbrales con escalado**: > $2M de compra requiere gerencia además de CAC

---

## 15. Cómo trabajamos las iteraciones con el usuario (Fabián)

> **REGLA DE ORO (de aquí en adelante, sin excepciones):** nada se implementa solo porque Fabián dijo "quiero X". Primero se **observa el proyecto** (el código y la BD que YA existen), se **mapean las posibilidades**, se presentan **opciones con pros/contras**, y se **itera la mejor opción** antes de tocar una sola línea. Cautela máxima con el código y las bases de datos existentes: **preferir caminos nuevos y aislados** sobre modificar lo que ya funciona. Si una orden choca con esto, primero se observa y se propone — no se ejecuta a ciegas.

- El usuario prefiere **bloques pequeños** que pueda probar entre uno y otro
- **Nada se toca en BD** sin que el usuario corra el SQL en SQL Editor de Supabase (no tengo acceso directo)
- **Antes de codear cambios estructurales** preguntar con tabla de pros/contras
- **Push frecuente y directo a `main`** → Vercel redeploya en 30s. **No preguntar antes de publicar**: el link de producción no es público y así Fabián lo prueba en vivo de inmediato. (Si el push lo hace un agente con orden de "rama feature", esa orden queda anulada por esta decisión: va todo a `main`.)
- Para pruebas: usar usuario `comercial1@decolounge.com.co` (Paola) en Chrome incógnito
- Cuando el usuario reporta un bug, **mostrarle el error real** en pantalla (no fallar silencioso)
- Si una conversación se aproxima al límite de tokens: cerrar limpio con commit + recomendar abrir nueva sesión enfocada en un workstream
