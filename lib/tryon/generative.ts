import type { Product } from "@/data/mockCatalog";

export function supportsGenerativeTryOn(product: Product) {
  return product.fit.category === "UPPER_BODY" || product.fit.category === "OUTERWEAR";
}
