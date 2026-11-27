import type { Product } from "@/data/mockCatalog";

export function supportsGenerativeTryOn(product: Product) {
  return ["HEADWEAR", "UPPER_BODY", "OUTERWEAR", "LOWER_BODY", "ACCESSORY"].includes(product.fit.category);
}
