import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client, handle_file } from "@gradio/client";
import type { NextRequest } from "next/server";
import sharp from "sharp";
import { mockCatalog, type Product } from "@/data/mockCatalog";
import { tryOnSlot } from "@/lib/tryon/generative";
import { claimTryOnAttempt, getTryOnQuota, getTryOnSession } from "@/lib/tryon/quota-server";

export const runtime = "nodejs";
export const maxDuration = 150;

const maxBodyBytes = 4 * 1024 * 1024;
const photoFormats = ["jpeg", "png", "webp"];
const maxOutputBytes = 8 * 1024 * 1024;

type Engine = {
  id: string;
  origin: string;
  endpoint: string;
  timeout: number;
  payload: (person: File, garment: File, product: Product) => unknown[] | Promise<unknown[]>;
};

const idm: Engine = {
  id: "yisol/IDM-VTON", origin: "https://yisol-idm-vton.hf.space", endpoint: "/tryon", timeout: 35_000,
  payload: (person, garment, product) => [
    { background: handle_file(person), layers: [], composite: null },
    handle_file(garment),
    `${product.collection}: ${product.name}. ${product.description}`,
    true,
    true,
    25,
    42,
  ],
};

const cat: Engine = {
  id: "zhengchong/CatVTON", origin: "https://zhengchong-catvton.hf.space", endpoint: "/submit_function", timeout: 20_000,
  async payload(person, garment, product) {
    const { width, height } = await sharp(await person.arrayBuffer()).metadata();
    // CatVTON reads the first editor layer. A uniform mask activates its automatic masking.
    const blank = await sharp({ create: { width, height, channels: 3, background: "#000" } }).png().toBuffer();
    const mask = new File([new Uint8Array(blank)], "mascara.png", { type: "image/png" });
    return [
      { background: handle_file(person), layers: [handle_file(mask)], composite: null },
      handle_file(garment), tryOnSlot(product) === "legs" ? "lower" : "upper", 32, 2.5, 42, "result only",
    ];
  },
};

const leffa: Engine = {
  id: "franciszzj/Leffa", origin: "https://franciszzj-leffa.hf.space", endpoint: "/leffa_predict_vt", timeout: 32_000,
  payload(person, garment, product) {
    const lower = tryOnSlot(product) === "legs";
    return [
      handle_file(person), handle_file(garment), false, 30, 2.5, 42,
      lower ? "dress_code" : "viton_hd", lower ? "lower_body" : "upper_body", false,
    ];
  },
};

