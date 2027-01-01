# Progreso del proyecto — Front
_Última actualización: 2027-01-01 por Claude Code_

## Estado actual
Panel y caja en producción. `main` está en `9f93306` (2026-12-23); `staging` lleva lo mismo más el Mapa de oportunidad.
Typecheck y 26 pruebas en verde el 2026-12-28. El build no se corrió ese día.

## En curso
- [ ] Aviso de camión en camino (2027-01-01): publicado; se activa al aprobar el Back.
- [ ] `feat/rutas`: módulo de rutas, solo a `staging` (nunca a `main` hasta que el usuario lo pida). Listos: menú, planes, armado y mapa de Google (falta la clave). En vivo listo. `feat/chofer` agrega acceso y reportes del chofer: se publica en staging después del Back.
- [ ] `feat/efectivo-entrega`: integrar a `main` cuando el Back esté aprobado (antes, el servidor rechaza esa forma de pago).
- [ ] Integrar `chore/agents-migration`.

## Siguiente
- [ ] Decidir qué hacer con el cambio sin commitear en `src/app/pos/configuracion/page.tsx` de la carpeta principal. TODO(humano).

## Bloqueos
- Ninguno conocido.

## Deuda técnica conocida
- `bun run lint` no funciona: falta la configuración de ESLint y `next lint` está en retiro.
- `tsconfig.tsbuildinfo` está versionado y ensucia los diffs.
- El token vive en `localStorage`.
- Hay dos lectores de Excel (`xlsx` y `exceljs`).
