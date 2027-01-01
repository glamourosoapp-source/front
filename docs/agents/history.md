# Historial — Front
Entradas más recientes arriba. Lo anterior al 2026-12-28 se reconstruyó de git: mensual lo antiguo y por función los últimos dos meses.

Formato de cada entrada:

```markdown
## YYYY-MM-DD — <título de la tarea>
- Herramienta / agente: <Claude Code | Codex | Cursor | Orca | T3 | humano>
- Rama / commits: <rama> / <hashes cortos>
- Qué se hizo: <2-4 líneas>
- Archivos clave: `…`
- Decisiones: D-00X (si aplica)
- Pendientes: …
```

## 2027-01-01 — Aviso de camión en camino en la caja
- Herramienta / agente: Claude Code
- Rama / commits: feat/camion-en-camino / este commit
- Qué se hizo: Franja amarilla en la caja cuando fábrica envía el pedido de la sucursal, con botón Enterado. Aparece al momento y no le quita el foco al lector. Si el Back todavía no manda el dato, no sale nada.
- Archivos clave: `src/components/pos/PosRestockNotice.tsx`, `src/app/pos/page.tsx`
- Decisiones: D-027 (raíz)
- Pendientes: se activa al aprobar el Back en Railway

## 2026-12-31 — Presentación en el catálogo
- Herramienta / agente: Claude Code
- Rama / commits: feat/presentacion-pedido / este commit
- Qué se hizo: El catálogo muestra la columna Presentación, deducida de cada producto. En el formulario se puede fijar otra; el campo anterior ahora se llama Contenido del envase.
- Archivos clave: `src/app/dashboard/products/page.tsx`, `src/components/products/ProductFormDialog.tsx`
- Decisiones: D-012
- Pendientes: confirmar con el negocio la bolsa camiseta (¿pieza o kilo?)

## 2026-12-30 — Presentación específica en los pedidos
- Herramienta / agente: Claude Code
- Rama / commits: feat/presentacion-pedido / este commit
- Qué se hizo: La nota, el detalle y el Excel dicen Caja, 20L, Pieza… En la captura la presentación se elige por fila y cambia al SKU correspondiente; si no existe, la fila queda en error y no se guarda.
- Archivos clave: `src/components/orders/OrderItemsEditor.tsx`, `OrderPrintSheet.tsx`, `shared/src/order-presentation.ts`
- Decisiones: D-012
- Pendientes: —

## 2026-12-28 — Migración a configuración agnóstica de IA
- Herramienta / agente: Claude Code
- Rama / commits: chore/agents-migration / este commit
- Qué se hizo: Instrucciones reunidas en `AGENTS.md`, skills en `.agents/skills/` y memoria en `docs/agents/`. Se quitó `CLAUDE.md` sin perder reglas útiles; las contraseñas de prueba no se copiaron.
- Archivos clave: `AGENTS.md`, `docs/agents/`, `scripts/agents-setup.sh`
- Decisiones: raíz D-001
- Pendientes: integrar la rama

## 2026-12-23 — Granel siempre a mayoreo
- Herramienta / agente: reconstruido de git
- Rama / commits: main / 9f93306
- Qué se hizo: Copia del contrato y precio en la caja.
- Archivos clave: `shared/src/pos-pricing.ts`
- Decisiones: raíz D-022
- Pendientes: —

## 2026-12-21 — Encuesta de los lunes en la caja
- Herramienta / agente: reconstruido de git
- Rama / commits: main / cfca3c3, d077715
- Qué se hizo: Hoja que bloquea el cobro y sesión que se refresca cada 5 minutos.
- Archivos clave: `src/app/pos/page.tsx`
- Decisiones: —
- Pendientes: —

## 2026-12-13 — Folios: regresos, bidones y desglose
- Herramienta / agente: reconstruido de git
- Rama / commits: main / e56bc3e a d43f502
- Qué se hizo: Lista de productos al confirmar, bidones a cambio, cancelados, Excel y permisos.
- Archivos clave: `src/components/folios/ConfirmDeliveryDialog.tsx`
- Decisiones: —
- Pendientes: —

## 2026-12-12 — El traductor de Chrome ya no congela el cobro
- Herramienta / agente: reconstruido de git
- Rama / commits: main / 3d9a324
- Qué se hizo: Se impide traducir la caja.
- Archivos clave: `src/app/pos/layout.tsx`
- Decisiones: —
- Pendientes: —

