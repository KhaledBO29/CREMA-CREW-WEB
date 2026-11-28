import { Client, handle_file } from "@gradio/client";
import type { Product } from "@/data/mockCatalog";

export type VtonImage = { data: Buffer | Uint8Array; mimeType: "image/jpeg" | "image/png" | "image/webp" };
export type VtonAttempt = { engine: string; status: "success" | "timeout" | "unavailable" | "error"; detail: string; elapsedMs: number };
export type VtonRun = { output: VtonImage | null; engine?: string; attempts: VtonAttempt[] };

type VtonInput = { person: VtonImage; garment: VtonImage; product: Product; signal: AbortSignal };
type Category = Product["fit"]["category"];
type Candidate = {
  id: string;
  label: string;
  endpoint: string;
  origin?: string;
  timeout: number;
  categories: Category[];
  payload: (person: File, garment: File, product: Product) => unknown[];
};

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const stageTimeout = 70_000;

function editor(file: File) {
  return { background: handle_file(file), layers: [], composite: null };
}

function idmPayload(person: File, garment: File, product: Product) {
  return [editor(person), handle_file(garment), `${product.collection}: ${product.name}. ${product.description}`, true, true, 25, 42];
}

const candidates: Candidate[] = [
  {
    id: "fashn-ai/fashn-vton-1.5", label: "FASHN VTON 1.5", endpoint: "/try_on",
    origin: "https://fashn-ai-fashn-vton-1-5.hf.space", timeout: 35_000,
    categories: ["UPPER_BODY", "OUTERWEAR", "LOWER_BODY"],
    payload: (person, garment, product) => [
      handle_file(person), handle_file(garment), product.fit.category === "LOWER_BODY" ? "bottoms" : "tops",
      "flat-lay", 50, 1.5, 42, true,
    ],
  },
  {
    id: "franciszzj/Leffa", label: "Leffa", endpoint: "/leffa_predict_vt", timeout: 15_000,
    categories: ["UPPER_BODY", "OUTERWEAR", "LOWER_BODY"],
    payload: (person, garment, product) => [
      handle_file(person), handle_file(garment), false, 30, 2.5, 42, "viton_hd",
      product.fit.category === "LOWER_BODY" ? "lower_body" : "upper_body", false,
    ],
  },
  {
    id: "yisol/IDM-VTON", label: "IDM-VTON", endpoint: "/tryon", timeout: 15_000,
    categories: ["UPPER_BODY", "OUTERWEAR"], payload: idmPayload,
  },
  {
    id: "levihsu/OOTDiffusion", label: "OOTDiffusion", endpoint: "/process_dc", timeout: 15_000,
    categories: ["UPPER_BODY", "OUTERWEAR", "LOWER_BODY"],
    payload: (person, garment, product) => [
      handle_file(person), handle_file(garment), product.fit.category === "LOWER_BODY" ? "Lower-body" : "Upper-body", 1, 20, 2, 42,
    ],
  },
  {
    id: "Nymbo/Virtual-Try-On", label: "Nymbo IDM-VTON", endpoint: "/tryon", timeout: 10_000,
    categories: ["UPPER_BODY", "OUTERWEAR"], payload: idmPayload,
  },
  {
    id: "zhengchong/CatVTON", label: "CatVTON", endpoint: "/submit_function", timeout: 3_000,
    categories: ["UPPER_BODY", "OUTERWEAR", "LOWER_BODY"],
    payload: (person, garment, product) => [
      editor(person), handle_file(garment), product.fit.category === "LOWER_BODY" ? "lower" : "upper", 25, 2.5, 42, "result only",
    ],
  },
];

function hfToken() {
  const token = process.env.HF_TOKEN?.trim();
  return token && /^hf_[A-Za-z0-9]+$/.test(token) ? token as `hf_${string}` : undefined;
}

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
    void operation.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

function resultUrl(value: unknown, depth = 0): string | undefined {
  if (depth > 5) return undefined;
  if (typeof value === "string" && /^https:\/\//.test(value)) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = resultUrl(item, depth + 1);
      if (found) return found;
    }
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.url === "string") return record.url;
    for (const key of ["data", "value", "path", "image", "output"]) {
      const found = resultUrl(record[key], depth + 1);
      if (found) return found;
    }
  }
  return undefined;
}

function candidateOrigin(id: string) {
  return `https://${id.toLowerCase().replace("/", "-")}.hf.space`;
}

