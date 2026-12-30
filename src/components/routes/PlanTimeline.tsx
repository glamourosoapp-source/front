import type { RoutePlan, RouteStop } from "@glamouroso/shared/schemas/routes";
import { Truck } from "./RouteArt";
import { clockMinutes, routeColor } from "./route-format";

interface Props {
  plan: Pick<RoutePlan, "depot" | "routes">;
  /** Minutos desde la medianoche: raya de la hora actual. */
  now?: number | null;
  /** En vivo la marca va a su hora real y con el color de su estado. */
  mark?: (stop: RouteStop) => { time: string; color: string; label: string };
  stopId: string | null;
  onSelect: (stopId: string, routeId: string) => void;
}

/** El día de cada camión de un vistazo: cada marca es una parada a su hora. */
export function PlanTimeline({ plan, now, mark, stopId, onSelect }: Props) {
  const start = clockMinutes(plan.depot.departureTime);
  const limit = clockMinutes(plan.depot.returnTime);
  const ends = plan.routes.map((route) => (route.returnTime ? clockMinutes(route.returnTime) : start));
  const times = mark ? plan.routes.flatMap((route) => route.stops.map((stop) => clockMinutes(mark(stop).time))) : [];
  const end = Math.max(limit, ...ends, ...times);
  const at = (minutes: number) => `${((minutes - start) / (end - start)) * 100}%`;
  const hours: number[] = [];
  for (let hour = Math.ceil(start / 60); hour * 60 <= end; hour++) hours.push(hour);
  return (
    <div className="rt-timeline" role="group" aria-label="Horario de cada camión">
      <div className="rt-lane is-hours" aria-hidden="true">
        <span />
        <div>{hours.map((hour) => <small key={hour} style={{ left: at(hour * 60) }}>{hour}:00</small>)}</div>
      </div>
      {plan.routes.map((route, index) => (
        <div key={route.id} className="rt-lane">
          <span><Truck route={index} width={34} /> {route.vehicleCode}</span>
          <div>
            {route.returnTime ? <i style={{ width: at(ends[index]), background: routeColor(index) }} /> : null}
            {now != null && now >= start && now <= end ? <em style={{ left: at(now) }} /> : null}
            {route.stops.map((stop, position) => {
              const { time, color, label } = mark?.(stop) ?? { time: stop.arrival!, color: routeColor(index), label: "" };
              return (
              <button
                key={stop.id}
                type="button"
                className={stop.id === stopId ? "is-selected" : undefined}
                style={{ left: at(Math.max(start, clockMinutes(time))), background: color }}
                title={[time, stop.customerName, label].filter(Boolean).join(" · ")}
                aria-label={[`Parada ${position + 1} de ${route.vehicleCode}`, time, stop.customerName, label].filter(Boolean).join(", ")}
                onClick={() => onSelect(stop.id, route.id)}
              />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
