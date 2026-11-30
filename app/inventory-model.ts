export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  minimum: number;
};

export type MovementType = "entrada" | "salida";

export type Movement = {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: MovementType;
  quantity: number;
  before: number;
  after: number;
  reason: string;
  date: string;
};

export type Inventory = {
  version: 1;
  examples: boolean;
  products: Product[];
  movements: Movement[];
};

export const emptyInventory: Inventory = {
  version: 1,
  examples: false,
  products: [],
  movements: [],
};

type MovementInput = Pick<Movement, "productId" | "type" | "quantity" | "reason">;
type ProductInput = Omit<Product, "id"> & { initialStock: number };
type ChangeResult = { data: Inventory } | { error: string; field?: string };

export const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

const numbers = new Intl.NumberFormat("es");
export const units = (value: number | bigint) => numbers.format(value);

const unsigned = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function decodeInventory(raw: string): Inventory {
  const data: unknown = JSON.parse(raw);
  if (
    !record(data) || data.version !== 1 || typeof data.examples !== "boolean" ||
    !Array.isArray(data.products) || !Array.isArray(data.movements)
  ) throw new Error("Invalid inventory");

  const ids = new Set<string>();
  const skus = new Set<string>();
  for (const product of data.products as unknown[]) {
    if (
      !record(product) || typeof product.id !== "string" || !product.id ||
      typeof product.name !== "string" || !product.name.trim() ||
      typeof product.sku !== "string" || !normalize(product.sku) ||
      typeof product.category !== "string" || !product.category.trim() ||
      !unsigned(product.minimum) || ids.has(product.id) || skus.has(normalize(product.sku))
    ) throw new Error("Invalid product");
    ids.add(product.id);
    skus.add(normalize(product.sku));
  }

  const balances = new Map<string, number>();
  const movementIds = new Set<string>();
  for (let index = data.movements.length - 1; index >= 0; index--) {
    const movement: unknown = data.movements[index];
    if (
      !record(movement) || typeof movement.id !== "string" || !movement.id || movementIds.has(movement.id) ||
      typeof movement.productId !== "string" || !ids.has(movement.productId) ||
      typeof movement.productName !== "string" || !movement.productName.trim() ||
      typeof movement.sku !== "string" || !movement.sku.trim() ||
      (movement.type !== "entrada" && movement.type !== "salida") ||
      !unsigned(movement.before) || !unsigned(movement.after) ||
      !unsigned(movement.quantity) || movement.quantity === 0 ||
      typeof movement.reason !== "string" || !movement.reason.trim() ||
      typeof movement.date !== "string" || !Number.isFinite(Date.parse(movement.date)) ||
      movement.before !== (balances.get(movement.productId) ?? 0) ||
      movement.after !== movement.before + (movement.type === "entrada" ? movement.quantity : -movement.quantity)
    ) throw new Error("Invalid movement");
    balances.set(movement.productId, movement.after);
    movementIds.add(movement.id);
  }
  return data as Inventory;
}

export function getBalances(inventory: Inventory) {
  const balances = new Map<string, number>();
  for (const movement of inventory.movements) {
    if (!balances.has(movement.productId)) balances.set(movement.productId, movement.after);
  }
  return balances;
}

export function stockStatus(stock: number, minimum: number) {
  return stock === 0 ? "out" : stock <= minimum ? "low" : "ok";
}

export function addMovement(data: Inventory, input: MovementInput, id: string, date: string): ChangeResult {
  const product = data.products.find(({ id }) => id === input.productId);
  if (!product) return { error: "Selecciona un producto del inventario.", field: "productId" };
  if (!unsigned(input.quantity) || input.quantity === 0) {
    return { error: "Ingresa una cantidad entera mayor que cero.", field: "quantity" };
  }
  const reason = input.reason.trim();
  if (!reason) return { error: "Indica el motivo del movimiento.", field: "reason" };

  const before = data.movements.find(({ productId }) => productId === product.id)?.after ?? 0;
  const after = before + (input.type === "entrada" ? input.quantity : -input.quantity);
  if (after < 0) return { error: `Solo hay ${units(before)} unidades disponibles.`, field: "quantity" };
  if (!Number.isSafeInteger(after)) return { error: "La cantidad supera el límite permitido.", field: "quantity" };

  const movement: Movement = {
    ...input, id, reason, date, before, after,
    productName: product.name, sku: product.sku,
  };
  return { data: { ...data, movements: [movement, ...data.movements] } };
}

