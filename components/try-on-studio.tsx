"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Camera, ImagePlus, LoaderCircle, RotateCcw, ScanLine, ShoppingBag, Sparkles } from "lucide-react";
import { formatCOP, mockCatalog, sizes, type Product, type Size } from "@/data/mockCatalog";
import { clamp, fitLimits, type Fit, type ManualFitKey } from "@/lib/tryon/fit";
import { CanvasTryOnService, validatePhoto, type TryOnComposition, type TryOnLayer } from "@/lib/tryon/try-on-service";
import { supportsGenerativeTryOn, tryOnSlot } from "@/lib/tryon/generative";
import { useGenerativeTryOn, useTryOnQuota } from "@/lib/tryon/use-generative-try-on";
import { MAX_CLIENT_TRYON_ATTEMPTS } from "@/lib/tryon/quota";
import { bodyFitAI, defaultFit, type BodyFitResult, type BodyFitStatus } from "@/services/bodyFitAI";
import { availableStock, stockStatus, useStore } from "@/store/useStore";
import { TryOnCamera } from "./try-on-camera";

const service = new CanvasTryOnService();
const outfitSlots = [{ id: "torso", label: "Torso" }, { id: "legs", label: "Piernas" }, { id: "head", label: "Cabeza" }] as const;
type OutfitSlot = (typeof outfitSlots)[number]["id"];

