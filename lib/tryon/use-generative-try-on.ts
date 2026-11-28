import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TryOnQuota } from "./quota";

type RequestKey = { photo: HTMLImageElement; productIds: string[]; idsKey: string; revision: number };
type Generation = { key: RequestKey; source?: string; fallback?: boolean; engine?: string };

export function useTryOnQuota() {
  const [quota, setQuota] = useState<TryOnQuota>();
  const requestId = useRef(0);
  const refreshQuota = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const response = await fetch("/api/try-on/session", { cache: "no-store" });
      if (!response.ok) return;
      const current = await response.json() as TryOnQuota;
      if (id === requestId.current) setQuota(current);
    } catch { /* La composición local sigue disponible. */ }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(refreshQuota);
    window.addEventListener("focus", refreshQuota);
    return () => {
      requestId.current += 1;
      window.removeEventListener("focus", refreshQuota);
    };
  }, [refreshQuota]);
  return { quota, refreshQuota };
}

async function preparePhoto(photo: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1440 / Math.max(photo.naturalWidth, photo.naturalHeight));
  canvas.width = Math.max(160, Math.round(photo.naturalWidth * scale));
  canvas.height = Math.max(160, Math.round(photo.naturalHeight * scale));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("No se pudo preparar la foto.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const width = Math.round(photo.naturalWidth * scale);
  const height = Math.round(photo.naturalHeight * scale);
  context.drawImage(photo, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((image) => image ? resolve(image) : reject(new Error("No se pudo preparar la foto.")), "image/jpeg", .91);
  });
}

export function useGenerativeTryOn(
  photo: HTMLImageElement | undefined, productIds: string[] | undefined, remaining: number, refreshQuota: () => Promise<void>,
) {
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [revision, setRevision] = useState(0);
  const idsKey = productIds?.join("|") ?? "";
  const key = useMemo(() => photo && idsKey
    ? { photo, productIds: idsKey.split("|"), idsKey, revision } : null, [photo, idsKey, revision]);
  const active = generation?.key === key ? generation : null;
  const remainingRef = useRef(remaining);
  useEffect(() => { remainingRef.current = remaining; }, [remaining]);

  useEffect(() => {
    if (!key || remainingRef.current === 0) return;
    const controller = new AbortController();
    let source: string | undefined;
    let submitted = false;

    async function generate(request: RequestKey) {
      const form = new FormData();
      form.set("photo", await preparePhoto(request.photo), "foto.jpg");
      request.productIds.forEach((productId) => form.append("productId", productId));
      if (controller.signal.aborted) return;
      submitted = true;
      const response = await fetch("/api/try-on", { method: "POST", body: form, signal: controller.signal });
      if (!response.ok) throw new Error("Vista no disponible");
      const contentType = response.headers.get("content-type")?.split(";")[0];
      if (contentType === "application/json") {
        const result = await response.json() as { fallback?: boolean; engine?: string };
        if (result.fallback && !controller.signal.aborted) setGeneration({ key: request, fallback: true, engine: result.engine ?? "Vista previa rápida" });
        return;
      }
      if (!contentType?.startsWith("image/")) throw new Error("Vista no disponible");
      const output = await response.blob();
      if (controller.signal.aborted) return;
      source = URL.createObjectURL(output);
      setGeneration({ key: request, source, engine: response.headers.get("X-Crema-Tryon-Engine") ?? "IA VTON" });
    }

    void generate(key).catch(() => {
      if (!controller.signal.aborted) setGeneration({ key, fallback: true });
    }).finally(() => {
      if (submitted) void refreshQuota();
    });
    return () => {
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  }, [key, refreshQuota]);

  return {
    pending: Boolean(key && !active && remaining > 0),
    source: active?.source,
    fallback: active?.fallback,
    engine: active?.engine,
    retry: () => setRevision((value) => value + 1),
  };
}
