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

## 2026-12-29 — App de chofer: acceso en Tripulación y reporte en En vivo
- Herramienta / agente: Claude Code
- Rama / commits: feat/chofer (sobre feat/rutas, solo a staging) / este commit
- Qué se hizo: al editar a un chofer se da, cambia o quita su acceso a la app y se ve su última conexión. En En vivo, al elegir una parada marcada se ve lo que reportó: foto, firma, pago, motivo y avisos por revisar.
- Archivos clave: `src/components/routes/DriverAccess.tsx`, `src/components/routes/StopReports.tsx`
- Decisiones: ninguna
- Pendientes: publicar en staging después del Back; "Reportado por el chofer" en Folios

## 2026-12-29 — Rutas: pantalla En vivo
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: pantalla Rutas → En vivo: mapa con camiones, recorrido y paradas por estado, horario con la hora actual y detalle por camión. Se actualiza cada 20 segundos. `PlanTimeline` ahora sirve también para En vivo. Probada con recorridos simulados en computadora y celular.
- Archivos clave: `src/components/routes/LivePage.tsx`, `src/components/routes/LiveMap.tsx`, `src/components/routes/live-format.ts`
- Decisiones: ninguna
- Pendientes: la app de chofer debe mandar posiciones y resultados; borrar posiciones a los 30 días

## 2026-12-29 — Rutas: análisis de flota
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: Flota tiene la pestaña Análisis, basada en «Análisis de flota» de Driv.in: periodo, camión, cifras, dos gráficas, detalle en Recorrido, Planes y Entregas, y Excel. Lo que en Driv.in sale del GPS (tiempo y km reales, paradas desconocidas) espera a la app de chofer. Revisado en computadora y celular.
- Archivos clave: `src/components/routes/FleetAnalysis.tsx`, `src/components/routes/fleet-totals.ts`, `src/lib/export-fleet.ts`
- Decisiones: ninguna
- Pendientes: km, horas y paradas reales, con la app de chofer

## 2026-12-29 — Rutas: cabeceras sin degradado
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: La cabecera de Planes, Flota y Tripulación queda en blanco liso. Al usuario no le gustan los degradados en cabeceras: no usarlos en pantallas nuevas.
- Archivos clave: `src/components/routes/routes.css`
- Decisiones: ninguna
- Pendientes: vista de análisis de flota como la de Driv.in, en espera de que el usuario inicie sesión ahí

## 2026-12-29 — Rutas: días anteriores cerrados en la lista de planes
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: Cada día se abre y se cierra. Al entrar quedan abiertas las próximas salidas y el plan aprobado más nuevo; los demás días anteriores muestran una línea de resumen. Al plan se entra con el botón «Ver plan». Se quitó el respaldo para un Back sin el detalle por camión: el Back va primero. Revisado en computadora y celular.
- Archivos clave: `src/components/routes/PlanCard.tsx`
- Decisiones: ninguna
- Pendientes: ninguno

## 2026-12-29 — Rutas: lista de planes con detalle por camión
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: Planes de ruta muestra una tarjeta por día con cifras, un renglón por camión y avisos de lo que falta revisar; separa próximas salidas de días anteriores y avisa si mañana no tiene plan. Si el Back aún no manda los datos nuevos, enseña el resumen corto. Revisado en computadora y celular.
- Archivos clave: `src/components/routes/PlanCard.tsx`, `src/components/routes/PlansPage.tsx`
- Decisiones: ninguna
- Pendientes: ninguno

## 2026-12-29 — Rutas: calendario propio, Flota y Tripulación en tarjetas
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: Crear plan y Pedidos del día usan el calendario del panel en vez del del navegador; `DayPicker` acepta `max` para elegir días futuros y `compact` para columnas angostas. Flota y Tripulación llevan resumen arriba (con lo que falta en amarillo) y una tarjeta por camión o persona. Revisado en computadora y celular; 29 pruebas en verde.
- Archivos clave: `src/components/routes/FleetHead.tsx`, `src/components/pos-admin/PeriodPicker.tsx`
- Decisiones: Front D-006
- Pendientes: ninguno

