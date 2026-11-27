import type { GarmentProfile, JointChain, LimbArtwork } from "@/lib/tryon/fit";

export const sizes = ["S", "M", "L", "XL", "Única", "28", "30", "32", "34", "36", "38"] as const;
export type Size = (typeof sizes)[number];
export type Stock = Partial<Record<Size, number>>;

export type Product = {
  id: string;
  name: string;
  collection: string;
  type: "DROP" | "STOCK";
  fit: GarmentProfile;
  price: number;
  stock: Stock;
  category: string;
  description: string;
  fabric: string;
  measurements: Partial<Record<Size, [number, number]>>;
  images: [string, string?];
  overlay: string;
  roomAsset2D: { src: string; slot: "head" | "body" | "legs" };
  overlayOutline?: string;
  localOverlayOutline?: string;
  previewOnly?: boolean;
  demoPrice?: boolean;
  archived?: boolean;
};

const teeMeasurements: Product["measurements"] = { S: [53, 68], M: [56, 71], L: [59, 74], XL: [62, 77] };

function images(id: string, slot: Product["roomAsset2D"]["slot"] = "body"): Pick<Product, "images" | "overlay" | "roomAsset2D"> {
  return {
    images: [`/catalog/${id}.svg`, `/catalog/${id}-back.svg`],
    overlay: `/catalog/${id}.svg`,
    roomAsset2D: { src: `/catalog/${id}.svg`, slot },
  };
}

type PhotoProduct = Pick<Product, "id" | "name" | "collection" | "category" | "fit" | "description" | "localOverlayOutline" | "price" | "stock"> & {
  outline: string;
};

function photoProduct({ outline, ...product }: PhotoProduct): Product {
  const photo = `/catalog/crema/${product.id}.webp`;
  return {
    ...product, type: "STOCK", fabric: "", measurements: {},
    images: [photo], overlay: photo, overlayOutline: outline, demoPrice: true,
    roomAsset2D: { src: photo, slot: product.fit.category === "HEADWEAR" ? "head" : "body" },
  };
}

function mirroredJoints(kind: LimbArtwork["kind"], left: JointChain): LimbArtwork {
  const mirror = ({ x, y }: JointChain[number]) => ({ x: 1 - x, y });
  return { kind, chains: [left, [mirror(left[0]), mirror(left[1]), mirror(left[2])]] };
}

const hoodieBody = "Q 793 208 833 263 Q 897 322 932 414 Q 942 455 957 500 Q 988 581 985 670 Q 997 792 934 925 L 901 996 L 789 987 L 756 964 Q 499 998 246 967 Q 212 994 125 996 L 85 987 Q 22 881 19 750 Q 4 638 34 510 Q 47 439 64 392 Q 105 323 153 270 Q 194 226 303 194";
const photoStock = { S: 4, M: 6, L: 5, XL: 4 };

