import type { Product } from "@/data/mockCatalog";

export function supportsGenerativeTryOn(product: Product) {
  return ["UPPER_BODY", "OUTERWEAR", "LOWER_BODY"].includes(product.fit.category);
}

export function tryOnSlot(product: Product) {
  if (product.fit.category === "HEADWEAR") return "head";
  if (product.fit.category === "LOWER_BODY") return "legs";
  if (supportsGenerativeTryOn(product)) return "torso";
}
