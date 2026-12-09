import { z } from "zod";

export interface EffectParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface EffectDef {
  type: string;
  name: string;
  source: "Premiere Pro" | "Sony Vegas Pro" | "Premiere / Vegas";
  category: "Blur & Sharpen" | "Color & Tone" | "Stylize" | "Distortion" | "Keying";
  params: EffectParamDef[];
}

export const EFFECT_REGISTRY: EffectDef[] = [
  {
    type: "gaussian_blur",
    name: "Gaussian Blur",
    source: "Premiere / Vegas",
    category: "Blur & Sharpen",
    params: [
      { key: "radius", label: "Blurriness (px)", min: 0, max: 40, step: 0.5, defaultValue: 6 },
      { key: "horizontal", label: "Horizontal scale", min: 0, max: 2, step: 0.05, defaultValue: 1 },
      { key: "vertical", label: "Vertical scale", min: 0, max: 2, step: 0.05, defaultValue: 1 },
    ],
  },
  {
    type: "sharpen",
    name: "Unsharp Mask / Sharpen",
    source: "Premiere / Vegas",
    category: "Blur & Sharpen",
    params: [
      { key: "amount", label: "Amount", min: 0, max: 2, step: 0.05, defaultValue: 0.6 },
      { key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.05, defaultValue: 0.1 },
    ],
  },
  {
    type: "levels",
    name: "Color Levels & Curves",
    source: "Sony Vegas Pro",
    category: "Color & Tone",
    params: [
      { key: "black", label: "Input Black", min: 0, max: 0.5, step: 0.01, defaultValue: 0 },
      { key: "white", label: "Input White", min: 0.5, max: 1, step: 0.01, defaultValue: 1 },
      { key: "gamma", label: "Gamma", min: 0.2, max: 3, step: 0.05, defaultValue: 1 },
      { key: "vibrance", label: "Vibrance", min: -1, max: 1, step: 0.05, defaultValue: 0 },
    ],
  },
  {
    type: "hue_tint",
    name: "Hue, Sepia & Invert",
    source: "Premiere / Vegas",
    category: "Color & Tone",
    params: [
      { key: "hueDeg", label: "Hue Shift (°)", min: -180, max: 180, step: 1, defaultValue: 0 },
      { key: "sepia", label: "Sepia", min: 0, max: 1, step: 0.05, defaultValue: 0 },
      { key: "invert", label: "Invert", min: 0, max: 1, step: 0.05, defaultValue: 0 },
    ],
  },
  {
    type: "vignette",
    name: "Lumetri Vignette",
    source: "Premiere Pro",
    category: "Color & Tone",
    params: [
      { key: "amount", label: "Amount", min: -1, max: 1, step: 0.05, defaultValue: -0.45 },
      { key: "midpoint", label: "Midpoint", min: 0.1, max: 1, step: 0.05, defaultValue: 0.5 },
      { key: "feather", label: "Feather", min: 0.05, max: 1, step: 0.05, defaultValue: 0.5 },
      { key: "roundness", label: "Roundness", min: 0.2, max: 1.5, step: 0.05, defaultValue: 1 },
    ],
  },
  {
    type: "glow",
    name: "Vegas Glow / Bloom",
    source: "Sony Vegas Pro",
    category: "Stylize",
    params: [
      { key: "intensity", label: "Glow Intensity", min: 0, max: 2, step: 0.05, defaultValue: 0.6 },
      { key: "radius", label: "Glow Radius (px)", min: 1, max: 40, step: 1, defaultValue: 12 },
      { key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
    ],
  },
  {
    type: "chromatic",
    name: "Chromatic Aberration (RGB Split)",
    source: "Premiere / Vegas",
    category: "Distortion",
    params: [
      { key: "offsetX", label: "Red/Blue X (px)", min: -30, max: 30, step: 1, defaultValue: 6 },
      { key: "offsetY", label: "Red/Blue Y (px)", min: -30, max: 30, step: 1, defaultValue: 0 },
      { key: "intensity", label: "Mix", min: 0, max: 1, step: 0.05, defaultValue: 0.8 },
    ],
  },
  {
    type: "pixelate",
    name: "Mosaic / Pixelate",
    source: "Premiere / Vegas",
    category: "Stylize",
    params: [
      { key: "blockSize", label: "Block Size (px)", min: 1, max: 64, step: 1, defaultValue: 10 },
      { key: "mix", label: "Mix", min: 0, max: 1, step: 0.05, defaultValue: 1 },
    ],
  },
  {
    type: "glitch",
    name: "Glitch & Scanlines",
    source: "Sony Vegas Pro",
    category: "Distortion",
    params: [
      { key: "intensity", label: "Scanline Opacity", min: 0, max: 1, step: 0.05, defaultValue: 0.35 },
      { key: "frequency", label: "Line Spacing (px)", min: 2, max: 24, step: 1, defaultValue: 4 },
      { key: "shift", label: "Slice Shift (px)", min: 0, max: 40, step: 1, defaultValue: 8 },
    ],
  },
  {
    type: "film_grain",
    name: "Film Grain / Noise",
    source: "Premiere / Vegas",
    category: "Stylize",
    params: [
      { key: "amount", label: "Noise Amount", min: 0, max: 1, step: 0.05, defaultValue: 0.2 },
      { key: "size", label: "Grain Size", min: 1, max: 4, step: 1, defaultValue: 1 },
    ],
  },
  {
    type: "drop_shadow",
    name: "Drop Shadow",
    source: "Premiere Pro",
    category: "Stylize",
    params: [
      { key: "offsetX", label: "Offset X (px)", min: -40, max: 40, step: 1, defaultValue: 8 },
      { key: "offsetY", label: "Offset Y (px)", min: -40, max: 40, step: 1, defaultValue: 8 },
      { key: "blur", label: "Softness (px)", min: 0, max: 30, step: 1, defaultValue: 10 },
      { key: "opacity", label: "Opacity", min: 0, max: 1, step: 0.05, defaultValue: 0.65 },
    ],
  },
  {
    type: "chroma_key",
    name: "Ultra Key / Chroma Keyer",
    source: "Premiere / Vegas",
    category: "Keying",
    params: [
      { key: "hue", label: "Key Hue (°)", min: 0, max: 360, step: 1, defaultValue: 120 },
      { key: "tolerance", label: "Tolerance", min: 0.02, max: 0.6, step: 0.02, defaultValue: 0.18 },
      { key: "softness", label: "Edge Softness", min: 0, max: 0.4, step: 0.02, defaultValue: 0.08 },
      { key: "spill", label: "Spill Suppression", min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
    ],
  },
];

export const effectInstanceSchema = z.strictObject({
  id: z.string().uuid(),
  type: z.string().min(1).max(60),
  enabled: z.boolean().default(true),
  params: z.record(z.string(), z.number().finite()),
});
export type EffectInstance = z.infer<typeof effectInstanceSchema>;

export const rotoPointSchema = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
export type RotoPoint = z.infer<typeof rotoPointSchema>;

export const maskSchema = z.strictObject({
  shape: z.enum(["none", "rectangle", "ellipse", "freeform"]).default("none"),
  x: z.number().min(0).max(1).default(0.5),
  y: z.number().min(0).max(1).default(0.5),
  width: z.number().min(0.02).max(1).default(0.6),
  height: z.number().min(0.02).max(1).default(0.6),
  feather: z.number().min(0).max(0.3).default(0.02),
  expansion: z.number().min(-0.2).max(0.2).default(0),
  inverted: z.boolean().default(false),
  closed: z.boolean().default(true),
  points: z.array(rotoPointSchema).max(64).default([]),
});
export type Mask = z.infer<typeof maskSchema>;

export const rotoscopeSchema = z.strictObject({
  enabled: z.boolean().default(false),
  mode: z.enum(["brush", "polygon"]).default("brush"),
  seedX: z.number().min(0).max(1).default(0.5),
  seedY: z.number().min(0).max(1).default(0.5),
  tolerance: z.number().min(0.02).max(0.8).default(0.22),
  edgeSoftness: z.number().min(0).max(0.4).default(0.08),
  feather: z.number().min(0).max(0.2).default(0.01),
  choke: z.number().min(-0.2).max(0.2).default(0),
  inverted: z.boolean().default(false),
  points: z.array(rotoPointSchema).max(64).default([]),
});
export type Rotoscope = z.infer<typeof rotoscopeSchema>;

export function createEffectInstance(type: string): EffectInstance {
  const def = EFFECT_REGISTRY.find((e) => e.type === type);
  if (!def) throw Error("Unknown effect: " + type);
  const params: Record<string, number> = {};
  for (const p of def.params) params[p.key] = p.defaultValue;
  return { id: crypto.randomUUID(), type: def.type, enabled: true, params };
}
