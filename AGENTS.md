# Front — Panel y caja de CRM Glamouroso

Next.js (App Router) + React + MUI + Zustand. Incluye el panel (`/dashboard`), la caja (`/pos`), fábrica, franquicia y supervisor web.

## ⚠️ Protocolo obligatorio para cualquier agente
Este archivo es la única fuente de instrucciones de este repo, sin importar la herramienta. No crees `CLAUDE.md` ni reglas propias de una herramienta.

**Al iniciar:** lee `docs/agents/progress.md`, `docs/agents/decisions.md` y las últimas 10 entradas de `docs/agents/history.md` y la sección de tu área en `docs/agents/ui-rules.md`. Si la tarea encaja con una skill de `.agents/skills/`, síguela.

**Al terminar, en el mismo commit:** entrada nueva al inicio de `history.md`, `progress.md` al día y, si hubo una decisión no trivial, `decisions.md`.

**Workspace:** este repo es parte de CRM Glamouroso. Las reglas generales, las specs (`docs/product-specs/`) y las decisiones que cruzan repos están en el `AGENTS.md` de la carpeta que lo contiene; desde un worktree, en `CRM-Glamouroso/`. Si no tienes acceso a ella, pídela antes de cambiar contrato, datos o reglas de negocio.

## Peligros
- **No corras `bun run build` con el dev server activo**: comparten `.next` y el dev server queda dando 500. Revisa `lsof -iTCP:3000 -sTCP:LISTEN` o usa un worktree.
- **La caja (`/pos`) está en uso en sucursales** y cobra sin internet: no la cambies como efecto secundario de otra tarea.
- **`node_modules/@glamouroso/shared` es una copia**: tras tocar `shared/src`, corre `bun install`.
- **El layout raíz debe seguir envuelto en `AppRouterCacheProvider`** o vuelve "Hydration failed" en todas las rutas.
- `NEXT_PUBLIC_*` se lee al compilar: cambiar una bandera requiere build nuevo.

## Comandos
| Acción | Comando | Verificado |
|---|---|---|
| Instalar | `bun install --frozen-lockfile` | ✅ 2026-12-28 |
| Dev | `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:<puerto>/api bun run dev` (:3000) | no ejecutado |
| Build | `bun run build` | no ejecutado |
| Typecheck | `bunx tsc --noEmit` y `cd shared && bunx tsc --noEmit` | ✅ 2026-12-28 |
| Test | `bun run test` | ✅ 26 pruebas, 2026-12-28 |
| Test de un archivo | `bun test src/lib/session-token.test.ts` | no ejecutado |
| Lint | `bun run lint` | ❌ sin configuración de ESLint: abre un asistente |

`tsconfig.tsbuildinfo` está versionado y cambia al correr herramientas: no lo incluyas en tu commit.

## Estructura
- `src/app/` rutas · `src/components/<área>/` pantallas y piezas · `src/lib/` lógica y formatos (`src/lib/pos-offline/` cola de la caja) · `src/services/http-client.ts` API · `src/stores/` Zustand · `src/hooks/`.
- `shared/` contrato duplicado con el Back.

## Convenciones
- La ruta solo monta la página: `src/app/dashboard/folios/page.tsx` → `src/components/folios/FoliosPage.tsx`.
- Alias `@/` para `src/` y `@glamouroso/shared` para el contrato.
- Permisos con `usePermissions()` (`src/lib/permissions.ts`): sidebar por módulo, botones por acción.
- Filtros en `src/components/pos-admin/FilterBar.tsx`, nunca en `.toolbar`. Fechas con `src/components/pos-admin/PeriodPicker.tsx`, no `<input type="date">`.
- Dinero con `src/lib/format-money.ts`; fechas `YYYY-MM-DD` con `src/lib/format-date-only.ts`, nunca `new Date("YYYY-MM-DD")`.
- Errores de API: `getApiErrorMessage` y `toast` de `sonner`.
- Pruebas `*.test.ts` junto al archivo. Ejemplo: `src/lib/export-folios.test.ts`.

## Skills
`new-page` (pantalla nueva del panel).

## Git y límites
- Commits: `feat(alcance): descripción en español`, **sin firmas de IA**. Nunca `push --force` a ramas compartidas ni `.env*`.
- Pide confirmación antes de: dependencias, deploy, borrar archivos o cualquier cosa contra producción.
- `main` despliega solo a producción y `staging` a pruebas (Railway). Si depende de una API nueva, el Back va primero.
