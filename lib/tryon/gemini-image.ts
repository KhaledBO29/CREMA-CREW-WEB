import type { Product } from "@/data/mockCatalog";

const endpoint = "https://generativelanguage.googleapis.com/v1beta/models";
const defaultModel = "gemini-3.1-flash-image";
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

type InlineImage = { data: Buffer; mimeType: "image/jpeg" | "image/png" | "image/webp" };
type GeminiPart = { inlineData?: { data?: string; mimeType?: string }; text?: string };
type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
};

export class GeminiImageError extends Error {}

function modelName() {
  const configured = process.env.GEMINI_IMAGE_MODEL?.trim() || defaultModel;
  return /^[a-z0-9._-]+$/i.test(configured) ? configured : defaultModel;
}

function categoryInstruction(product: Product) {
  const labels: Record<Product["fit"]["category"], string> = {
    HEADWEAR: "cabeza; coloca la gorra, balaclava o accesorio únicamente sobre la cabeza y respeta cabello, orejas y rostro",
    UPPER_BODY: "torso; sustituye únicamente la prenda superior y ajusta cuello, hombros, pecho, cintura y brazos",
    OUTERWEAR: "torso exterior; viste la chaqueta o sobrecamisa conservando su volumen, largo, caída y construcción",
    LOWER_BODY: "piernas; sustituye únicamente el pantalón y ajusta cintura, cadera, muslos, rodillas y tobillos",
    ACCESSORY: "zona anatómica natural del accesorio, sin modificar el resto del vestuario",
  };
  return `${product.name} (${labels[product.fit.category]}). ${product.description}`;
}

function prompt(products: Product[]) {
  const garments = products.map((product, index) =>
    `Referencia ${index + 2}: ${categoryInstruction(product)}`).join("\n");
  return `Edita la primera imagen como un virtual try-on fotorrealista de CREMA®. La primera imagen es la foto de la persona y las siguientes son referencias exactas de prendas.\n${garments}\n
Viste a la misma persona con todas las prendas indicadas. Conserva sin cambios su identidad, rostro, tono de piel, cabello visible, expresión, anatomía, proporciones, pose, manos, encuadre, perspectiva y fondo. No adelgaces, ensanches ni deformes el cuerpo. Reproduce fielmente de cada prenda el diseño, logo, texto, bordados, bolsillos, cierres, paneles, costuras, colores y materiales; no inventes detalles ni mezcles prendas. Adapta únicamente la geometría necesaria a la anatomía y postura. Mantén la construcción original, el estilo y la caída real de la tela, con pliegues, oclusiones, iluminación y sombras coherentes con la foto. Cada prenda debe quedar en su zona corporal correcta. No agregues accesorios ni prendas que no estén en las referencias. Devuelve una sola fotografía final, sin texto, marcos, collage ni comparación.`;
}

export async function editVirtualTryOn(
  person: InlineImage,
  garments: Array<{ image: InlineImage; product: Product }>,
  signal: AbortSignal,
) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new GeminiImageError("Gemini no está configurado.");
  if (!garments.length || garments.length > 3) throw new GeminiImageError("Selección de prendas inválida.");

  const parts = [
    { inlineData: { mimeType: person.mimeType, data: person.data.toString("base64") } },
    ...garments.map(({ image }) => ({
      inlineData: { mimeType: image.mimeType, data: image.data.toString("base64") },
    })),
    { text: prompt(garments.map(({ product }) => product)) },
  ];
  const response = await fetch(`${endpoint}/${modelName()}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
    }),
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new GeminiImageError(`Gemini respondió ${response.status}.`);

  const result = await response.json() as GeminiResponse;
  const image = result.candidates?.flatMap((candidate) => candidate.content?.parts ?? [])
    .find((part) => part.inlineData?.data && allowedImageTypes.has(part.inlineData.mimeType ?? ""))?.inlineData;
  if (!image?.data || !image.mimeType || !allowedImageTypes.has(image.mimeType)) {
    throw new GeminiImageError("Gemini no devolvió una imagen.");
  }
  return { data: Buffer.from(image.data, "base64"), mimeType: image.mimeType as InlineImage["mimeType"] };
}
