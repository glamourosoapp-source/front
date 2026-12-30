import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { config } from "@/config";
import { RoutesShell } from "@/components/routes/RoutesShell";
import "@/components/routes/routes.css";

export const metadata: Metadata = { title: "Glamouroso · Rutas" };

/** Rutas vive fuera de `/dashboard`: el mapa ocupa toda la pantalla. */
export default function RutasLayout({ children }: { children: ReactNode }) {
  if (!config.routesModuleEnabled) notFound();
  return <RoutesShell>{children}</RoutesShell>;
}
