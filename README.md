# Estiba

Gestión de inventario y trazabilidad de movimientos para un almacén. No requiere cuenta ni base de datos.

## Ejecutar

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Usar el inventario

- **Resumen:** consulta las existencias totales, los movimientos recientes y las alertas de stock.
- **Inventario:** crea productos con un SKU único, una categoría y un mínimo. Selecciona un producto para editarlo o abrir su historial.
- **Movimientos:** registra entradas y salidas indicando cantidad y motivo. El stock inicial también queda registrado como entrada. No se permiten salidas mayores al stock disponible.

Selecciona **Datos de ejemplo → Empezar sin ejemplos** antes de guardar cambios si prefieres un almacén vacío. Los datos se guardan en `localStorage` para este sitio y perfil de navegador. No se sincronizan entre dispositivos y se pierden al borrar los datos del sitio.

## Verificar

```bash
npm run lint
npm run build
```
