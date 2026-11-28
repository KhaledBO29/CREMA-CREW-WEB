"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Camera, ImagePlus, RotateCcw, Save, ScanLine } from "lucide-react";
import { mockCatalog, productsById, type Product } from "@/data/mockCatalog";
import { bodyFitAI, type BodyFitStatus } from "@/services/bodyFitAI";
import { availableStock, stockStatus, useStore } from "@/store/useStore";
import { clamp, fitLimits, type Fit, type ManualFitKey } from "@/lib/tryon/fit";
import { CanvasTryOnService, validatePhoto, type TryOnComposition, type TryOnLayer } from "@/lib/tryon/try-on-service";
import { outfitSlots, saveOutfit, savePreview, type OutfitPieces, type OutfitSlot } from "@/lib/tryon/outfit-storage";
import { MAX_CLIENT_TRYON_ATTEMPTS } from "@/lib/tryon/quota";
import { useGenerativeTryOn, useTryOnQuota } from "@/lib/tryon/use-generative-try-on";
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

export function OutfitStudio({ generativeAvailable }: { generativeAvailable: boolean }) {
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
  const [consentPhoto, setConsentPhoto] = useState<HTMLImageElement | null>(null);
  const [manualRequest, setManualRequest] = useState<{ photo: HTMLImageElement; idsKey: string } | null>(null);
  const [localPreviewSource, setLocalPreviewSource] = useState<string | null>(null);
  const { quota, refreshQuota } = useTryOnQuota();
  const gallery = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const aiCanvas = useRef<HTMLCanvasElement>(null);
  const lastFrame = useRef<Frame | null>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; fit: Fit } | null>(null);
  const catalog = useMemo(() => mockCatalog.filter((product) =>
    product.previewOnly || stockStatus(availableStock(commerce, product)).tone !== "out"), [commerce]);
  const activeFrame = frame?.photo === photo && frame?.pieces === pieces && frame.revision === revision ? frame : null;
  const selected = ordering.filter((slot) => pieces[slot]);
  const selectedIds = ordering.flatMap((slot) => pieces[slot] ? [pieces[slot] as string] : []);
  const idsKey = selectedIds.join("|");
  const adjusting = activeFrame?.layers[activeSlot];
  const fitting = Boolean(photo && selected.length && !activeFrame);
  const missingLegs = activeFrame?.layers.legs && activeFrame.layers.legs.status !== "auto-fitted";
  const isAdmin = quota?.role === "ADMIN";
  const remaining = quota?.role === "CLIENTE" ? quota.remaining : Infinity;
  const atLimit = remaining === 0;
  const optedIn = Boolean(photo && consentPhoto === photo.photo);
  const manuallyRequested = Boolean(photo && manualRequest?.photo === photo.photo && manualRequest.idsKey === idsKey);
  const shouldGenerate = Boolean(generativeAvailable && activeFrame && selectedIds.length && (optedIn || manuallyRequested));
  const generation = useGenerativeTryOn(
    shouldGenerate ? activeFrame?.photo.photo : undefined,
    shouldGenerate ? selectedIds : undefined,
    remaining,
    refreshQuota,
  );
  const generatedPreview = generation.source && localPreviewSource !== generation.source ? generation.source : undefined;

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
      return { slot, layer: { composition, productId: product.id, base: adjustment.fit, fit: adjustment.fit, status: adjustment.status, eyes: adjustment.eyes } };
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

  useEffect(() => {
    if (!generatedPreview || !activeFrame || !aiCanvas.current) return;
    let cancelled = false;
    void service.loadPhoto(generatedPreview).then(async (generated) => {
      const head = productsById[activeFrame.pieces.head ?? ""];
      let layers: TryOnLayer[] = [];
      if (head?.fit.category === "HEADWEAR") {
        const [composition, adjustment] = await Promise.all([
          service.compose(generated, head.overlay, head.localOverlayOutline ?? head.overlayOutline),
          bodyFitAI.fit(generated.photo, head.fit, { retry: true }),
        ]);
        layers = [{ composition, fit: adjustment.fit, eyes: adjustment.eyes }];
      }
      if (!cancelled && aiCanvas.current) service.drawLayers(aiCanvas.current, generated.photo, layers);
    }).catch(async () => {
      if (cancelled || !aiCanvas.current) return;
      const generated = await service.loadPhoto(generatedPreview).catch(() => null);
      if (generated && aiCanvas.current) service.drawLayers(aiCanvas.current, generated.photo, []);
    });
    return () => { cancelled = true; };
  }, [generatedPreview, activeFrame]);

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
      setManualRequest(null);
      setLocalPreviewSource(null);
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
      let previewCanvas = canvas.current;
      if (generatedPreview && aiCanvas.current) {
        previewCanvas = aiCanvas.current;
      } else {
        service.drawLayers(canvas.current, activeFrame.photo.photo, sceneLayers(activeFrame));
      }
      const preview = await savePreview(previewCanvas);
      const id = await saveOutfit({ name: name.trim() || undefined, pieces: activeFrame.pieces, preview, createdAt: new Date().toISOString() });
      setSaved(`${name.trim() || `Conjunto ${id}`} guardado`);
      setName("");
    } catch {
      setError("No pude guardar el conjunto en este navegador.");
    } finally {
      if (canvas.current && activeFrame) service.drawLayers(canvas.current, activeFrame.photo.photo, sceneLayers(activeFrame));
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
        <div className="studio-view-top"><span><ScanLine size={18} /> Vista de cuerpo completo</span>
          <strong aria-live="polite">{isAdmin ? "Modo Admin · Ilimitado" : quota ? `Pruebas disponibles: ${remaining} / ${MAX_CLIENT_TRYON_ATTEMPTS}` : "Vista rápida"}</strong>
          {isAdmin && generation.engine && <small className="tryon-engine-badge" data-engine={generation.fallback ? "quick" : "vton"}>{generation.engine}</small>}
        </div>
        <div className={`studio-canvas${generatedPreview ? " studio-canvas-comparison" : ""}`}>
          {!photo && <div className="studio-empty"><Camera size={38} /><strong>Tu foto aparece aquí</strong><span>Incluye la cabeza y los dos pies.</span></div>}
          <canvas ref={canvas} hidden={!photo || Boolean(generatedPreview)} className={adjusting ? "draggable" : undefined} aria-label="Vista del conjunto sobre tu foto"
            onPointerDown={startDrag} onPointerMove={moveLayer} onLostPointerCapture={() => { drag.current = null; }} />
          {generatedPreview && photo && <div className="tryon-before-after" aria-label="Comparación antes y después del conjunto">
            <figure><Image src={photo.photo.src} alt="Foto antes de vestir el conjunto" width={photo.photo.naturalWidth} height={photo.photo.naturalHeight} unoptimized /><figcaption>Antes</figcaption></figure>
            <figure><canvas ref={aiCanvas} aria-label="Resultado después del Virtual Try-On y el acople facial" /><figcaption>Después</figcaption></figure>
          </div>}
        </div>
        <div className="studio-tip studio-preview-actions">
          <span>{generatedPreview ? "Vista generada" : "Arrastra la prenda activa para moverla. Las otras piezas conservan su posición."}</span>
          {generation.source && <button type="button" className="button button-muted" onClick={() => setLocalPreviewSource(generatedPreview ? generation.source ?? null : null)}>
            {generatedPreview ? "Ver ajuste local" : "Ver resultado generativo"}
          </button>}
        </div>
      </section>
      <div className="studio-controls">
        <section className="panel studio-step">
          <h2>Foto de cuerpo completo</h2>
          <p className="studio-photo-guidance" role="note">Sube una imagen con buena iluminación y evita el contraluz. Mantén visibles y nítidos la cabeza y los pies.</p>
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
                setManualRequest(null);
                setLocalPreviewSource(null);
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
          {generativeAvailable && selected.length > 0 && <div className="studio-generation">
            <label>
              <input type="checkbox" role="switch" checked={optedIn} disabled={!quota || !photo || busy || (atLimit && !optedIn)} onChange={(event) => {
                setManualRequest(null);
                setConsentPhoto(event.currentTarget.checked && photo ? photo.photo : null);
              }} />
              <span>Generación automática al cambiar prendas</span>
            </label>
            {!optedIn && !atLimit && <button type="button" className="button button-muted" disabled={!quota || !activeFrame || busy || generation.pending} onClick={() => {
              if (!photo) return;
              setManualRequest({ photo: photo.photo, idsKey });
              generation.retry();
            }}>Generar conjunto con IA</button>}
            <p role="status">{generation.pending ? "Preparando tu conjunto…" : generation.fallback ? "Ajuste rápido aplicado" : ""}</p>
          </div>}
          {atLimit && <p className="notice">Alcanzaste el límite de {MAX_CLIENT_TRYON_ATTEMPTS} pruebas.</p>}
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
