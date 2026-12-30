"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ForcePasswordChangeDialog } from "@/components/auth/ForcePasswordChangeDialog";
import { usePermissions } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

/** Sesión y permiso de Rutas, a pantalla completa. */
export function RoutesShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const hydrate = useAuthStore((s) => s.hydrate);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const { can } = usePermissions();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    hydrate();
    setChecked(true);
  }, [hydrate]);

  useEffect(() => {
    if (checked && !isAuthenticated) router.replace("/login");
  }, [checked, isAuthenticated, router]);

  if (!checked || !user) return <main className="rt-center">Cargando…</main>;
  if (!can("routes")) {
    return (
      <main className="rt-center">
        <h1>Sin acceso a Rutas</h1>
        <p>Pide a un administrador el permiso “Rutas de entrega”.</p>
        <Link className="rt-button" href="/dashboard">Volver al panel</Link>
      </main>
    );
  }
  return (
    <>
      {children}
      <ForcePasswordChangeDialog open={user.mustChangePassword ?? false} />
    </>
  );
}
