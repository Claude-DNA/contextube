import type { ContextPackage } from "./context-package";
import type { Availability } from "./commerce";

export type Mode = "stock" | "order";
export function inventoryMode(value?: Availability): Mode | null {
  switch (value) {
    case "in_stock":
      return "stock";
    case "backorder":
    case "preorder":
      return "order";
    default:
      return null;
  }
}

export function storeCatalog(pkg: ContextPackage, mode: Mode) {
  const items = pkg.items.flatMap(({ id, commerce }) => {
    if (!commerce || inventoryMode(commerce.product.availability) !== mode)
      return [];
    const { name, sku, brand, availability, checked_at } = commerce.product;
    return [
      {
        id,
        name,
        sku,
        brand,
        availability,
        checked_at,
        sponsored: commerce.sponsored,
      },
    ];
  });
  return { mode, items };
}
