import { Client, handle_file } from "@gradio/client";
import type { Product } from "@/data/mockCatalog";

type InputImage = { data: Buffer; mimeType: "image/jpeg" | "image/png" | "image/webp" };
type VtonInput = { person: InputImage; garment: InputImage; product: Product; signal: AbortSignal };
type VtonOutput = { data: Uint8Array; mimeType: "image/jpeg" | "image/png" | "image/webp" };
type Category = Product["fit"]["category"];
type Candidate = {
  id: string;
  endpoint: string;
  timeout: number;
  categories: Category[];
  payload: (person: File, garment: File, product: Product) => unknown[];
};

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function idmPayload(person: File, garment: File, product: Product) {
  return [
    { background: handle_file(person), layers: [], composite: null },
    handle_file(garment),
    `${product.collection}: ${product.name}. ${product.description}`,
    true,
    true,
    25,
    42,
  ];
}

const candidates: Candidate[] = [
  {
    id: "Nymbo/Virtual-Try-On",
    endpoint: "/tryon",
    timeout: 14_000,
    categories: ["UPPER_BODY", "OUTERWEAR"],
    payload: idmPayload,
  },
  {
    id: "franciszzj/Leffa",
    endpoint: "/leffa_predict_vt",
    timeout: 10_000,
    categories: ["UPPER_BODY", "OUTERWEAR", "LOWER_BODY"],
    payload: (person, garment, product) => [
      handle_file(person),
      handle_file(garment),
      false,
      25,
      2.5,
      42,
      "viton_hd",
      product.fit.category === "LOWER_BODY" ? "lower_body" : "upper_body",
      false,
    ],
  },
  {
    id: "yisol/IDM-VTON",
    endpoint: "/tryon",
    timeout: 8_000,
    categories: ["UPPER_BODY", "OUTERWEAR"],
    payload: idmPayload,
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
  if (depth > 4) return undefined;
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
    for (const key of ["data", "value", "path", "image"]) {
      const found = resultUrl(record[key], depth + 1);
      if (found) return found;
    }
  }
  return undefined;
}

function candidateOrigin(id: string) {
  return `https://${id.toLowerCase().replace("/", "-")}.hf.space`;
}

async function download(value: unknown, candidate: Candidate, signal: AbortSignal): Promise<VtonOutput | null> {
  const source = resultUrl(value);
  if (!source) return null;
  const url = new URL(source, candidateOrigin(candidate.id));
  if (url.origin !== candidateOrigin(candidate.id) || !/^\/(?:gradio_api\/)?file=/.test(url.pathname)) return null;
  const response = await fetch(url, { signal, cache: "no-store", redirect: "error" });
  const mimeType = response.headers.get("content-type")?.split(";")[0];
  if (!response.ok || !mimeType || !imageTypes.has(mimeType)) return null;
  const size = Number(response.headers.get("content-length") ?? 0);
  if (size > 8 * 1024 * 1024) return null;
  const data = new Uint8Array(await response.arrayBuffer());
  if (!data.length || data.length > 8 * 1024 * 1024) return null;
  return { data, mimeType: mimeType as VtonOutput["mimeType"] };
}

async function runCandidate(candidate: Candidate, input: VtonInput): Promise<VtonOutput | null> {
  const signal = AbortSignal.any([input.signal, AbortSignal.timeout(candidate.timeout)]);
  let client: Client | undefined;
  let job: ReturnType<Client["submit"]> | undefined;
  try {
    const token = hfToken();
    const options = { events: ["data", "status"] as ("data" | "status")[], ...(token ? { token } : {}) };
    const connected = await abortable(Client.connect(candidate.id, options).then((ready) => {
      if (signal.aborted) ready.close();
      return ready;
    }), signal);
    client = connected;
    const person = new File([new Uint8Array(input.person.data)], "persona.jpg", { type: input.person.mimeType });
    const garment = new File([new Uint8Array(input.garment.data)], "prenda.png", { type: input.garment.mimeType });
    job = connected.submit(candidate.endpoint, candidate.payload(person, garment, input.product));
    for (;;) {
      const { done, value } = await abortable(job.next(), signal);
      if (done) return null;
      if (value.type === "status" && value.stage === "error") return null;
      if (value.type !== "data") continue;
      return await download(value.data, candidate, signal);
    }
  } catch {
    return null;
  } finally {
    if (signal.aborted && job) void job.cancel().catch(() => {});
    client?.close();
  }
}

export const vtonService = {
  async tryOn(input: VtonInput): Promise<VtonOutput | null> {
    const compatible = candidates.filter((candidate) => candidate.categories.includes(input.product.fit.category));
    for (const candidate of compatible) {
      if (input.signal.aborted) return null;
      const output = await runCandidate(candidate, input);
      if (output) return output;
    }
    return null;
  },
};
