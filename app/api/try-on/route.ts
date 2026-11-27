import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client, handle_file } from "@gradio/client";
import sharp from "sharp";
import { mockCatalog } from "@/data/mockCatalog";
import { supportsGenerativeTryOn } from "@/lib/tryon/generative";
import { clearGarmentBackdrop } from "@/lib/tryon/garment-matte";

export const runtime = "nodejs";
export const maxDuration = 150;

const space = "https://yisol-idm-vton.hf.space";
const maxBodyBytes = 4 * 1024 * 1024;
const photoFormats = ["jpeg", "png", "webp"];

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

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && origin !== `http://${host}` && origin !== `https://${host}`) {
    return errorResponse("Solicitud de origen inválido.", 403);
  }

  const token = process.env.HF_TOKEN?.trim();
  if (!token?.startsWith("hf_")) return errorResponse("El modo generativo no está configurado.", 503);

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
  const id = form.get("productId");
  const product = mockCatalog.find((item) => item.id === id);
  if (!product || !supportsGenerativeTryOn(product)) return errorResponse("Esta prenda usa el ajuste local.", 400);
  if (!(file instanceof File) || !file.size) return errorResponse("Falta la foto.", 400);

  let photo: Buffer;
  try {
    const image = sharp(await file.arrayBuffer(), { limitInputPixels: 16_000_000 });
    const metadata = await image.metadata();
    if (!metadata.format || !photoFormats.includes(metadata.format) ||
      !metadata.width || !metadata.height || Math.min(metadata.width, metadata.height) < 160) {
      return errorResponse("Usa una foto JPG, PNG o WebP de al menos 160 × 160 px.", 400);
    }
    photo = await image.autoOrient().resize({ width: 1440, height: 1440, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff" }).jpeg({ quality: 91 }).toBuffer();
  } catch {
    return errorResponse("No se pudo abrir la foto.", 400);
  }

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]);
  let client: Client | undefined;
  try {
    const asset = await readFile(join(process.cwd(), "public", product.overlay));
    const garment = await prepareGarment(asset, product.overlayOutline);

    const connection = Client.connect(space, { token: token as `hf_${string}`, events: ["data", "status"] });
    const connected = await abortable<Client>(connection.then((ready) => {
      if (signal.aborted) ready.close();
      return ready;
    }), signal);
    client = connected;

    const job = connected.submit("/tryon", [
      { background: handle_file(new File([new Uint8Array(photo)], "foto.jpg", { type: "image/jpeg" })), layers: [], composite: null },
      handle_file(new File([new Uint8Array(garment)], "prenda.png", { type: "image/png" })),
      `${product.collection}: ${product.name}. ${product.description}`,
      true,
      true,
      25,
      42,
    ]);

    try {
      for (;;) {
        const { done, value } = await abortable(job.next(), signal);
        if (done) break;
        if (value.type === "status" && value.stage === "error") {
          throw new Error(typeof value.message === "string" ? value.message : "La generación falló.");
        }
        if (value.type !== "data") continue;
        return await getResultImage(value.data, signal);
      }
      return errorResponse("El modelo terminó sin entregar una imagen.", 502);
    } finally {
      if (signal.aborted) void job.cancel().catch(() => {});
    }
  } catch (cause) {
    if (signal.aborted) return errorResponse("El modelo tardó demasiado. Puedes reintentar o usar el ajuste local.", 504);
    const message = cause instanceof Error ? cause.message : "";
    if (/quota|rate.limit|zero.?gpu|resource exhausted/i.test(message)) {
      return errorResponse("Hugging Face limitó las generaciones disponibles. Puedes seguir con el ajuste local.", 429);
    }
    return errorResponse("Hugging Face no pudo generar la imagen. Puedes seguir con el ajuste local.", 502);
  } finally {
    client?.close();
  }
}

async function prepareGarment(asset: Buffer, outline?: string) {
  if (outline) {
    const image = sharp(asset);
    const { width, height } = await image.metadata();
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1000 1000" preserveAspectRatio="none"><path fill="white" d="${outline}"/></svg>`);
    const { data, info } = await image.ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).raw()
      .toBuffer({ resolveWithObject: true });
    clearGarmentBackdrop(data, info.width, info.height);
    asset = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  }
  return sharp(asset).trim({ background: "#00000000" }).resize({
    width: 768, height: 1024, fit: "contain", background: "#fff",
  }).flatten({ background: "#fff" }).png().toBuffer();
}

async function readBoundedBody(request: Request) {
  if (!request.body) throw new Error("Falta el contenido.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxBodyBytes) {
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

async function getResultImage(data: unknown, signal: AbortSignal) {
  const result: unknown = Array.isArray(data) ? data[0] : null;
  if (!result || typeof result !== "object" || !("url" in result) || typeof result.url !== "string") {
    return errorResponse("El modelo terminó sin entregar una imagen.", 502);
  }
  const imageUrl = new URL(result.url, space);
  if (imageUrl.origin !== space || !/^\/(?:gradio_api\/)?file=/.test(imageUrl.pathname)) {
    return errorResponse("El modelo no entregó un archivo válido.", 502);
  }
  const image = await fetch(imageUrl, { redirect: "error", signal, cache: "no-store" });
  const mime = image.headers.get("Content-Type")?.split(";")[0];
  if (!image.ok || !image.body || !mime || !["image/jpeg", "image/png", "image/webp"].includes(mime)) {
    return errorResponse("No se pudo descargar el resultado del modelo.", 502);
  }
  return new Response(image.body, {
    headers: { "Content-Type": mime, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
