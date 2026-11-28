import type { FaceLandmarker, NormalizedLandmark, PoseLandmarker } from "@mediapipe/tasks-vision";
import { clamp, fitLimits, type Fit, type GarmentProfile, type JointChain, type Point } from "@/lib/tryon/fit";

export type BodyFitStatus = "auto-fitted" | "partial-pose" | "fallback-manual" | "no-subject-detected";
export type EyeLine = { center: Point; width: number; angle: number };
export type BodyFitResult = { status: BodyFitStatus; fit: Fit; eyes?: EyeLine };
export interface BodyFitService {
  fit(photo: HTMLImageElement, profile: GarmentProfile, options?: { retry?: boolean }): Promise<BodyFitResult>;
}

type Rule = {
  anchor: Point;
  fallbackY: number;
  fallbackWidth: number;
  opacity: number;
  shadow: number;
  referenceWidth: number;
  referenceHeight: number;
};

const rules: Record<GarmentProfile["style"], Rule> = {
  balaclava: { anchor: { x: .5, y: .37 }, fallbackY: 17, fallbackWidth: 32, opacity: 100, shadow: .20, referenceWidth: .41, referenceHeight: .32 },
  cap: { anchor: { x: .5, y: .70 }, fallbackY: 13, fallbackWidth: 24, opacity: 100, shadow: .19, referenceWidth: .82, referenceHeight: .50 },
  tee: { anchor: { x: .5, y: .16 }, fallbackY: 30, fallbackWidth: 76, opacity: 99, shadow: .20, referenceWidth: .51, referenceHeight: .74 },
  hoodie: { anchor: { x: .5, y: .24 }, fallbackY: 30, fallbackWidth: 80, opacity: 100, shadow: .25, referenceWidth: .49, referenceHeight: .69 },
  jersey: { anchor: { x: .5, y: .16 }, fallbackY: 30, fallbackWidth: 75, opacity: 99, shadow: .18, referenceWidth: .51, referenceHeight: .74 },
  jacket: { anchor: { x: .5, y: .19 }, fallbackY: 30, fallbackWidth: 80, opacity: 100, shadow: .28, referenceWidth: .49, referenceHeight: .72 },
  pants: { anchor: { x: .5, y: .12 }, fallbackY: 53, fallbackWidth: 58, opacity: 100, shadow: .19, referenceWidth: .55, referenceHeight: .81 },
  shorts: { anchor: { x: .5, y: .12 }, fallbackY: 53, fallbackWidth: 56, opacity: 100, shadow: .18, referenceWidth: .55, referenceHeight: .76 },
  neck: { anchor: { x: .5, y: .28 }, fallbackY: 29, fallbackWidth: 31, opacity: 98, shadow: .15, referenceWidth: .75, referenceHeight: .60 },
  waist: { anchor: { x: .5, y: .5 }, fallbackY: 55, fallbackWidth: 55, opacity: 99, shadow: .16, referenceWidth: .82, referenceHeight: .20 },
};

const defaultProfile: GarmentProfile = { category: "UPPER_BODY", style: "tee" };

function ruleFor(profile: GarmentProfile): Rule {
  return { ...rules[profile.style], ...profile.artwork };
}

export function defaultFit(profile = defaultProfile): Fit {
  const rule = ruleFor(profile);
  return {
    x: 50, y: rule.fallbackY, scale: rule.fallbackWidth, rotation: 0, opacity: rule.opacity,
    anchor: rule.anchor, stretch: profile.artwork?.stretch ?? 1, shear: 0, shadow: rule.shadow,
  };
}

type Frame = { width: number; height: number };
type Mark = Point & { z: number };
type Geometry = { position: Point; width: number; height?: number; angle: number; shear?: number; partial?: boolean; eyes?: EyeLine; joints?: [JointChain, JointChain] };
type Detector = "face" | "pose";

