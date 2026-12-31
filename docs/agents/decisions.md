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

## D-007 — Rutas vive dentro del panel y con los colores de Glamouroso
- Fecha: 2026-12-29
- Estado: vigente
- Contexto: La primera versión copiaba el aspecto oscuro de Fleetbase a pantalla completa. El usuario pidió los colores de la marca y ver siempre el panel, aunque sea con el menú colapsado.
- Decisión: `/dashboard/rutas` usa el layout del panel; sus secciones son un grupo desplegable del menú, sin menú propio dentro de la pantalla. De Fleetbase queda la distribución: mapa grande con panel a un lado. Colores desde los tokens de `globals.css`, clases `rt-*`.
- Consecuencias: Las pantallas nuevas de Rutas van en `/dashboard/rutas/*`. Nada tapa el mapa: los créditos de Google y OpenStreetMap deben verse.
- Fuente: raíz D-024

## D-008 — Mapa de Google en Rutas, con OpenStreetMap de respaldo
- Fecha: 2026-12-29
- Estado: vigente
- Contexto: El usuario pidió el mapa de Google. Sus tiempos con tráfico solo pueden verse sobre su mapa.
- Decisión: `MapView` usa Google si `NEXT_PUBLIC_GOOGLE_MAPS_KEY` funciona y OpenStreetMap si falta o falla. Las dos vistas reciben los mismos pines y líneas. Sin dependencias nuevas.
- Consecuencias: «Ver con tráfico» solo sale con el mapa de Google. La clave es visible en el navegador: se limita a nuestros dominios y a Maps JavaScript API. Pines y funciones que recibe el mapa deben ser estables (`useMemo`, `useCallback`) o se redibujan en cada tecleo.
- Fuente: petición del usuario; Back D-011

## D-009 — Ilustraciones de Rutas como archivos ya coloreados
- Fecha: 2026-12-29
- Estado: vigente
- Contexto: El usuario pidió camiones de Glamouroso, con logotipo y bidones de producto, en todo el módulo.
- Decisión: Los dibujos salieron de Gemini sin letras; el logotipo se puso después desde el SVG de la marca. Hay un camión celeste y uno por color de ruta (`camion-0` a `camion-7`, en el orden de `COLORS` de `route-format.ts`). La bodega del pin va incrustada en `depot-image.ts`, porque un SVG usado como imagen no carga otros archivos.
- Consecuencias: Agregar o cambiar un color de ruta exige también su camión. Los dibujos son adorno (`alt` vacío): el nombre del camión siempre va escrito.
- Fuente: petición del usuario

## D-012 — La presentación de una partida se deduce del producto
- Fecha: 2026-12-30
- Estado: vigente
- Contexto: La nota decía "litro" o "pieza" y almacén se equivocaba al separar y cargar.
- Decisión: `orderPresentation` (`shared/`) da Pieza, Caja, 1L, 5L, 20L… al mostrar; `order_items.unit` no cambia. Una presentación inexistente bloquea el guardado.
- Consecuencias: Sirve para pedidos ya levantados, del agente y de la caja, sin migración. Caja es la ligada a su pieza (`pack_of_product_id`), no la que trae `units_per_package`. Si la deducción falla se fija en el catálogo (`variants.presentacionPedido`), que manda.
- Fuente: petición del usuario
