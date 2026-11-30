import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { addMovement, emptyInventory, saveProduct, units, type Movement, type Product } from "./inventory-model";
import { commitInventory, newId } from "./inventory-store";
import { Icon, MovementDate, StatusBadge, StockBadge } from "./inventory-ui";

type ErrorMessage = { error: string; field?: string };
type Commit = Parameters<typeof commitInventory>[0];
type Success = (message: string) => void;

function Dialog({ title, description, children, dismiss, busy = false }: {
  title: string; description?: string; children: ReactNode; dismiss: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="dialog-title"
      aria-describedby={description ? "dialog-description" : undefined}
      onClose={() => { if (!ref.current?.open) dismiss(); }}
      onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <div className="dialog-heading">
        <div><h2 id="dialog-title">{title}</h2>{description && <p id="dialog-description">{description}</p>}</div>
        <button type="button" className="icon-button" aria-label="Cerrar" disabled={busy} onClick={() => ref.current?.close()}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

function useSave(success: Success) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorMessage>();

  async function submit(event: FormEvent<HTMLFormElement>, update: (values: FormData) => Commit, message: string) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const run = update(new FormData(form));
    lock.current = true;
    setBusy(true);
    const result = await commitInventory(run);
    lock.current = false;
    setBusy(false);
    if ("error" in result) {
      setError(result);
      if (result.field) {
        const input = form.elements.namedItem(result.field);
        if (input instanceof HTMLElement) input.focus();
      }
    } else success(message);
  }

  function field(name: string) {
    return {
      name,
      "aria-invalid": error?.field === name ? true : undefined,
      "aria-describedby": error?.field === name ? "dialog-error" : undefined,
    };
  }

  function clear(event: FormEvent<HTMLFormElement>) {
    if (!error) return;
    const target = event.target;
    if (!error.field || ((target instanceof HTMLInputElement || target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement) && (target.name === error.field || target.name === "type" ||
      (target.name === "productId" && error.field === "quantity")))) setError(undefined);
  }

  return { busy, error, submit, field, clear };
}

function FormError({ error }: { error?: ErrorMessage }) {
  return error && <p id="dialog-error" role="alert" className="form-error"><Icon name="alert" size={17} />{error.error}</p>;
}

function FormActions({ busy, dismiss, label }: { busy: boolean; dismiss: () => void; label: string }) {
  return (
    <div className="dialog-actions">
      <button className="button" type="button" onClick={dismiss} disabled={busy}>Cancelar</button>
      <button className="button primary" type="submit" disabled={busy}>{busy ? "Guardando…" : label}</button>
    </div>
  );
}

const value = (values: FormData, field: string) => String(values.get(field) ?? "");
const integer = (values: FormData, field: string) => {
  const raw = value(values, field).trim();
  return /^\d+$/.test(raw) ? Number(raw) : NaN;
};

export function ProductDialog({ product, categories, dismiss, success }: {
  product?: Product; categories: string[]; dismiss: () => void; success: Success;
}) {
  const save = useSave(success);
  return (
    <Dialog title={product ? "Editar producto" : "Nuevo producto"}
      description={product ? "Para cambiar las existencias, registra una entrada o salida." : "Agrega un producto al catálogo del almacén."}
      dismiss={dismiss} busy={save.busy}>
      <form className="dialog-form" noValidate onChange={save.clear} onSubmit={(event) => save.submit(event, (values) => {
        const id = product?.id ?? newId();
        return ({ data }) => saveProduct(data, {
          name: value(values, "name"), sku: value(values, "sku"), category: value(values, "category"),
          minimum: integer(values, "minimum"), initialStock: integer(values, "initialStock"),
        }, id, new Date().toISOString(), newId(), !!product);
      }, product ? "Producto actualizado." : "Producto creado.")}>
        <label>Nombre del producto
          <input {...save.field("name")} defaultValue={product?.name} required maxLength={100} placeholder="Ej. Caja kraft mediana" autoFocus />
        </label>
        <div className="fields-grid">
          <label>Código SKU
            <input {...save.field("sku")} defaultValue={product?.sku} required maxLength={40} placeholder="Ej. EMB-001" />
          </label>
          <label>Categoría
            <input {...save.field("category")} defaultValue={product?.category} required maxLength={50} list="existing-categories" placeholder="Ej. Embalaje" />
            <datalist id="existing-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist>
          </label>
        </div>
        <div className="fields-grid">
          <label>Stock mínimo
            <input {...save.field("minimum")} inputMode="numeric" required maxLength={16} defaultValue={product?.minimum ?? 0} />
          </label>
          {!product && <label>Stock inicial
            <input {...save.field("initialStock")} inputMode="numeric" required maxLength={16} defaultValue={0} />
          </label>}
        </div>
        <p className="field-hint">{product
          ? "Los movimientos anteriores conservan el nombre y SKU registrados en su momento."
          : "El stock inicial, si es mayor que cero, quedará registrado como una entrada."}</p>
        <FormError error={save.error} />
        <FormActions busy={save.busy} dismiss={dismiss} label={product ? "Guardar cambios" : "Crear producto"} />
      </form>
    </Dialog>
  );
}