const SDK_VERSION = "1.2.3";
const wasm = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${SDK_VERSION}/wasm`;
const modelRoot = "https://storage.googleapis.com/mediapipe-models";
const modelUrls = {
  face: `${modelRoot}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
  pose: `${modelRoot}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
};

let tasks: Promise<typeof import("@mediapipe/tasks-vision")> | undefined;
let face: Promise<FaceLandmarker> | undefined;
let pose: Promise<PoseLandmarker> | undefined;
const detections = new WeakMap<HTMLImageElement, Partial<Record<Detector, Promise<NormalizedLandmark[]>>>>();

async function loadModel<T extends { close(): void }>(kind: Detector, create: (
  sdk: Awaited<NonNullable<typeof tasks>>,
  files: Awaited<ReturnType<(typeof import("@mediapipe/tasks-vision"))["FilesetResolver"]["forVisionTasks"]>>,
  buffer: Uint8Array,
) => Promise<T>): Promise<T> {
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const controller = new AbortController();
  const pending = (async () => {
    const sdk = await (tasks ??= import("@mediapipe/tasks-vision").catch((error) => {
      tasks = undefined;
      throw error;
    }));
    const [files, buffer] = await Promise.all([
      sdk.FilesetResolver.forVisionTasks(wasm),
      fetch(modelUrls[kind], { signal: controller.signal }).then(async (response) => {
        if (!response.ok) throw new Error("No se pudo descargar el modelo de visión.");
        return new Uint8Array(await response.arrayBuffer());
      }),
    ]);
    if (expired) throw new Error("La carga del modelo tardó demasiado.");
    const detector = await create(sdk, files, buffer);
    if (expired) detector.close();
    return detector;
  })();
  try {
    return await Promise.race([pending, new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        expired = true;
        controller.abort();
        reject(new Error("La carga del modelo tardó demasiado."));
      }, 15000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

function faceModel() {
  return face ??= loadModel("face", (sdk, files, modelAssetBuffer) => sdk.FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer, delegate: "CPU" },
    runningMode: "IMAGE",
    numFaces: 1,
    minFaceDetectionConfidence: .55,
  })).catch((error) => {
    face = undefined;
    throw error;
  });
}

function poseModel() {
  return pose ??= loadModel("pose", (sdk, files, modelAssetBuffer) => sdk.PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer, delegate: "CPU" },
    runningMode: "IMAGE",
    numPoses: 1,
    minPoseDetectionConfidence: .55,
  })).catch((error) => {
    pose = undefined;
    throw error;
  });
}

function inferenceInput(photo: HTMLImageElement) {
  const factor = Math.min(1, 896 / Math.max(photo.naturalWidth, photo.naturalHeight));
  if (factor === 1) return photo;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(photo.naturalWidth * factor);
  canvas.height = Math.round(photo.naturalHeight * factor);
  const context = canvas.getContext("2d");
  if (!context) return photo;
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function detect(photo: HTMLImageElement, detector: Detector, retry = false) {
  const entry = detections.get(photo) ?? {};
  if (!retry && entry[detector]) return entry[detector];
  const pending = (async () => {
    if (detector === "face") return (await faceModel()).detect(inferenceInput(photo)).faceLandmarks[0] ?? [];
    return (await poseModel()).detect(inferenceInput(photo)).landmarks[0] ?? [];
  })().catch((error) => {
    if (entry[detector] === pending) delete entry[detector];
    throw error;
  });
  entry[detector] = pending;
  detections.set(photo, entry);
  return pending;
}

function mark(landmarks: NormalizedLandmark[], index: number, frame: Frame, confidence = 0): Mark | undefined {
  const point = landmarks[index];
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
    point.x < -.025 || point.x > 1.025 || point.y < -.025 || point.y > 1.025 ||
    (confidence > 0 && point.visibility < confidence)) return;
  return { x: point.x * frame.width, y: point.y * frame.height, z: (point.z || 0) * frame.width };
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function axis(a: Mark, b: Mark) {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const width = Math.hypot(right.x - left.x, right.y - left.y);
  return {
    center: midpoint(left, right),
    width,
    angle: Math.atan2(right.y - left.y, right.x - left.x),
    yaw: clamp(Math.atan2(left.z - right.z, width), -.9, .9),
  };
}

function offset(point: Point, angle: number, across: number, down: number): Point {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: point.x + across * cos - down * sin, y: point.y + across * sin + down * cos };
}

function downDistance(a: Point, b: Point, angle: number) {
  return (b.y - a.y) * Math.cos(angle) - (b.x - a.x) * Math.sin(angle);
}

function fitHead(landmarks: NormalizedLandmark[], frame: Frame, isCap: boolean): Geometry | undefined {
  const leftEye = mark(landmarks, 33, frame);
  const rightEye = mark(landmarks, 263, frame);
  if (!leftEye || !rightEye) return;

  const eyes = axis(leftEye, rightEye);
  if (eyes.width < frame.width * .018) return;
  const leftCheek = mark(landmarks, 234, frame);
  const rightCheek = mark(landmarks, 454, frame);
  const forehead = mark(landmarks, 10, frame);
  const chin = mark(landmarks, 152, frame);
  const cheeks = leftCheek && rightCheek ? axis(leftCheek, rightCheek) : undefined;
  const faceWidth = Math.max(eyes.width * 1.25, cheeks?.width ?? eyes.width * 1.55);
  const yaw = cheeks?.yaw ?? eyes.yaw;
  const browHeight = forehead ? downDistance(forehead, eyes.center, eyes.angle) : faceWidth * .27;
  const chinDepth = chin ? downDistance(eyes.center, chin, eyes.angle) : faceWidth * .60;
  return {
    position: offset(eyes.center, eyes.angle, yaw * faceWidth * .08, isCap ? -browHeight * .82 : 0),
    width: faceWidth * (isCap ? 1.40 : 1.16),
    height: isCap ? undefined : clamp(chinDepth, faceWidth * .38, faceWidth * .9),
    angle: eyes.angle,
    shear: yaw * .21,
    partial: !cheeks || !forehead || !chin || Math.abs(yaw) > .65,
    eyes: { center: eyes.center, width: eyes.width, angle: eyes.angle },
  };
}

function fitPose(landmarks: NormalizedLandmark[], frame: Frame, profile: GarmentProfile): Geometry | undefined {
  const point = (index: number) => mark(landmarks, index, frame, .47);
  const pair = (left: number, right: number) => {
    const a = point(left);
    const b = point(right);
    if (!a || !b) return;
    const result = axis(a, b);
    if (result.width >= frame.width * .035) return result;
  };
  function joints(indices: [number, number, number], other: [number, number, number]): [JointChain, JointChain] | undefined {
    const [a, b, c] = indices.map(point);
    const [d, e, f] = other.map(point);
    if (!a || !b || !c || !d || !e || !f) return;
    return a.x < d.x ? [[a, b, c], [d, e, f]] : [[d, e, f], [a, b, c]];
  }

  if (profile.category === "HEADWEAR") {
    const ears = pair(7, 8);
    const eyes = pair(2, 5);
    if (!ears || !eyes) return;
    return {
      position: offset(eyes.center, eyes.angle, 0, profile.style === "cap" ? -ears.width * .16 : 0),
      width: ears.width * 1.08, angle: eyes.angle, partial: true,
    };
  }

  const hips = pair(23, 24);
  if (profile.category === "LOWER_BODY" || profile.style === "waist") {
    if (!hips) return;
    if (profile.style === "waist") return { position: hips.center, width: hips.width * 1.3, angle: hips.angle };
    const knees = pair(25, 26);
    const ankles = pair(27, 28);
    const hem = profile.style === "shorts" ? knees : ankles;
    const position = offset(hips.center, hips.angle, 0, -hips.width * .16);
    const length = hem ? downDistance(position, hem.center, hips.angle) : 0;
    const reliableLength = length > hips.width * .45;
    return {
      position, width: hips.width * 1.27,
      height: reliableLength ? length : hips.width * (profile.style === "shorts" ? 1.1 : 2.4),
      angle: hips.angle, shear: hips.yaw * .07, partial: !reliableLength,
      joints: profile.style === "pants" ? joints([23, 25, 27], [24, 26, 28]) : undefined,
    };
  }

  const shoulders = pair(11, 12);
  if (!shoulders) return;
  const { center, width, angle, yaw } = shoulders;
  const tailoring = profile.category === "OUTERWEAR" || profile.style === "hoodie";
  const position = offset(center, angle, 0, -width * (tailoring ? .19 : .16));
  if (profile.style === "neck") return { position, width: width * .52, angle, shear: yaw * .12 };
  const length = hips ? downDistance(position, hips.center, angle) : 0;
  const reliableLength = length > width * .68;
  return {
    position, width: width * (tailoring ? 1.21 : 1.10),
    height: reliableLength ? length * (tailoring ? 1.02 : 1.06) : width * 1.42,
    angle, shear: yaw * (tailoring ? .045 : .075), partial: !reliableLength,
    joints: tailoring ? joints([11, 13, 15], [12, 14, 16]) : undefined,
  };
}

/** The policy and the detector are kept behind the same interface so the studio can use another provider. */
export const bodyFitAI: BodyFitService = {
  async fit(photo, profile, { retry } = {}) {
    const base = defaultFit(profile);
    const frame = { width: photo.naturalWidth, height: photo.naturalHeight };
    try {
      let geometry: Geometry | undefined;
      let subjectFound = false;
      if (profile.category === "HEADWEAR") {
        const facePoints = await detect(photo, "face", retry);
        subjectFound = facePoints.length > 0;
        geometry = fitHead(facePoints, frame, profile.style === "cap");
      }
      if (!geometry) {
        const posePoints = await detect(photo, "pose", retry);
        subjectFound ||= posePoints.length > 0;
        geometry = fitPose(posePoints, frame, profile);
      }
      if (!geometry) return { status: subjectFound ? "fallback-manual" : "no-subject-detected", fit: base };

      const rule = ruleFor(profile);
      const fittedWidth = geometry.width / rule.referenceWidth;
      const fittedHeight = geometry.height === undefined ? undefined : geometry.height / rule.referenceHeight;
      const structured = profile.category === "OUTERWEAR" || profile.style === "hoodie";
      const fit: Fit = {
          ...base,
          x: Math.round(clamp(100 * geometry.position.x / frame.width, ...fitLimits.x)),
          y: Math.round(clamp(100 * geometry.position.y / frame.height, ...fitLimits.y)),
          scale: Math.round(clamp(100 * fittedWidth / frame.width, ...fitLimits.scale)),
          rotation: Math.round(clamp(geometry.angle * 180 / Math.PI, ...fitLimits.rotation)),
          stretch: fittedHeight === undefined ? base.stretch
            : clamp(fittedHeight / fittedWidth, structured ? .86 : .6, structured ? 1.10 : 1.85),
          shear: geometry.shear ?? 0,
      };
      const artwork = profile.artwork?.limbs;
      if (artwork && geometry.joints) {
        const normalizePoint = ({ x, y }: Point): Point => ({ x: 100 * x / frame.width, y: 100 * y / frame.height });
        const normalize = ([a, b, c]: JointChain): JointChain => [normalizePoint(a), normalizePoint(b), normalizePoint(c)];
        const [left, right] = geometry.joints;
        fit.limbs = { artwork, target: [normalize(left), normalize(right)], base: { ...fit } };
      }
      return { status: geometry.partial ? "partial-pose" : "auto-fitted", fit, eyes: geometry.eyes };
    } catch {
      return { status: "fallback-manual", fit: base };
    }
  },
};
