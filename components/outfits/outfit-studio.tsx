"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import { Camera, ImagePlus, RotateCcw, Save, ScanLine } from "lucide-react";
import { mockCatalog, productsById, type Product } from "@/data/mockCatalog";
import { bodyFitAI, type BodyFitStatus } from "@/services/bodyFitAI";
import { availableStock, stockStatus, useStore } from "@/store/useStore";
import { clamp, fitLimits, type Fit, type ManualFitKey } from "@/lib/tryon/fit";
import { CanvasTryOnService, validatePhoto, type TryOnComposition, type TryOnLayer } from "@/lib/tryon/try-on-service";
import { outfitSlots, saveOutfit, savePreview, type OutfitPieces, type OutfitSlot } from "@/lib/tryon/outfit-storage";
import { BodyCamera } from "./body-camera";
import { OutfitLinks } from "./outfit-links";

const service = new CanvasTryOnService();
const sample = "/media/crema-modelo-cuerpo-completo.webp";
const ordering = ["legs", "torso", "head"] as const;
const controls: { key: ManualFitKey; label: string }[] = [
  { key: "x", label: "Horizontal" }, { key: "y", label: "Vertical" },
  { key: "scale", label: "Tamaño" }, { key: "rotation", label: "Giro" },
];

type OutfitLayer = TryOnLayer & { base: Fit; productId: string; status: BodyFitStatus };
type Layers = Partial<Record<OutfitSlot, OutfitLayer>>;
type Frame = { photo: TryOnComposition; pieces: OutfitPieces; revision: number; layers: Layers; failed: boolean };

function sceneLayers(frame: Frame | null) {
  return ordering.flatMap((slot) => {
    const layer = frame?.layers[slot];
    return layer ? [layer] : [];
  });
}

function belongs(product: Product, slot: OutfitSlot) {
  const category = product.fit.category;
  if (slot === "head") return category === "HEADWEAR";
  if (slot === "legs") return category === "LOWER_BODY";
  return category === "UPPER_BODY" || category === "OUTERWEAR";
}

