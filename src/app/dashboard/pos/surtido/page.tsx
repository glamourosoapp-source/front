"use client";

import { Suspense } from "react";
import { RestockInboxPage } from "@/components/pos-admin/RestockInboxPage";
import { GlamLoader } from "@/components/ui/GlamLoader";

/** `RestockInboxPage` lee `?vista=` con `useSearchParams`: va dentro de `Suspense`. */
export default function PosSurtidoPage() {
  return (
    <Suspense fallback={<GlamLoader label="Cargando…" />}>
      <RestockInboxPage />
    </Suspense>
  );
}
