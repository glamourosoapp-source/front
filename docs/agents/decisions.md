# Decisiones técnicas — Front
Decisiones vigentes. No contradecir sin consultar. Las reemplazadas se marcan, no se borran.
Solo las de este repo; las que cruzan repos están en el `docs/agents/decisions.md` del workspace (se citan como "raíz D-0XX").

## D-001 — Las pantallas de operación viven fuera de /dashboard
- Fecha: 2026-09-13
- Estado: vigente
- Contexto: Caja, fábrica y franquicia no deben heredar el menú del panel.
- Decisión: Rutas propias y destino tras el login según el perfil.
- Consecuencias: Una pantalla de operación nueva no va bajo `dashboard/`.
- Fuente: fbc8343

## D-002 — Sesión separada para el supervisor
- Fecha: 2026-10-16
- Estado: vigente
- Contexto: Entrar como supervisor cerraba la caja del mismo equipo.
- Decisión: Cada espacio guarda su sesión.
- Consecuencias: Usar `src/lib/session.ts`, no `localStorage` directo.
- Fuente: 6c9c267

## D-003 — La caja se actualiza sola
- Fecha: 2026-10-12
- Estado: vigente
- Contexto: Las cajas quedaban con versiones viejas.
- Decisión: Se recarga tras un despliegue si no hay venta en curso ni ventas por subir.
- Consecuencias: Un despliegue llega a todas las cajas en minutos.
- Fuente: 7ce6b03, 4d5a603

## D-004 — Service worker solo en producción
- Fecha: 2026-09
- Estado: vigente
- Contexto: En desarrollo servía la caja vieja.
- Decisión: No se registra en desarrollo.
- Consecuencias: —
- Fuente: `docs/agents/ui-rules.md`; fecha inferida

## D-005 — Reglas de negocio en shared, no en componentes
- Fecha: 2026-12-06
- Estado: vigente
- Contexto: Back y pantalla deben coincidir.
- Decisión: Tonos, valores por omisión y precios salen del contrato.
- Consecuencias: El componente solo pinta.
- Fuente: 9230ab0; `shared/src/utils/folios.ts`

## D-006 — Calendario propio
- Fecha: 2026-12-07
- Estado: vigente
- Contexto: Los filtros de fecha se veían distintos en cada pantalla.
- Decisión: `PeriodPicker`, con `DayPicker` y `RangePicker`.
- Consecuencias: No usar `<input type="date">` en pantallas nuevas.
- Fuente: 8fa98b6

## D-007 — Rutas vive en /rutas, fuera del panel, y siempre en oscuro
- Fecha: 2026-12-29
- Estado: vigente
- Contexto: Se pidió el aspecto de Fleetbase: el mapa llena la pantalla y los paneles flotan.
- Decisión: Layout propio con clases `rt-*` en `src/components/routes/routes.css`; Leaflet con el mapa de OpenStreetMap oscurecido por CSS. Usa las mismas versiones de `leaflet` que el Mapa de oportunidad.
- Consecuencias: No usa `globals.css` ni los filtros del panel. La atribución de OpenStreetMap debe quedar visible.
- Fuente: raíz D-024