export function OutfitStudio() {
  const commerce = useStore();
  const [photo, setPhoto] = useState<TryOnComposition | null>(null);
  const [pieces, setPieces] = useState<OutfitPieces>({});
  const [activeSlot, setActiveSlot] = useState<OutfitSlot>("torso");
  const [revision, setRevision] = useState(0);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [name, setName] = useState("");
  const gallery = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lastFrame = useRef<Frame | null>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; fit: Fit } | null>(null);
  const catalog = useMemo(() => mockCatalog.filter((product) =>
    product.previewOnly || stockStatus(availableStock(commerce, product)).tone !== "out"), [commerce]);
  const activeFrame = frame?.photo === photo && frame?.pieces === pieces && frame.revision === revision ? frame : null;
  const selected = ordering.filter((slot) => pieces[slot]);
  const adjusting = activeFrame?.layers[activeSlot];
  const fitting = Boolean(photo && selected.length && !activeFrame);
  const missingLegs = activeFrame?.layers.legs && activeFrame.layers.legs.status !== "auto-fitted";

  useEffect(() => {
    if (!photo) return;
    let cancelled = false;
    const previous = lastFrame.current;
    const tasks = ordering.map(async (slot) => {
      const product = productsById[pieces[slot] ?? ""];
      if (!product) return null;
      const existing = previous?.photo === photo && previous.revision === revision ? previous.layers[slot] : undefined;
      if (existing?.productId === product.id) return { slot, layer: existing };
      const [composition, adjustment] = await Promise.all([
        service.compose(photo, product.overlay, product.localOverlayOutline ?? product.overlayOutline),
        bodyFitAI.fit(photo.photo, product.fit, { retry: revision !== (previous?.revision ?? 0) }),
      ]);
      return { slot, layer: { composition, productId: product.id, base: adjustment.fit, fit: adjustment.fit, status: adjustment.status } };
    });
    void Promise.allSettled(tasks).then((results) => {
      if (cancelled) return;
      const layers: Layers = {};
      for (const result of results) {
        if (result.status === "fulfilled" && result.value) layers[result.value.slot] = result.value.layer;
      }
      const next = { photo, pieces, revision, layers, failed: results.some((result) => result.status === "rejected") };
      lastFrame.current = next;
      setFrame(next);
    });
    return () => { cancelled = true; };
  }, [photo, pieces, revision]);

  useEffect(() => {
    if (!photo || !canvas.current) return;
    service.drawLayers(canvas.current, photo.photo, sceneLayers(activeFrame));
  }, [photo, activeFrame]);

  async function selectPhoto(file?: File) {
    setBusy(true);
    setError("");
    setSaved("");
    let source: string | undefined;
    try {
      if (file) {
        await validatePhoto(file);
        source = URL.createObjectURL(file);
      }
      setPhoto(await service.loadPhoto(source ?? sample));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pude abrir la foto.");
    } finally {
      if (source) URL.revokeObjectURL(source);
      setBusy(false);
    }
  }

  function updateFit(patch: Partial<Fit>) {
    if (!activeFrame || !adjusting) return;
    const next = { ...activeFrame, layers: { ...activeFrame.layers,
      [activeSlot]: { ...adjusting, fit: { ...adjusting.fit, ...patch } } } };
    lastFrame.current = next;
    setFrame(next);
    setSaved("");
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (!adjusting || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, fit: adjusting.fit };
  }

  function moveLayer(event: PointerEvent<HTMLCanvasElement>) {
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    updateFit({
      x: Math.round(clamp(start.fit.x + 100 * (event.clientX - start.x) / rect.width, ...fitLimits.x)),
      y: Math.round(clamp(start.fit.y + 100 * (event.clientY - start.y) / rect.height, ...fitLimits.y)),
    });
  }

  async function save() {
    if (!canvas.current || !activeFrame || activeFrame.failed || selected.length === 0) return;
    setSaving(true);
    setError("");
    try {
      service.drawLayers(canvas.current, activeFrame.photo.photo, sceneLayers(activeFrame));
      const preview = await savePreview(canvas.current);
      const id = await saveOutfit({ name: name.trim() || undefined, pieces: activeFrame.pieces, preview, createdAt: new Date().toISOString() });
      setSaved(`${name.trim() || `Conjunto ${id}`} guardado`);
      setName("");
    } catch {
      setError("No pude guardar el conjunto en este navegador.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="wrap page-section">
    <header className="page-heading">
      <p className="eyebrow">Probador virtual</p><h1>ARMA TU <span>CONJUNTO.</span></h1>
      <p>Usa una foto de cuerpo completo para probar cabeza, torso y piernas en la misma vista.</p>
    </header>
    <OutfitLinks current="/probador/conjunto" />
    <div className="tryon-grid">
      <section className="studio-view" aria-label="Vista del conjunto">
        <div className="studio-view-top"><span><ScanLine size={18} /> Vista de cuerpo completo</span></div>
        <div className="studio-canvas">
          {!photo && <div className="studio-empty"><Camera size={38} /><strong>Tu foto aparece aquí</strong><span>Incluye la cabeza y los dos pies.</span></div>}
          <canvas ref={canvas} hidden={!photo} className={adjusting ? "draggable" : undefined} aria-label="Vista del conjunto sobre tu foto"
            onPointerDown={startDrag} onPointerMove={moveLayer} onLostPointerCapture={() => { drag.current = null; }} />
        </div>
        <p className="studio-tip">Arrastra la prenda activa para moverla. Las otras piezas conservan su posición.</p>
      </section>
      <div className="studio-controls">
        <section className="panel studio-step">
          <h2>Foto de cuerpo completo</h2>
          <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Cargar foto de cuerpo completo"
            onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void selectPhoto(file); }} />
          <div className="outfit-actions">
            <button type="button" className="button button-muted" disabled={busy} onClick={() => gallery.current?.click()}><ImagePlus size={17} /> Galería</button>
            <button type="button" className="button button-muted" disabled={busy} onClick={() => setCameraOpen(true)}><Camera size={17} /> Tomar foto</button>
            <button type="button" className="button button-outline" disabled={busy} onClick={() => { void selectPhoto(); }}>Usar foto de cuerpo completo de prueba</button>
          </div>
        </section>
        <section className="panel studio-step">
          <h2>Elige las prendas</h2>
          {outfitSlots.map(({ id, label }) => <label key={id} className="field">
            <span id={`outfit-slot-${id}`}>{label}</span>
            <select aria-labelledby={`outfit-slot-${id}`} value={pieces[id] ?? ""} disabled={!commerce.ready}
              onChange={(event) => {
                const value = event.target.value;
                setPieces((current) => ({ ...current, [id]: value || undefined }));
                setActiveSlot(id);
                setSaved("");
              }}>
              <option value="">Sin prenda</option>
              {catalog.filter((product) => belongs(product, id)).map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
          </label>)}
          {fitting && <p role="status">Ajustando el conjunto…</p>}
          {activeFrame?.failed && <p role="alert">No pude cargar una prenda. Intenta reacoplar o elige otra.</p>}
          {missingLegs && <p className="notice">Para un mejor ajuste del pantalón, deja visibles la cadera y los tobillos.</p>}
          {photo && selected.length > 0 && <button type="button" className="button button-outline" disabled={fitting}
            onClick={() => { setRevision((current) => current + 1); setSaved(""); }}><RotateCcw size={17} /> Reacoplar conjunto</button>}
        </section>
        {photo && selected.length > 0 && <section className="panel studio-step">
          <h2>Retoca el ajuste</h2>
          <label className="field"><span id="outfit-active-label">Prenda activa</span>
            <select aria-labelledby="outfit-active-label" value={activeSlot} onChange={(event) => setActiveSlot(event.target.value as OutfitSlot)}>
              {outfitSlots.map(({ id, label }) => <option key={id} value={id} disabled={!pieces[id] && id !== activeSlot}>{label}</option>)}
            </select>
          </label>
          {adjusting && <div className="fit-controls">
            {controls.map(({ key, label }) => <label key={key} htmlFor={`outfit-fit-${key}`}>
              <span>{label}<span className="fit-value">{adjusting.fit[key]}{key === "rotation" ? "°" : "%"}</span></span>
              <input id={`outfit-fit-${key}`} type="range" min={fitLimits[key][0]} max={fitLimits[key][1]} value={adjusting.fit[key]}
                onChange={(event) => updateFit({ [key]: event.currentTarget.valueAsNumber })} />
            </label>)}
            <button type="button" className="button button-muted fit-reset" onClick={() => updateFit(adjusting.base)}>Restablecer prenda</button>
          </div>}
        </section>}
        <section className="panel studio-step">
          <h2>Guarda tu conjunto</h2>
          <label className="field"><span>Nombre opcional</span><input value={name} placeholder="Conjunto 1" maxLength={55} onChange={(event) => setName(event.target.value)} /></label>
          <div className="outfit-actions">
            <button type="button" className="button button-primary" disabled={!activeFrame || activeFrame.failed || !selected.length || saving || busy} onClick={() => { void save(); }}><Save size={17} /> Guardar conjunto</button>
            <Link href="/inventario" className="button button-muted">Ver mis conjuntos</Link>
          </div>
          {saved && <p role="status">{saved}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>
      </div>
    </div>
    <BodyCamera open={cameraOpen} onClose={() => setCameraOpen(false)} onPhoto={(file) => { void selectPhoto(file); }} />
  </section>;
}
