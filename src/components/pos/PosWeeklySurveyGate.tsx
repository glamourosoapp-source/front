"use client";

import { useState } from "react";
import { ClipboardList, Send } from "lucide-react";
import {
  WEEKLY_SURVEY_CAPS,
  WEEKLY_SURVEY_CAP_LABELS,
  WEEKLY_SURVEY_TEXT_MAX,
  type WeeklySurveyAnswers,
  type WeeklySurveyCap,
} from "@glamouroso/shared";
import { getApiErrorMessage } from "@/services/http-client";

const COLOR_FIELDS: Array<{ key: keyof Omit<WeeklySurveyAnswers, "caps">; label: string; placeholder: string }> = [
  { key: "microfiberColor", label: "Sugerencia de color de microfibra", placeholder: "Ej. rosa, azul…" },
  { key: "microfiber50x100Color", label: "Sugerencia de color de microfibra de 50 x 100", placeholder: "Ej. gris" },
  { key: "microfiberKitchenColor", label: "Sugerencia de color de microfibra de cocina", placeholder: "Ej. verde" },
];

/**
 * Encuesta de los lunes (2026-12-20): tapa la caja como "Abrir tienda" hasta
 * que se conteste. Mientras se ve, la caja no recibe clics ni atajos y no cobra.
 * Una respuesta por sucursal por semana: si otra caja de la tienda ya contestó,
 * esta ya no la ve. Fábrica la lee en su app.
 */
export function PosWeeklySurveyGate({
  branchName,
  cashierName,
  onSubmit,
}: {
  branchName: string;
  cashierName: string;
  onSubmit: (answers: WeeklySurveyAnswers) => Promise<unknown>;
}) {
  const [caps, setCaps] = useState<WeeklySurveyCap[]>([]);
  const [noCaps, setNoCaps] = useState(false);
  const [colors, setColors] = useState({ microfiberColor: "", microfiber50x100Color: "", microfiberKitchenColor: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Que "ninguna" sea una respuesta, no un olvido: hay que marcar algo.
  const capsAnswered = noCaps || caps.length > 0;

  const toggleCap = (cap: WeeklySurveyCap) => {
    setNoCaps(false);
    setCaps((now) => (now.includes(cap) ? now.filter((c) => c !== cap) : [...now, cap]));
  };

  const submit = async () => {
    if (busy || !capsAnswered) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        caps: noCaps ? [] : caps,
        microfiberColor: colors.microfiberColor.trim() || null,
        microfiber50x100Color: colors.microfiber50x100Color.trim() || null,
        microfiberKitchenColor: colors.microfiberKitchenColor.trim() || null,
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudo guardar. Revisa la conexión a internet e intenta de nuevo."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pos-store-gate" role="dialog" aria-modal="true" aria-labelledby="pos-survey-title">
      <form
        className="pos-store-gate-card pos-survey-card"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <span className="pos-store-gate-icon">
          <ClipboardList size={34} />
        </span>
        <p className="pos-store-gate-kicker">{branchName} · Encuesta del lunes</p>
        <h1 id="pos-survey-title">Antes de vender, contesta para fábrica</h1>
        <p className="pos-store-gate-text">La caja empieza a cobrar en cuanto la mandes. Se contesta una vez por semana.</p>

        <fieldset className="pos-survey-field">
          <legend>¿Necesitas alguna tapa?</legend>
          <p className="pos-survey-hint">Puedes marcar varias, una o ninguna.</p>
          <div className="pos-survey-options">
            {WEEKLY_SURVEY_CAPS.map((cap) => (
              <label key={cap} className={`pos-survey-option ${caps.includes(cap) ? "checked" : ""}`}>
                <input type="checkbox" checked={caps.includes(cap)} onChange={() => toggleCap(cap)} />
                {WEEKLY_SURVEY_CAP_LABELS[cap]}
              </label>
            ))}
            <label className={`pos-survey-option ${noCaps ? "checked" : ""}`}>
              <input
                type="checkbox"
                checked={noCaps}
                onChange={() => {
                  setNoCaps((now) => !now);
                  setCaps([]);
                }}
              />
              No necesito tapas
            </label>
          </div>
        </fieldset>

        {COLOR_FIELDS.map((field) => (
          <label key={field.key} className="pos-survey-field pos-survey-text">
            <span>{field.label}</span>
            <input
              type="text"
              value={colors[field.key]}
              maxLength={WEEKLY_SURVEY_TEXT_MAX}
              placeholder={field.placeholder}
              onChange={(event) => setColors((now) => ({ ...now, [field.key]: event.target.value }))}
            />
          </label>
        ))}

        {error ? <p className="pos-store-gate-warn">{error}</p> : null}
        <button type="submit" className="pos-store-gate-button" disabled={busy || !capsAnswered}>
          <Send size={18} />
          {busy ? "Guardando…" : "Mandar y empezar a vender"}
        </button>
        <p className="pos-store-gate-foot">
          {capsAnswered ? `Contesta: ${cashierName}` : "Marca qué tapas necesitas, o \"No necesito tapas\"."}
        </p>
      </form>
    </div>
  );
}
