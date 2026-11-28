import type { Fit } from "./fit";
import type { EyeLine } from "@/services/bodyFitAI";
import { clearGarmentBackdrop } from "./garment-matte";
import { drawJointedGarment } from "./limb-warp";

export type TryOnComposition = { photo: HTMLImageElement; garment?: HTMLImageElement | HTMLCanvasElement };
export type TryOnLayer = { composition: TryOnComposition; fit: Fit; eyes?: EyeLine };

export interface TryOnService {
  loadPhoto(source: string): Promise<TryOnComposition>;
  compose(photo: TryOnComposition, garmentSource: string, outline?: string): Promise<TryOnComposition>;
  draw(canvas: HTMLCanvasElement, composition: TryOnComposition, fit: Fit, eyes?: EyeLine): void;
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

export class CanvasTryOnService implements TryOnService {
  async loadPhoto(source: string): Promise<TryOnComposition> {
    const photo = await loadImage(source);
    const { naturalWidth: width, naturalHeight: height } = photo;
    if (width < 160 || height < 160) {
      throw new Error("Usa una foto de al menos 160 × 160 px donde se vea la zona que quieres vestir.");
    }
    return { photo };
  }

  async compose({ photo }: TryOnComposition, garmentSource: string, outline?: string): Promise<TryOnComposition> {
    const garment = await loadImage(garmentSource);
    if (!outline) return { photo, garment };
    const filtered = document.createElement("canvas");
    filtered.width = garment.naturalWidth;
    filtered.height = garment.naturalHeight;
    const brush = filtered.getContext("2d");
    if (!brush) throw new Error("No se pudo preparar la prenda.");
    brush.scale(filtered.width / 1000, filtered.height / 1000);
    brush.clip(new Path2D(outline));
    brush.setTransform(1, 0, 0, 1, 0, 0);
    brush.drawImage(garment, 0, 0);
    const pixels = brush.getImageData(0, 0, filtered.width, filtered.height);
    clearGarmentBackdrop(pixels.data, filtered.width, filtered.height);
    brush.putImageData(pixels, 0, 0);
    return { photo, garment: filtered };
  }

  draw(canvas: HTMLCanvasElement, composition: TryOnComposition, fit: Fit, eyes?: EyeLine) {
    this.drawLayers(canvas, composition.photo, [{ composition, fit, eyes }]);
  }

  drawLayers(canvas: HTMLCanvasElement, photo: HTMLImageElement, layers: readonly TryOnLayer[]) {
    const factor = Math.min(1, 1280 / Math.max(photo.naturalWidth, photo.naturalHeight));
    const width = Math.round(photo.naturalWidth * factor);
    const height = Math.round(photo.naturalHeight * factor);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const brush = canvas.getContext("2d");
    if (!brush) return;
    brush.imageSmoothingEnabled = true;
    brush.imageSmoothingQuality = "high";
    brush.clearRect(0, 0, width, height);
    brush.drawImage(photo, 0, 0, width, height);
    for (const { composition: { garment }, fit, eyes } of layers) {
      if (!garment) continue;
      brush.save();
      if (eyes) {
        const span = eyes.width * factor;
        brush.beginPath();
        brush.rect(0, 0, width, height);
        brush.moveTo(eyes.center.x * factor + span * .56 * Math.cos(eyes.angle), eyes.center.y * factor + span * .56 * Math.sin(eyes.angle));
        brush.ellipse(eyes.center.x * factor, eyes.center.y * factor, span * .56, span * .17, eyes.angle, 0, 2 * Math.PI);
        brush.clip("evenodd");
      }
      this.drawGarment(brush, garment, fit, width, height);
      brush.restore();
    }
  }

  private drawGarment(brush: CanvasRenderingContext2D, garment: HTMLImageElement | HTMLCanvasElement, fit: Fit, width: number, height: number) {
    const garmentWidth = width * fit.scale / 100;
    const aspect = garment instanceof HTMLImageElement ? garment.naturalHeight / garment.naturalWidth : garment.height / garment.width;
    const garmentHeight = garmentWidth * aspect * fit.stretch;
    brush.save();
    brush.translate(width * fit.x / 100, height * fit.y / 100);
    brush.rotate(fit.rotation * Math.PI / 180);
    if (!fit.limbs) brush.transform(1, 0, fit.shear, 1, 0, 0);
    brush.globalAlpha = fit.opacity / 100;
    if (fit.limbs) {
      brush.translate(-garmentWidth * fit.anchor.x, -garmentHeight * fit.anchor.y);
      brush.scale(garmentWidth, garmentHeight);
      drawJointedGarment(brush, garment, fit.limbs, fit.anchor, { width, height }, aspect);
      brush.restore();
      return;
    }
    brush.shadowColor = `rgba(9, 7, 6, ${fit.shadow})`;
    brush.shadowBlur = Math.min(12, garmentWidth * .018);
    brush.shadowOffsetX = garmentWidth * fit.shear * .10;
    brush.shadowOffsetY = Math.min(5, garmentWidth * .008);
    brush.drawImage(garment, -garmentWidth * fit.anchor.x, -garmentHeight * fit.anchor.y, garmentWidth, garmentHeight);
    brush.restore();
  }
}
