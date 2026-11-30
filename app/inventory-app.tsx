"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type ChangeEvent, type ReactNode } from "react";
import { ExampleDialog, MovementDialog, ProductDetails, ProductDialog, RegisterDialog } from "./inventory-dialogs";
import { getBalances, normalize, stockStatus, units, type Movement, type Product } from "./inventory-model";
import { useInventory } from "./inventory-store";
import { Empty, Icon, MovementDate, MovementIcon, StatusBadge, StockBadge, type IconName } from "./inventory-ui";

const views = {
  resumen: { label: "Resumen", icon: "home", title: "Resumen de inventario", description: "Consulta tus existencias y los últimos movimientos del almacén." },
  inventario: { label: "Inventario", icon: "box", title: "Inventario", description: "Organiza tus productos y consulta las existencias del almacén." },
  movimientos: { label: "Movimientos", icon: "exchange", title: "Movimientos", description: "Consulta las entradas y salidas y el stock resultante de cada operación." },
} as const;

type View = keyof typeof views;
type Modal =
  | { kind: "new" | "example" }
  | { kind: "edit" | "product" | "move"; id: string }
  | { kind: "register"; id?: string };

const getView = (): View => {
  const hash = window.location.hash.slice(1);
  return hash === "inventario" || hash === "movimientos" ? hash : "resumen";
};
const subscribeView = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

function go(view: View) {
  window.location.hash = view;
}

const amount = ({ type, quantity }: Movement) => `${type === "entrada" ? "+" : "−"}${units(quantity)}`;

function Stat({ label, value, icon, description }: { label: string; value: number | bigint; icon: IconName; description: string }) {
  return (
    <div className="stat">
      <Icon name={icon} size={27} />
      <div>
        <h2>{label}</h2>
        <p className="stat-value">{units(value)}</p>
        <p className="stat-description">{description}</p>
      </div>
    </div>
  );
}

function Summary({ products, movements, balances, ready, openProduct, openMove, showAlerts, showHistory }: {
  products: Product[]; movements: Movement[]; balances: Map<string, number>; ready: boolean;
  openProduct: (id: string) => void; openMove: (id: string) => void; showAlerts: () => void; showHistory: () => void;
}) {
  const total = Array.from(balances.values()).reduce((sum, stock) => sum + BigInt(stock), BigInt(0));
  const alerts = products.map((product) => ({ ...product, stock: balances.get(product.id) ?? 0 }))
    .filter(({ stock, minimum }) => stockStatus(stock, minimum) !== "ok")
    .sort((left, right) => left.stock - right.stock || left.name.localeCompare(right.name, "es"));

  return <>
    <section className="stats" aria-label="Indicadores de inventario">
      <Stat label="Productos" value={products.length} icon="box" description="Productos distintos en el inventario." />
      <Stat label="Unidades en stock" value={total} icon="boxes" description="Unidades totales disponibles." />
      <Stat label="Stock bajo" value={alerts.length} icon="alert" description="Productos en el mínimo o por debajo." />
    </section>
    <div className="overview">
      <section className="panel overview-panel" aria-labelledby="recent-title">
        <div className="panel-heading">
          <h2 id="recent-title">Movimientos recientes</h2>
          <a className="text-link underlined" href="#movimientos" onClick={showHistory}>Ver historial</a>
        </div>
        {movements.length ? <ul className="ledger">
          {movements.slice(0, 4).map((movement) => (
            <li key={movement.id}>
              <button className="ledger-row" onClick={() => openMove(movement.id)}>
                <MovementIcon type={movement.type} />
                <span className="row-copy"><strong>{movement.productName}</strong>
                  <span className="row-meta"><MovementDate movement={movement} ready={ready} /> · {movement.reason}</span>
                </span>
                <span className="row-total"><strong>{amount(movement)}</strong><StatusBadge type={movement.type} /></span>
              </button>
            </li>
          ))}
        </ul> : <Empty icon="exchange" title="Sin movimientos todavía" text="Las entradas y salidas que registres aparecerán aquí." />}
      </section>
      <section className="panel overview-panel" aria-labelledby="alerts-title">
        <div className="panel-heading">
          <h2 id="alerts-title">Alertas de stock</h2>
          <a className="button small" href="#inventario" onClick={showAlerts}>Ver inventario</a>
        </div>
        {alerts.length ? <ul className="ledger">
          {alerts.slice(0, 4).map((product) => (
            <li key={product.id}>
              <button className="ledger-row alert-row" onClick={() => openProduct(product.id)}>
                <span className="shelf-icon"><Icon name="archive" size={21} /></span>
                <span className="row-copy"><strong>{product.name}</strong><span className="row-meta">Mínimo: {units(product.minimum)} uds.</span></span>
                <span className="row-total"><strong>{units(product.stock)} uds.</strong><StockBadge stock={product.stock} minimum={product.minimum} /></span>
              </button>
            </li>
          ))}
        </ul> : <Empty icon={products.length ? "check" : "box"} title={products.length ? "Todo en orden" : "Sin productos para revisar"}
          text={products.length ? "Todos tus productos están por encima del mínimo." : "Agrega productos para ver aquí las alertas de stock."} />}
      </section>
    </div>
  </>;
}

