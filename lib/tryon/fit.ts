export type GarmentCategory = "HEADWEAR" | "UPPER_BODY" | "OUTERWEAR" | "LOWER_BODY" | "ACCESSORY";

export type GarmentProfile = (
  | { category: "HEADWEAR"; style: "balaclava" | "cap" }
  | { category: "UPPER_BODY"; style: "tee" | "hoodie" | "jersey" }
  | { category: "OUTERWEAR"; style: "jacket" }
  | { category: "LOWER_BODY"; style: "pants" | "shorts" }
  | { category: "ACCESSORY"; style: "neck" | "waist" }
) & {
  artwork?: {
    anchor?: Point;
    referenceWidth?: number;
    referenceHeight?: number;
    stretch?: number;
    limbs?: LimbArtwork;
  };
};

export type Point = { x: number; y: number };
export type JointChain = readonly [Point, Point, Point];
export type LimbArtwork = {
  kind: "sleeves" | "legs";
  chains: readonly [JointChain, JointChain];
};
export type LimbFit = {
  artwork: LimbArtwork;
  target: readonly [JointChain, JointChain];
  base: Pick<Fit, "x" | "y" | "scale" | "rotation" | "stretch">;
};

/** Position and width are percentages of the image. The anchor is relative to the overlay artwork. */
export type Fit = {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  anchor: Point;
  stretch: number;
  shear: number;
  shadow: number;
  limbs?: LimbFit;
};

export type ManualFitKey = "x" | "y" | "scale" | "rotation" | "opacity";

export const fitLimits = {
  x: [0, 100],
  y: [0, 100],
  scale: [4, 210],
  rotation: [-85, 85],
  opacity: [15, 100],
} as const satisfies Record<ManualFitKey, readonly [number, number]>;

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
