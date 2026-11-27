export const outfitSlots = [
  { id: "head", label: "Cabeza" },
  { id: "torso", label: "Torso" },
  { id: "legs", label: "Piernas" },
] as const;

export type OutfitSlot = (typeof outfitSlots)[number]["id"];
export type OutfitPieces = Partial<Record<OutfitSlot, string>>;
export type SavedOutfit = { id: number; name?: string; pieces: OutfitPieces; preview: Blob; createdAt: string };

function openInventory(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("crema-outfits", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("outfits", { keyPath: "id", autoIncrement: true });
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
}

async function run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const inventory = await openInventory();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = inventory.transaction("outfits", mode);
      const request = operation(transaction.objectStore("outfits"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? request.error);
      transaction.onabort = () => reject(transaction.error ?? new Error("La operación se canceló."));
    });
  } finally {
    inventory.close();
  }
}

export function loadOutfits(): Promise<SavedOutfit[]> {
  return run("readonly", (store) => store.getAll());
}

export async function saveOutfit(outfit: Omit<SavedOutfit, "id">) {
  return Number(await run("readwrite", (store) => store.add(outfit)));
}

export function outfitName(outfit: Pick<SavedOutfit, "id" | "name">) {
  return outfit.name || `Conjunto ${outfit.id}`;
}

export function savePreview(canvas: HTMLCanvasElement): Promise<Blob> {
  const preview = document.createElement("canvas");
  const shrink = Math.min(1, 520 / Math.max(canvas.width, canvas.height));
  preview.width = Math.max(1, Math.round(canvas.width * shrink));
  preview.height = Math.max(1, Math.round(canvas.height * shrink));
  const brush = preview.getContext("2d");
  if (!brush) return Promise.reject(new Error("No se pudo preparar la vista."));
  brush.drawImage(canvas, 0, 0, preview.width, preview.height);
  return new Promise((resolve, reject) => preview.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error("No se pudo guardar la imagen."));
  }, "image/webp", .82));
}