## 2026-12-29 — Rutas: camiones ilustrados de Glamouroso
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: Camión con logotipo y bidones en planes, plan, horario, flota, tripulación y diálogos; bodega ilustrada en el mapa y en su pantalla; escena del chofer cargando en cabeceras y listas vacías; camión andando mientras carga. Flota pasó de lista a tarjetas. Revisado en computadora y celular; 29 pruebas en verde.
- Archivos clave: `src/components/routes/RouteArt.tsx`, `public/branding/rutas/`
- Decisiones: D-009
- Pendientes: ninguno

## 2026-12-29 — Rutas: elegir entre paradas u horas parejas
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: El diálogo de crear y volver a repartir pregunta cómo repartir; aparece elegido lo último que se usó. Revisado en computadora y celular; 29 pruebas en verde.
- Archivos clave: `src/components/routes/TrucksDialog.tsx`
- Decisiones: Back D-012
- Pendientes: ninguno

## 2026-12-29 — Rutas: mapa de Google y horas con tráfico
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: Las pantallas de Rutas pueden usar el mapa de Google y pasan solas a OpenStreetMap si no hay clave o no sirve. Botón «Ver con tráfico» en el plan. El panel ya no tapa el mapa. Revisado en computadora con Google sin clave, con clave inválida y con tráfico simulado; 29 pruebas en verde.
- Archivos clave: `src/components/routes/MapView.tsx`, `src/components/routes/google-maps.ts`, `src/components/routes/PlanPage.tsx`
- Decisiones: D-008
- Pendientes: `NEXT_PUBLIC_GOOGLE_MAPS_KEY` en staging. TODO(humano)

## 2026-12-29 — Rutas: grupo en el menú, planes y armado
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: Rutas es un grupo desplegable del menú con Planes de ruta, Pedidos del día, Por ubicar, Flota, Tripulación y Bodega y horarios. El plan muestra rutas por color, horario por camión y paradas que se mueven arrastrando o con botones. Revisado en computadora y celular; 29 pruebas en verde.
- Archivos clave: `src/components/routes/PlanPage.tsx`, `src/components/routes/route-format.ts`, `src/components/layout/Sidebar.tsx`
- Decisiones: D-007 (actualizada)
- Pendientes: hoja de ruta imprimible

## 2026-12-29 — Rutas dentro del panel y con los colores de la marca
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: A petición del usuario, Rutas pasó del aspecto oscuro de Fleetbase a los colores de Glamouroso y se movió de `/rutas` a `/dashboard/rutas`, dentro del panel, con el menú colapsado al entrar. Banderas prendidas solo en staging.
- Archivos clave: `src/app/dashboard/rutas/`, `src/components/routes/routes.css`, `src/components/layout/Sidebar.tsx`
- Decisiones: D-007 (reescrita)
- Pendientes: ninguno

## 2026-12-29 — Rutas: bandeja Por ubicar
- Herramienta / agente: Claude Code
- Rama / commits: feat/rutas (solo a staging) / este commit
- Qué se hizo: Pantalla `/rutas/por-ubicar` a pantalla completa con el aspecto de Fleetbase: lista por urgencia, sugerencias de Driv.in, pin que se arrastra, link de Maps o coordenadas. Enlace en Operación con la bandera `NEXT_PUBLIC_ROUTES_MODULE_ENABLED`. Revisada en 1280 px y en celular.
- Archivos clave: `src/components/routes/`, `src/app/rutas/`
- Decisiones: D-007; raíz D-024
- Pendientes: prender la bandera en staging
## 2026-12-30 — Efectivo al entregar en la venta a domicilio
- Herramienta / agente: Claude Code
- Rama / commits: feat/efectivo-entrega / este commit
- Qué se hizo: Cuarta forma de pago (F8) en el cobro a domicilio. Ticket con POR COBRAR AL ENTREGAR, sin abrir el cajón; renglón propio en cortes, gráficas y exportes; Folios deja capturar el pago.
- Archivos clave: `src/components/pos/PosChargeDialog.tsx`, `src/lib/print/escpos.ts`, `src/components/folios/ConfirmDeliveryDialog.tsx`
- Decisiones: D-026 (raíz)
- Pendientes: aprobar el Back en Railway; después integrar el Front a `main`; OTA de Supervisor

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
