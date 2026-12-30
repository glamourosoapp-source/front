import type { ReactNode } from "react";
import { routeColorIndex } from "./route-format";

const ART = "/branding/rutas";

interface TruckProps {
  /** Posición de la ruta en el plan: la cabina sale de su color. Sin ella, el celeste de la marca. */
  route?: number;
  width: number;
  /** Dado de baja: sin color. */
  off?: boolean;
}

/** Camioncito Glamouroso. Es adorno: el nombre del camión siempre va escrito al lado. */
export function Truck({ route, width, off }: TruckProps) {
  const src = route === undefined ? `${ART}/camion.webp` : `${ART}/camion-${routeColorIndex(route)}.webp`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- webp ya al tamaño que se usa
    <img className={`rt-truck${off ? " is-off" : ""}`} src={src} alt="" width={width} height={Math.round(width * 0.636)} draggable={false} />
  );
}

/** Camión andando mientras algo carga o se arman las rutas. */
export function TruckLoading({ children }: { children: ReactNode }) {
  return (
    <div className="rt-empty" role="status">
      <span className="rt-road"><Truck width={132} /></span>
      <p>{children}</p>
    </div>
  );
}

/** El chofer cargando bidones de producto. */
export function LoadingScene({ width }: { width: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="rt-scene" src={`${ART}/carga.webp`} alt="" width={width} height={Math.round(width * 0.482)} />;
}

/** Lista vacía: la escena y qué hacer. */
export function RouteEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="rt-empty">
      <LoadingScene width={300} />
      <p>{children}</p>
    </div>
  );
}

export function Warehouse({ width }: { width: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${ART}/bodega.webp`} alt="" width={width} height={Math.round(width * 0.81)} />;
}