function subscribeToConnection(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

const adjustments: { key: ManualFitKey; label: string; suffix: string }[] = [
  { key: "scale", label: "Tamaño", suffix: "%" },
  { key: "x", label: "Posición horizontal", suffix: "%" },
  { key: "y", label: "Posición vertical", suffix: "%" },
  { key: "rotation", label: "Rotación", suffix: "°" },
  { key: "opacity", label: "Opacidad", suffix: "%" },
];

const fitMessages: Record<BodyFitStatus, string> = {
  "auto-fitted": "Prenda ajustada. Puedes retocar la posición.",
  "partial-pose": "Puedes retocar la posición de la prenda.",
  "fallback-manual": "Ajusta la prenda a mano o inténtalo de nuevo.",
  "no-subject-detected": "Prueba con una foto donde se vea mejor la zona que quieres vestir.",
};

type FitRequest = { photo: TryOnComposition; id: string; revision: number };
type AppliedFit = FitRequest & { composition: TryOnComposition; result: BodyFitResult };
type FitFailure = FitRequest & { message: string };

export function TryOnStudio({ initialProduct, generativeAvailable, outfit = false }: { initialProduct?: string; generativeAvailable: boolean; outfit?: boolean }) {
  const state = useStore();
  const [productId, setProductId] = useState(initialProduct);
  const [size, setSize] = useState<{ id: string; value: Size } | null>(null);
  const [photo, setPhoto] = useState<TryOnComposition | null>(null);
  const [applied, setApplied] = useState<AppliedFit | null>(null);
  const [failure, setFailure] = useState<FitFailure | null>(null);
  const [revision, setRevision] = useState(0);
  const [fit, setFit] = useState<Fit>(() => defaultFit());
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState("");
  const [pieces, setPieces] = useState<Partial<Record<OutfitSlot, string>>>({});
  const [manualRequest, setManualRequest] = useState<{ photo: HTMLImageElement; ids: string }>();
  const [headPreview, setHeadPreview] = useState<{ source: string; id: string; layer: TryOnLayer }>();
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);
  const { quota, refreshQuota } = useTryOnQuota();
  const gallery = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const beforeCanvas = useRef<HTMLCanvasElement>(null);
  const resultCanvas = useRef<HTMLCanvasElement>(null);
  const lastApplied = useRef<AppliedFit | null>(null);
  const drag = useRef<{ pointer: number; clientX: number; clientY: number; x: number; y: number }>(null);

  const catalog = useMemo(() => mockCatalog.map((product) => ({ product, stock: availableStock(state, product) }))
    .filter(({ stock }) => stockStatus(stock).tone !== "out"), [state]);
  const selected = catalog.find(({ product }) => product.id === productId) ?? catalog[0];
  const product = state.ready && !outfit ? selected?.product : undefined;
  const singleHead = product?.fit.category === "HEADWEAR" ? product : undefined;
  const torso = catalog.find(({ product }) => product.id === pieces.torso)?.product;
  const legs = catalog.find(({ product }) => product.id === pieces.legs)?.product;
  const head = catalog.find(({ product }) => product.id === pieces.head)?.product;
  const samplePhoto = outfit || product?.fit.category === "LOWER_BODY"
    ? "/media/crema-modelo-cuerpo-completo.webp" : "/media/crema-modelo.webp";
  const activeSize = size && selected?.product.id === size.id && (selected.stock[size.value] ?? 0) > 0 ? size.value : null;
  const active = applied?.id === product?.id && applied?.photo === photo ? applied : null;
  const activeComposition = active?.result.eyes ? active.composition : undefined;
  const atLimit = quota?.remaining === 0;
  const isAdmin = quota?.role === "ADMIN";
  const fitError = failure?.id === product?.id && failure?.photo === photo && failure?.revision === revision
    ? failure.message : "";
  const fitting = Boolean(photo && singleHead && !fitError && (!active || active.revision !== revision));
  const ids = outfit ? [torso?.id, legs?.id].filter(Boolean).join("|") : product && supportsGenerativeTryOn(product) ? product.id : "";
  const canGenerate = generativeAvailable && Boolean(ids);
  const requested = canGenerate && photo && manualRequest?.photo === photo.photo && manualRequest.ids === ids;
  const generation = useGenerativeTryOn(
    requested ? photo?.photo : undefined,
    ids,
    refreshQuota,
  );
  const generatedPreview = generation.source;
  const useLocalBody = !generatedPreview && (!requested || generation.pending || !generativeAvailable || !online || generation.unavailable || generation.failed);
  const localTorso = useLocalBody ? torso : undefined;
  const localLegs = useLocalBody ? legs : undefined;
  const localSingle = useLocalBody && product && supportsGenerativeTryOn(product) ? product : undefined;
  const selectedPieces = outfit
    ? [{ label: "Torso", product: torso }, { label: "Piernas", product: legs }, { label: "Cabeza", product: head }]
    : [{ label: "Prenda", product }];
  const fittedHead = generatedPreview && head && headPreview?.source === generatedPreview && headPreview.id === head.id
    ? headPreview.layer : undefined;

  useEffect(() => {
    if (!photo || !singleHead) return;
    let cancelled = false;
    const previous = lastApplied.current;
    const sameComposition = previous?.photo === photo && previous.id === singleHead.id;
    const request = { photo, id: singleHead.id, revision };
    const compositionPending = sameComposition ? Promise.resolve(previous.composition) : service.compose(photo, singleHead.overlay, singleHead.overlayOutline);
    void Promise.all([
      compositionPending,
      bodyFitAI.fit(photo.photo, singleHead.fit, { retry: sameComposition && previous.revision !== revision }),
    ]).then(([composition, result]) => {
      if (cancelled || stockStatus(availableStock(useStore.getState(), singleHead)).tone === "out") return;
      const next = { ...request, composition, result };
      lastApplied.current = next;
      setFit(result.fit);
      setApplied(next);
    }).catch(() => {
      if (!cancelled) setFailure({ ...request, message: "No se pudo cargar la prenda. Inténtalo de nuevo." });
    });
    return () => { cancelled = true; };
  }, [photo, singleHead, revision]);

  useEffect(() => {
    if (!photo || !canvas.current) return;
    if (singleHead) {
      service.draw(canvas.current, activeComposition ?? photo, fit, active?.result.eyes);
      return;
    }
    let cancelled = false;
    service.drawLayers(canvas.current, photo.photo, []);
    const products = [localLegs, localTorso, localSingle, head].filter((piece): piece is Product => Boolean(piece));
    if (!products.length) return;
    const layers = products.map(async (piece): Promise<TryOnLayer | undefined> => {
      const [composition, result] = await Promise.all([
        service.compose(photo, piece.overlay, piece.overlayOutline),
        bodyFitAI.fit(photo.photo, piece.fit),
      ]);
      const fitted = tryOnSlot(piece) === "head" ? Boolean(result.eyes)
        : result.status === "auto-fitted" || result.status === "partial-pose";
      if (fitted) return { composition, fit: result.fit, eyes: result.eyes };
    });
    void Promise.allSettled(layers).then((results) => {
      if (cancelled || !canvas.current) return;
      const visibleLayers = results.flatMap((result) => result.status === "fulfilled" && result.value ? [result.value] : []);
      service.drawLayers(canvas.current, photo.photo, visibleLayers);
    });
    return () => { cancelled = true; };
  }, [photo, singleHead, activeComposition, active, fit, localLegs, localTorso, localSingle, head]);

  useEffect(() => {
    if (generatedPreview && photo && beforeCanvas.current) service.drawLayers(beforeCanvas.current, photo.photo, []);
  }, [generatedPreview, photo]);

  useEffect(() => {
    if (!generatedPreview || !head) return;
    let cancelled = false;
    void service.loadPhoto(generatedPreview).then(async (generated) => {
      const [composition, result] = await Promise.all([
        service.compose(generated, head.overlay, head.overlayOutline),
        bodyFitAI.fit(generated.photo, head.fit),
      ]);
      if (!cancelled && result.status === "auto-fitted" && result.eyes) {
        setHeadPreview({ source: generatedPreview, id: head.id, layer: { composition, fit: result.fit, eyes: result.eyes } });
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [generatedPreview, head]);

  useEffect(() => {
    if (fittedHead && resultCanvas.current) service.drawLayers(resultCanvas.current, fittedHead.composition.photo, [fittedHead]);
  }, [fittedHead]);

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
      setManualRequest(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo abrir la foto.");
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setBusy(false);
    }
  }

  function startGeneration() {
    if (!photo || !quota || !online || atLimit || generation.pending) return;
    setManualRequest({ photo: photo.photo, ids });
    generation.generate();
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
        <h1 id="tryon-heading">{outfit ? "ARMA TU CONJUNTO" : "PÓNTELA"}<span>.</span></h1>
        <p>{outfit ? "Usa una foto de cuerpo completo y elige las piezas del conjunto." : "Usa una foto con la zona que quieres vestir visible."}</p>
      </div>
      <nav className="studio-actions studio-modes" aria-label="Modo del probador">
        <Link href="/probador" className={`button ${outfit ? "button-muted" : "button-primary"}`} aria-current={outfit ? undefined : "page"}>Probar prenda</Link>
        <Link href="/probador/conjunto" className={`button ${outfit ? "button-primary" : "button-muted"}`} aria-current={outfit ? "page" : undefined}>Armar conjunto</Link>
      </nav>
      <div className="tryon-grid">
        <section className="studio-view" aria-label="Vista previa del probador">
          <div className="studio-view-top">
            <span><ScanLine size={17} /> Vista previa</span>
            <strong aria-live="polite">{isAdmin ? "Admin · Ilimitado" : quota ? `${quota.remaining} de ${MAX_CLIENT_TRYON_ATTEMPTS} generaciones disponibles` : "Vista rápida"}</strong>
          </div>
          <div className={`studio-canvas${generatedPreview ? " studio-canvas-comparison" : ""}`}>
            {!photo && <div className="studio-empty"><Camera size={43} strokeWidth={1.25} /><strong>Tu foto aparece aquí</strong><span>Usa una foto nítida con la zona que quieres vestir visible.</span></div>}
            <canvas
              ref={canvas}
              hidden={!photo || Boolean(generatedPreview)}
              className={activeComposition ? "draggable" : ""}
              aria-label={activeComposition || head || localSingle || localTorso || localLegs ? "Vista local sobre la foto" : "Foto original"}
              onPointerDown={startDrag}
              onPointerMove={positionGarment}
              onLostPointerCapture={() => { drag.current = null; }}
            />
            {generatedPreview && photo && <div className="studio-comparison" aria-label="Comparador antes y después">
              <figure>
                <canvas ref={beforeCanvas} aria-label="Foto original antes de la prueba" />
                <figcaption>Antes</figcaption>
              </figure>
              <figure>
                {!fittedHead && <Image src={generatedPreview} alt={outfit ? "Resultado del conjunto" : "Resultado de la prenda"} width={photo.photo.naturalWidth} height={photo.photo.naturalHeight} unoptimized />}
                <canvas ref={resultCanvas} hidden={!fittedHead} aria-label="Resultado del conjunto con accesorio" />
                <figcaption>Después</figcaption>
              </figure>
            </div>}
          </div>
          {selectedPieces.some((piece) => piece.product) && <ul className="studio-selected-pieces" aria-label="Prendas seleccionadas">
            {selectedPieces.map(({ label, product: piece }) => piece && (
              <li className="studio-selection" key={label}>
                <Image src={piece.overlay} alt="" width={72} height={68} unoptimized />
                <div>
                  {outfit && <span>{label}</span>}
                  <strong>{piece.name}</strong>
                  {!outfit && <span>{formatCOP(piece.price)}</span>}
                </div>
              </li>
            ))}
          </ul>}
          {activeComposition && <p className="studio-tip">Arrastra el accesorio para retocar su posición.</p>}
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
            <div className="studio-actions">
              <button type="button" disabled={busy} className="button button-muted" onClick={() => gallery.current?.click()}><ImagePlus size={16} /> Galería</button>
              <button type="button" disabled={busy} className="button button-muted" onClick={() => setCameraOpen(true)}><Camera size={16} /> Cámara</button>
              <button type="button" disabled={busy} className="button button-outline" onClick={() => { void selectPhoto(); }}>Usar foto de modelo de prueba</button>
            </div>
          </section>
          <section className="panel studio-step">
            <h2><span>02</span> {outfit ? "Elige las prendas" : "Prueba una prenda"}</h2>
            {outfit ? outfitSlots.map(({ id, label }) => (
              <label key={id} className="field"><span>{label}</span>
                <select disabled={busy || !state.ready} value={pieces[id] ?? ""} onChange={(event) => {
                  const value = event.currentTarget.value || undefined;
                  setPieces((current) => ({ ...current, [id]: value }));
                  if (id !== "head") setManualRequest(undefined);
                }}>
                  <option value="">Sin prenda</option>
                  {catalog.filter(({ product }) => tryOnSlot(product) === id).map(({ product }) => <option key={product.id} value={product.id}>{product.name}</option>)}
                </select>
              </label>
            )) : state.ready && selected ? (
              <>
                <label className="field"><span>Prenda con stock</span>
                  <select value={selected.product.id} disabled={busy} onChange={(event) => { setProductId(event.target.value); setSize(null); setManualRequest(undefined); setError(""); }}>
                    {catalog.map(({ product }) => <option key={product.id} value={product.id}>{product.name}</option>)}
                  </select>
                </label>
                {singleHead && <div className="fit-feedback" role="status" aria-atomic="true" data-fit-state={fitting ? "fitting" : active?.result.status}>
                  {fitting ? "Ajustando prenda…" : fitError || (
                    active ? fitMessages[active.result.eyes ? active.result.status : "no-subject-detected"] : "Elige una foto para comenzar."
                  )}
                </div>}
                {(active || fitError) && <button type="button" className="button button-outline full" disabled={busy || fitting} onClick={() => setRevision((value) => value + 1)}><Sparkles size={16} /> Reajustar prenda</button>}
                {active && activeComposition && <div className="fit-controls">
                  <button type="button" className="button button-muted fit-reset" disabled={fitting} onClick={() => setFit(active.result.fit)}><RotateCcw size={14} /> Restablecer ajuste</button>
                  {adjustments.map(({ key, label, suffix }) => (
                    <label key={key} htmlFor={`fit-${key}`}>
                      <span>{label}<span className="fit-value" aria-hidden="true">{fit[key]}{suffix}</span></span>
                      <input id={`fit-${key}`} type="range" min={fitLimits[key][0]} max={fitLimits[key][1]} value={fit[key]} disabled={fitting} aria-valuetext={`${fit[key]}${suffix}`} onChange={(event) => setFit({ ...fit, [key]: event.currentTarget.valueAsNumber })} />
                    </label>
                  ))}
                </div>}
              </>
            ) : <p>{state.ready ? "No hay prendas disponibles para probar." : "Cargando inventario…"}</p>}
            {(head || product?.fit.category === "HEADWEAR") && <p>El accesorio se ajusta al rostro en tu dispositivo.</p>}
            {canGenerate && online && !atLimit && <div className="studio-generation">
              <p id="tryon-photo-use">Al generar, tu foto se procesa en línea.</p>
              <button type="button" className="button button-primary" aria-describedby="tryon-photo-use" disabled={!photo || !quota || busy || generation.pending} onClick={startGeneration}>
                {outfit && torso && legs ? "Generar conjunto con IA" : "Probar con IA"}
              </button>
              <p role="status" className={generation.pending ? "studio-processing" : undefined}>
                {generation.pending && <LoaderCircle size={16} aria-hidden="true" />}
                {generation.pending ? "Procesando tu prueba…" : generation.failed
                  ? generation.unavailable ? "IA no disponible. Puedes revisar la selección y la vista local." : "No se pudo generar la prueba. Inténtalo de nuevo."
                  : ""}
              </p>
            </div>}
            {ids && (!generativeAvailable || !online) && <p role="status">IA no disponible. Puedes revisar la selección y la vista local.</p>}
            {atLimit && <p className="notice">Usaste tus cinco generaciones. Puedes seguir viendo las prendas del catálogo.</p>}
            {isAdmin ? <form action="/api/try-on/admin" method="post">
              <button type="submit" name="action" value="logout" className="button button-muted">Salir del modo Admin</button>
            </form> : quota && <Link href="/admin/acceso-probador" className="button button-muted">Acceso Admin</Link>}
          </section>
          {!outfit && <section className="panel studio-step">
            <h2><span>03</span> Escoge tu talla</h2>
            <div className="size-picker" aria-label="Tallas disponibles">
              {state.ready && selected && sizes.filter((value) => (selected.stock[value] ?? 0) > 0).map((value) => <button type="button" key={value} aria-pressed={value === activeSize} onClick={() => { setSize({ id: selected.product.id, value }); setError(""); }}>{value}</button>)}
            </div>
            <button type="button" className="button button-primary full" disabled={!activeSize || busy} onClick={() => {
              if (!selected || !activeSize) return;
              const result = useStore.getState().addItem(selected.product.id, activeSize);
              setError(result.ok ? "" : result.message);
            }}><ShoppingBag size={16} /> Agregar al Carrito desde el Probador</button>
          </section>}
          {error && <p role="alert" className="notice form-error">{error}</p>}
        </div>
      </div>
      {cameraOpen && <TryOnCamera onClose={() => setCameraOpen(false)} onPhoto={(file) => { void selectPhoto(file); }} />}
    </section>
  );
}
