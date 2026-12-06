"use client";

import { useAuthStore } from "@/stores/auth.store";

/**
 * ¿La organización ya trabaja con el pedido a fábrica v2 (Por preparar → En
 * preparación → En camino → Recibido)? Lo dice el Back en `/auth/me`
 * (`organization.restockFlowV2`, que lee la bandera de Railway): con él
 * prendido el panel usa los mismos estados que la app de fábrica; apagado,
 * todo queda con las etiquetas de siempre.
 */
export function useRestockFlowV2(): boolean {
  return useAuthStore((state) => {
    const organization = state.user?.organization as { restockFlowV2?: boolean } | undefined;
    return Boolean(organization?.restockFlowV2);
  });
}
