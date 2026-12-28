import type { CanvasVisualMetrics, CoachingTip, PawpularityFlags } from "./types";

const WEIGHTS = { sharpness: 0.32, exposure: 0.22, contrast: 0.16, vibrancy: 0.14, centerFocus: 0.16 };
const GOOD = 70;

/** Points are the exact change in the photo score if that measure reached 70. */
export function photoTips(m: CanvasVisualMetrics): CoachingTip[] {
  const gain = (k: keyof typeof WEIGHTS) => Math.round((GOOD - m[k]) * WEIGHTS[k]);
  const tips: CoachingTip[] = [
    { title: "Make it sharper", points: gain("sharpness"), action: "Tap your pet's face to focus, and hold the phone still." },
    { title: "Fix the light", points: gain("exposure"), action: "Stand near a window or in open shade, without flash." },
    { title: "Fill more of the frame", points: gain("centerFocus"), action: "Move closer so your pet is the main thing in the middle." },
    { title: "Use a plainer background", points: gain("contrast"), action: "Pick a background that is lighter or darker than your pet." },
    { title: "Bring out the colour", points: gain("vibrancy"), action: "Daylight shows fur colour better than indoor lamps." },
  ];
  return tips.filter((t) => t.points >= 1).sort((a, b) => b.points - a.points).slice(0, 3);
}

const MAX_PHOTO_MB = 12;
/** Bigger photos are shrunk, so six phone pictures do not fill a phone's memory. */
const MAX_PHOTO_SIDE = 1600;

/** Reads a chosen file as a JPEG no larger than MAX_PHOTO_SIDE. Rejects with a message that can be shown to the user. */
export async function readPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("That file is not a photo. Choose a JPG, PNG or WebP image.");
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) throw new Error(`That photo is over ${MAX_PHOTO_MB} MB. Choose a smaller one.`);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("We could not open that photo. Try another one.");
    ctx.fillStyle = "#FFFFFF"; // see-through pictures get a white background
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("We could not open that photo. It may be damaged. Try another one."));
    img.src = src;
  });
}

/**
 * 100% client-side HTML5 Canvas image quality analysis (zero server cost, <15ms).
 * Computes:
 *  - Laplacian sharpness
 *  - Exposure balance
 *  - Luminance contrast
 *  - Color vibrancy
 *  - Center-vs-border edge salience
 *  - 64-bit difference hash (dHash) for anti-abuse duplicate-photo detection
 */
export function analyzeImageCanvas(img: HTMLImageElement): {
  metrics: CanvasVisualMetrics;
  suggestedFlags: PawpularityFlags;
} {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }

  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const gray = new Float32Array(size * size);
  let sumLuma = 0;
  let sumSat = 0;
  let nearWhite = 0;

  for (let i = 0; i < size * size; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = luma;
    sumLuma += luma;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    sumSat += maxC > 0 ? (maxC - minC) / maxC : 0;
    if (minC > 235) nearWhite++;
  }

  const n = size * size;
  const meanLuma = sumLuma / n;
  const meanSat = sumSat / n;

  let varLuma = 0;
  for (let i = 0; i < n; i++) {
    const d = gray[i] - meanLuma;
    varLuma += d * d;
  }
  const stdLuma = Math.sqrt(varLuma / n);

  // Laplacian variance for sharpness + center vs border focus ratio
  let lapSumSq = 0;
  let lapCount = 0;
  let centerEdge = 0;
  let centerCount = 0;
  let borderEdge = 0;
  let borderCount = 0;

  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const idx = y * size + x;
      const lap =
        4 * gray[idx] -
        gray[idx - 1] -
        gray[idx + 1] -
        gray[idx - size] -
        gray[idx + size];
      const lapSq = lap * lap;
      lapSumSq += lapSq;
      lapCount++;

      const inCenter = x >= size * 0.25 && x <= size * 0.75 && y >= size * 0.25 && y <= size * 0.75;
      if (inCenter) {
        centerEdge += Math.abs(lap);
        centerCount++;
      } else {
        borderEdge += Math.abs(lap);
        borderCount++;
      }
    }
  }

  const lapVar = lapSumSq / Math.max(1, lapCount);
  const sharpness = Math.max(8, Math.min(100, Math.round((Math.log1p(lapVar) / 7.2) * 100)));

  // Ideal brightness around 128; penalize extreme dark/blown-out images
  const exposureDev = Math.abs(meanLuma - 128) / 128;
  const exposure = Math.max(12, Math.min(100, Math.round((1 - exposureDev * 1.15) * 100)));

  // Ideal luminance std around 55-70
  const contrast = Math.max(15, Math.min(100, Math.round((Math.min(stdLuma, 75) / 68) * 100)));

  // Vibrant natural color saturation around 0.28 - 0.55
  const vibrancy = Math.max(20, Math.min(100, Math.round((Math.min(meanSat, 0.58) / 0.48) * 100)));

  const centerRatio = (centerEdge / Math.max(1, centerCount)) / (borderEdge / Math.max(1, borderCount) + 1e-4);
  const centerFocus = Math.max(18, Math.min(100, Math.round(Math.min(centerRatio / 1.7, 1) * 100)));

  const visualComposite = Math.round(
    sharpness * WEIGHTS.sharpness +
      exposure * WEIGHTS.exposure +
      contrast * WEIGHTS.contrast +
      vibrancy * WEIGHTS.vibrancy +
      centerFocus * WEIGHTS.centerFocus
  );

  // 64-bit dHash (9x8 grayscale comparison) for duplicate-photo anti-abuse checks
  const hashCanvas = document.createElement("canvas");
  hashCanvas.width = 9;
  hashCanvas.height = 8;
  const hctx = hashCanvas.getContext("2d", { willReadFrequently: true });
  let dHash = "0000000000000000";
  if (hctx) {
    hctx.drawImage(img, 0, 0, 9, 8);
    const hd = hctx.getImageData(0, 0, 9, 8).data;
    let bits = "";
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const i1 = (y * 9 + x) * 4;
        const i2 = (y * 9 + x + 1) * 4;
        const g1 = 0.299 * hd[i1] + 0.587 * hd[i1 + 1] + 0.114 * hd[i1 + 2];
        const g2 = 0.299 * hd[i2] + 0.587 * hd[i2 + 1] + 0.114 * hd[i2 + 2];
        bits += g1 > g2 ? "1" : "0";
      }
    }
    let hex = "";
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }
    dHash = hex;
  }

  const suggestedFlags: PawpularityFlags = {
    "Subject Focus": centerFocus >= 58 ? 1 : 0,
    Eyes: sharpness >= 45 ? 1 : 0,
    Face: 1,
    Near: centerFocus >= 52 ? 1 : 0,
    Action: 0,
    Accessory: 0,
    Group: 0,
    Collage: 0,
    Human: 0,
    Occlusion: 0,
    Info: 0,
    Blur: sharpness < 42 ? 1 : 0,
  };

  return {
    metrics: {
      sharpness,
      exposure,
      contrast,
      vibrancy,
      centerFocus,
      visualComposite,
      looksLikeDocument: nearWhite / n > 0.55 && meanSat < 0.08,
      dHash,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
    },
    suggestedFlags,
  };
}

