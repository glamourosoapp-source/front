import { Plus } from "lucide-react";
import { LoadingScene } from "./RouteArt";

interface Props {
  title: string;
  hint: string;
  /** Resumen; `warn` resalta lo que falta resolver. */
  stats: { label: string; value: number; warn?: boolean }[];
  /** Sin permiso de edición no hay botón. */
  action: { label: string; onClick: () => void } | null;
}

/** Cabecera de Flota y de Tripulación: de qué se trata, el resumen y agregar. */
export function FleetHead({ title, hint, stats, action }: Props) {
  return (
    <header className="rt-hero">
      <div>
        <h2>{title}</h2>
        <p>{hint}</p>
        {action ? <button type="button" className="rt-button is-primary" onClick={action.onClick}><Plus size={15} /> {action.label}</button> : null}
      </div>
      <LoadingScene width={270} />
      {stats.length ? (
        <dl>
          {stats.map(({ label, value, warn }) => (
            <div key={label} className={warn && value ? "is-warn" : undefined}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      ) : null}
    </header>
  );
}

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();

export function Avatar({ name }: { name: string }) {
  return <i className="rt-avatar" aria-hidden="true">{initials(name)}</i>;
}
