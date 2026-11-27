import { useId } from "react";
import type { Product } from "@/data/mockCatalog";

const bodyPatterns = {
  tee: { color: "#332f31", width: 220, y: 108, height: 101 },
  jersey: { color: "#3c2c54", width: 220, y: 108, height: 101 },
  hoodie: { color: "#363b36", width: 224, y: 99, height: 110 },
  jacket: { color: "#415364", width: 224, y: 106, height: 103 },
} as const;

export function AvatarTorso({ petite, skin, product }: { petite: boolean; skin: string; product?: Product }) {
  const mask = useId();
  const style = product?.fit.style;
  const pattern = style && style in bodyPatterns ? bodyPatterns[style as keyof typeof bodyPatterns] : bodyPatterns.tee;
  const longSleeves = style === "hoodie" || style === "jacket";
  const shape = longSleeves
    ? "M-18 122-49 128-61 142-76 184-59 190-48 164-42 150-45 197H45L42 150 48 164 59 190 76 184 61 142 49 128 18 122Q0 132-18 122Z"
    : "M-18 122-51 127-64 137-72 154-48 167-39 153-42 195H42L39 153 48 167 72 154 64 137 51 127 18 122Q0 134-18 122Z";

  return <g transform={petite ? "scale(.91 1)" : undefined} data-torso-garment={product?.id}>
    <path d={longSleeves
      ? "M-73 178l-5 13q-3 9 7 13 8 1 12-6l5-14M73 178l5 13q3 9-7 13-8 1-12-6l-5-14"
      : "M-40 125l-22 12-16 45q-4 14 10 17l13-4 13-40m83-30l22 12 16 45q4 14-10 17l-13-4-13-40"}
      fill={skin} stroke="#271b23" strokeWidth="3" />
    <path d={shape} fill={product ? pattern.color : "#575261"} stroke="#22202a" strokeWidth="2.8" strokeLinejoin="round" />
    {product ? <>
      <clipPath id={mask}><path d={shape} /></clipPath>
      <image href={product.roomAsset2D.src} x={-pattern.width / 2} y={pattern.y} width={pattern.width} height={pattern.height}
        preserveAspectRatio="none" clipPath={`url(#${mask})`} />
      <path d={shape} fill="none" stroke="#201e24" strokeWidth="1.65" strokeLinejoin="round" />
    </> : <path d="M-16 155h32m-19 6h6" stroke="#bdb1aa" strokeWidth="2" />}
  </g>;
}

export function AvatarHeadwear({ product }: { product: Product }) {
  const cap = product.fit.style === "cap";
  return <image href={product.roomAsset2D.src} x={cap ? -55 : -101} y={cap ? 10 : 28} width={cap ? 110 : 202} height={cap ? 54 : 127}
    preserveAspectRatio="none" data-head-garment={product.id} />;
}
