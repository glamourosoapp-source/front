"use client";

import { useEffect, useState } from "react";
import { ORDER_PAYMENT_METHODS } from "@glamouroso/shared";
import type { DriverStopReport } from "@glamouroso/shared/schemas/driver";
import { businessTimeZone } from "@/lib/business-time";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { plural } from "./route-format";

const TYPES: Record<DriverStopReport["type"], string> = {
  delivered: "Entregado",
  partial: "Entrega parcial",
  failed: "No entregado",
  reopened: "Corrigió la parada",
};
const payment = (value: string | null) =>
  value === null ? null : value === "none" ? "No pagó" : (ORDER_PAYMENT_METHODS.find((method) => method.value === value)?.label ?? value);

/** Lo que el chofer reportó en una parada: foto, cobro, quién recibió y firma. */
export function StopReports({ planId, locationId, version }: { planId: string; locationId: string; version: string }) {
  const [reports, setReports] = useState<DriverStopReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // `version` cambia cuando la parada cambia: vuelve a pedir y renueva los enlaces de las fotos.
  useEffect(() => {
    let current = true;
    httpClient
      .get<DriverStopReport[]>(`/routes/plans/${planId}/stops/${locationId}/reports`)
      .then((next) => {
        if (!current) return;
        setReports(next);
        setError(null);
      })
      .catch((err) => current && setError(getApiErrorMessage(err, "No se pudo cargar el reporte del chofer")));
    return () => {
      current = false;
    };
  }, [planId, locationId, version]);

  if (error) return <p className="rt-report rt-warning">{error}</p>;
  if (!reports) return <p className="rt-report rt-muted">Cargando reporte…</p>;
  if (!reports.length) return <p className="rt-report rt-muted">El chofer aún no reporta esta parada.</p>;
  return reports.map((report) => {
    const payments = [...new Set(report.orders.map((order) => payment(order.payment)).filter(Boolean))].join(", ");
    return (
      <article key={report.id} className="rt-report">
        <strong>
          {TYPES[report.type]} · {new Date(report.at).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit", timeZone: businessTimeZone() })}
          {report.driverName ? ` · ${report.driverName}` : ""}
        </strong>
        {report.review ? <span className="rt-warning">Revisar: {report.review}</span> : null}
        {report.reason ? <span>Motivo: {report.reason}</span> : null}
        {report.comment ? <span>{report.comment}</span> : null}
        {report.receivedBy ? <span>Recibió: {report.receivedBy}</span> : null}
        {payments ? <span>Pago: {payments}</span> : null}
        {report.emptyContainers ? <span>Entregó {plural(report.emptyContainers, "bidón vacío", "bidones vacíos")}</span> : null}
        {report.distanceM !== null && report.distanceM > 300 ? <span className="rt-warning">Se marcó a {report.distanceM.toLocaleString("es-MX")} m del punto del cliente.</span> : null}
        {report.noPhotoReason ? <span className="rt-warning">Sin foto: {report.noPhotoReason.toLowerCase()}</span> : null}
        {report.photosPending ? <span className="rt-muted">{plural(report.photosPending, "foto por llegar", "fotos por llegar")}</span> : null}
        {report.photos.length || report.signature ? (
          <div className="rt-report-media">
            {report.photos.map((photo, index) => (
              <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- enlace temporal del almacén de fotos */}
                <img src={photo.url} alt={`Foto ${index + 1} de la entrega`} />
              </a>
            ))}
            {report.signature ? (
              <svg viewBox="0 0 300 150" role="img" aria-label="Firma de quien recibió"><path d={report.signature} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            ) : null}
          </div>
        ) : null}
      </article>
    );
  });
}
