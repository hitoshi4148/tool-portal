/** Client-only turf photo analysis, matching the Japanese Turf Pool metrics. */

function resolveAnalysisMaxEdgePx() {
  if (typeof navigator === "undefined") return 768;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const deviceMemory = navigator.deviceMemory;
  const lowMem = typeof deviceMemory === "number" && deviceMemory <= 4;
  return mobile || lowMem ? 320 : 768;
}

export const ANALYSIS_MAX_EDGE_PX = resolveAnalysisMaxEdgePx();
export const MAX_UPLOAD_BYTES = 24 * 1024 * 1024;
export const PREVIEW_MAX_EDGE_PX = 96;

export const GCP_HSV_LOWER = { h: 35, s: 40, v: 40 };
export const GCP_HSV_UPPER = { h: 90, s: 255, v: 255 };
export const VARI_DENOM_EPS = 0.02;
export const UNIFORMITY_STD_SCALE = 88;
export const TEXTURE_SOBEL_DECAY_REF = 292;

export const PITCH_POINT_ORDER_5 = ["tl", "tr", "bl", "br", "c"];
export const PITCH_POINT_ORDER_9 = [
  "tl",
  "tm",
  "tr",
  "ml",
  "c",
  "mr",
  "bl",
  "bm",
  "br",
];
export const PITCH_POINT_EXTRA_9 = ["tm", "ml", "mr", "bm"];

export const PITCH_POINT_UV = {
  tl: [0, 0],
  tm: [0.5, 0],
  tr: [1, 0],
  ml: [0, 0.5],
  c: [0.5, 0.5],
  mr: [1, 0.5],
  bl: [0, 1],
  bm: [0.5, 1],
  br: [1, 1],
};

export const POINT_LABELS = {
  tl: "Northwest",
  tm: "North",
  tr: "Northeast",
  ml: "West",
  c: "Center",
  mr: "East",
  bl: "Southwest",
  bm: "South",
  br: "Southeast",
};

export function pitchPointOrder(mode) {
  return mode === 9 ? PITCH_POINT_ORDER_9 : PITCH_POINT_ORDER_5;
}

export const METRIC_IDS = [
  "vari",
  "exg",
  "gcp",
  "colorUniformity",
  "textureQuality",
];

export const METRIC_LABELS = {
  gcp: "GCP (%) Green coverage",
  exg: "ExG Turf greenness",
  vari: "VARI Turf vigor",
  colorUniformity: "Color Uniformity",
  textureQuality: "Surface smoothness",
};

export function formatMetricValue(_metric, value) {
  return value.toFixed(2);
}

export function formatMetricValueShort(_metric, value) {
  return Math.abs(value) >= 1 ? value.toFixed(1) : value.toFixed(2);
}

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

function rgbToHsvApprox(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const v = max;
  const s = max === 0 ? 0 : d / max;
  let hNorm = 0;
  if (d !== 0) {
    if (max === rn) {
      hNorm = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    } else if (max === gn) {
      hNorm = ((bn - rn) / d + 2) / 6;
    } else {
      hNorm = ((rn - gn) / d + 4) / 6;
    }
  }
  return {
    h: Math.min(179, Math.round(hNorm * 180)),
    s: Math.round(s * 255),
    v: Math.round(v * 255),
  };
}

function grayByte(r, g, b) {
  return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}

function sobelMeanMagnitude(gray, w, h) {
  let sum = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      const gx =
        -gray[i - w - 1] +
        gray[i - w + 1] -
        2 * gray[i - 1] +
        2 * gray[i + 1] -
        gray[i + w - 1] +
        gray[i + w + 1];
      const gy =
        -gray[i - w - 1] -
        2 * gray[i - w] -
        gray[i - w + 1] +
        gray[i + w - 1] +
        2 * gray[i + w] +
        gray[i + w + 1];
      sum += Math.hypot(gx, gy);
      n++;
    }
  }
  return n > 0 ? sum / n : 0;
}

