"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Camera, ImagePlus, LoaderCircle, RotateCcw, ScanLine, ShoppingBag, Sparkles } from "lucide-react";
import { formatCOP, mockCatalog, sizes, type Size } from "@/data/mockCatalog";
import { clamp, fitLimits, type Fit, type ManualFitKey } from "@/lib/tryon/fit";
import { CanvasTryOnService, validatePhoto, type TryOnComposition } from "@/lib/tryon/try-on-service";
import { supportsGenerativeTryOn } from "@/lib/tryon/generative";
import { MAX_CLIENT_TRYON_ATTEMPTS } from "@/lib/tryon/quota";
import { useGenerativeTryOn, useTryOnQuota } from "@/lib/tryon/use-generative-try-on";
import { bodyFitAI, defaultFit, type BodyFitResult, type BodyFitStatus } from "@/services/bodyFitAI";
import { availableStock, stockStatus, useStore } from "@/store/useStore";
import { OutfitLinks } from "./outfits/outfit-links";

const service = new CanvasTryOnService();
const samplePhoto = "/media/crema-modelo.webp";

const adjustments: { key: ManualFitKey; label: string; suffix: string }[] = [
  { key: "scale", label: "Tamaño", suffix: "%" },
  { key: "x", label: "Posición horizontal", suffix: "%" },
  { key: "y", label: "Posición vertical", suffix: "%" },
  { key: "rotation", label: "Rotación", suffix: "°" },
  { key: "opacity", label: "Opacidad", suffix: "%" },
];

const fitMessages: Record<BodyFitStatus, string> = {
  "auto-fitted": "Prenda ajustada",
  "partial-pose": "Ajuste rápido aplicado",
  "fallback-manual": "Ajuste rápido aplicado",
  "no-subject-detected": "Ajuste rápido aplicado",
};

type FitRequest = { photo: TryOnComposition; id: string; revision: number };
type AppliedFit = FitRequest & { composition: TryOnComposition; result: BodyFitResult };
type FitFailure = FitRequest & { message: string };