type Filters = { search: string; status: string; category: string };
type HistoryFilters = { search: string; type: string; product: string };
const initialFilters = { search: "", status: "", category: "" };
const initialHistory = { search: "", type: "", product: "" };
const pageSize = 8;

function Search({ value, change, placeholder }: { value: string; change: (text: string) => void; placeholder: string }) {
  return <label className="search-field">
    <Icon name="search" size={18} />
    <input type="search" value={value} onChange={(event) => change(event.target.value)} aria-label={placeholder} placeholder={placeholder} />
  </label>;
}

function Filter({ label, value, change, children }: { label: string; value: string; change: (value: string) => void; children: ReactNode }) {
  return <label className="filter-field">
    <span className="sr-only">{label}</span>
    <select value={value} onChange={(event: ChangeEvent<HTMLSelectElement>) => change(event.target.value)}>{children}</select>
    <Icon name="chevronDown" size={15} />
  </label>;
}

function Pager({ count, page, setPage, noun }: { count: number; page: number; setPage: (page: number) => void; noun: string }) {
  const max = Math.ceil(count / pageSize);
  return <div className="table-footer">
    <p aria-live="polite">{max > 1 ? `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, count)} de ` : ""}{units(count)} {noun}</p>
    {max > 1 && <nav className="pager" aria-label="Paginación">
      <button className="icon-button" aria-label="Página anterior" disabled={page === 0} onClick={() => setPage(page - 1)}><Icon name="chevronLeft" size={17} /></button>
      <span>Página {page + 1} de {max}</span>
      <button className="icon-button" aria-label="Página siguiente" disabled={page >= max - 1} onClick={() => setPage(page + 1)}><Icon name="chevronRight" size={17} /></button>
    </nav>}
  </div>;
}

