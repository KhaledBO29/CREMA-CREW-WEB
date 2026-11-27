import type { GarmentKind } from "@/data/mockCatalog";

export type Fit = { x: number; y: number; scale: number; rotation: number; opacity: number };
export type TryOnComposition = { photo: HTMLImageElement; garment?: HTMLImageElement };

export interface TryOnService {
  loadPhoto(source: string): Promise<TryOnComposition>;
  compose(photo: TryOnComposition, garmentSource: string): Promise<TryOnComposition>;
  draw(canvas: HTMLCanvasElement, composition: TryOnComposition, fit: Fit): void;
}

const PHOTO_LIMIT = 10 * 1024 * 1024;

export async function validatePhoto(file: File) {
  if (!file.size || file.size > PHOTO_LIMIT) throw new Error("La foto debe pesar hasta 10 MB.");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const chunk = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes[0] === 0x89 && chunk(1, 8) === "PNG\r\n\x1a\n";
  const webp = chunk(0, 4) === "RIFF" && chunk(8, 12) === "WEBP";
  if (!jpeg && !png && !webp) throw new Error("Selecciona una foto JPG, PNG o WebP.");
}

async function loadImage(source: string) {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}

export function defaultFit(kind?: GarmentKind): Fit {
  if (kind === "balaclava") return { x: 50, y: 23, scale: 32, rotation: 0, opacity: 96 };
  return { x: 50, y: 62, scale: 77, rotation: 0, opacity: 96 };
}

export class CanvasTryOnService implements TryOnService {
  async loadPhoto(source: string): Promise<TryOnComposition> {
    const photo = await loadImage(source);
    const { naturalWidth: width, naturalHeight: height } = photo;
    if (width < 160 || height < 160 || width / height < 0.45 || width / height > 1.6) {
      throw new Error("Usa una foto vertical o cuadrada de al menos 160 × 160 px donde se vea el torso.");
    }
    return { photo };
  }

  async compose({ photo }: TryOnComposition, garmentSource: string): Promise<TryOnComposition> {
    return { photo, garment: await loadImage(garmentSource) };
  }

  draw(canvas: HTMLCanvasElement, { photo, garment }: TryOnComposition, fit: Fit) {
    const factor = Math.min(1, 1280 / Math.max(photo.naturalWidth, photo.naturalHeight));
    const width = Math.round(photo.naturalWidth * factor);
    const height = Math.round(photo.naturalHeight * factor);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const brush = canvas.getContext("2d");
    if (!brush) return;
    brush.clearRect(0, 0, width, height);
    brush.drawImage(photo, 0, 0, width, height);
    if (!garment) return;
    const garmentWidth = width * fit.scale / 100;
    const garmentHeight = garmentWidth * garment.naturalHeight / garment.naturalWidth;
    brush.save();
    brush.translate(width * fit.x / 100, height * fit.y / 100);
    brush.rotate(fit.rotation * Math.PI / 180);
    brush.globalAlpha = fit.opacity / 100;
    brush.drawImage(garment, -garmentWidth / 2, -garmentHeight / 2, garmentWidth, garmentHeight);
    brush.restore();
  }
}