function errorResponse(message: string, status: number) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
    void operation.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && origin !== `http://${host}` && origin !== `https://${host}`) {
    return errorResponse("Solicitud de origen inválido.", 403);
  }

  const token = process.env.HF_TOKEN?.trim();
  const session = getTryOnSession(request);
  if (!token?.startsWith("hf_") || !session) return errorResponse("Puedes seguir con el ajuste rápido.", 503);
  if ((await getTryOnQuota(session)).remaining === 0) return errorResponse("Alcanzaste las cinco generaciones disponibles.", 429);

  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data")) return errorResponse("Falta la foto.", 400);
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    return errorResponse("La foto preparada pesa demasiado.", 413);
  }

  let form: FormData;
  try {
    form = await new Response(await readBoundedBody(request), { headers: { "Content-Type": contentType } }).formData();
  } catch (cause) {
    if (cause instanceof RangeError) return errorResponse("La foto preparada pesa demasiado.", 413);
    return errorResponse("No se pudo leer la foto.", 400);
  }
  const file = form.get("photo");
  const products = selectedProducts(form);
  if (!products) return errorResponse("Elige hasta una prenda de torso y una de piernas.", 400);
  if (!(file instanceof File) || !file.size) return errorResponse("Falta la foto.", 400);

  let photo: Buffer;
  try {
    const image = sharp(await file.arrayBuffer(), { limitInputPixels: 16_000_000 });
    const metadata = await image.metadata();
    if (!metadata.format || !photoFormats.includes(metadata.format) ||
      !metadata.width || !metadata.height || Math.min(metadata.width, metadata.height) < 160) {
      return errorResponse("Usa una foto JPG, PNG o WebP de al menos 160 × 160 px.", 400);
    }
    const hasLegs = products.some((product) => tryOnSlot(product) === "legs");
    // Keep the full frame visible during IDM-VTON's center crop when pants are selected.
    photo = await image.autoOrient().resize(hasLegs
      ? { width: 768, height: 1024, fit: "contain", background: "#fff" }
      : { width: 1440, height: 1440, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff" }).jpeg({ quality: 91 }).toBuffer();
  } catch {
    return errorResponse("No se pudo abrir la foto.", 400);
  }

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(145_000)]);
  try {
    let person = new File([new Uint8Array(photo)], "foto.jpg", { type: "image/jpeg" });
    for (const product of products) {
      signal.throwIfAborted();
      const asset = await readFile(join(process.cwd(), "public", product.overlay));
      const png = await sharp(asset).trim({ background: "#00000000" }).resize({
        width: 768, height: 1024, fit: "contain", background: "#fff",
      }).flatten({ background: "#fff" }).png().toBuffer();
      const garment = new File([new Uint8Array(png)], "prenda.png", { type: "image/png" });
      const output = await generateGarment(person, garment, product, token as `hf_${string}`, signal);
      if (!output) return errorResponse("Puedes usar el ajuste rápido o volver a intentar.", 502);
      person = output;
    }
    signal.throwIfAborted();
    if (!await claimTryOnAttempt(session)) return errorResponse("Alcanzaste las cinco generaciones disponibles.", 429);
    return new Response(person.stream(), {
      headers: { "Content-Type": person.type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return errorResponse("Puedes usar el ajuste rápido o volver a intentar.", signal.aborted ? 504 : 502);
  }
}

function selectedProducts(form: FormData) {
  const ids = form.getAll("productId");
  if (!ids.length || ids.length > 2) return;
  const selected: Partial<Record<"torso" | "legs", Product>> = {};
  for (const id of ids) {
    const product = mockCatalog.find((item) => item.id === id);
    if (!product || product.archived || !Object.values(product.stock).some((quantity) => quantity > 0)) return;
    const slot = tryOnSlot(product);
    if (!slot || slot === "head" || selected[slot]) return;
    selected[slot] = product;
  }
  return [selected.torso, selected.legs].filter((product): product is Product => Boolean(product));
}

async function generateGarment(person: File, garment: File, product: Product, token: `hf_${string}`, signal: AbortSignal) {
  const engines = tryOnSlot(product) === "legs" ? [cat, leffa] : [idm, cat, leffa];
  for (const engine of engines) {
    signal.throwIfAborted();
    try {
      return await runEngine(engine, person, garment, product, token, signal);
    } catch (cause) {
      console.warn(`[CREMA VTON] ${engine.id}: ${String(cause).replaceAll(token, "[oculto]").slice(0, 240)}`);
    }
  }
}

async function runEngine(engine: Engine, person: File, garment: File, product: Product, token: `hf_${string}`, parentSignal: AbortSignal) {
  const signal = AbortSignal.any([parentSignal, AbortSignal.timeout(engine.timeout)]);
  let client: Client | undefined;
  let job: ReturnType<Client["submit"]> | undefined;
  try {
    const connection = Client.connect(engine.id, { token, events: ["data", "status"] });
    const connected = await abortable(connection.then((ready) => {
      if (signal.aborted) ready.close();
      return ready;
    }), signal);
    client = connected;

    const payload = await abortable(Promise.resolve(engine.payload(person, garment, product)), signal);
    job = connected.submit(engine.endpoint, payload);
    for (;;) {
      const { done, value } = await abortable(job.next(), signal);
      if (done) throw new Error("El modelo terminó sin entregar una imagen.");
      if (value.type === "status" && value.stage === "error") {
        throw new Error(typeof value.message === "string" ? value.message : "La generación falló.");
      }
      if (value.type === "data") return await getResultImage(value.data, engine.origin, signal);
    }
  } finally {
    if (signal.aborted && job) void job.cancel().catch(() => {});
    client?.close();
  }
}

async function readBoundedBody(request: Request | Response, maxBytes = maxBodyBytes) {
  if (!request.body) throw new Error("Falta el contenido.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new RangeError("Foto demasiado grande.");
      }
      chunks.push(chunk.value);
    }
    return new Uint8Array(Buffer.concat(chunks, size));
  } finally {
    reader.releaseLock();
  }
}

async function getResultImage(data: unknown, origin: string, signal: AbortSignal) {
  const result: unknown = Array.isArray(data) ? data[0] : null;
  if (!result || typeof result !== "object" || !("url" in result) || typeof result.url !== "string") {
    throw new Error("El modelo terminó sin entregar una imagen.");
  }
  const imageUrl = new URL(result.url, origin);
  if (imageUrl.origin !== origin || !/^\/(?:gradio_api\/)?file=/.test(imageUrl.pathname)) {
    throw new Error("El modelo no entregó un archivo válido.");
  }
  const image = await fetch(imageUrl, { redirect: "error", signal, cache: "no-store" });
  const mime = image.headers.get("Content-Type")?.split(";")[0];
  if (!image.ok || !image.body || !mime || !["image/jpeg", "image/png", "image/webp"].includes(mime)) {
    throw new Error("No se pudo descargar el resultado del modelo.");
  }
  const bytes = await readBoundedBody(image, maxOutputBytes);
  const png = await sharp(bytes, { limitInputPixels: 20_000_000 }).autoOrient().png().toBuffer();
  signal.throwIfAborted();
  return new File([new Uint8Array(png)], "resultado.png", { type: "image/png" });
}
