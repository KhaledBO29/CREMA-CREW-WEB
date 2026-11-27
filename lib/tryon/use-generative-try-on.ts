import { useEffect, useMemo, useState } from "react";

type RequestKey = { photo: HTMLImageElement; productId: string; revision: number };
type Generation = { key: RequestKey } & ({ source: string; error?: never } | { source?: never; error: string });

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

export function useGenerativeTryOn(photo: HTMLImageElement | undefined, productId: string | undefined) {
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [revision, setRevision] = useState(0);
  const key = useMemo(() => photo && productId ? { photo, productId, revision } : null, [photo, productId, revision]);
  const active = generation?.key === key ? generation : null;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let source: string | undefined;

    async function generate(request: RequestKey) {
      const form = new FormData();
      form.set("photo", await preparePhoto(request.photo), "foto.jpg");
      form.set("productId", request.productId);
      const response = await fetch("/api/try-on", { method: "POST", body: form, signal: controller.signal });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message ?? "La generación no está disponible en este momento.");
      }
      const output = await response.blob();
      if (controller.signal.aborted) return;
      source = URL.createObjectURL(output);
      setGeneration({ key: request, source });
    }

    void generate(key).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setGeneration({ key, error: error instanceof Error ? error.message : "No se pudo generar la imagen." });
      }
    });
    return () => {
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  }, [key]);

  return {
    pending: Boolean(key && !active),
    source: active?.source,
    error: active?.error,
    retry: () => setRevision((value) => value + 1),
  };
}