export function analyzeTurfImage(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is not available");
  const { width: w, height: h } = canvas;
  if (w < 2 || h < 2) throw new Error("The photo is too small to analyze");

  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  const nPx = w * h;

  const gray = new Uint8Array(nPx);
  let gcpCount = 0;
  let exgSum = 0;
  let variSum = 0;
  let variN = 0;
  let maskSumG = 0;
  let maskSumG2 = 0;
  let maskN = 0;

  for (let i = 0; i < nPx; i++) {
    const p = i * 4;
    const r = d[p];
    const g = d[p + 1];
    const b = d[p + 2];
    gray[i] = grayByte(r, g, b);

    const { h: hh, s, v } = rgbToHsvApprox(r, g, b);
    const grass =
      hh >= GCP_HSV_LOWER.h &&
      hh <= GCP_HSV_UPPER.h &&
      s >= GCP_HSV_LOWER.s &&
      s <= GCP_HSV_UPPER.s &&
      v >= GCP_HSV_LOWER.v &&
      v <= GCP_HSV_UPPER.v;
    if (grass) {
      gcpCount++;
      maskSumG += g;
      maskSumG2 += g * g;
      maskN++;
    }

    const rf = r / 255;
    const gf = g / 255;
    const bf = b / 255;
    exgSum += 2 * gf - rf - bf;

    const denom = gf + rf - bf;
    if (Math.abs(denom) >= VARI_DENOM_EPS) {
      variSum += (gf - rf) / denom;
      variN++;
    }
  }

  const gcp = (100 * gcpCount) / nPx;
  const exg = exgSum / nPx;
  const vari = variN > 0 ? variSum / variN : 0;

  let colorUniformity = 0;
  if (maskN > 0) {
    const meanG = maskSumG / maskN;
    const varG = Math.max(0, maskSumG2 / maskN - meanG * meanG);
    const stdG = Math.sqrt(varG);
    colorUniformity = clamp01(1 - stdG / UNIFORMITY_STD_SCALE) * 100;
  } else {
    let sumG = 0;
    let sumG2 = 0;
    for (let i = 0; i < nPx; i++) {
      const g = d[i * 4 + 1];
      sumG += g;
      sumG2 += g * g;
    }
    const meanG = sumG / nPx;
    const varG = Math.max(0, sumG2 / nPx - meanG * meanG);
    const stdG = Math.sqrt(varG);
    colorUniformity = clamp01(1 - stdG / UNIFORMITY_STD_SCALE) * 100;
  }

  const meanMag = sobelMeanMagnitude(gray, w, h);
  const textureQuality =
    clamp01(Math.exp(-meanMag / TEXTURE_SOBEL_DECAY_REF)) * 100;

  return {
    gcp,
    exg,
    vari,
    colorUniformity,
    textureQuality,
  };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The photo could not be loaded"));
    img.src = url;
  });
}

function drawToCanvas(source, srcW, srcH, maxEdge) {
  const long = Math.max(srcW, srcH, 1);
  const scale = Math.min(1, maxEdge / long);
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

export function captureVideoFrameToCanvas(video, maxEdge) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) throw new Error("The camera image is not ready yet");
  return drawToCanvas(video, vw, vh, maxEdge);
}

async function decodeBitmapResized(file, maxEdge) {
  let bmp = await createImageBitmap(file, {
    resizeWidth: maxEdge,
    resizeQuality: "medium",
  });
  if (Math.max(bmp.width, bmp.height) > maxEdge) {
    bmp.close();
    bmp = await createImageBitmap(file, {
      resizeHeight: maxEdge,
      resizeQuality: "medium",
    });
  }
  return bmp;
}

async function fileToAnalysisCanvasViaBitmap(file, maxEdge) {
  const bmp = await decodeBitmapResized(file, maxEdge);
  try {
    return drawToCanvas(bmp, bmp.width, bmp.height, maxEdge);
  } finally {
    bmp.close();
  }
}

async function fileToAnalysisCanvasViaImage(file, maxEdge) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return drawToCanvas(img, img.width, img.height, maxEdge);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function fileToAnalysisCanvas(file) {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `This photo is too large (${Math.round(file.size / 1024 / 1024)} MB). Use a smaller photo or lower the camera resolution.`,
    );
  }

  const maxEdge = ANALYSIS_MAX_EDGE_PX;
  try {
    return await fileToAnalysisCanvasViaBitmap(file, maxEdge);
  } catch {
    return fileToAnalysisCanvasViaImage(file, maxEdge);
  }
}

export function canvasToPreviewDataUrl(canvas, maxEdge = PREVIEW_MAX_EDGE_PX) {
  const long = Math.max(canvas.width, canvas.height);
  const scale = long > maxEdge ? maxEdge / long : 1;
  const w = Math.max(1, Math.round(canvas.width * scale));
  const h = Math.max(1, Math.round(canvas.height * scale));

  if (w === canvas.width && h === canvas.height) {
    return canvas.toDataURL("image/jpeg", 0.72);
  }

  const preview = document.createElement("canvas");
  preview.width = w;
  preview.height = h;
  const ctx = preview.getContext("2d");
  if (!ctx) return canvas.toDataURL("image/jpeg", 0.72);
  ctx.drawImage(canvas, 0, 0, w, h);
  return preview.toDataURL("image/jpeg", 0.72);
}

