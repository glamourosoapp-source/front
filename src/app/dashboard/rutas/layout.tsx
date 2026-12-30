import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { config } from "@/config";
import { RoutesShell } from "@/components/routes/RoutesShell";
import "@/components/routes/routes.css";

export const metadata: Metadata = { title: "Glamouroso · Rutas" };

/** Dentro del panel: el menú sigue a la vista y el mapa llena el resto. */
export default function RutasLayout({ children }: { children: ReactNode }) {
  if (!config.routesModuleEnabled) notFound();
  return <RoutesShell>{children}</RoutesShell>;
}
