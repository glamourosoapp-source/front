"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import {
  ORDER_SCOPES,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
} from "@glamouroso/shared/constants";
import type { OrderScope, PermissionAction, PermissionMap, PermissionModule } from "@glamouroso/shared";
import { httpClient, getApiErrorMessage } from "@/services/http-client";
import { Profile } from "@/types";
import { toast } from "sonner";

interface ProfileFormDialogProps {
  open: boolean;
  profile: Profile | null;
  onClose: () => void;
  onSaved: () => void;
}

const ACTION_LABELS: Record<PermissionAction, string> = {
  view: "Ver",
  create: "Crear",
  update: "Editar",
  delete: "Eliminar",
};

/** Módulos donde solo aplican algunas acciones; el resto de la fila se deja vacío. */
const MODULE_ACTIONS: Partial<Record<PermissionModule, readonly PermissionAction[]>> = {
  productCosts: ["view", "update"],
  orderPrint: ["view"],
  // view = ver Folios; update = confirmar entregas (pago y fecha real);
  // delete = cancelar un pedido desde Folios (con motivo).
  orderFolios: ["view", "update", "delete"],
  // view = ver Rutas; update = ubicar domicilios.
  routes: ["view", "update"],
  customerFollowup: ["view"],
  posSupervisor: ["view"],
  // view/create = contar y cerrar (supervisor); update = revertir ajustes y ver indicadores (admin).
  posCounts: ["view", "create", "update"],
  // view = ver el mapa; update = ubicar direcciones y contar negocios (gasta en Google).
  expansion: ["view", "update"],
};

const actionApplies = (module: PermissionModule, action: PermissionAction) =>
  (MODULE_ACTIONS[module] ?? PERMISSION_ACTIONS).includes(action);

export function ProfileFormDialog({ open, profile, onClose, onSaved }: ProfileFormDialogProps) {
  const isEdit = Boolean(profile);
  const [permissions, setPermissions] = useState<PermissionMap>(() => ({ ...(profile?.permissions ?? {}) }));
  const [saving, setSaving] = useState(false);

  // El componente no se remonta al cambiar de perfil: sincroniza la matriz al abrir.
  useEffect(() => {
    if (open) setPermissions({ ...(profile?.permissions ?? {}) });
  }, [open, profile]);

  const isChecked = (module: PermissionModule, action: PermissionAction) =>
    permissions[module]?.[action] === true;

  const toggle = (module: PermissionModule, action: PermissionAction) => {
    setPermissions((prev) => {
      const current = { ...(prev[module] ?? {}) };
      current[action] = !current[action];
      return { ...prev, [module]: current };
    });
  };

  const effectiveScope = (scope: OrderScope | undefined): OrderScope =>
    scope === ORDER_SCOPES.OWN || scope === ORDER_SCOPES.TEAM ? scope : ORDER_SCOPES.ALL;

  const orderScope = effectiveScope(permissions.orders?.scope);
  const customerScope = effectiveScope(permissions.customers?.scope);

  const setOrderScope = (value: OrderScope) => {
    setPermissions((prev) => ({ ...prev, orders: { ...(prev.orders ?? {}), scope: value } }));
  };

  const setCustomerScope = (value: OrderScope) => {
    setPermissions((prev) => ({ ...prev, customers: { ...(prev.customers ?? {}), scope: value } }));
  };

  // Seguimiento no tiene "todos": ver la cartera completa es cosa del rol admin.
  const followupScope = permissions.customerFollowup?.scope === ORDER_SCOPES.TEAM ? ORDER_SCOPES.TEAM : ORDER_SCOPES.OWN;
  const setFollowupScope = (value: OrderScope) => {
    setPermissions((prev) => ({ ...prev, customerFollowup: { ...(prev.customerFollowup ?? {}), scope: value } }));
  };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") || "").trim(),
      description: String(form.get("description") || ""),
      permissions,
    };
    setSaving(true);
    try {
      if (isEdit && profile) {
        await httpClient.put(`/profiles/${profile.id}`, payload);
        toast.success("Perfil actualizado con éxito");
      } else {
        await httpClient.post("/profiles", payload);
        toast.success("Perfil creado con éxito");
      }
      onSaved();
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Error al guardar el perfil"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" key={profile?.id ?? "new"}>
      <form onSubmit={save}>
        <DialogTitle>{isEdit ? "Editar perfil" : "Nuevo perfil"}</DialogTitle>
        <DialogContent dividers>
          <div className="form-grid" style={{ marginBottom: 16 }}>
            <TextField name="name" label="Nombre del perfil" defaultValue={profile?.name || ""} fullWidth required />
            <TextField
              name="description"
              label="Descripción"
              defaultValue={profile?.description || ""}
              fullWidth
            />
          </div>

          <Typography variant="subtitle2" sx={{ mb: 1, color: "var(--glam-navy)" }}>
            Permisos por módulo
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Módulo</TableCell>
                {PERMISSION_ACTIONS.map((action) => (
                  <TableCell key={action} align="center">
                    {ACTION_LABELS[action]}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {PERMISSION_MODULES.map((module) => (
                <TableRow key={module.key}>
                  <TableCell>{module.label}</TableCell>
                  {PERMISSION_ACTIONS.map((action) => (
                    <TableCell key={action} align="center" padding="none">
                      {actionApplies(module.key, action) ? (
                        <Checkbox
                          size="small"
                          checked={isChecked(module.key, action)}
                          onChange={() => toggle(module.key, action)}
                        />
                      ) : null}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5, color: "var(--glam-navy)" }}>
            Alcance de pedidos
          </Typography>
          <RadioGroup row value={orderScope} onChange={(e) => setOrderScope(e.target.value as OrderScope)}>
            <FormControlLabel value={ORDER_SCOPES.ALL} control={<Radio size="small" />} label="Todos los pedidos" />
            <FormControlLabel value={ORDER_SCOPES.TEAM} control={<Radio size="small" />} label="Solo su equipo" />
            <FormControlLabel value={ORDER_SCOPES.OWN} control={<Radio size="small" />} label="Solo los suyos" />
          </RadioGroup>

          <Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5, color: "var(--glam-navy)" }}>
            Alcance de clientes
          </Typography>
          <RadioGroup row value={customerScope} onChange={(e) => setCustomerScope(e.target.value as OrderScope)}>
            <FormControlLabel value={ORDER_SCOPES.ALL} control={<Radio size="small" />} label="Todos los clientes" />
            <FormControlLabel value={ORDER_SCOPES.TEAM} control={<Radio size="small" />} label="Solo su equipo" />
            <FormControlLabel value={ORDER_SCOPES.OWN} control={<Radio size="small" />} label="Solo los suyos" />
          </RadioGroup>

          <Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5, color: "var(--glam-navy)" }}>
            Alcance de seguimiento (clientes por recomprar)
          </Typography>
          <RadioGroup row value={followupScope} onChange={(e) => setFollowupScope(e.target.value as OrderScope)}>
            <FormControlLabel value={ORDER_SCOPES.TEAM} control={<Radio size="small" />} label="Los de su equipo" />
            <FormControlLabel value={ORDER_SCOPES.OWN} control={<Radio size="small" />} label="Solo los suyos" />
          </RadioGroup>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={saving}>
            Guardar
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
