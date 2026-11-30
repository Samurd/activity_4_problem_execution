import { useSyncExternalStore } from "react";
import { decodeInventory, emptyInventory, sampleInventory, type Inventory } from "./inventory-model";

const key = "estiba.inventory.v1";
const listeners = new Set<() => void>();
type Snapshot = { data: Inventory; ready: boolean; pristine: boolean; error?: string };
const server: Snapshot = { data: sampleInventory, ready: false, pristine: true };
let cachedRaw: string | null | undefined;
let cached: Snapshot | undefined;
let unavailable: Snapshot | undefined;

function read(): Snapshot {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return unavailable ??= {
      data: emptyFallback(), ready: true, pristine: false,
      error: "No se puede acceder al guardado local. Habilita el almacenamiento del sitio y recarga la página.",
    };
  }
  unavailable = undefined;
  if (cached && cachedRaw === raw) return cached;
  cachedRaw = raw;
  try {
    cached = { data: raw === null ? sampleInventory : decodeInventory(raw), ready: true, pristine: raw === null };
  } catch {
    cached = {
      data: emptyFallback(), ready: true, pristine: false,
      error: "No se pudieron leer los datos guardados. No se han sobrescrito; revisa el almacenamiento del sitio.",
    };
  }
  return cached;
}

function emptyFallback(): Inventory {
  return cached?.data ?? emptyInventory;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const sync = (event: StorageEvent) => {
    if (event.key === key || event.key === null) listener();
  };
  window.addEventListener("storage", sync);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", sync);
  };
}

export const useInventory = () => useSyncExternalStore(subscribe, read, () => server);

type Result = { data: Inventory } | { error: string; field?: string };

export async function commitInventory(update: (current: Snapshot) => Result): Promise<Result> {
  function commit(): Result {
    const current = read();
    if (current.error) return { error: current.error };
    const result = update(current);
    if ("error" in result) return result;
    try {
      const raw = JSON.stringify(result.data);
      window.localStorage.setItem(key, raw);
      cachedRaw = raw;
      cached = { data: result.data, ready: true, pristine: false };
    } catch {
      return { error: "No se pudo guardar. Comprueba el espacio disponible del navegador e inténtalo de nuevo." };
    }
    listeners.forEach((listener) => listener());
    return result;
  }

  try {
    return navigator.locks ? await navigator.locks.request(key, commit) : commit();
  } catch {
    return { error: "No se pudo guardar el cambio. Inténtalo de nuevo." };
  }
}

export function newId() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, "0")).join("");
}