export const mockCatalog: Product[] = [
  photoProduct({
    id: "hoodie-rosas-azul", name: "Hoodie Rosas Azul", collection: "Hoodie bordado", category: "Hoodies",
    description: "Hoodie azul con cierre frontal, bordado de rosas y letras CREMA en el pecho.",
    price: 210000, stock: photoStock,
    fit: { category: "UPPER_BODY", style: "hoodie", artwork: { anchor: { x: .5, y: .252 }, referenceWidth: .60, referenceHeight: .87,
      limbs: mirroredJoints("sleeves", [{ x: .225, y: .285 }, { x: .12, y: .59 }, { x: .145, y: .94 }]) } },
    outline: `M 409 0 H 594 Q 686 53 715 109 Q 741 153 702 191 ${hoodieBody} Q 264 160 295 101 Q 343 33 409 0 Z`,
    localOverlayOutline: `M 303 194 Q 344 181 375 181 Q 414 221 500 228 Q 581 213 624 180 Q 663 179 702 191 ${hoodieBody} Z`,
  }),
  photoProduct({
    id: "chaqueta-denim-patchwork", name: "Chaqueta Denim Patchwork", collection: "Chaqueta de paneles", category: "Chaquetas",
    description: "Chaqueta con cierre, paneles en varios tonos de denim y bolsillos frontales.",
    price: 240000, stock: photoStock,
    fit: { category: "OUTERWEAR", style: "jacket", artwork: { anchor: { x: .5, y: .19 }, referenceWidth: .59, referenceHeight: .70,
      limbs: mirroredJoints("sleeves", [{ x: .245, y: .27 }, { x: .15, y: .45 }, { x: .109, y: .66 }]) } },
    outline: "M 448 141 Q 496 149 549 142 L 593 171 Q 737 190 805 252 Q 847 287 878 370 Q 917 451 945 538 L 962 623 L 960 662 Q 924 670 869 680 L 809 628 L 779 707 Q 636 715 502 706 Q 383 710 232 707 L 210 631 Q 189 641 150 685 L 55 670 L 53 628 Q 59 573 89 471 Q 112 401 138 366 Q 163 289 206 249 Q 269 203 407 173 Z",
  }),
  photoProduct({
    id: "gorra-crema-negra", name: "Gorra CREMA Negra", collection: "Gorra bordada", category: "Accesorios",
    description: "Gorra negra de visera curva con el logo CREMA bordado en blanco.",
    price: 65000, stock: { Única: 12 },
    fit: { category: "HEADWEAR", style: "cap", artwork: { anchor: { x: .62, y: .80 }, referenceWidth: .78, stretch: .59 } },
    outline: "M 529 107 Q 525 84 559 82 Q 591 78 600 103 Q 730 113 815 198 Q 894 276 945 363 Q 989 432 1000 475 L 1000 619 Q 977 701 964 789 Q 943 933 882 978 Q 845 995 778 987 Q 655 933 491 963 Q 386 975 298 988 Q 242 989 227 949 Q 202 865 230 742 L 259 653 Q 190 619 188 565 L 189 464 L 80 491 L 80 438 L 209 407 Q 243 285 329 195 Q 421 118 529 107 Z",
  }),
  photoProduct({
    id: "sobrecamisa-mostaza", name: "Sobrecamisa Mostaza", collection: "Sobrecamisa de bolsillos", category: "Camisas",
    description: "Sobrecamisa color mostaza con cuello, cierre de botones y dos bolsillos frontales.",
    price: 190000, stock: photoStock,
    fit: { category: "OUTERWEAR", style: "jacket", artwork: { anchor: { x: .5, y: .155 }, referenceWidth: .55, referenceHeight: .82,
      limbs: mirroredJoints("sleeves", [{ x: .23, y: .24 }, { x: .169, y: .53 }, { x: .149, y: .835 }]) } },
    outline: "M 416 98 Q 494 94 572 97 Q 589 96 604 137 Q 654 158 738 188 Q 788 207 812 244 Q 853 308 884 459 Q 901 554 910 850 Q 865 865 797 868 L 758 745 L 760 854 Q 656 904 506 906 Q 357 906 240 854 L 239 748 L 202 866 Q 154 871 91 850 Q 93 693 111 533 Q 125 396 152 332 Q 181 249 223 206 Q 252 184 327 162 L 393 138 Q 410 101 416 98 Z",
  }),
  {
    id: "icon-bootleg", name: "Tupac / Icon Bootleg", collection: "Camiseta Heavyweight", type: "DROP",
    fit: { category: "UPPER_BODY", style: "tee" }, price: 120000, stock: { S: 3, M: 5, L: 2, XL: 0 }, category: "Camisetas",
    description: "Silueta amplia en algodón pesado, lavado carbón y gráfica original estilo bootleg.",
    fabric: "Algodón 100% · 260 g/m² · Fit oversize", measurements: teeMeasurements, ...images("icon-bootleg"),
  },
  {
    id: "multi-panel", name: "CREMA Multi-Panel", collection: "Hoodie Patchwork Urbano", type: "DROP",
    fit: { category: "UPPER_BODY", style: "hoodie" }, price: 210000, stock: { S: 0, M: 1, L: 1, XL: 0 }, category: "Hoodies",
    description: "Paneles contrastados, capucha amplia y bolsillo canguro.",
    fabric: "80% algodón, 20% poliéster · 420 g/m² · Fit boxy",
    measurements: { S: [57, 65], M: [60, 68], L: [63, 71], XL: [66, 74] }, ...images("multi-panel"),
  },
  {
    id: "two-tone", name: "Two-Tone Workwear", collection: "Chaqueta Denim Utilitaria", type: "STOCK",
    fit: { category: "OUTERWEAR", style: "jacket" }, price: 240000, stock: { S: 2, M: 4, L: 3, XL: 1 }, category: "Chaquetas",
    description: "Denim en dos tonos con estructura utilitaria, costuras visibles y bolsillos de parche.",
    fabric: "Denim 100% algodón · 360 g/m² · Fit relajado",
    measurements: { S: [54, 64], M: [57, 67], L: [60, 70], XL: [63, 73] }, ...images("two-tone"),
  },
  {
    id: "crema-street", name: "CREMA Street", collection: "Balaclava Bordada", type: "STOCK",
    fit: { category: "HEADWEAR", style: "balaclava" }, price: 65000, stock: { Única: 8 }, category: "Accesorios",
    description: "Pasamontañas de punto elástico con bordado frontal y abertura amplia.",
    fabric: "Tejido acrílico elástico · 280 g/m² · Talla única",
    measurements: { Única: [23, 40] }, ...images("crema-street", "head"),
  },
  {
    id: "glock-99", name: "Glock 99 Edición Especial", collection: "Jersey Deportivo", type: "DROP",
    fit: { category: "UPPER_BODY", style: "jersey" }, price: 155000, stock: { S: 0, M: 0, L: 0, XL: 0 }, category: "Jerseys",
    description: "Jersey de edición limitada con malla transpirable y dorsal 99.",
    fabric: "Malla de poliéster · 180 g/m² · Fit deportivo",
    measurements: teeMeasurements, archived: true, ...images("glock-99"),
  },
  {
    id: "crazy-boys", name: "Crazy Boys / Fight Club", collection: "Camiseta Gráfica", type: "STOCK",
    fit: { category: "UPPER_BODY", style: "tee" }, price: 115000, stock: { S: 4, M: 4, L: 2, XL: 1 }, category: "Camisetas",
    description: "Camiseta de corte amplio con gráfica de imprenta inspirada en carteles deportivos.",
    fabric: "Algodón 100% · 240 g/m² · Fit oversize", measurements: teeMeasurements, ...images("crazy-boys"),
  },
  {
    id: "jeans-denim-recto", name: "Jeans Denim Recto", collection: "Denim índigo", category: "Pantalones",
    type: "STOCK", demoPrice: true, price: 165000, stock: { "28": 4, "30": 6, "32": 8, "34": 6, "36": 5, "38": 4 },
    description: "Jean de corte recto en denim índigo con cinco bolsillos.", fabric: "Denim · Corte recto", measurements: {},
    fit: { category: "LOWER_BODY", style: "pants", artwork: { anchor: { x: .5, y: .055 }, referenceWidth: .78, referenceHeight: 1.92,
      limbs: mirroredJoints("legs", [{ x: .32, y: .16 }, { x: .292, y: .57 }, { x: .235, y: .94 }]) } },
    images: ["/catalog/crema/jeans-denim-recto.webp"], overlay: "/catalog/crema/jeans-denim-recto.webp",
    roomAsset2D: { src: "/catalog/crema/jeans-denim-recto.webp", slot: "legs" },
  },
];

export const productsById = Object.fromEntries(mockCatalog.map((product) => [product.id, product])) as Record<string, Product>;

const currency = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

export function formatCOP(amount: number) {
  return `$${currency.format(amount)} COP`;
}