## 2026-12-07 — Pantalla Folios
- Herramienta / agente: reconstruido de git
- Rama / commits: main / 9230ab0, 8fa98b6, 800c24b
- Qué se hizo: Tabla, confirmación, calendario propio y nota de entrega.
- Archivos clave: `src/components/folios/FoliosPage.tsx`
- Decisiones: D-005, D-006
- Pendientes: —

## 2026-12-06 — Surtido con color por estado
- Herramienta / agente: reconstruido de git
- Rama / commits: main / ef26c4a a 65da89a
- Qué se hizo: Estados de fábrica en el panel, camión y chofer, lista paginada y cargador.
- Archivos clave: `src/components/pos-admin/RestockWeekBoard.tsx`
- Decisiones: —
- Pendientes: —

## 2026-11-30 — Contrato del pedido v2 y folio de fábrica
- Herramienta / agente: reconstruido de git
- Rama / commits: main / 475338b a 995c0f7
- Qué se hizo: Tipos y colores del flujo nuevo, folio en hojas y Mapa fuera de producción.
- Archivos clave: `shared/src/pos-restock-v2.ts`
- Decisiones: —
- Pendientes: —

## 2026-11-22 — Detalle de conteos
- Herramienta / agente: reconstruido de git
- Rama / commits: main / e1090b4 a 775b3b1
- Qué se hizo: Distingue aleatorio de completo, quién contó y tabla más clara.
- Archivos clave: `src/components/pos-admin/counts`
- Decisiones: —
- Pendientes: —

## 2026-11-11 — Inventario y stock como hoja de pedido
- Herramienta / agente: reconstruido de git
- Rama / commits: main / b2a91b2, 05dd5ba a 8d2dce5
- Qué se hizo: Captura en bidones y litros, valor a costo y totales que cuadran.
- Archivos clave: `src/components/pos-admin/FactoryFormSheet.tsx`
- Decisiones: —
- Pendientes: —

## 2026-11-05 — Tickets de sucursal y desempeño
- Herramienta / agente: reconstruido de git
- Rama / commits: main / 85de448 a 7e96841
- Qué se hizo: Ventas por día con las cifras del corte, desempeño del equipo y token renovado.
- Archivos clave: `src/lib/session-token.ts`
- Decisiones: —
- Pendientes: —

## 2026-10-30 — Operación de sucursales
- Herramienta / agente: reconstruido de git
- Rama / commits: main / 70d557e a ec33629
- Qué se hizo: Apertura y cierre, cortes, domicilio, devoluciones, surtido en 3 pasos, supervisor, conteos, clientes, precios por ciudad y palos.
- Archivos clave: `src/components/pos-admin/BranchDetailPage.tsx`
- Decisiones: D-002, D-003
- Pendientes: —

## 2026-09-30 — Caja y panel del punto de venta
- Herramienta / agente: reconstruido de git
- Rama / commits: main / fbc8343 a 85aa136
- Qué se hizo: Caja con teclado, venta sin internet, sucursales, formato de pedido y banderas.
- Archivos clave: `src/stores/pos.store.ts`
- Decisiones: D-001, D-004
- Pendientes: —

## 2026-08-31 — Prospección, bandeja y notas
- Herramienta / agente: reconstruido de git
- Rama / commits: main / 2ec413c en adelante
- Qué se hizo: Campañas, bandeja con formato de WhatsApp, borradores e impresión de notas.
- Archivos clave: `src/components/orders`
- Decisiones: —
- Pendientes: —

## 2026-07-31 — Login, permisos y sidebar
- Herramienta / agente: reconstruido de git
- Rama / commits: main / 339bdf0 a a0962d9
- Qué se hizo: Rediseño del acceso, permisos en la UI y tiempo real en conversaciones.
- Archivos clave: `src/lib/permissions.ts`
- Decisiones: —
- Pendientes: —

## 2026-06-03 — Inicio
- Herramienta / agente: reconstruido de git
- Rama / commits: main / c6c38d9
- Qué se hizo: Proyecto de Next.js 15.
- Archivos clave: `src/app/layout.tsx`
- Decisiones: —
- Pendientes: —
