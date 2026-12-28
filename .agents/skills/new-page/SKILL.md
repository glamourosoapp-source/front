---
name: new-page
description: Cómo crear una pantalla del panel (ruta, componentes, permisos, filtros y sidebar). Úsala al agregar o rehacer una página en src/app.
---

# Nueva pantalla del panel

## Cuándo usar
Al crear una ruta en `src/app/dashboard/` o rehacer una existente.

## Pasos
1. Lee la sección del área en `docs/agents/ui-rules.md`.
2. Crea `src/app/dashboard/<ruta>/page.tsx` solo para montar la página. Si usa `useSearchParams`, envuélvela en `Suspense`.
3. Pon la pantalla en `src/components/<área>/`. Las reglas de negocio van en `shared/`, no en el componente.
4. Lee y escribe con `httpClient`; muestra errores con `getApiErrorMessage` y `toast`.
5. Reusa filtros, periodo, tabla y paginación existentes.
6. Limita por permiso con `usePermissions()` y agrega el enlace en `src/components/layout/Sidebar.tsx`.
7. No leas `localStorage` ni permisos en el primer render: rompe la hidratación.
8. Corre `bunx tsc --noEmit` y `bun run test`, y revisa la pantalla en el navegador, también en ancho de celular.

## Archivos de referencia
- `src/app/dashboard/folios/page.tsx` — ruta delgada
- `src/components/folios/FoliosPage.tsx` — filtros, paginación y tiempo real
- `src/components/pos-admin/FilterBar.tsx` — barra de filtros
- `src/lib/permissions.ts` — permisos y destino tras el login

## Checklist de salida
- [ ] Estados de carga, vacío y error
- [ ] Permiso en sidebar, ruta y botones
- [ ] Textos en español
- [ ] Sin errores de hidratación en consola