async function download(value: unknown, candidate: Candidate, signal: AbortSignal, token?: `hf_${string}`): Promise<VtonImage> {
  const source = resultUrl(value);
  if (!source) throw new Error("El Space no devolvió una URL de imagen.");
  const origin = candidate.origin ?? candidateOrigin(candidate.id);
  const url = new URL(source, origin);
  if (url.origin !== origin || !/^\/(?:gradio_api\/)?file=/.test(url.pathname)) {
    throw new Error("El Space devolvió una ubicación de imagen no permitida.");
  }
  const response = await fetch(url, {
    signal, cache: "no-store", redirect: "error",
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  });
  const mimeType = response.headers.get("content-type")?.split(";")[0];
  if (!response.ok || !mimeType || !imageTypes.has(mimeType)) throw new Error(`Descarga de resultado inválida (${response.status}).`);
  const announcedSize = Number(response.headers.get("content-length") ?? 0);
  if (announcedSize > 8 * 1024 * 1024) throw new Error("La imagen generada supera 8 MB.");
  const data = new Uint8Array(await response.arrayBuffer());
  if (!data.length || data.length > 8 * 1024 * 1024) throw new Error("La imagen generada está vacía o es demasiado grande.");
  return { data, mimeType: mimeType as VtonImage["mimeType"] };
}

function errorDetail(cause: unknown, signal: AbortSignal) {
  if (signal.aborted) return "Tiempo de espera agotado o solicitud cancelada.";
  if (cause instanceof Error) return cause.message.slice(0, 280);
  return String(cause).slice(0, 280);
}

async function runCandidate(candidate: Candidate, input: VtonInput, timeout: number): Promise<{ output: VtonImage | null; attempt: VtonAttempt }> {
  const started = Date.now();
  const signal = AbortSignal.any([input.signal, AbortSignal.timeout(timeout)]);
  let client: Client | undefined;
  let job: ReturnType<Client["submit"]> | undefined;
  const token = hfToken();
  try {
    const options = { events: ["data", "status"] as ("data" | "status")[], ...(token ? { hf_token: token } : {}) };
    const connected = await abortable(Client.connect(candidate.id, options).then((ready) => {
      if (signal.aborted) ready.close();
      return ready;
    }), signal);
    client = connected;
    const api = await abortable(connected.view_api(), signal);
    if (!api.named_endpoints[candidate.endpoint]) {
      return { output: null, attempt: { engine: candidate.label, status: "unavailable", detail: `Endpoint ${candidate.endpoint} no disponible.`, elapsedMs: Date.now() - started } };
    }

    // File hereda de Blob: los bytes locales se suben al Space, nunca se envía una URL localhost.
    const person = new File([new Uint8Array(input.person.data)], "persona.jpg", { type: input.person.mimeType });
    const garment = new File([new Uint8Array(input.garment.data)], "prenda.png", { type: input.garment.mimeType });
    job = connected.submit(candidate.endpoint, candidate.payload(person, garment, input.product));
    for (;;) {
      const { done, value } = await abortable(job.next(), signal);
      if (done) throw new Error("El Space terminó sin devolver una imagen.");
      if (value.type === "status" && value.stage === "error") throw new Error(typeof value.message === "string" ? value.message : "El Space rechazó la generación.");
      if (value.type !== "data") continue;
      const output = await download(value.data, candidate, signal, token);
      return { output, attempt: { engine: candidate.label, status: "success", detail: "Imagen generada.", elapsedMs: Date.now() - started } };
    }
  } catch (cause) {
    return {
      output: null,
      attempt: {
        engine: candidate.label,
        status: signal.aborted ? "timeout" : "error",
        detail: errorDetail(cause, signal),
        elapsedMs: Date.now() - started,
      },
    };
  } finally {
    if (signal.aborted && job) void job.cancel().catch(() => {});
    client?.close();
  }
}

export const vtonService = {
  async tryOn(input: VtonInput): Promise<VtonRun> {
    const attempts: VtonAttempt[] = [];
    const compatible = candidates.filter((candidate) => candidate.categories.includes(input.product.fit.category));
    const deadline = Date.now() + stageTimeout;
    if (!hfToken()) console.warn("[CREMA VTON] HF_TOKEN ausente o inválido; se intentará acceso público a los Spaces.");
    for (const candidate of compatible) {
      const remaining = deadline - Date.now();
      if (input.signal.aborted || remaining <= 0) break;
      const result = await runCandidate(candidate, input, Math.min(candidate.timeout, remaining));
      attempts.push(result.attempt);
      const summary = `${result.attempt.status} en ${result.attempt.elapsedMs} ms: ${result.attempt.detail}`;
      if (result.output) {
        console.info(`[CREMA VTON] ${candidate.label} respondió (${summary}).`);
        return { output: result.output, engine: candidate.label, attempts };
      }
      console.warn(`[CREMA VTON] ${candidate.label} falló (${summary}).`);
    }
    if (!compatible.length) console.warn(`[CREMA VTON] Sin motor corporal compatible para ${input.product.fit.category}.`);
    return { output: null, attempts };
  },
};
