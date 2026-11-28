import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client, handle_file } from "@gradio/client";
import type { NextRequest } from "next/server";
import sharp from "sharp";
import { mockCatalog, type Product } from "@/data/mockCatalog";
import { isHuggingFaceToken, tryOnSlot, type TryOnResult } from "@/lib/tryon/generative";
import { clearGarmentBackdrop } from "@/lib/tryon/garment-matte";
import { claimTryOnAttempt, getTryOnQuota, getTryOnSession } from "@/lib/tryon/quota-server";

export const runtime = "nodejs";
export const maxDuration = 230;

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

const fashn: Engine = {
  id: "fashn-ai/fashn-vton-1.5",
  origin: "https://fashn-ai-fashn-vton-1-5.hf.space",
  endpoint: "/try_on",
  timeout: 35_000,
  payload: (person, garment, product) => [
    handle_file(person), handle_file(garment), tryOnSlot(product) === "legs" ? "bottoms" : "tops",
    "flat-lay", 50, 1.5, 42, true,
  ],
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
  id: "zhengchong/CatVTON", origin: "https://zhengchong-catvton.hf.space", endpoint: "/submit_function", timeout: 10_000,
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
  id: "franciszzj/Leffa", origin: "https://franciszzj-leffa.hf.space", endpoint: "/leffa_predict_vt", timeout: 40_000,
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
  if (!isHuggingFaceToken(token)) {
    console.warn("[CREMA VTON] Configura HF_TOKEN con un token de Hugging Face en el servidor.");
    return errorResponse("La prueba con IA no está disponible en este momento.", 503);
  }
  const session = getTryOnSession(request);
  if (!session) return errorResponse("Vuelve a abrir el probador e inténtalo de nuevo.", 403);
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

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(220_000)]);
  try {
    let person = new File([new Uint8Array(photo)], "foto.jpg", { type: "image/jpeg" });
    const engines: string[] = [];
    for (const product of products) {
      signal.throwIfAborted();
      const garment = await prepareGarment(product);
      const output = await generateGarment(person, garment, product, token, signal);
      if (!output) return errorResponse("No se pudo generar la prueba. Inténtalo de nuevo.", 502);
      person = output.image;
      engines.push(output.engine);
    }
    const webp = await sharp(await person.arrayBuffer()).webp({ quality: 94 }).toBuffer();
    signal.throwIfAborted();
    if (!await claimTryOnAttempt(session)) return errorResponse("Alcanzaste las cinco generaciones disponibles.", 429);
    return Response.json({
      image: `data:image/webp;base64,${webp.toString("base64")}`,
      isSimulated: false,
      engineUsed: [...new Set(engines)].join(" → "),
    } satisfies TryOnResult, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return errorResponse("No se pudo generar la prueba. Inténtalo de nuevo.", signal.aborted ? 504 : 502);
  }
}

async function prepareGarment(product: Product) {
  let asset = await readFile(join(process.cwd(), "public", product.overlay));
  if (product.overlayOutline) {
    const image = sharp(asset);
    const { width, height } = await image.metadata();
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1000 1000" preserveAspectRatio="none"><path fill="white" d="${product.overlayOutline}"/></svg>`);
    const { data, info } = await image.ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).raw().toBuffer({ resolveWithObject: true });
    clearGarmentBackdrop(data, info.width, info.height);
    asset = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  }
  const png = await sharp(asset).trim({ background: "#00000000" }).resize({
    width: 768, height: 1024, fit: "contain", background: "#fff",
  }).flatten({ background: "#fff" }).png().toBuffer();
  return new File([new Uint8Array(png)], "prenda.png", { type: "image/png" });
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
  const engines = tryOnSlot(product) === "legs" ? [fashn, leffa, cat] : [fashn, idm, leffa, cat];
  for (const engine of engines) {
    signal.throwIfAborted();
    try {
      const image = await runEngine(engine, person, garment, product, token, signal);
      return { image, engine: engine.id };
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
      if (value.type === "data") return await getResultImage(value.data, engine.origin, connected.api_prefix, token, signal);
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

async function readResultImage(data: unknown, origin: string, apiPrefix: string, token: `hf_${string}`, signal: AbortSignal) {
  const result: unknown = Array.isArray(data) ? data[0] : data;
  if (typeof result === "string" && result.startsWith("data:")) {
    const prefix = /^data:image\/(?:png|jpeg|webp);base64,/.exec(result);
    if (!prefix || result.length - prefix[0].length > Math.ceil(maxOutputBytes / 3) * 4) {
      throw new Error("El modelo devolvió datos de imagen inválidos.");
    }
    const encoded = result.slice(prefix[0].length);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error("El modelo devolvió datos de imagen inválidos.");
    const bytes = Buffer.from(encoded, "base64");
    if (bytes.length > maxOutputBytes) throw new Error("La imagen generada supera el límite.");
    return new Uint8Array(bytes);
  }
  const file = result && typeof result === "object" ? result as { url?: unknown; path?: unknown } : undefined;
  let source = typeof result === "string" ? result : file?.url;
  if (!source && typeof file?.path === "string") {
    source = /^(?:https:\/\/|\/(?:gradio_api\/)?file=)/.test(file.path)
      ? file.path : `${apiPrefix}/file=${file.path.split("/").map(encodeURIComponent).join("/")}`;
  }
  if (typeof source !== "string" || !source) throw new Error("El modelo terminó sin entregar una imagen.");
  const imageUrl = new URL(source, origin);
  if (imageUrl.origin !== origin || !/^\/(?:gradio_api\/)?file=/.test(imageUrl.pathname)) {
    throw new Error("El modelo no entregó un archivo válido.");
  }
  const image = await fetch(imageUrl, {
    headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal, cache: "no-store",
  });
  const mime = image.headers.get("Content-Type")?.split(";")[0];
  if (!image.ok || !image.body || !mime || !["image/jpeg", "image/png", "image/webp"].includes(mime)) {
    throw new Error("No se pudo descargar el resultado del modelo.");
  }
  return readBoundedBody(image, maxOutputBytes);
}

async function getResultImage(data: unknown, origin: string, apiPrefix: string, token: `hf_${string}`, signal: AbortSignal) {
  const bytes = await readResultImage(data, origin, apiPrefix, token, signal);
  const png = await sharp(bytes, { limitInputPixels: 20_000_000 }).autoOrient()
    .resize({ width: 1440, height: 1440, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  signal.throwIfAborted();
  return new File([new Uint8Array(png)], "resultado.png", { type: "image/png" });
}
