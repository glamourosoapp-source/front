import { redirect } from "next/navigation";

/** Por ahora la única sección de Rutas es la bandeja. */
export default function RutasRoute() {
  redirect("/dashboard/rutas/por-ubicar");
}
