import type { Product } from "@/data/mockCatalog";

export const FASHN_ENGINE = "fashn-vton-1.5";

export type TryOnResult = {
  image: `data:image/png;base64,${string}`;
  isSimulated: false;
  engineUsed: string;
};

export function isHuggingFaceToken(token: string | undefined): token is `hf_${string}` {
  return typeof token === "string" && /^hf_[A-Za-z0-9]+$/.test(token);
}

export function supportsGenerativeTryOn(product: Product) {
  return ["HEADWEAR", "UPPER_BODY", "OUTERWEAR", "LOWER_BODY", "ACCESSORY"].includes(product.fit.category);
}

export function tryOnSlot(product: Product) {
  if (product.fit.category === "HEADWEAR") return "head";
  if (product.fit.category === "LOWER_BODY") return "legs";
  if (["UPPER_BODY", "OUTERWEAR"].includes(product.fit.category)) return "torso";
}