export function TryOnStudio({ initialProduct, generativeAvailable }: { initialProduct?: string; generativeAvailable: boolean }) {
  const state = useStore();
  const [productId, setProductId] = useState(initialProduct);
  const [size, setSize] = useState<{ id: string; value: Size } | null>(null);
  const [photo, setPhoto] = useState<TryOnComposition | null>(null);
  const [applied, setApplied] = useState<AppliedFit | null>(null);
  const [failure, setFailure] = useState<FitFailure | null>(null);
  const [revision, setRevision] = useState(0);
  const [fit, setFit] = useState<Fit>(() => defaultFit());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [consentPhoto, setConsentPhoto] = useState<HTMLImageElement | null>(null);
  const [manualRequest, setManualRequest] = useState<{ photo: HTMLImageElement; productId: string } | null>(null);
  const [localPreviewSource, setLocalPreviewSource] = useState<string | null>(null);
  const { quota, refreshQuota } = useTryOnQuota();
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lastApplied = useRef<AppliedFit | null>(null);
  const drag = useRef<{ pointer: number; clientX: number; clientY: number; x: number; y: number }>(null);

  const catalog = useMemo(() => mockCatalog.map((product) => ({ product, stock: availableStock(state, product) }))
    .filter(({ product, stock }) => product.previewOnly || stockStatus(stock).tone !== "out"), [state]);
  const selected = catalog.find(({ product }) => product.id === productId) ?? catalog[0];
  const product = state.ready ? selected?.product : undefined;
  const activeSize = size && selected?.product.id === size.id && (selected.stock[size.value] ?? 0) > 0 ? size.value : null;
  const active = applied?.id === product?.id && applied?.photo === photo ? applied : null;
  const activeComposition = active?.composition;
  const isAdmin = quota?.role === "ADMIN";
  const remaining = quota?.role === "CLIENTE" ? quota.remaining : Infinity;
  const atLimit = remaining === 0;
  const fitError = failure?.id === product?.id && failure?.photo === photo && failure?.revision === revision
    ? failure.message : "";
  const fitting = Boolean(photo && product && !fitError && (!active || active.revision !== revision));
  const canGenerate = Boolean(generativeAvailable && product && supportsGenerativeTryOn(product));
  const optedIn = Boolean(photo && consentPhoto === photo.photo);
  const manuallyRequested = photo && manualRequest?.photo === photo.photo && manualRequest.productId === product?.id;
  const shouldGenerate = canGenerate && !!quota && (optedIn || manuallyRequested);
  const generation = useGenerativeTryOn(
    shouldGenerate ? activeComposition?.photo : undefined,
    shouldGenerate && activeComposition && product ? [product.id] : undefined,
    remaining, refreshQuota,
  );
  const generatedPreview = generation.source && localPreviewSource !== generation.source ? generation.source : undefined;

  useEffect(() => {
    if (!photo || !product) return;
    let cancelled = false;
    const previous = lastApplied.current;
    const sameComposition = previous?.photo === photo && previous.id === product.id;

    const request = { photo, id: product.id, revision };
    const compositionPending = sameComposition
      ? Promise.resolve(previous.composition) : service.compose(photo, product.overlay, product.localOverlayOutline ?? product.overlayOutline);
    void Promise.all([
      compositionPending,
      bodyFitAI.fit(photo.photo, product.fit, { retry: sameComposition && previous.revision !== revision }),
    ]).then(([composition, result]) => {
      if (cancelled || (!product.previewOnly && stockStatus(availableStock(useStore.getState(), product)).tone === "out")) return;
      const next = { ...request, composition, result };
      lastApplied.current = next;
      setFit(result.fit);
      setApplied(next);
    }).catch(() => {
      if (!cancelled) setFailure({ ...request, message: "No se pudo cargar la prenda. Inténtalo de nuevo." });
    });
    return () => { cancelled = true; };
  }, [photo, product, revision]);

  useEffect(() => {
    const composition = activeComposition ?? photo;
    if (composition && canvas.current) service.draw(canvas.current, composition, fit, active?.result.eyes);
  }, [activeComposition, photo, fit, active]);

  async function selectPhoto(file?: File) {
    if (!file && photo?.photo.src === new URL(samplePhoto, window.location.origin).href) return;
    setBusy(true);
    setError("");
    let objectUrl: string | undefined;
    try {
      if (file) {
        await validatePhoto(file);
        objectUrl = URL.createObjectURL(file);
      }
      const nextPhoto = await service.loadPhoto(objectUrl ?? samplePhoto);
      setPhoto(nextPhoto);
      setApplied(null);
      setManualRequest(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo abrir la foto.");
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setBusy(false);
    }
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (!activeComposition || fitting || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: fit.x, y: fit.y };
  }

  function positionGarment(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    const start = drag.current;
    const bounds = event.currentTarget.getBoundingClientRect();
    setFit((current) => ({
      ...current,
      x: Math.round(clamp(start.x + 100 * (event.clientX - start.clientX) / bounds.width, ...fitLimits.x)),
      y: Math.round(clamp(start.y + 100 * (event.clientY - start.clientY) / bounds.height, ...fitLimits.y)),
    }));
  }

  return (
    <section className="wrap page-section tryon" aria-labelledby="tryon-heading">
      <div className="page-heading">
        <p className="eyebrow">Probador virtual · Beta</p>
        <h1 id="tryon-heading">PÓNTELA<span>.</span></h1>
        <p>Sube una foto y elige qué te quieres probar.</p>
      </div>
      <OutfitLinks current="/probador" />
      <div className="tryon-grid">
        <section className="studio-view" aria-label="Vista previa del probador">
          <div className="studio-view-top"><span><ScanLine size={17} /> Vista previa</span>
            <strong aria-live="polite">{isAdmin ? "Modo Admin · Ilimitado" : quota ? `Pruebas disponibles: ${remaining} / ${MAX_CLIENT_TRYON_ATTEMPTS}` : "Vista rápida"}</strong>
            {isAdmin && generation.engine && <small className="tryon-engine-badge" data-engine={generation.fallback ? "quick" : "vton"}>{generation.engine}</small>}
          </div>
          <div className={`studio-canvas${generatedPreview ? " studio-canvas-comparison" : ""}`}>
            {!photo && <div className="studio-empty"><Camera size={43} strokeWidth={1.25} /><strong>Tu foto aparece aquí</strong><span>Usa una foto nítida con la zona que quieres vestir visible.</span></div>}
            <canvas
              ref={canvas}
              hidden={!photo || Boolean(generatedPreview)}
              className={activeComposition ? "draggable" : ""}
              aria-label="Composición de la prenda sobre la foto"
              onPointerDown={startDrag}
              onPointerMove={positionGarment}
              onLostPointerCapture={() => { drag.current = null; }}
            />
            {generatedPreview && photo && <div className="tryon-before-after" aria-label="Comparación antes y después">
              <figure><Image src={photo.photo.src} alt="Foto antes de vestir la prenda" width={photo.photo.naturalWidth} height={photo.photo.naturalHeight} unoptimized /><figcaption>Antes</figcaption></figure>
              <figure><Image src={generatedPreview} alt="Resultado después del Virtual Try-On" width={photo.photo.naturalWidth} height={photo.photo.naturalHeight} unoptimized /><figcaption>Después</figcaption></figure>
            </div>}
          </div>
          {activeComposition && <div className="studio-tip studio-preview-actions">
            <span>{generatedPreview ? "Vista generada" : "Arrastra la prenda para ajustar la posición."}</span>
            {generation.source && <button type="button" className="button button-muted" onClick={() => setLocalPreviewSource(generatedPreview ? generation.source ?? null : null)}>
              {generatedPreview ? "Ver ajuste local" : "Ver resultado generativo"}
            </button>}
          </div>}
        </section>
        <div className="studio-controls">
          <section className="panel studio-step">
            <h2><span>01</span> Elige una foto</h2>
            <p>JPG, PNG o WebP · hasta 10 MB</p>
            <p className="studio-photo-guidance" role="note">Sube una imagen con buena iluminación y evita el contraluz. Asegúrate de que la zona que quieres vestir se vea nítida.</p>
            <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Foto desde galería" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void selectPhoto(file);
            }} />
            <input ref={camera} type="file" accept="image/jpeg,image/png,image/webp" capture="user" hidden aria-label="Foto desde cámara" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void selectPhoto(file);
            }} />
            <div className="studio-actions">
              <button type="button" disabled={busy} className="button button-muted" onClick={() => gallery.current?.click()}><ImagePlus size={16} /> Galería</button>
              <button type="button" disabled={busy} className="button button-muted" onClick={() => camera.current?.click()}><Camera size={16} /> Cámara</button>
              <button type="button" disabled={busy} className="button button-outline" onClick={() => { void selectPhoto(); }}>Usar foto de modelo de prueba</button>
            </div>
          </section>
          <section className="panel studio-step">
            <h2><span>02</span> Prueba una prenda</h2>
            {state.ready && selected ? (
              <>
                <label className="field"><span id="tryon-product-label">Elige una prenda</span>
                  <select aria-labelledby="tryon-product-label" value={selected.product.id} disabled={busy} onChange={(event) => { setProductId(event.target.value); setSize(null); setManualRequest(null); setError(""); }}>
                    {catalog.map(({ product }) => <option key={product.id} value={product.id}>{product.name}</option>)}
                  </select>
                </label>
                <div className="studio-selection"><Image src={selected.product.overlay} alt="" width={61} height={56} unoptimized /><div><strong>{selected.product.collection}</strong><span>{selected.product.previewOnly ? "Foto real · Prueba virtual" : formatCOP(selected.product.price)}</span></div></div>
                {canGenerate && <div className="studio-generation">
                  <label>
                    <input type="checkbox" role="switch" checked={optedIn} aria-describedby="tryon-photo-use" disabled={!quota || !photo || busy || (atLimit && !optedIn)} onChange={(event) => {
                      setManualRequest(null);
                      setConsentPhoto(event.currentTarget.checked && photo ? photo.photo : null);
                    }} />
                    <span>Generación automática al cambiar prenda</span>
                  </label>
                  <p id="tryon-photo-use">Al generar, tu foto se procesa en línea.</p>
                  {!optedIn && !atLimit && <button type="button" className="button button-muted" disabled={!quota || !activeComposition || busy || generation.pending} onClick={() => {
                    if (!photo) return;
                    setManualRequest({ photo: photo.photo, productId: selected.product.id });
                    generation.retry();
                  }}>Generar vista</button>}
                  <p role="status" className={generation.pending ? "studio-processing" : undefined}>
                    {generation.pending && <LoaderCircle size={16} aria-hidden="true" />}
                    {generation.pending ? "Procesando tu prueba…" : generation.fallback ? "Ajuste rápido aplicado" : ""}
                  </p>
                </div>}
                {atLimit ? <div className="notice studio-quota-limit">
                  <p>Alcanzaste el límite de {MAX_CLIENT_TRYON_ATTEMPTS} pruebas.</p>
                  <Link href="/#tienda" className="button button-primary">Ver catálogo</Link>
                  <Link href="/admin/acceso-probador" className="button button-muted">Acceso Admin</Link>
                </div> : isAdmin && <form action="/api/try-on/admin" method="post">
                  <button type="submit" name="action" value="logout" className="button button-muted">Salir del modo Admin</button>
                </form>}
                <div className="fit-feedback" role="status" aria-atomic="true" data-fit-state={fitting ? "fitting" : active?.result.status}>
                  {fitting ? "Ajustando prenda…" : fitError || (
                    active ? fitMessages[active.result.status] : "Elige una foto para comenzar."
                  )}
                </div>
                {(active || fitError) && <button type="button" className="button button-outline full" disabled={busy || fitting} onClick={() => setRevision((value) => value + 1)}><Sparkles size={16} /> Re-acoplar con IA</button>}
                {active && <div className="fit-controls">
                  <button type="button" className="button button-muted fit-reset" disabled={fitting} onClick={() => { setFit(active.result.fit); setLocalPreviewSource(generation.source ?? null); }}><RotateCcw size={14} /> Restablecer ajuste</button>
                  {adjustments.map(({ key, label, suffix }) => (
                    <label key={key} htmlFor={`fit-${key}`}>
                      <span>{label}<span className="fit-value" aria-hidden="true">{fit[key]}{suffix}</span></span>
                      <input id={`fit-${key}`} type="range" min={fitLimits[key][0]} max={fitLimits[key][1]} value={fit[key]} disabled={fitting} aria-valuetext={`${fit[key]}${suffix}`} onChange={(event) => { setFit({ ...fit, [key]: event.currentTarget.valueAsNumber }); setLocalPreviewSource(generation.source ?? null); }} />
                    </label>
                  ))}
                </div>}
              </>
            ) : <p>{state.ready ? "No hay prendas disponibles para probar." : "Cargando inventario…"}</p>}
          </section>
          {product && !product.previewOnly && <section className="panel studio-step">
            <h2><span>03</span> Escoge tu talla</h2>
            <div className="size-picker" aria-label="Tallas disponibles">
              {state.ready && selected && sizes.filter((value) => (selected.stock[value] ?? 0) > 0).map((value) => <button type="button" key={value} aria-pressed={value === activeSize} onClick={() => { setSize({ id: selected.product.id, value }); setError(""); }}>{value}</button>)}
            </div>
            <button type="button" className="button button-primary full" disabled={!activeComposition || !activeSize || busy || fitting} onClick={() => {
              if (!selected || !activeSize) return;
              const result = useStore.getState().addItem(selected.product.id, activeSize);
              setError(result.ok ? "" : result.message);
            }}><ShoppingBag size={16} /> Agregar al Carrito desde el Probador</button>
          </section>}
          {error && <p role="alert" className="notice form-error">{error}</p>}
        </div>
      </div>
    </section>
  );
}
