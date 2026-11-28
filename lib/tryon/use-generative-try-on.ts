import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TryOnResult } from "./generative";
import type { TryOnQuota } from "./quota";

type RequestKey = { photo: HTMLImageElement; productIds: string[]; revision: number };
type Generation = { key: RequestKey; source?: string; unavailable?: boolean };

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
    } catch {
      // The local preview stays available.
    }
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

export function useGenerativeTryOn(photo: HTMLImageElement | undefined, idsKey: string, refreshQuota: () => Promise<void>) {
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [revision, setRevision] = useState(0);
  const key = useMemo(() => photo && idsKey ? { photo, productIds: idsKey.split("|"), revision } : null, [photo, idsKey, revision]);
  const active = generation?.key === key ? generation : null;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let submitted = false;

    async function generate(request: RequestKey) {
      const form = new FormData();
      form.set("photo", await preparePhoto(request.photo), "foto.jpg");
      request.productIds.forEach((id) => form.append("productId", id));
      if (controller.signal.aborted) return;
      submitted = true;
      const response = await fetch("/api/try-on", { method: "POST", body: form, signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setGeneration({ key: request, unavailable: response.status >= 500 });
        return;
      }
      const output = await response.json() as Partial<TryOnResult>;
      if (output.isSimulated !== false || !output.engineUsed || typeof output.image !== "string" ||
        !output.image.startsWith("data:image/png;base64,")) throw new Error();
      if (controller.signal.aborted) return;
      setGeneration({ key: request, source: output.image });
    }

    void generate(key).catch(() => {
      if (!controller.signal.aborted) setGeneration({ key, unavailable: true });
    }).finally(() => {
      if (submitted) void refreshQuota();
    });
    return () => {
      controller.abort();
    };
  }, [key, refreshQuota]);

  return {
    pending: Boolean(key && !active),
    source: active?.source,
    failed: Boolean(active && !active.source),
    unavailable: Boolean(active?.unavailable),
    generate: () => setRevision((value) => value + 1),
  };
}