export const CARD_FINISHES = {
  emerald: { label: "Emerald", bg1: "#1F6B50", bg2: "#0F3B2B", accent: "#F6C3B4", text: "#FFFFFF" },
  sunset: { label: "Sunset", bg1: "#B4503E", bg2: "#5E2219", accent: "#FBE7DF", text: "#FFFFFF" },
  midnight: { label: "Midnight", bg1: "#1E293B", bg2: "#0F172A", accent: "#A9D8F5", text: "#FFFFFF" },
} as const;

export type CardFinish = keyof typeof CARD_FINISHES;

/** Draws the PawCard. The free preview has a watermark; a demo donation removes it. */
export function drawPawCard(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  opts: {
    petName: string;
    finish: CardFinish;
    helped: { name: string; shelter: string } | null;
    unlocked: boolean;
  }
): void {
  const W = 720;
  const H = 960;
  const SCALE = 1.5; // drawn at 1080 x 1440
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(SCALE, SCALE);
  const p = CARD_FINISHES[opts.finish];
  const family = getComputedStyle(document.body).fontFamily;
  /** Shrinks the text until it fits on one line. */
  const write = (text: string, x: number, y: number, weight: number, size: number, colour: string, maxWidth = W - 92) => {
    do ctx.font = `${weight} ${size}px ${family}`;
    while (ctx.measureText(text).width > maxWidth && (size -= 1) > 12);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
  };
  const box = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, p.bg1);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 5;
  box(18, 18, W - 36, H - 36, 26);
  ctx.stroke();

  write("PawBoost Studio", 46, 70, 600, 20, p.accent);
  write(opts.petName.trim() || "My pet", 46, 126, 700, 48, p.text);

  const fx = 46;
  const fy = 152;
  const fw = W - 92;
  const fh = 610;
  const scale = Math.max(fw / img.naturalWidth, fh / img.naturalHeight);
  const sw = fw / scale;
  const sh = fh / scale;
  ctx.save();
  box(fx, fy, fw, fh, 24);
  ctx.clip();
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, fx, fy, fw, fh);
  ctx.restore();

  ctx.fillStyle = "rgba(255,255,255,0.12)";
  box(fx, 788, fw, 122, 18);
  ctx.fill();
  write(opts.unlocked ? "This card helped" : "This card will help", fx + 22, 824, 500, 18, p.accent);
  write(opts.helped?.name ?? "A rescue pet", fx + 22, 858, 700, 27, p.text, fw - 44);
  write(opts.helped?.shelter ?? "PawBoost Studio", fx + 22, 888, 500, 18, "rgba(255,255,255,0.85)", fw - 44);

  if (!opts.unlocked) {
    ctx.save();
    ctx.translate(W / 2, fy + fh / 2);
    ctx.rotate(-0.35);
    ctx.textAlign = "center";
    ctx.font = `800 120px ${family}`;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("PREVIEW", 0, 42);
    ctx.restore();
  }
}

/** A dark, blurry sample photo, so people can see what the photo tips do. */
export function createBlurrySample(): string {
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 480;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#2B2D30";
  ctx.fillRect(0, 0, 480, 480);
  ctx.filter = "blur(9px)";
  ctx.fillStyle = "#52463E";
  ctx.beginPath();
  ctx.arc(310, 300, 82, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3E342D";
  ctx.fillRect(40, 40, 140, 390);
  return c.toDataURL("image/png");
}
