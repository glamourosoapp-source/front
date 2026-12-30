"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { RouteFleetResponse } from "@glamouroso/shared/schemas/routes";
import { getApiErrorMessage, httpClient } from "@/services/http-client";

export function useFleet() {
  const [fleet, setFleet] = useState<RouteFleetResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setFleet(await httpClient.get<RouteFleetResponse>("/routes/fleet"));
      setError(null);
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudo cargar la flota"));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { fleet, error, load };
}

/** Guardar y avisar: igual para los dos formularios. */
export function useSave<T extends Record<string, unknown>>(path: string, id: string | undefined, done: string, onClose: (saved: boolean) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (input: T) => {
    setBusy(true);
    setError(null);
    try {
      if (id) await httpClient.put(`${path}/${id}`, input);
      else await httpClient.post(path, input);
      toast.success(done);
      onClose(true);
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudo guardar"));
      setBusy(false);
    }
  };
  return { busy, error, save };
}
