import type { ReactNode } from "react";
import { stockStatus, type Movement, type MovementType } from "./inventory-model";

const paths = {
  home: "M3 10l9-7 9 7v9a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z",
  box: "M12 2.8 21 8v8l-9 5.2L3 16V8l9-5.2ZM3 8l9 5.2L21 8m-9 5.2v8",
  boxes: "M8 3h8v8H8zm-5 8h9v9H3zm9 0h9v9h-9zM12 3v3M7.5 11v3M16.5 11v3",
  exchange: "M3 7h17l-4-4m4 4-4 4m5 6H4l4 4m-4-4 4-4",
  alert: "M10.4 4.4 2.7 18a1.8 1.8 0 0 0 1.6 2.6h15.4a1.8 1.8 0 0 0 1.6-2.6L13.6 4.4a1.8 1.8 0 0 0-3.2 0ZM12 9v4.5m0 3.6h.01",
  database: "M20 5.5c0 1.9-3.6 3.5-8 3.5S4 7.4 4 5.5 7.6 2 12 2s8 1.6 8 3.5ZM4 5.5v13C4 20.4 7.6 22 12 22s8-1.6 8-3.5v-13M4 12c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5",
  right: "M4 12h15m-6-6 6 6-6 6",
  left: "M20 12H5m6-6-6 6 6 6",
  chevronRight: "m9 6 6 6-6 6",
  chevronLeft: "m15 6-6 6 6 6",
  chevronDown: "m6 9 6 6 6-6",
  archive: "M4 8h16v12H4zM3 4h18v4H3zm7 8h4",
  search: "M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6Zm5-1.8 4.2 4.2",
  close: "m6 6 12 12M18 6 6 18",
  edit: "m13.5 6.5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 1 0-4-4l-11 11L4 20Z",
  check: "m5 12 4 4L19 6",
  info: "M12 10v6m0-9h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

export function Empty({ icon = "box", title, text, action }: {
  icon?: IconName; title: string; text: string; action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon name={icon} size={23} /></span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export const movementLabel = (type: MovementType) => type === "entrada" ? "Entrada" : "Salida";

export function StockBadge({ stock, minimum }: { stock: number; minimum: number }) {
  const status = stockStatus(stock, minimum);
  return <span className={`badge ${status}`}>{status === "out" ? "Sin stock" : status === "low" ? "Stock bajo" : "Disponible"}</span>;
}

export function StatusBadge({ type }: { type: MovementType }) {
  return <span className={`badge ${type}`}>{movementLabel(type)}</span>;
}

export function MovementIcon({ type }: { type: MovementType }) {
  return <span className={`movement-icon ${type}`}><Icon name={type === "entrada" ? "right" : "left"} size={19} /></span>;
}

const dateOptions = { year: "numeric", month: "short", day: "numeric" } as const;

export function formatDate(date: string, ready: boolean, withTime = false) {
  return new Intl.DateTimeFormat("es", {
    ...dateOptions, ...(withTime ? { hour: "2-digit", minute: "2-digit" } as const : {}),
    ...(ready ? {} : { timeZone: "UTC" }),
  }).format(new Date(date));
}

export function MovementDate({ movement, ready, withTime }: { movement: Movement; ready: boolean; withTime?: boolean }) {
  return <time dateTime={movement.date}>{formatDate(movement.date, ready, withTime)}</time>;
}