export function saveProduct(
  data: Inventory, input: ProductInput, id: string, date: string, movementId: string, editing: boolean,
): ChangeResult {
  const name = input.name.trim(), sku = input.sku.trim(), category = input.category.trim();
  if (!name) return { error: "Ingresa el nombre del producto.", field: "name" };
  if (!sku) return { error: "Ingresa un código SKU.", field: "sku" };
  if (data.products.some((product) => product.id !== id && normalize(product.sku) === normalize(sku))) {
    return { error: "Este SKU ya pertenece a otro producto.", field: "sku" };
  }
  if (!category) return { error: "Ingresa una categoría.", field: "category" };
  if (!unsigned(input.minimum)) return { error: "Ingresa un número entero igual o mayor que cero.", field: "minimum" };
  if (!editing && !unsigned(input.initialStock)) {
    return { error: "Ingresa un número entero igual o mayor que cero.", field: "initialStock" };
  }
  const product = { id, name, sku, category, minimum: input.minimum };
  if (editing && !data.products.some((item) => item.id === id)) return { error: "Este producto ya no está disponible." };
  const next = {
    ...data,
    products: editing ? data.products.map((item) => item.id === id ? product : item) : [...data.products, product],
  };
  if (!editing && input.initialStock > 0) {
    return addMovement(next, { productId: id, type: "entrada", quantity: input.initialStock, reason: "Stock inicial" }, movementId, date);
  }
  return { data: next };
}

const sampleProducts: Product[] = [
  { id: "box", name: "Caja kraft mediana", sku: "EMB-001", category: "Embalaje", minimum: 20 },
  { id: "film", name: "Film estirable", sku: "EMB-002", category: "Embalaje", minimum: 10 },
  { id: "tape", name: "Cinta de embalaje", sku: "EMB-003", category: "Embalaje", minimum: 15 },
  { id: "labels", name: "Etiquetas térmicas", sku: "ETQ-001", category: "Etiquetado", minimum: 10 },
  { id: "gloves", name: "Guantes de nitrilo", sku: "SEG-001", category: "Seguridad", minimum: 12 },
  { id: "markers", name: "Marcador permanente", sku: "OFC-001", category: "Oficina", minimum: 5 },
];

const initialQuantities = [100, 3, 18, 35, 42, 26];
const initialMovements: Movement[] = sampleProducts.map((product, i) => ({
  id: `initial-${product.id}`, productId: product.id, productName: product.name,
  sku: product.sku, type: "entrada", quantity: initialQuantities[i], before: 0,
  after: initialQuantities[i], reason: "Stock inicial", date: "2026-10-22T14:00:00.000Z",
}));

const examples: readonly [string, MovementType, number, number, string, string][] = [
  ["box", "entrada", 50, 100, "Reposición de proveedor", "2026-10-28T15:40:00.000Z"],
  ["labels", "salida", 8, 14, "Preparación de pedidos", "2026-10-28T14:15:00.000Z"],
  ["gloves", "entrada", 24, 42, "Reposición de proveedor", "2026-10-27T16:20:00.000Z"],
  ["tape", "salida", 6, 18, "Consumo interno", "2026-10-27T13:05:00.000Z"],
  ["labels", "salida", 21, 35, "Despacho de pedidos", "2026-10-26T15:00:00.000Z"],
];

const sampleMovements: Movement[] = examples.map(([productId, type, quantity, before, reason, date], i) => {
  const product = sampleProducts.find(({ id }) => id === productId)!;
  return {
    id: `example-${i}`, productId, productName: product.name, sku: product.sku,
    type, quantity, before, after: before + (type === "entrada" ? quantity : -quantity), reason, date,
  };
});

export const sampleInventory: Inventory = {
  version: 1,
  examples: true,
  products: sampleProducts,
  movements: [...sampleMovements, ...initialMovements],
};
