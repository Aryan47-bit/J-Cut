import {
  Input,
  ALL_FORMATS,
  BlobSource,
  CanvasSink,
  AudioBufferSink,
  CanvasSource,
  AudioBufferSource,
  Output,
  StreamTarget,
  BufferTarget,
  Mp4OutputFormat,
  WebMOutputFormat,
  canEncodeVideo,
  canEncodeAudio,
} from "mediabunny";
import {
  type Project,
  type Asset,
  type Clip,
  type Grade,
  scene,
  duration,
  end,
  clipDuration,
  evaluateClip,
  evaluateGrade,
  evaluateMask,
  evaluateRotoscope,
  evaluateEffectParams,
  evaluateProp,
  activeTransition,
  frameTime,
} from "../editor-core";
import { resolveGrade, type LayerPose } from "./gpu";
export const rate = 48000;
export interface Media {
  asset: Asset;
  input?: Input;
  sink?: CanvasSink;
  image?: ImageBitmap;
  audio?: AudioBuffer;
}
export type Library = Map<string, Media>;
export function dispose(m: Media) {
  m.input?.dispose();
  m.image?.close();
}
export async function inspect(
  file: File,
  id = crypto.randomUUID(),
): Promise<Media> {
  if (!file.size || file.size > 64 * 1024 * 1024)
    throw Error("Choose a nonempty file under 64 MiB.");
  const base = { id, name: file.name, origin: 0 };
  if (["image/png", "image/webp", "image/jpeg"].includes(file.type)) {
    const image = await createImageBitmap(file);
    if (image.width * image.height > 16000000) {
      image.close();
      throw Error("Choose an image under 16 megapixels");
    }
    return {
      image,
      asset: {
        ...base,
        kind: "image",
        duration: 5000000,
        audio: false,
        video: true,
      },
    };
  }
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const v = await input.getPrimaryVideoTrack(),
      a = await input.getPrimaryAudioTrack();
    if (
      (!a && !v) ||
      (v && !(await v.canDecode())) ||
      (a && !(await a.canDecode()))
    )
      throw Error(
        "This device cannot decode the streams. Try VP8/Opus WebM or H.264/AAC MP4.",
      );
    const origin = await input.getFirstTimestamp(),
      seconds = (await input.computeDuration()) - origin;
    if (!(seconds > 0 && seconds <= 120))
      throw Error("This build accepts media up to two minutes long.");
    if (
      v &&
      (await v.getDisplayWidth()) * (await v.getDisplayHeight()) > 8400000
    )
      throw Error("Choose a video at or below 4K.");
    const asset: Asset = {
      ...base,
      kind: "media",
      origin,
      duration: Math.round(seconds * 1e6),
      audio: !!a,
      video: !!v,
    };
    const media: Media = {
      asset,
      input,
      sink: v ? new CanvasSink(v, { poolSize: 1 }) : undefined,
    };
    if (a) {
      const buffer = new AudioBuffer({
        length: Math.ceil(seconds * rate),
        sampleRate: rate,
        numberOfChannels: 2,
      });
      for await (const chunk of new AudioBufferSink(a).buffers()) {
        const src = chunk.buffer,
          offset = Math.round((chunk.timestamp - origin) * rate),
          count = Math.round(src.duration * rate);
        for (let ch = 0; ch < 2; ch++) {
          const data = src.getChannelData(
              Math.min(ch, src.numberOfChannels - 1),
            ),
            out = buffer.getChannelData(ch);
          for (
            let i = Math.max(0, -offset);
            i < count && offset + i < out.length;
            i++
          ) {
            const index = (i * src.sampleRate) / rate,
              k = Math.min(data.length - 1, Math.floor(index)),
              f = index - k;
            out[offset + i] =
              data[k] * (1 - f) + data[Math.min(k + 1, data.length - 1)] * f;
          }
        }
      }
      media.audio = buffer;
    }
    return media;
  } catch (e) {
    input.dispose();
    throw e;
  }
}
export function dimensions(p: Project, height = 720) {
  const [w, h] = p.aspect.split(":").map(Number);
  return w >= h
    ? [Math.round((height * w) / h / 2) * 2, height]
    : [height, Math.round((height * h) / w / 2) * 2];
}
type GPU=Awaited<ReturnType<typeof import('./gpu').createGPU>>;
const surfaces=new WeakMap<HTMLCanvasElement,Promise<GPU|null>>();
function surface(canvas:HTMLCanvasElement){
 let current=surfaces.get(canvas);
 if(!current){current=import('./gpu').then(m=>m.createGPU()).catch(()=>null);surfaces.set(canvas,current)}
 return current
}
export function releaseSurface(canvas:HTMLCanvasElement){const current=surfaces.get(canvas);surfaces.delete(canvas);void current?.then(g=>g?.close())}
function canvasFilter(grade?: Grade): string {
  const g = resolveGrade(grade);
  const parts: string[] = [];
  if (g.exposure !== 0) parts.push(`brightness(${(1 + g.exposure * 0.6).toFixed(3)})`);
  if (g.contrast !== 0) parts.push(`contrast(${(1 + g.contrast * 0.8).toFixed(3)})`);
  if (g.saturation !== 0) parts.push(`saturate(${Math.max(0, 1 + g.saturation).toFixed(3)})`);
  if (g.temperature > 0) parts.push(`sepia(${(g.temperature * 0.35).toFixed(3)})`);
  if (g.temperature < 0 || g.tint !== 0)
    parts.push(`hue-rotate(${Math.round(g.temperature * 20 + g.tint * 15)}deg)`);
  return parts.length ? parts.join(" ") : "none";
}

