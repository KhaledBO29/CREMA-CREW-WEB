import type { GarmentProfile } from "@/lib/tryon/fit";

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
  images: [string, string];
  overlay: string;
  overlayOutline?: string;
  archived?: boolean;
};

const teeMeasurements: Product["measurements"] = { S: [53, 68], M: [56, 71], L: [59, 74], XL: [62, 77] };

function images(id: string): Pick<Product, "images" | "overlay"> {
  return {
    images: [`/catalog/${id}.svg`, `/catalog/${id}-back.svg`],
    overlay: `/catalog/${id}.svg`,
  };
}

export const mockCatalog: Product[] = [
  {
    id: "icon-bootleg", name: "Tupac / Icon Bootleg", collection: "Camiseta Heavyweight", type: "DROP",
    fit: { category: "UPPER_BODY", style: "tee" }, price: 120000, stock: { S: 3, M: 5, L: 2, XL: 0 }, category: "Camisetas",
    description: "Camiseta amplia de cuello redondo y mangas cortas en carbón lavado, con retrato frontal y letras ICON BOOTLEG en crema.",
    fabric: "Algodón 100% · 260 g/m² · Fit oversize", measurements: teeMeasurements, ...images("icon-bootleg"),
  },
  {
    id: "multi-panel", name: "CREMA Multi-Panel", collection: "Hoodie Patchwork Urbano", type: "DROP",
    fit: { category: "UPPER_BODY", style: "hoodie" }, price: 210000, stock: { S: 0, M: 1, L: 1, XL: 0 }, category: "Hoodies",
    description: "Hoodie ancho con capucha amplia, paneles contrastados en tonos oscuros y tierra, bolsillo canguro y letras CREMA en el pecho.",
    fabric: "80% algodón, 20% poliéster · 420 g/m² · Fit boxy",
    measurements: { S: [57, 65], M: [60, 68], L: [63, 71], XL: [66, 74] }, ...images("multi-panel"),
  },
  {
    id: "two-tone", name: "Two-Tone Workwear", collection: "Chaqueta Denim Utilitaria", type: "STOCK",
    fit: { category: "OUTERWEAR", style: "jacket" }, price: 240000, stock: { S: 2, M: 4, L: 3, XL: 1 }, category: "Chaquetas",
    description: "Chaqueta recta de denim azul en dos tonos, con cuello camisero, costuras visibles y bolsillos de parche.",
    fabric: "Denim 100% algodón · 360 g/m² · Fit relajado",
    measurements: { S: [54, 64], M: [57, 67], L: [60, 70], XL: [63, 73] }, ...images("two-tone"),
  },
  {
    id: "crema-street", name: "CREMA Street", collection: "Balaclava Bordada", type: "STOCK",
    fit: { category: "HEADWEAR", style: "balaclava" }, price: 65000, stock: { Única: 8 }, category: "Accesorios",
    description: "Pasamontañas de punto elástico con bordado frontal y abertura amplia.",
    fabric: "Tejido acrílico elástico · 280 g/m² · Talla única",
    measurements: { Única: [23, 40] }, ...images("crema-street"),
  },
  {
    id: "gorra-crema-negra", name: "Gorra CREMA Negra", collection: "Gorra Bordada", type: "STOCK",
    fit: { category: "HEADWEAR", style: "cap", artwork: { anchor: { x: .62, y: .80 }, referenceWidth: .78 } },
    price: 65000, stock: { Única: 12 }, category: "Accesorios",
    description: "Gorra negra de visera curva con el logo CREMA bordado en blanco.", fabric: "", measurements: {},
    images: ["/catalog/crema/gorra-crema-negra.webp", "/catalog/crema/gorra-crema-negra.webp"],
    overlay: "/catalog/crema/gorra-crema-negra.webp",
    overlayOutline: "M 529 107 Q 525 84 559 82 Q 591 78 600 103 Q 730 113 815 198 Q 894 276 945 363 Q 989 432 1000 475 L 1000 619 Q 977 701 964 789 Q 943 933 882 978 Q 845 995 778 987 Q 655 933 491 963 Q 386 975 298 988 Q 242 989 227 949 Q 202 865 230 742 L 259 653 Q 190 619 188 565 L 189 464 L 80 491 L 80 438 L 209 407 Q 243 285 329 195 Q 421 118 529 107 Z",
  },
  {
    id: "jeans-denim-recto", name: "Jeans Denim Recto", collection: "Denim índigo", type: "STOCK",
    fit: { category: "LOWER_BODY", style: "pants", artwork: { anchor: { x: .5, y: .055 }, referenceWidth: .78, referenceHeight: 1.92 } },
    price: 165000, stock: { "28": 4, "30": 6, "32": 8, "34": 6, "36": 5, "38": 4 }, category: "Pantalones",
    description: "Jean índigo de corte recto con cinco bolsillos, pespuntes y lavado ligeramente más claro en los muslos.",
    fabric: "Denim índigo", measurements: {},
    images: ["/catalog/crema/jeans-denim-recto.webp", "/catalog/crema/jeans-denim-recto.webp"],
    overlay: "/catalog/crema/jeans-denim-recto.webp",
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
    description: "Camiseta de corte amplio y manga corta en beige lavado, con gráfica frontal de imprenta y los textos CRAZY BOYS y FIGHT CLUB.",
    fabric: "Algodón 100% · 240 g/m² · Fit oversize", measurements: teeMeasurements, ...images("crazy-boys"),
  },
];

export const productsById = Object.fromEntries(mockCatalog.map((product) => [product.id, product])) as Record<string, Product>;

const currency = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

export function formatCOP(amount: number) {
  return `$${currency.format(amount)} COP`;
}