function Catalog({ products, balances, categories, filters, setFilters, open, create, readOnly }: {
  products: Product[]; balances: Map<string, number>; categories: string[]; filters: Filters;
  setFilters: (filters: Filters) => void; open: (id: string) => void; create: () => void; readOnly: boolean;
}) {
  const [currentPage, setPage] = useState(0);
  const search = normalize(filters.search);
  const category = categories.includes(filters.category) ? filters.category : "";
  const matches = products.filter((product) => {
    const status = stockStatus(balances.get(product.id) ?? 0, product.minimum);
    return (!search || normalize(`${product.name} ${product.sku} ${product.category}`).includes(search)) &&
      (!category || product.category === category) &&
      (!filters.status || (filters.status === "alert" ? status !== "ok" : status === filters.status));
  }).sort((left, right) => left.name.localeCompare(right.name, "es"));
  const page = Math.min(currentPage, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
  function change(key: keyof Filters, value: string) {
    setPage(0);
    setFilters({ ...filters, [key]: value });
  }

  return <section className="panel list-panel" aria-label="Catálogo de productos">
    {!!products.length && <div className="toolbar">
      <Search value={filters.search} change={(value) => change("search", value)} placeholder="Buscar por nombre o SKU" />
      <Filter label="Categoría" value={category} change={(value) => change("category", value)}>
        <option value="">Todas las categorías</option>
        {categories.map((category) => <option key={category}>{category}</option>)}
      </Filter>
      <Filter label="Estado de stock" value={filters.status} change={(value) => change("status", value)}>
        <option value="">Todos los estados</option><option value="alert">Con alerta</option><option value="ok">Disponible</option>
        <option value="low">Stock bajo</option><option value="out">Sin stock</option>
      </Filter>
    </div>}
    {matches.length ? <>
      <table className="data-table">
        <thead><tr><th scope="col">Producto</th><th scope="col" className="desktop-cell">Categoría</th>
          <th scope="col" className="numeric">Stock</th><th scope="col" className="numeric desktop-cell">Mínimo</th>
          <th scope="col" className="desktop-cell">Estado</th></tr></thead>
        <tbody>{matches.slice(page * pageSize, (page + 1) * pageSize).map((product) => {
          const stock = balances.get(product.id) ?? 0;
          return <tr key={product.id}>
            <td><button className="table-product" onClick={() => open(product.id)}>
              <span className="item-icon"><Icon name="box" size={19} /></span>
              <span><strong>{product.name}</strong><small className="sku">{product.sku}</small></span>
            </button></td>
            <td className="desktop-cell">{product.category}</td>
            <td className="numeric"><strong>{units(stock)}</strong><span className="mobile-cell"><StockBadge stock={stock} minimum={product.minimum} /></span></td>
            <td className="numeric desktop-cell">{units(product.minimum)}</td>
            <td className="desktop-cell"><StockBadge stock={stock} minimum={product.minimum} /></td>
          </tr>;
        })}</tbody>
      </table>
      <Pager count={matches.length} page={page} setPage={setPage} noun={matches.length === 1 ? "producto" : "productos"} />
    </> : products.length ? <Empty icon="search" title="No se encontraron productos" text="Prueba con otra búsqueda o cambia los filtros."
      action={<button className="button" onClick={() => { setPage(0); setFilters(initialFilters); }}>Limpiar filtros</button>} />
      : <Empty title="Todavía no hay productos" text="Agrega tu primer producto para empezar a controlar las existencias."
        action={!readOnly && <button className="button primary" onClick={create}>Nuevo producto</button>} />}
  </section>;
}

function History({ products, movements, ready, filters, setFilters, open, register, readOnly }: {
  products: Product[]; movements: Movement[]; ready: boolean; filters: HistoryFilters;
  setFilters: (filters: HistoryFilters) => void; open: (id: string) => void; register: () => void; readOnly: boolean;
}) {
  const [currentPage, setPage] = useState(0);
  const search = normalize(filters.search);
  const matches = movements.filter((movement) =>
    (!search || normalize(`${movement.productName} ${movement.sku} ${movement.reason}`).includes(search)) &&
    (!filters.type || movement.type === filters.type) && (!filters.product || movement.productId === filters.product));
  const page = Math.min(currentPage, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
  function change(key: keyof HistoryFilters, value: string) {
    setPage(0);
    setFilters({ ...filters, [key]: value });
  }

  return <section className="panel list-panel" aria-label="Historial de movimientos">
    {!!(movements.length || filters.product) && <div className="toolbar">
      <Search value={filters.search} change={(value) => change("search", value)} placeholder="Buscar por producto, SKU o motivo" />
      <Filter label="Producto" value={filters.product} change={(value) => change("product", value)}>
        <option value="">Todos los productos</option>
        {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
      </Filter>
      <Filter label="Tipo de movimiento" value={filters.type} change={(value) => change("type", value)}>
        <option value="">Todos los movimientos</option><option value="entrada">Entradas</option><option value="salida">Salidas</option>
      </Filter>
    </div>}
    {matches.length ? <>
      <table className="data-table history-table">
        <thead><tr><th scope="col">Producto</th><th scope="col" className="desktop-cell">Tipo</th>
          <th scope="col" className="numeric">Cantidad</th><th scope="col" className="numeric desktop-cell">Stock resultante</th>
          <th scope="col" className="desktop-cell">Fecha</th></tr></thead>
        <tbody>{matches.slice(page * pageSize, (page + 1) * pageSize).map((movement) => (
          <tr key={movement.id}>
            <td><button className="table-product" onClick={() => open(movement.id)}>
              <MovementIcon type={movement.type} />
              <span><strong>{movement.productName}</strong><small className="table-meta">{movement.sku} · {movement.reason}</small>
                <small className="mobile-cell"><MovementDate movement={movement} ready={ready} /></small>
              </span>
            </button></td>
            <td className="desktop-cell"><StatusBadge type={movement.type} /></td>
            <td className="numeric"><strong>{amount(movement)}</strong><span className="mobile-cell"><StatusBadge type={movement.type} /></span></td>
            <td className="numeric desktop-cell">{units(movement.after)}</td>
            <td className="desktop-cell"><MovementDate movement={movement} ready={ready} withTime /></td>
          </tr>
        ))}</tbody>
      </table>
      <Pager count={matches.length} page={page} setPage={setPage} noun={matches.length === 1 ? "movimiento" : "movimientos"} />
    </> : (movements.length || filters.product) ? <Empty icon="search" title="No se encontraron movimientos" text="Ajusta la búsqueda o los filtros para consultar el historial."
      action={<button className="button" onClick={() => { setPage(0); setFilters(initialHistory); }}>Limpiar filtros</button>} />
      : <Empty icon="exchange" title="Todavía no hay movimientos"
        text={products.length ? "Registra una entrada o salida para comenzar el historial." : "Crea un producto para poder registrar sus entradas y salidas."}
        action={!readOnly && !!products.length && <button className="button primary" onClick={register}>Registrar movimiento</button>} />}
  </section>;
}

export default function InventoryApp() {
  const { data, ready, pristine, error } = useInventory();
  const view = useSyncExternalStore(subscribeView, getView, () => "resumen" as View);
  const [catalogFilters, setCatalogFilters] = useState(initialFilters);
  const [historyFilters, setHistoryFilters] = useState(initialHistory);
  const [modal, setModal] = useState<Modal>();
  const [toast, setToast] = useState<{ message: string }>();
  const balances = useMemo(() => getBalances(data), [data]);
  const categories = useMemo(() => Array.from(new Set(data.products.map(({ category }) => category)))
    .sort((a, b) => a.localeCompare(b, "es")), [data.products]);
  const readOnly = !ready || !!error;
  const title = views[view];
  const product = modal && "id" in modal ? data.products.find(({ id }) => id === modal.id) : undefined;
  const movement = modal?.kind === "move" ? data.movements.find(({ id }) => id === modal.id) : undefined;

  useEffect(() => {
    if (!toast) return;
    const handle = window.setTimeout(() => setToast(undefined), 4200);
    return () => window.clearTimeout(handle);
  }, [toast]);

  const dismiss = () => setModal(undefined);
  const success = (message: string) => {
    dismiss();
    setToast({ message });
  };
  const create = () => setModal({ kind: "new" });
  const register = () => setModal({ kind: "register" });
  const openProduct = (id: string) => setModal({ kind: "product", id });
  const openMovement = (id: string) => setModal({ kind: "move", id });

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById("main-content")?.focus();
      }}>Saltar al contenido</a>
      <aside className="sidebar">
        <a className="brand" href="#resumen"><span className="brand-icon"><Icon name="box" size={24} /></span><span>Estiba<span className="brand-period">.</span></span></a>
        <div className="sidebar-section">
          <p className="eyebrow">Espacio de trabajo</p>
          <nav className="navigation" aria-label="Navegación principal">
            {(Object.keys(views) as View[]).map((key) => <a key={key} href={`#${key}`} aria-current={view === key ? "page" : undefined}>
              <Icon name={views[key].icon} size={18} /><span>{views[key].label}</span>
            </a>)}
          </nav>
        </div>
        <div className="local-state"><Icon name="database" size={18} /><div><strong>Guardado local</strong><span>En este navegador</span></div></div>
      </aside>
      <main id="main-content" className="workspace" tabIndex={-1}>
        <div className="workspace-inner">
          <div className="topline">
            <span className="workspace-name"><span className="workspace-dot" />Almacén principal</span>
            {data.examples && <button className="sample-button" disabled={!ready} onClick={() => setModal({ kind: "example" })}>Datos de ejemplo</button>}
          </div>
          <div className="hero">
            <div className="hero-copy"><h1>{title.title}</h1><p>{title.description}</p></div>
            <div className="hero-actions">
              <button className={`button${data.products.length ? "" : " primary"}`} onClick={create} disabled={readOnly}>Nuevo producto</button>
              {!!data.products.length && <button className="button primary" onClick={register} disabled={readOnly}>Registrar movimiento</button>}
            </div>
          </div>
          {error && <p className="storage-error" role="alert"><Icon name="alert" size={20} />{error}</p>}
          {view === "resumen" && <Summary products={data.products} movements={data.movements} balances={balances} ready={ready}
            openProduct={openProduct} openMove={openMovement} showAlerts={() => setCatalogFilters({ ...initialFilters, status: "alert" })}
            showHistory={() => setHistoryFilters(initialHistory)} />}
          {view === "inventario" && <Catalog products={data.products} balances={balances} categories={categories} filters={catalogFilters}
            setFilters={setCatalogFilters} open={openProduct} create={create} readOnly={readOnly} />}
          {view === "movimientos" && <History products={data.products} movements={data.movements} ready={ready} filters={historyFilters}
            setFilters={setHistoryFilters} open={openMovement} register={register} readOnly={readOnly} />}
          <footer className="workspace-footer">Los datos se guardan solo en este navegador.</footer>
        </div>
      </main>
      {modal?.kind === "new" && <ProductDialog categories={categories} dismiss={dismiss} success={success} />}
      {modal?.kind === "edit" && product && <ProductDialog product={product} categories={categories} dismiss={dismiss} success={success} />}
      {modal?.kind === "register" && <RegisterDialog products={data.products} balances={balances} selectedId={modal.id} dismiss={dismiss} success={success} />}
      {modal?.kind === "example" && <ExampleDialog pristine={pristine} dismiss={dismiss} success={success} />}
      {modal?.kind === "move" && movement && <MovementDialog movement={movement} ready={ready} dismiss={dismiss} />}
      {modal?.kind === "product" && product && <ProductDetails product={product} stock={balances.get(product.id) ?? 0} dismiss={dismiss} readOnly={readOnly}
        history={() => { dismiss(); setHistoryFilters({ ...initialHistory, product: product.id }); go("movimientos"); }}
        edit={() => setModal({ kind: "edit", id: product.id })} register={() => setModal({ kind: "register", id: product.id })} />}
      <div className="toast-region" role="status">{toast && <div className="toast" key={toast.message}><Icon name="check" size={19} />{toast.message}
        <button className="icon-button" aria-label="Cerrar notificación" onClick={() => setToast(undefined)}><Icon name="close" size={17} /></button>
      </div>}</div>
    </div>
  );
}
