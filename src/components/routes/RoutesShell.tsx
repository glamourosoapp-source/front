"use client";

import type { ReactNode } from "react";
import { usePermissions } from "@/lib/permissions";

/** Permiso de Rutas. La sesión y el menú los pone el layout del panel. */
export function RoutesShell({ children }: { children: ReactNode }) {
  const { can } = usePermissions();
  if (can("routes")) return children;
  return (
    <section className="rt-center">
      <h1>Sin acceso a Rutas</h1>
      <p>Pide a un administrador el permiso “Rutas de entrega”.</p>
    </section>
  );
}
