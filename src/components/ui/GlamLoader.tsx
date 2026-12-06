/**
 * Cargador de Glamouroso: la "G" del logo se llena de líquido azul, con olas
 * en la superficie y burbujas que suben y salen por arriba. Todo es CSS
 * (`globals.css`, bloque `.glam-loader`): el logo se usa como máscara, así que
 * no hay imágenes extra ni JavaScript corriendo mientras carga.
 */
export function GlamLoader({
  label = "Cargando…",
  size = "md",
}: {
  /** Texto bajo el logo (también lo que anuncia el lector de pantalla). */
  label?: string;
  /** `sm` para huecos chicos (una tarjeta), `md` para una sección, `lg` para la pantalla completa. */
  size?: "sm" | "md" | "lg";
}) {
  return (
    <div className={`glam-loader is-${size}`} role="status" aria-live="polite">
      <div className="glam-loader-stage" aria-hidden="true">
        {/* Burbujas que salen del logo y se van hacia arriba. */}
        <span className="glam-loader-out">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        {/* La "G": fondo azul claro y el líquido que sube dentro de su silueta. */}
        <span className="glam-loader-mark">
          <span className="glam-loader-liquid">
            <i />
            <i />
            <i />
            <i />
          </span>
        </span>
      </div>
      <span className="glam-loader-label">{label}</span>
    </div>
  );
}