const TRIANGLES_5 = [
  ["tl", "tr", "c"],
  ["tr", "br", "c"],
  ["br", "bl", "c"],
  ["bl", "tl", "c"],
];

/** 3×3 grid: each cell split into two triangles (8 triangles). */
const TRIANGLES_9 = [
  ["tl", "tm", "c"],
  ["tl", "c", "ml"],
  ["tm", "tr", "mr"],
  ["tm", "mr", "c"],
  ["ml", "c", "bm"],
  ["ml", "bm", "bl"],
  ["c", "mr", "br"],
  ["c", "br", "bm"],
];

function trianglesFor(mode) {
  return mode === 9 ? TRIANGLES_9 : TRIANGLES_5;
}

function barycentricWeights(p, a, b, c) {
  const [x, y] = p;
  const [x1, y1] = a;
  const [x2, y2] = b;
  const [x3, y3] = c;
  const denom = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  if (Math.abs(denom) < 1e-10) return null;
  const w1 = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / denom;
  const w2 = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / denom;
  const w3 = 1 - w1 - w2;
  if (w1 >= -1e-6 && w2 >= -1e-6 && w3 >= -1e-6) {
    return [w1, w2, w3];
  }
  return null;
}

export function interpolateMetricAt(u, v, byPoint, mode = 5) {
  const p = [u, v];
  const order = pitchPointOrder(mode);
  for (const [ia, ib, ic] of trianglesFor(mode)) {
    const w = barycentricWeights(
      p,
      PITCH_POINT_UV[ia],
      PITCH_POINT_UV[ib],
      PITCH_POINT_UV[ic],
    );
    if (w) {
      const [wa, wb, wc] = w;
      return wa * (byPoint[ia] ?? 0) + wb * (byPoint[ib] ?? 0) + wc * (byPoint[ic] ?? 0);
    }
  }
  const vals = order.map((id) => byPoint[id]).filter((x) => x != null);
  if (vals.length === 0) return 0;
  return vals.reduce((s, x) => s + x, 0) / vals.length;
}

export function minMaxNormalize(value, minV, maxV) {
  if (maxV <= minV) return 0.5;
  return (value - minV) / (maxV - minV);
}

export function poolMetricMinMax(indicesByPoint, metric, mode = 5) {
  const vals = pitchPointOrder(mode)
    .map((id) => indicesByPoint[id]?.[metric])
    .filter((x) => typeof x === "number");
  if (vals.length === 0) return { min: 0, max: 0 };
  return { min: Math.min(...vals), max: Math.max(...vals) };
}

const SAMPLE_IMAGE_URLS = {
  tl: "/portal/us/turfpool/samples/northwest.jpg",
  tm: "/portal/us/turfpool/samples/north.jpg",
  tr: "/portal/us/turfpool/samples/northeast.jpg",
  ml: "/portal/us/turfpool/samples/west.jpg",
  c: "/portal/us/turfpool/samples/center.jpg",
  mr: "/portal/us/turfpool/samples/east.jpg",
  bl: "/portal/us/turfpool/samples/southwest.jpg",
  bm: "/portal/us/turfpool/samples/south.jpg",
  br: "/portal/us/turfpool/samples/southeast.jpg",
};

function slotFromCanvas(id, canvas) {
  return {
    pointId: id,
    label: POINT_LABELS[id],
    previewUrl: canvasToPreviewDataUrl(canvas),
    indices: analyzeTurfImage(canvas),
    error: null,
    busy: false,
    isSample: true,
  };
}

export async function createSampleSlot(id) {
  const url = SAMPLE_IMAGE_URLS[id];
  if (!url) throw new Error("No sample photo is available for this spot");
  const img = await loadImage(url);
  const canvas = drawToCanvas(
    img,
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    ANALYSIS_MAX_EDGE_PX,
  );
  return slotFromCanvas(id, canvas);
}

export async function buildSampleSlotsForMode(mode) {
  const entries = await Promise.all(
    pitchPointOrder(mode).map(async (id) => [id, await createSampleSlot(id)]),
  );
  return Object.fromEntries(entries);
}

export function buildInitialSampleSlots() {
  return buildSampleSlotsForMode(5);
}

export function indicesFromSlots(slots, mode = 5) {
  const order = pitchPointOrder(mode);
  const allDone = order.every((id) => slots[id]?.indices != null);
  if (!allDone) return null;
  return order.reduce((acc, id) => {
    acc[id] = slots[id].indices;
    return acc;
  }, {});
}
