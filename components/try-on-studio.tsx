"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import { Camera, ImagePlus, RotateCcw, ScanLine, ShoppingBag, Sparkles } from "lucide-react";
import { formatCOP, mockCatalog, sizes, type Size } from "@/data/mockCatalog";
import { clamp, fitLimits, type Fit, type ManualFitKey } from "@/lib/tryon/fit";
import { CanvasTryOnService, validatePhoto, type TryOnComposition } from "@/lib/tryon/try-on-service";
import { supportsGenerativeTryOn } from "@/lib/tryon/generative";
import { useGenerativeTryOn } from "@/lib/tryon/use-generative-try-on";
import { bodyFitAI, defaultFit, type BodyFitResult, type BodyFitStatus } from "@/services/bodyFitAI";
import { availableStock, stockStatus, TRYON_LIMIT, useStore } from "@/store/useStore";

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
  "auto-fitted": "Prenda acoplada con IA. Puedes retocar el ajuste.",
  "partial-pose": "Se reconoció parte de la postura. Retoca el ajuste si lo necesitas.",
  "fallback-manual": "No se pudo completar el acople con IA. Puedes ajustar la posición inicial o reintentar.",
  "no-subject-detected": "No se detectó una persona con claridad. Ajusta la prenda a mano o elige otra foto.",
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
  const [localPreviewSource, setLocalPreviewSource] = useState<string | null>(null);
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
  const remaining = TRYON_LIMIT - state.attempts;
  const fitError = failure?.id === product?.id && failure?.photo === photo && failure?.revision === revision
    ? failure.message : "";
  const fitting = Boolean(photo && product && !fitError && (active ? active.revision !== revision : remaining > 0));
  const canGenerate = Boolean(generativeAvailable && product && supportsGenerativeTryOn(product));
  const optedIn = Boolean(photo && consentPhoto === photo.photo);
  const generation = useGenerativeTryOn(
    canGenerate && optedIn ? activeComposition?.photo : undefined,
    canGenerate && optedIn && activeComposition ? product?.id : undefined,
  );
  const generatedPreview = generation.source && localPreviewSource !== generation.source ? generation.source : undefined;

  useEffect(() => {
    if (!photo || !product) return;
    let cancelled = false;
    const previous = lastApplied.current;
    const sameComposition = previous?.photo === photo && previous.id === product.id;
    if (!sameComposition && useStore.getState().attempts >= TRYON_LIMIT) return;

    const request = { photo, id: product.id, revision };
    const compositionPending = sameComposition
      ? Promise.resolve(previous.composition) : service.compose(photo, product.overlay, product.localOverlayOutline ?? product.overlayOutline);
    void Promise.all([
      compositionPending,
      bodyFitAI.fit(photo.photo, product.fit, { retry: sameComposition && previous.revision !== revision }),
    ]).then(([composition, result]) => {
      if (cancelled || (!product.previewOnly && stockStatus(availableStock(useStore.getState(), product)).tone === "out")) return;
      if (!sameComposition && !useStore.getState().consumeAttempt()) return;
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
    if (composition && canvas.current) service.draw(canvas.current, composition, fit);
  }, [activeComposition, photo, fit]);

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
        <p>Sube una foto y elige una prenda. MediaPipe ajusta la posición en tu dispositivo. Activa Hugging Face para ver una versión generada de las prendas de torso.</p>
      </div>
      <div className="tryon-grid">
        <section className="studio-view" aria-label="Vista previa del probador">
          <div className="studio-view-top"><span><ScanLine size={17} /> Vista previa</span><strong aria-live="polite">{remaining}/{TRYON_LIMIT} pruebas gratuitas disponibles</strong></div>
          <div className="studio-canvas">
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
            {generatedPreview && photo && <Image src={generatedPreview} alt="Resultado generado con la prenda seleccionada" width={photo.photo.naturalWidth} height={photo.photo.naturalHeight} unoptimized />}
          </div>
          {activeComposition && <div className="studio-tip studio-preview-actions">
            <span>{generatedPreview ? "Resultado generativo de IDM-VTON" : "Arrastra la prenda para moverla o usa los ajustes."}</span>
            {generation.source && <button type="button" className="button button-muted" onClick={() => setLocalPreviewSource(generatedPreview ? generation.source ?? null : null)}>
              {generatedPreview ? "Ver ajuste local" : "Ver resultado generativo"}
            </button>}
          </div>}
        </section>
        <div className="studio-controls">
          <section className="panel studio-step">
            <h2><span>01</span> Elige una foto</h2>
            <p>JPG, PNG o WebP · hasta 10 MB</p>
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
                  <select aria-labelledby="tryon-product-label" value={selected.product.id} disabled={busy || (remaining === 0 && !!active)} onChange={(event) => { setProductId(event.target.value); setSize(null); setError(""); }}>
                    {catalog.map(({ product }) => <option key={product.id} value={product.id}>{product.name}</option>)}
                  </select>
                </label>
                <div className="studio-selection"><Image src={selected.product.overlay} alt="" width={61} height={56} unoptimized /><div><strong>{selected.product.collection}</strong><span>{selected.product.previewOnly ? "Foto real · Prueba virtual" : formatCOP(selected.product.price)}</span></div></div>
                <div className="studio-generation">
                  <label>
                    <input type="checkbox" checked={optedIn} aria-describedby="hugging-face-help" disabled={!canGenerate || !photo || busy} onChange={(event) => setConsentPhoto(event.currentTarget.checked && photo ? photo.photo : null)} />
                    <span>Activar IA de Hugging Face</span>
                  </label>
                  <p id="hugging-face-help">IDM-VTON recrea la prenda sobre tu torso y adapta su apariencia a tu postura. Marca la casilla para enviar esta foto a Hugging Face. Con la casilla marcada, el probador genera automáticamente al elegir otra prenda compatible.</p>
                  {!generativeAvailable ? <p>Hugging Face no está configurado en este servidor.</p> : !canGenerate ? <p>MediaPipe detecta el rostro y ajusta la gorra en el dispositivo.</p> : !photo ? <p>Primero carga una foto o elige la de muestra.</p> : <p>Demostración de uso no comercial.</p>}
                  <p role="status">{generation.pending ? "En cola o generando con IDM-VTON. El ajuste local sigue disponible." : generation.error || (generation.source ? "Resultado generativo listo." : "")}</p>
                  {generation.error && <button type="button" className="button button-muted" onClick={generation.retry}>Reintentar generación</button>}
                </div>
                <div className="fit-feedback" role="status" aria-atomic="true" data-fit-state={fitting ? "fitting" : active?.result.status}>
                  {fitting ? "Acoplando prenda con IA…" : fitError || (
                    active ? fitMessages[active.result.status] : remaining === 0 ? "Usaste las cinco pruebas gratuitas de esta sesión." : "Elige una foto para comenzar."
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
