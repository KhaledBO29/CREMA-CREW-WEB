import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import sharp from "sharp";
import { mockCatalog, type Product } from "@/data/mockCatalog";
import { supportsGenerativeTryOn } from "@/lib/tryon/generative";
import { clearGarmentBackdrop } from "@/lib/tryon/garment-matte";
import { claimTryOnAttempt, getTryOnQuota, getTryOnSession } from "@/lib/tryon/quota-server";
import { vtonService, type VtonAttempt, type VtonImage } from "@/services/vtonService";

export const runtime = "nodejs";
export const maxDuration = 150;

const maxBodyBytes = 4 * 1024 * 1024;
const photoFormats = ["jpeg", "png", "webp"];

function errorResponse(message: string, status: number) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

function fallbackResponse(isAdmin = false, diagnostics: VtonAttempt[] = []) {
  return Response.json({
    fallback: true,
    engine: "Vista previa rápida",
    ...(isAdmin ? { diagnostics } : {}),
  }, { headers: { "Cache-Control": "no-store" } });
}

function hasStock(product: Product) {
  return product.previewOnly || Object.values(product.stock).some((quantity) => (quantity ?? 0) > 0);
}

function selectedProducts(form: FormData) {
  const ids = [...new Set(form.getAll("productId").filter((value): value is string => typeof value === "string"))];
  if (!ids.length || ids.length > 3) return [];
  const products = ids.map((id) => mockCatalog.find((item) => item.id === id));
  if (products.some((product) => !product || !hasStock(product) || !supportsGenerativeTryOn(product))) return [];
  return products as Product[];
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && origin !== `http://${host}` && origin !== `https://${host}`) {
    return errorResponse("Solicitud de origen inválido.", 403);
  }
  const session = getTryOnSession(request);
  if (!session) return fallbackResponse();
  if ((await getTryOnQuota(session)).remaining === 0) return errorResponse("Alcanzaste el límite de 5 pruebas.", 429);

  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data")) return errorResponse("Falta la foto.", 400);
  if (Number(request.headers.get("content-length")) > maxBodyBytes) return errorResponse("La foto preparada pesa demasiado.", 413);

  let form: FormData;
  try {
    form = await new Response(await readBoundedBody(request), { headers: { "Content-Type": contentType } }).formData();
  } catch (cause) {
    if (cause instanceof RangeError) return errorResponse("La foto preparada pesa demasiado.", 413);
    return errorResponse("No se pudo leer la foto.", 400);
  }
  const file = form.get("photo");
  const products = selectedProducts(form);
  if (!products.length) return errorResponse("Elige hasta tres prendas disponibles.", 400);
  if (!(file instanceof File) || !file.size) return errorResponse("Falta la foto.", 400);

  let photo: Buffer;
  try {
    const image = sharp(await file.arrayBuffer(), { limitInputPixels: 16_000_000 });
    const metadata = await image.metadata();
    if (!metadata.format || !photoFormats.includes(metadata.format) || !metadata.width || !metadata.height || Math.min(metadata.width, metadata.height) < 160) {
      return errorResponse("Usa una foto JPG, PNG o WebP de al menos 160 × 160 px.", 400);
    }
    photo = await image.autoOrient().resize({ width: 1440, height: 1440, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff" }).jpeg({ quality: 91 }).toBuffer();
  } catch {
    return errorResponse("No se pudo abrir la foto.", 400);
  }

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(145_000)]);
  const isAdmin = session.role === "ADMIN";
  const diagnostics: VtonAttempt[] = [];
  try {
    const bodyProducts = products.filter((product) => ["UPPER_BODY", "OUTERWEAR", "LOWER_BODY"].includes(product.fit.category))
      .sort((left, right) => Number(left.fit.category === "LOWER_BODY") - Number(right.fit.category === "LOWER_BODY"));
    if (!bodyProducts.length) return fallbackResponse(isAdmin);

    let current: VtonImage = { data: photo, mimeType: "image/jpeg" };
    const engines: string[] = [];
    for (const product of bodyProducts) {
      if (signal.aborted) return fallbackResponse(isAdmin, diagnostics);
      const garment = await prepareGarment(product);
      const generated = await vtonService.tryOn({
        person: current,
        garment: { data: garment, mimeType: "image/png" },
        product,
        signal,
      });
      diagnostics.push(...generated.attempts);
      if (!generated.output) {
        console.warn(`[CREMA VTON] Cadena detenida en ${product.name}; se usará la vista rápida.`);
        return fallbackResponse(isAdmin, diagnostics);
      }
      current = generated.output;
      if (generated.engine) engines.push(generated.engine);
    }

    if (!await claimTryOnAttempt(session)) return errorResponse("Alcanzaste el límite de 5 pruebas.", 429);
    const verified = await sharp(current.data, { limitInputPixels: 20_000_000 }).rotate().toBuffer();
    const engine = `IA VTON - ${engines.join(" -> ")}`;
    return new Response(new Uint8Array(verified), {
      headers: {
        "Content-Type": current.mimeType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Crema-Tryon-Engine": engine,
      },
    });
  } catch (cause) {
    console.error("[CREMA VTON] Error inesperado en el router:", cause instanceof Error ? cause.message : cause);
    return fallbackResponse(isAdmin, diagnostics);
  }
}

async function prepareGarment(product: Product) {
  let asset = await readFile(join(process.cwd(), "public", product.overlay.replace(/^[/\\]+/, "")));
  if (product.overlayOutline) {
    const image = sharp(asset);
    const { width, height } = await image.metadata();
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1000 1000" preserveAspectRatio="none"><path fill="white" d="${product.overlayOutline}"/></svg>`);
    const { data, info } = await image.ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).raw().toBuffer({ resolveWithObject: true });
    clearGarmentBackdrop(data, info.width, info.height);
    asset = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  }
  return sharp(asset).trim({ background: "#00000000" }).resize({
    width: 1536, height: 1536, fit: "inside", withoutEnlargement: true,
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