export function RegisterDialog({ products, balances, selectedId, dismiss, success }: {
  products: Product[]; balances: Map<string, number>; selectedId?: string; dismiss: () => void; success: Success;
}) {
  const save = useSave(success);
  const [productId, setProductId] = useState(selectedId ?? (products.length === 1 ? products[0].id : ""));

  return (
    <Dialog title="Registrar movimiento" description="Registra una entrada o salida y actualiza las existencias." dismiss={dismiss} busy={save.busy}>
      <form className="dialog-form" noValidate onChange={save.clear} onSubmit={(event) => save.submit(event, (values) => {
        const id = newId();
        return ({ data }) => addMovement(data, {
          productId: value(values, "productId"), type: value(values, "type") === "salida" ? "salida" : "entrada",
          quantity: integer(values, "quantity"), reason: value(values, "reason"),
        }, id, new Date().toISOString());
      }, "Movimiento registrado.")}>
        <fieldset>
          <legend>Tipo de movimiento</legend>
          <div className="switch">
            <label><input type="radio" name="type" value="entrada" defaultChecked /><span><Icon name="right" size={18} /> Entrada</span></label>
            <label><input type="radio" name="type" value="salida" /><span><Icon name="left" size={18} /> Salida</span></label>
          </div>
        </fieldset>
        <label>Producto
          <select {...save.field("productId")} value={productId} onChange={(event) => setProductId(event.target.value)} required autoFocus>
            <option value="" disabled>Selecciona un producto</option>
            {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
          </select>
        </label>
        {productId && <p className="stock-hint"><Icon name="box" size={16} /> Stock disponible: <strong>{units(balances.get(productId) ?? 0)} uds.</strong></p>}
        <label>Cantidad
          <input {...save.field("quantity")} inputMode="numeric" required maxLength={16} placeholder="Ej. 10" />
        </label>
        <label>Motivo
          <textarea {...save.field("reason")} required maxLength={240} rows={2} placeholder="Ej. Reposición de proveedor" />
        </label>
        <FormError error={save.error} />
        <FormActions busy={save.busy} dismiss={dismiss} label="Registrar movimiento" />
      </form>
    </Dialog>
  );
}

export function ExampleDialog({ pristine, dismiss, success }: { pristine: boolean; dismiss: () => void; success: Success }) {
  const save = useSave(success);
  return (
    <Dialog title="Datos de ejemplo" dismiss={dismiss}
      description={pristine
        ? "Explora Estiba con un inventario de muestra o empieza con un almacén vacío."
        : "Este almacén incluye los productos y movimientos de muestra con los que empezaste."}
      busy={save.busy}>
      {pristine ? (
        <form className="dialog-form" onSubmit={(event) => save.submit(event, () => (current) => current.pristine
          ? { data: emptyInventory }
          : { error: "Ya hay cambios guardados. No se quitaron los datos de ejemplo." }, "Inventario listo para empezar.")}>
          <FormError error={save.error} />
          <FormActions busy={save.busy} dismiss={dismiss} label="Empezar sin ejemplos" />
        </form>
      ) : <div className="dialog-actions"><button className="button" onClick={dismiss}>Entendido</button></div>}
    </Dialog>
  );
}

export function MovementDialog({ movement, dismiss, ready }: { movement: Movement; dismiss: () => void; ready: boolean }) {
  return (
    <Dialog title="Detalle del movimiento" dismiss={dismiss}>
      <div className="detail-body">
        <div className="detail-intro"><div><h3>{movement.productName}</h3><p className="sku">{movement.sku}</p></div><StatusBadge type={movement.type} /></div>
        <dl className="detail-grid">
          <div><dt>Fecha y hora</dt><dd><MovementDate movement={movement} ready={ready} withTime /></dd></div>
          <div><dt>Cantidad</dt><dd>{units(movement.quantity)} uds.</dd></div>
          <div><dt>Stock anterior</dt><dd>{units(movement.before)} uds.</dd></div>
          <div><dt>Stock resultante</dt><dd>{units(movement.after)} uds.</dd></div>
          <div className="detail-wide"><dt>Motivo</dt><dd>{movement.reason}</dd></div>
        </dl>
      </div>
      <div className="dialog-actions"><button className="button" onClick={dismiss}>Cerrar detalle</button></div>
    </Dialog>
  );
}

export function ProductDetails({ product, stock, dismiss, history, edit, register, readOnly }: {
  product: Product; stock: number; dismiss: () => void; history: () => void; edit: () => void; register: () => void; readOnly: boolean;
}) {
  return (
    <Dialog title={product.name} description={`${product.sku} · ${product.category}`} dismiss={dismiss}>
      <div className="detail-body">
        <dl className="detail-grid">
          <div><dt>Stock disponible</dt><dd>{units(stock)} uds.</dd></div>
          <div><dt>Stock mínimo</dt><dd>{units(product.minimum)} uds.</dd></div>
          <div className="detail-wide"><dt>Estado</dt><dd><StockBadge stock={stock} minimum={product.minimum} /></dd></div>
        </dl>
        <button className="text-link" onClick={history}>Ver historial del producto <Icon name="chevronRight" size={15} /></button>
      </div>
      {!readOnly && <div className="dialog-actions">
        <button className="button" onClick={edit}>Editar producto</button>
        <button className="button primary" onClick={register}>Registrar movimiento</button>
      </div>}
    </Dialog>
  );
}
