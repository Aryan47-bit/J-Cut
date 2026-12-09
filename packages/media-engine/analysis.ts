import { type Clip, clipDuration } from "../editor-core";
import type { Media } from "./index";

export async function detectScenes(
  m: Media,
  clip: Clip,
  threshold = 0.22,
  stepUs = 250000,
  onProgress?: (p: number) => void,
  signal?: AbortSignal,
): Promise<number[]> {
  if (!m.sink) throw Error("Choose a video clip for scene detection.");
  const dur = clipDuration(clip);
  const w = 64,
    h = 36;
  const scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("Canvas 2D unavailable");

  let prev: Uint8ClampedArray | null = null;
  const cuts: number[] = [];
  const minGapUs = 500000;
  let lastCut = -minGapUs;
  const spd = clip.speed ?? 1;

  for (let local = 0; local < dur; local += stepUs) {
    signal?.throwIfAborted();
    const srcUs = Math.min(clip.out - 1, clip.in + Math.round(local * spd));
    const frame = await m.sink.getCanvas(m.asset.origin + srcUs / 1e6);
    if (frame?.canvas) {
      ctx.drawImage(frame.canvas, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      if (prev) {
        let diff = 0;
        for (let i = 0; i < data.length; i += 4) {
          diff +=
            Math.abs(data[i] - prev[i]) +
            Math.abs(data[i + 1] - prev[i + 1]) +
            Math.abs(data[i + 2] - prev[i + 2]);
        }
        const norm = diff / (w * h * 3 * 255);
        if (norm >= threshold && local - lastCut >= minGapUs && local > 0) {
          cuts.push(clip.start + local);
          lastCut = local;
        }
      }
      prev = new Uint8ClampedArray(data);
    }
    onProgress?.(Math.min(1, (local + stepUs) / dur));
  }
  return cuts;
}

export async function analyzeReframe(
  m: Media,
  clip: Clip,
  stepUs = 500000,
  onProgress?: (p: number) => void,
  signal?: AbortSignal,
): Promise<{ timeUs: number; centerX: number }[]> {
  if (!m.sink && !m.image) throw Error("Choose a visual clip to reframe.");
  const dur = clipDuration(clip);
  const w = 64,
    h = 36;
  const scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("Canvas 2D unavailable");

  const samples: { timeUs: number; centerX: number }[] = [];
  const spd = clip.speed ?? 1;

  for (let local = 0; local < dur; local += stepUs) {
    signal?.throwIfAborted();
    const srcUs = Math.min(clip.out - 1, clip.in + Math.round(local * spd));
    const src =
      m.image ?? (await m.sink?.getCanvas(m.asset.origin + srcUs / 1e6))?.canvas;
    if (src) {
      ctx.drawImage(src, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      let weightSum = 0;
      let weightedX = 0;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const lumaL =
            0.299 * data[i - 4] + 0.587 * data[i - 3] + 0.114 * data[i - 2];
          const edge = Math.abs(luma - lumaL);
          const wgt = edge * edge;
          weightSum += wgt;
          weightedX += (x / (w - 1) - 0.5) * wgt;
        }
      }
      const centerX = weightSum > 1e-3 ? weightedX / weightSum : 0;
      samples.push({
        timeUs: local,
        centerX: Math.max(-0.4, Math.min(0.4, centerX)),
      });
    }
    onProgress?.(Math.min(1, (local + stepUs) / dur));
  }
  return samples;
}

export async function trackMaskForward(
  m: Media,
  clip: Clip,
  startTimelineUs: number,
  initX: number,
  initY: number,
  stepUs = 150000,
  onProgress?: (p: number) => void,
  signal?: AbortSignal,
): Promise<{ localTimeUs: number; x: number; y: number }[]> {
  if (!m.sink && !m.image) throw Error("Choose a visual clip to track.");
  const dur = clipDuration(clip);
  const startLocal = Math.max(0, Math.min(dur - 1, startTimelineUs - clip.start));
  const w = 96,
    h = 54;
  const scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("Canvas 2D unavailable");

  const spd = clip.speed ?? 1;
  const results: { localTimeUs: number; x: number; y: number }[] = [
    { localTimeUs: startLocal, x: initX, y: initY },
  ];
  let cx = Math.round(initX * (w - 1));
  let cy = Math.round(initY * (h - 1));
  const patchR = 4;
  const searchR = 7;

  let prevData: Uint8ClampedArray | null = null;
  for (let local = startLocal; local < dur; local += stepUs) {
    signal?.throwIfAborted();
    const srcUs = Math.min(clip.out - 1, clip.in + Math.round(local * spd));
    const src =
      m.image ?? (await m.sink?.getCanvas(m.asset.origin + srcUs / 1e6))?.canvas;
    if (!src) continue;
    ctx.drawImage(src, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    if (prevData) {
      let bestDx = 0,
        bestDy = 0,
        bestSad = Infinity;
      for (let dy = -searchR; dy <= searchR; dy++) {
        for (let dx = -searchR; dx <= searchR; dx++) {
          let sad = 0;
          for (let py = -patchR; py <= patchR; py++) {
            for (let px = -patchR; px <= patchR; px++) {
              const x0 = Math.max(0, Math.min(w - 1, cx + px));
              const y0 = Math.max(0, Math.min(h - 1, cy + py));
              const x1 = Math.max(0, Math.min(w - 1, cx + dx + px));
              const y1 = Math.max(0, Math.min(h - 1, cy + dy + py));
              const i0 = (y0 * w + x0) * 4;
              const i1 = (y1 * w + x1) * 4;
              sad +=
                Math.abs(prevData[i0] - data[i1]) +
                Math.abs(prevData[i0 + 1] - data[i1 + 1]) +
                Math.abs(prevData[i0 + 2] - data[i1 + 2]);
            }
          }
          if (sad < bestSad) {
            bestSad = sad;
            bestDx = dx;
            bestDy = dy;
          }
        }
      }
      cx = Math.max(0, Math.min(w - 1, cx + bestDx));
      cy = Math.max(0, Math.min(h - 1, cy + bestDy));
      results.push({
        localTimeUs: local,
        x: Number((cx / (w - 1)).toFixed(3)),
        y: Number((cy / (h - 1)).toFixed(3)),
      });
    }
    prevData = new Uint8ClampedArray(data);
    onProgress?.(Math.min(1, (local - startLocal + stepUs) / Math.max(1, dur - startLocal)));
  }
  return results;
}