let fxCanvas: HTMLCanvasElement | null = null;
let fxAux: HTMLCanvasElement | null = null;
function getFxCanvas(w: number, h: number, aux = false) {
  let cv = aux ? fxAux : fxCanvas;
  if (!cv) {
    cv = document.createElement("canvas");
    if (aux) fxAux = cv;
    else fxCanvas = cv;
  }
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  return cv;
}

function applyClipEffectsAndMask(
  source: HTMLCanvasElement | OffscreenCanvas | ImageBitmap,
  c: Clip,
  t: number,
): HTMLCanvasElement | OffscreenCanvas | ImageBitmap {
  const activeFx = (c.effects ?? []).filter((fx) => fx.enabled);
  const mask = evaluateMask(c, t);
  const roto = evaluateRotoscope(c, t);
  if (!activeFx.length && !mask && !roto) return source;

  const w = source.width,
    h = source.height;
  const cv = getFxCanvas(w, h, false);
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);

  for (const fx of activeFx) {
    const p = evaluateEffectParams(c, fx, t);
    if (fx.type === "gaussian_blur") {
      const r = Math.max(0, p.radius ?? 0);
      if (r > 0) {
        const aux = getFxCanvas(w, h, true);
        const actx = aux.getContext("2d");
        if (actx) {
          actx.clearRect(0, 0, w, h);
          actx.filter = `blur(${r.toFixed(1)}px)`;
          actx.drawImage(cv, 0, 0);
          actx.filter = "none";
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(aux, 0, 0);
        }
      }
    } else if (fx.type === "hue_tint") {
      const aux = getFxCanvas(w, h, true);
      const actx = aux.getContext("2d");
      if (actx) {
        actx.clearRect(0, 0, w, h);
        actx.filter = `hue-rotate(${Math.round(p.hueDeg ?? 0)}deg) sepia(${(p.sepia ?? 0).toFixed(2)}) invert(${(p.invert ?? 0).toFixed(2)})`;
        actx.drawImage(cv, 0, 0);
        actx.filter = "none";
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(aux, 0, 0);
      }
    } else if (fx.type === "levels") {
      const black = p.black ?? 0,
        white = Math.max(black + 0.05, p.white ?? 1),
        gamma = Math.max(0.1, p.gamma ?? 1),
        vib = p.vibrance ?? 0;
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      const span = white - black;
      for (let i = 0; i < d.length; i += 4) {
        for (let ch = 0; ch < 3; ch++) {
          let v = (d[i + ch] / 255 - black) / span;
          v = Math.max(0, Math.min(1, v));
          v = Math.pow(v, 1 / gamma);
          d[i + ch] = Math.round(v * 255);
        }
        if (vib !== 0) {
          const avg = (d[i] + d[i + 1] + d[i + 2]) / 3;
          const mx = Math.max(d[i], d[i + 1], d[i + 2]);
          const amt = (1 - Math.abs(mx - avg) / 128) * vib;
          for (let ch = 0; ch < 3; ch++) {
            d[i + ch] = Math.max(0, Math.min(255, Math.round(d[i + ch] + (d[i + ch] - avg) * amt)));
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    } else if (fx.type === "sharpen") {
      const amt = p.amount ?? 0;
      if (amt > 0) {
        const aux = getFxCanvas(w, h, true);
        const actx = aux.getContext("2d", { willReadFrequently: true });
        if (actx) {
          actx.clearRect(0, 0, w, h);
          actx.filter = "blur(1.5px)";
          actx.drawImage(cv, 0, 0);
          actx.filter = "none";
          const orig = ctx.getImageData(0, 0, w, h);
          const blur = actx.getImageData(0, 0, w, h);
          const od = orig.data,
            bd = blur.data;
          const thresh = (p.threshold ?? 0) * 255;
          for (let i = 0; i < od.length; i += 4) {
            for (let ch = 0; ch < 3; ch++) {
              const diff = od[i + ch] - bd[i + ch];
              if (Math.abs(diff) > thresh) {
                od[i + ch] = Math.max(0, Math.min(255, Math.round(od[i + ch] + diff * amt)));
              }
            }
          }
          ctx.putImageData(orig, 0, 0);
        }
      }
    } else if (fx.type === "vignette") {
      const amt = p.amount ?? -0.4;
      const mid = Math.max(0.1, p.midpoint ?? 0.5);
      const feather = Math.max(0.05, p.feather ?? 0.5);
      const grad = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * mid * 0.4,
        w / 2,
        h / 2,
        Math.max(w, h) * (0.5 + feather * 0.35),
      );
      const color = amt < 0 ? `rgba(0,0,0,${Math.min(1, -amt)})` : `rgba(255,255,255,${Math.min(1, amt)})`;
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, color);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (fx.type === "glow") {
      const intensity = p.intensity ?? 0.5,
        radius = p.radius ?? 10;
      if (intensity > 0) {
        const aux = getFxCanvas(w, h, true);
        const actx = aux.getContext("2d");
        if (actx) {
          actx.clearRect(0, 0, w, h);
          actx.filter = `blur(${radius}px) brightness(${(1 + (1 - (p.threshold ?? 0.5)) * 0.6).toFixed(2)})`;
          actx.drawImage(cv, 0, 0);
          actx.filter = "none";
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = Math.min(1, intensity * 0.7);
          ctx.drawImage(aux, 0, 0);
          ctx.restore();
        }
      }
    } else if (fx.type === "chromatic") {
      const ox = Math.round(p.offsetX ?? 6),
        oy = Math.round(p.offsetY ?? 0),
        mixAmt = p.intensity ?? 0.8;
      if ((ox !== 0 || oy !== 0) && mixAmt > 0) {
        const srcImg = ctx.getImageData(0, 0, w, h);
        const outImg = ctx.createImageData(w, h);
        const sd = srcImg.data,
          od = outImg.data;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const rx = Math.max(0, Math.min(w - 1, x + ox));
            const ry = Math.max(0, Math.min(h - 1, y + oy));
            const bx = Math.max(0, Math.min(w - 1, x - ox));
            const by = Math.max(0, Math.min(h - 1, y - oy));
            const rIdx = (ry * w + rx) * 4;
            const bIdx = (by * w + bx) * 4;
            od[idx] = Math.round(sd[idx] * (1 - mixAmt) + sd[rIdx] * mixAmt);
            od[idx + 1] = sd[idx + 1];
            od[idx + 2] = Math.round(sd[idx + 2] * (1 - mixAmt) + sd[bIdx + 2] * mixAmt);
            od[idx + 3] = sd[idx + 3];
          }
        }
        ctx.putImageData(outImg, 0, 0);
      }
    } else if (fx.type === "pixelate") {
      const bs = Math.max(1, Math.round(p.blockSize ?? 8));
      const mixAmt = p.mix ?? 1;
      if (bs > 1 && mixAmt > 0) {
        const sw = Math.max(1, Math.floor(w / bs)),
          sh = Math.max(1, Math.floor(h / bs));
        const aux = getFxCanvas(sw, sh, true);
        const actx = aux.getContext("2d");
        if (actx) {
          actx.imageSmoothingEnabled = false;
          actx.clearRect(0, 0, sw, sh);
          actx.drawImage(cv, 0, 0, sw, sh);
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.globalAlpha = mixAmt;
          ctx.drawImage(aux, 0, 0, sw, sh, 0, 0, w, h);
          ctx.restore();
        }
      }
    } else if (fx.type === "glitch") {
      const intensity = p.intensity ?? 0.35,
        freq = Math.max(2, Math.round(p.frequency ?? 4)),
        shift = Math.round(p.shift ?? 8);
      if (shift > 0) {
        const aux = getFxCanvas(w, h, true);
        const actx = aux.getContext("2d");
        if (actx) {
          actx.clearRect(0, 0, w, h);
          actx.drawImage(cv, 0, 0);
          const sliceH = Math.max(6, Math.round(h / 18));
          for (let y = 0; y < h; y += sliceH * 3) {
            const dx = ((Math.sin((t / 1e5 + y) * 12.9898) * 43758.5453) % 1) * shift;
            ctx.drawImage(aux, 0, y, w, sliceH, dx, y, w, sliceH);
          }
        }
      }
      if (intensity > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${intensity})`;
        for (let y = 0; y < h; y += freq) ctx.fillRect(0, y, w, 1);
        ctx.restore();
      }
    } else if (fx.type === "film_grain") {
      const amt = p.amount ?? 0.2;
      if (amt > 0) {
        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        const scale = amt * 60;
        let seed = (Math.floor(t / 10000) * 2654435761) >>> 0;
        for (let i = 0; i < d.length; i += 4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const n = ((seed & 0xff) / 255 - 0.5) * scale;
          d[i] = Math.max(0, Math.min(255, d[i] + n));
          d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
          d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
        }
        ctx.putImageData(img, 0, 0);
      }
    } else if (fx.type === "drop_shadow") {
      const aux = getFxCanvas(w, h, true);
      const actx = aux.getContext("2d");
      if (actx) {
        actx.clearRect(0, 0, w, h);
        actx.shadowColor = `rgba(0,0,0,${p.opacity ?? 0.65})`;
        actx.shadowOffsetX = p.offsetX ?? 8;
        actx.shadowOffsetY = p.offsetY ?? 8;
        actx.shadowBlur = p.blur ?? 10;
        actx.drawImage(cv, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(aux, 0, 0);
      }
    } else if (fx.type === "chroma_key") {
      const keyHue = p.hue ?? 120,
        tol = (p.tolerance ?? 0.18) * 180,
        soft = Math.max(1, (p.softness ?? 0.08) * 180),
        spill = p.spill ?? 0.5;
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] / 255,
          g = d[i + 1] / 255,
          b = d[i + 2] / 255;
        const max = Math.max(r, g, b),
          min = Math.min(r, g, b),
          delta = max - min;
        if (delta < 0.08) continue;
        let hue = 0;
        if (max === r) hue = 60 * (((g - b) / delta) % 6);
        else if (max === g) hue = 60 * ((b - r) / delta + 2);
        else hue = 60 * ((r - g) / delta + 4);
        if (hue < 0) hue += 360;
        const dist = Math.min(Math.abs(hue - keyHue), 360 - Math.abs(hue - keyHue));
        if (dist < tol) {
          d[i + 3] = 0;
        } else if (dist < tol + soft) {
          const alpha = (dist - tol) / soft;
          d[i + 3] = Math.round(d[i + 3] * alpha);
          if (spill > 0 && max === g) {
            d[i + 1] = Math.round(d[i + 1] * (1 - spill * (1 - alpha)));
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    }
  }

  if (mask) {
    const aux = getFxCanvas(w, h, true);
    const actx = aux.getContext("2d");
    if (actx) {
      actx.clearRect(0, 0, w, h);
      const mx = mask.x * w,
        my = mask.y * h,
        mw = Math.max(4, (mask.width + mask.expansion) * w),
        mh = Math.max(4, (mask.height + mask.expansion) * h);
      if (mask.feather > 0) {
        actx.filter = `blur(${(mask.feather * Math.min(w, h) * 0.5).toFixed(1)}px)`;
      }
      actx.fillStyle = "#ffffff";
      actx.beginPath();
      if (mask.shape === "freeform") {
        if ((mask.points ?? []).length >= 3) {
          mask.points.forEach((pt, idx) => {
            if (idx === 0) actx.moveTo(pt.x * w, pt.y * h);
            else actx.lineTo(pt.x * w, pt.y * h);
          });
          actx.closePath();
        }
      } else if (mask.shape === "ellipse") {
        actx.ellipse(mx, my, mw / 2, mh / 2, 0, 0, Math.PI * 2);
      } else {
        actx.rect(mx - mw / 2, my - mh / 2, mw, mh);
      }
      actx.fill();
      actx.filter = "none";
      ctx.save();
      ctx.globalCompositeOperation = mask.inverted ? "destination-out" : "destination-in";
      ctx.drawImage(aux, 0, 0);
      ctx.restore();
    }
  }

  if (roto) {
    if (roto.mode === "polygon" && roto.points.length >= 3) {
      const aux = getFxCanvas(w, h, true);
      const actx = aux.getContext("2d");
      if (actx) {
        actx.clearRect(0, 0, w, h);
        if (roto.feather > 0) {
          actx.filter = `blur(${(roto.feather * Math.min(w, h) * 0.5).toFixed(1)}px)`;
        }
        actx.fillStyle = "#ffffff";
        actx.beginPath();
        roto.points.forEach((pt, idx) => {
          if (idx === 0) actx.moveTo(pt.x * w, pt.y * h);
          else actx.lineTo(pt.x * w, pt.y * h);
        });
        actx.closePath();
        actx.fill();
        actx.filter = "none";
        ctx.save();
        ctx.globalCompositeOperation = roto.inverted
          ? "destination-out"
          : "destination-in";
        ctx.drawImage(aux, 0, 0);
        ctx.restore();
      }
    } else if (roto.mode === "brush") {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      const sx = Math.max(0, Math.min(w - 1, Math.round(roto.seedX * (w - 1))));
      const sy = Math.max(0, Math.min(h - 1, Math.round(roto.seedY * (h - 1))));
      let sr = 0,
        sg = 0,
        sb = 0,
        cnt = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const px = Math.max(0, Math.min(w - 1, sx + dx));
          const py = Math.max(0, Math.min(h - 1, sy + dy));
          const i = (py * w + px) * 4;
          sr += d[i];
          sg += d[i + 1];
          sb += d[i + 2];
          cnt++;
        }
      }
      sr /= cnt;
      sg /= cnt;
      sb /= cnt;
      const tol = Math.max(0.02, roto.tolerance + roto.choke) * 441.67;
      const soft = Math.max(1, roto.edgeSoftness * 441.67);
      for (let i = 0; i < d.length; i += 4) {
        const dr = d[i] - sr,
          dg = d[i + 1] - sg,
          db = d[i + 2] - sb;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        let alpha =
          dist <= tol ? 1 : dist >= tol + soft ? 0 : 1 - (dist - tol) / soft;
        if (roto.inverted) alpha = 1 - alpha;
        d[i + 3] = Math.round(d[i + 3] * Math.max(0, Math.min(1, alpha)));
      }
      ctx.putImageData(img, 0, 0);
      if (roto.feather > 0) {
        const aux = getFxCanvas(w, h, true);
        const actx = aux.getContext("2d");
        if (actx) {
          actx.clearRect(0, 0, w, h);
          actx.filter = `blur(${(roto.feather * Math.min(w, h) * 0.25).toFixed(1)}px)`;
          actx.drawImage(cv, 0, 0);
          actx.filter = "none";
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(aux, 0, 0);
        }
      }
    }
  }

  return cv;
}

function transitionPoses(
  tr: NonNullable<ReturnType<typeof activeTransition>>,
  t: number,
  w: number,
  h: number,
): Array<{ clip: Clip; sourceUs: number; pose: LayerPose }> {
  const { transition, from, to, progress } = tr;
  const pFrom = evaluateClip(from, t);
  const pTo = evaluateClip(to, t);
  const srcFrom = Math.min(
    from.out - 1,
    Math.max(from.in, from.in + Math.round((t - from.start) * (from.speed ?? 1))),
  );
  const srcTo = Math.min(
    to.out - 1,
    Math.max(to.in, to.in + Math.round((t - to.start) * (to.speed ?? 1))),
  );
  const baseFrom: LayerPose = {
    ...pFrom,
    grade: evaluateGrade(from, t),
  };
  const baseTo: LayerPose = {
    ...pTo,
    grade: evaluateGrade(to, t),
  };
  switch (transition.type) {
    case "dissolve":
      baseFrom.opacity *= 1 - progress;
      baseTo.opacity *= progress;
      break;
    case "wipe_left":
      baseTo.clipRect = { x: 0, y: 0, w: w * progress, h };
      break;
    case "wipe_right":
      baseTo.clipRect = { x: w * (1 - progress), y: 0, w: w * progress, h };
      break;
    case "slide_left":
      baseFrom.x -= progress;
      baseTo.x += 1 - progress;
      break;
    case "zoom":
      baseFrom.scale *= 1 + 0.3 * progress;
      baseFrom.opacity *= 1 - progress;
      baseTo.scale *= 0.85 + 0.15 * progress;
      baseTo.opacity *= progress;
      break;
  }
  return [
    { clip: from, sourceUs: srcFrom, pose: baseFrom },
    { clip: to, sourceUs: srcTo, pose: baseTo },
  ];
}

export async function draw(
  p: Project,
  t: number,
  lib: Library,
  canvas: HTMLCanvasElement,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas drawing unavailable");
  const w = canvas.width,
    h = canvas.height;
  const gpu = await surface(canvas);
  gpu?.begin(w, h);
  canvas.dataset.renderer = gpu ? "WebGL" : "Canvas2D";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);

  const tr = activeTransition(p, t);
  const trIds = tr ? new Set([tr.from.id, tr.to.id]) : null;
  const layers: Array<{ clip: Clip; sourceUs: number; pose: LayerPose }> = [];
  for (const c of scene(p, t)) {
    if (tr && trIds?.has(c.id)) {
      if (c.id === tr.from.id || c.id === tr.to.id) {
        if (!layers.some((l) => l.clip.id === tr.from.id || l.clip.id === tr.to.id)) {
          layers.push(...transitionPoses(tr, t, w, h));
        }
      }
      continue;
    }
    const ev = evaluateClip(c, t);
    const sourceUs = Math.min(
      c.out - 1,
      Math.max(c.in, c.in + Math.round((t - c.start) * (c.speed ?? 1))),
    );
    layers.push({
      clip: c,
      sourceUs,
      pose: { ...ev, grade: evaluateGrade(c, t) },
    });
  }

  for (const { clip: c, sourceUs, pose } of layers) {
    const m = lib.get(c.asset);
    if (!m)
      throw Error("Missing source. Reopen the project or restore its media.");
    if (!c.picture || p.hidden[c.track]) continue;
    const rawSource =
      m.image ??
      (await m.sink?.getCanvas(m.asset.origin + sourceUs / 1e6))?.canvas;
    if (!rawSource) continue;
    const source = applyClipEffectsAndMask(rawSource, c, t);
    if (gpu) {
      gpu.layer(source, c, w, h, pose);
      continue;
    }
    const scale = Math.min(w / source.width, h / source.height) * pose.scale;
    ctx.save();
    if (pose.clipRect) {
      ctx.beginPath();
      ctx.rect(pose.clipRect.x, pose.clipRect.y, pose.clipRect.w, pose.clipRect.h);
      ctx.clip();
    }
    ctx.filter = canvasFilter(pose.grade);
    ctx.translate(w * (0.5 + pose.x), h * (0.5 + pose.y));
    ctx.rotate((pose.rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.globalAlpha = pose.opacity;
    const cw = source.width * (1 - 2 * pose.crop),
      ch = source.height * (1 - 2 * pose.crop);
    ctx.drawImage(
      source,
      source.width * pose.crop,
      source.height * pose.crop,
      cw,
      ch,
      -cw / 2,
      -ch / 2,
      cw,
      ch,
    );
    ctx.restore();
  }
  if (gpu) ctx.drawImage(gpu.canvas, 0, 0);
  for (const title of p.titles.filter(
    (item) => item.start <= t && t < item.out,
  )) {
    ctx.save();
    ctx.fillStyle = title.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const px = (title.size * h) / 720;
    ctx.font = "600 " + px + "px Arial, sans-serif";
    const lines = title.text.split("\n");
    lines.forEach((line, i) =>
      ctx.fillText(
        line,
        title.x * w,
        title.y * h + (i - (lines.length - 1) / 2) * px * 1.15,
        w * 0.96,
      ),
    );
    ctx.restore();
  }
}
export function mix(p: Project, lib: Library, first: number, length: number) {
  const buffer = new AudioBuffer({
    length,
    sampleRate: rate,
    numberOfChannels: 2,
  });
  for (const c of p.clips) {
    const src = lib.get(c.asset)?.audio;
    if (
      !src ||
      c.muted ||
      !c.sound ||
      p.mutedTracks[c.track] ||
      (p.solo.some(Boolean) && !p.solo[c.track])
    )
      continue;
    const start = Math.ceil((c.start * rate) / 1e6),
      stop = Math.ceil((end(c) * rate) / 1e6),
      spd = c.speed ?? 1,
      clipDurUs = clipDuration(c),
      hasVolKf = (c.keyframes ?? []).some((k) => k.prop === "volume"),
      baseGain = 10 ** (c.volume / 20);
    const sourceStart = (c.in * rate) / 1e6;
    for (let ch = 0; ch < 2; ch++) {
      const input = src.getChannelData(ch),
        out = buffer.getChannelData(ch);
      for (
        let n = Math.max(first, start);
        n < Math.min(first + length, stop);
        n++
      ) {
        const timelineUs = (n * 1e6) / rate;
        const posUs = ((n - start) * 1e6) / rate;
        const gain = hasVolKf
          ? 10 ** (evaluateProp(c, "volume", timelineUs) / 20)
          : baseGain;
        const fade = Math.min(
          1,
          c.fadeIn ? posUs / c.fadeIn : 1,
          c.fadeOut ? (clipDurUs - posUs) / c.fadeOut : 1,
        );
        const idx = sourceStart + (n - start) * spd;
        const k = Math.floor(idx),
          f = idx - k;
        const s0 = input[k] ?? 0,
          s1 = input[k + 1] ?? s0;
        out[n - first] += (s0 * (1 - f) + s1 * f) * gain * Math.max(0, fade);
      }
    }
  }
  for (let ch = 0; ch < 2; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = Math.max(-1, Math.min(1, d[i]));
  }
  return buffer;
}
export async function supported(p: Project, height: number,fps=30,bitrate=4000000) {
  const [width, h] = dimensions(p, height),
    audio = p.clips.some(
      (c) =>
        c.sound && !c.muted && p.assets.find((a) => a.id === c.asset)?.audio,
    );
  const choices = [];
  for (const item of [
    { ext: "mp4", v: "avc", a: "aac" },
    { ext: "webm", v: "vp8", a: "opus" },
  ] as const) {
    if (
      (await canEncodeVideo(item.v, { width, height: h, bitrate,frameRate:fps })) &&
      (!audio ||
        (await canEncodeAudio(item.a, {
          sampleRate: rate,
          numberOfChannels: 2,
          bitrate: 128000,
        })))
    )
      choices.push(item);
  }
  return { choices, audio };
}
export async function render(
  p: Project,
  lib: Library,
  height: number,
  ext: string,
  signal: AbortSignal,
  progress: (n: number) => void,
  stream?: FileSystemWritableFileStream,
  fps=30,bitrate=4000000,
) {
  const total = duration(p);
  if (total <= 0 || total > 120e6)
    throw Error("Export a timeline between one frame and two minutes.");
  const { choices, audio } = await supported(p, height,fps,bitrate),
    choice = choices.find((c) => c.ext === ext);
  if (!choice) throw Error("Encoder combination unavailable on this device.");
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = dimensions(p, height);
  const memory = stream ? undefined : new BufferTarget();
  const target = stream
      ? new StreamTarget(stream, { chunked: true, chunkSize: 1024 * 1024 })
      : memory!,
    output = new Output({
      format: ext === "mp4" ? new Mp4OutputFormat() : new WebMOutputFormat(),
      target,
    });
  const vs = new CanvasSource(canvas, { codec: choice.v, bitrate }),
    as = audio
      ? new AudioBufferSource({ codec: choice.a, bitrate: 128000 })
      : null;
  output.addVideoTrack(vs, { frameRate: fps });
  if (as) output.addAudioTrack(as);
  await output.start();
  try {
    const frames = Math.ceil((total * fps) / 1e6),
      samples = Math.ceil((total * rate) / 1e6);
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted();
      const t = frameTime(i,fps),
        next = Math.min(frameTime(i + 1,fps), total);
      await draw(p, t, lib, canvas);
      await vs.add(t / 1e6, (next - t) / 1e6);
      const first=Math.floor(i*rate/fps), count=Math.min(samples,Math.floor((i+1)*rate/fps))-first;
      if (as && count > 0) await as.add(mix(p, lib, first, count));
      progress((i + 1) / frames);
    }
    signal.throwIfAborted();
    vs.close();
    as?.close();
    await output.finalize();
    return memory ? new Blob([memory.buffer!], { type: "video/" + ext }) : null;
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }finally{releaseSurface(canvas)}
}
export function capabilities() {
  const el = document.createElement("canvas");
  return {
    WebCodecs: "VideoDecoder" in window,
    WebGL: !!el.getContext("webgl2"),
    OPFS: !!navigator.storage?.getDirectory,
    Workers: "Worker" in window,
    WASM: "WebAssembly" in window,
    WebGPU: "gpu" in navigator,
  };
}
