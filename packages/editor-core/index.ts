import { z } from "zod";
import {
  EFFECT_REGISTRY,
  effectInstanceSchema,
  maskSchema,
  rotoscopeSchema,
  type EffectInstance,
  type Mask,
  type Rotoscope,
} from "./effects";
export * from "./effects";

const time = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const id = z.string().uuid();
export const assetSchema = z.strictObject({
  id,
  name: z.string().min(1).max(512),
  duration: time.positive(),
  audio: z.boolean(),
  video: z.boolean(),
  origin: z.number().finite(),
  kind: z.enum(["media", "image"]),
});
export type Asset = z.infer<typeof assetSchema>;
export const titleSchema = z.strictObject({
  caption:z.boolean().optional(),
  id,
  start: time,
  out: time,
  text: z.string().min(1).max(1000),
  size: z.number().min(8).max(300),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
export type Title = z.infer<typeof titleSchema>;
const motion = z.strictObject({
  x: z.number().min(-2).max(2).default(0),
  y: z.number().min(-2).max(2).default(0),
  crop: z.number().min(0).max(0.49).default(0),
  fadeIn: time.default(0),
  fadeOut: time.default(0),
  sound: z.boolean().default(true),
  picture: z.boolean().default(true),
});
export const keyframePropSchema = z.string().min(1).max(120);
export type KeyframeProp = z.infer<typeof keyframePropSchema>;
export const easingSchema = z.enum([
  "hold",
  "linear",
  "easeIn",
  "easeOut",
  "easeInOut",
]);
export type Easing = z.infer<typeof easingSchema>;
export const keyframeSchema = z.strictObject({
  prop: keyframePropSchema,
  time,
  value: z.number().finite(),
  easing: easingSchema.default("linear"),
});
export type Keyframe = z.infer<typeof keyframeSchema>;
export const gradePresetSchema = z.enum([
  "none",
  "cinematic",
  "warm",
  "cool",
  "bw",
  "vivid",
]);
export type GradePreset = z.infer<typeof gradePresetSchema>;
export const gradeSchema = z.strictObject({
  preset: gradePresetSchema.default("none"),
  exposure: z.number().min(-1).max(1).default(0),
  contrast: z.number().min(-1).max(1).default(0),
  saturation: z.number().min(-1).max(1).default(0),
  temperature: z.number().min(-1).max(1).default(0),
  tint: z.number().min(-1).max(1).default(0),
});
export type Grade = z.infer<typeof gradeSchema>;
const defaultGrade = (): Grade => ({
  preset: "none",
  exposure: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
});
export const transitionTypeSchema = z.enum([
  "dissolve",
  "wipe_left",
  "wipe_right",
  "slide_left",
  "zoom",
]);
export type TransitionType = z.infer<typeof transitionTypeSchema>;
export const transitionSchema = z.strictObject({
  id,
  from: id,
  to: id,
  type: transitionTypeSchema,
  duration: time.positive().max(5000000),
});
export type Transition = z.infer<typeof transitionSchema>;
export const markerSchema = z.strictObject({
  id,
  time,
  label: z.string().trim().min(1).max(120),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#baa1ff"),
});
export type Marker = z.infer<typeof markerSchema>;
const TRACK_COUNT = 6;
const trackFlags = () =>
  z.preprocess(
    (v) =>
      Array.isArray(v) && v.length < TRACK_COUNT
        ? [...v, ...Array(TRACK_COUNT - v.length).fill(false)]
        : v,
    z.array(z.boolean()).length(TRACK_COUNT),
  );
const clipSchema = z.strictObject({
  ...motion.shape,
  id,
  asset: id,
  track: z.number().int().min(0).max(TRACK_COUNT - 1),
  start: time,
  in: time,
  out: time,
  volume: z.number().min(-60).max(6),
  muted: z.boolean(),
  opacity: z.number().min(0).max(1),
  scale: z.number().min(0.1).max(4),
  rotation: z.number().min(-360).max(360),
  speed: z.number().min(0.25).max(4).default(1),
  grade: gradeSchema.default(defaultGrade),
  effects: z.array(effectInstanceSchema).default([]),
  mask: maskSchema.optional(),
  rotoscope: rotoscopeSchema.optional(),
  keyframes: z.array(keyframeSchema).default([]),
  markers: z.array(markerSchema).default([]),
  linkedId: id.optional(),
});
export type Clip = z.infer<typeof clipSchema>;
export const projectSchema = z.strictObject({
  version: z.literal(1),
  id,
  name: z.string().trim().min(1).max(150),
  revision: time,
  titles: z.array(titleSchema).default([]),
  assets: z.array(assetSchema),
  clips: z.array(clipSchema),
  transitions: z.array(transitionSchema).default([]),
  markers: z.array(markerSchema).default([]),
  hidden: trackFlags().default([false, false, false, false, false, false]),
  mutedTracks: trackFlags().default([false, false, false, false, false, false]),
  solo: trackFlags().default([false, false, false, false, false, false]),
  locked: trackFlags().default([false, false, false, false, false, false]),
  aspect: z.enum(["16:9", "9:16", "1:1", "4:5"]),
});
export type Project = z.infer<typeof projectSchema>;
export function project(name = "Untitled edit"): Project {
  return {
    version: 1,
    id: crypto.randomUUID(),
    name,
    revision: 0,
    titles: [],
    assets: [],
    clips: [],
    transitions: [],
    markers: [],
    hidden: [false, false, false, false, false, false],
    mutedTracks: [false, false, false, false, false, false],
    solo: [false, false, false, false, false, false],
    locked: [false, false, false, false, false, false],
    aspect: "16:9",
  };
}
const op = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("properties"),
    id,
    values: z.strictObject({
      x: motion.shape.x.removeDefault().optional(),
      y: motion.shape.y.removeDefault().optional(),
      crop: motion.shape.crop.removeDefault().optional(),
      fadeIn: time.optional(),
      fadeOut: time.optional(),
      sound: z.boolean().optional(),
      picture: z.boolean().optional(),
    }),
  }),
  z.strictObject({ type: z.literal("title"), title: titleSchema }),
  z.strictObject({ type: z.literal("delete_title"), id }),
  z.strictObject({ type: z.literal("asset"), asset: assetSchema }),
  z.strictObject({ type: z.literal("remove_asset"), id }),
  z.strictObject({ type: z.literal("insert"), clip: clipSchema }),
  z.strictObject({ type: z.literal("split"), id, at: time, right: id }),
  z.strictObject({ type: z.literal("trim"), id, in: time, out: time }),
  z.strictObject({
    type: z.literal("move"),
    id,
    start: time,
    track: clipSchema.shape.track,
  }),
  z.strictObject({ type: z.literal("delete"), id }),
  z.strictObject({ type: z.literal("mute"), id, value: z.boolean() }),
  ...(["volume", "opacity", "rotation", "scale"] as const).map((type) =>
    z.strictObject({ type: z.literal(type), id, value: z.number().finite() }),
  ),
  z.strictObject({
    type: z.literal("aspect"),
    value: projectSchema.shape.aspect,
  }),
  z.strictObject({
    type: z.literal("track_state"),
    key: z.enum(["hidden", "mutedTracks", "solo"]),
    track: clipSchema.shape.track,
    value: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("lock"),
    track: clipSchema.shape.track,
    value: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("speed"),
    id,
    value: z.number().min(0.25).max(4),
  }),
  z.strictObject({
    type: z.literal("grade"),
    id,
    grade: gradeSchema,
  }),
  z.strictObject({
    type: z.literal("set_keyframe"),
    id,
    keyframe: keyframeSchema,
  }),
  z.strictObject({
    type: z.literal("remove_keyframe"),
    id,
    prop: keyframePropSchema,
    time,
  }),
  z.strictObject({
    type: z.literal("add_transition"),
    transition: transitionSchema,
  }),
  z.strictObject({
    type: z.literal("remove_transition"),
    id,
  }),
  z.strictObject({
    type: z.literal("add_marker"),
    marker: markerSchema,
  }),
  z.strictObject({
    type: z.literal("remove_marker"),
    id,
  }),
  z.strictObject({
    type: z.literal("add_clip_marker"),
    id,
    marker: markerSchema,
  }),
  z.strictObject({
    type: z.literal("remove_clip_marker"),
    id,
    markerId: id,
  }),
  z.strictObject({
    type: z.literal("add_effect"),
    id,
    effect: effectInstanceSchema,
  }),
  z.strictObject({
    type: z.literal("update_effect"),
    id,
    effectId: id,
    enabled: z.boolean().optional(),
    params: z.record(z.string(), z.number().finite()).optional(),
  }),
  z.strictObject({
    type: z.literal("remove_effect"),
    id,
    effectId: id,
  }),
  z.strictObject({
    type: z.literal("set_mask"),
    id,
    mask: maskSchema.nullable(),
  }),
  z.strictObject({
    type: z.literal("set_rotoscope"),
    id,
    rotoscope: rotoscopeSchema.nullable(),
  }),
  z.strictObject({
    type: z.literal("unlink"),
    id,
  }),
]);
export type Operation = z.infer<typeof op>;
export const clipDuration = (c: Clip) =>
  Math.max(1, Math.round((c.out - c.in) / (c.speed ?? 1)));
export const end = (c: Clip) => c.start + clipDuration(c);
export const duration = (p: Project) =>
  p.clips.reduce(
    (n, c) => Math.max(n, end(c)),
    p.titles.reduce((n, t) => Math.max(n, t.out), 0),
  );
export const scene = (p: Project, t: number) =>
  p.clips
    .filter((c) => c.start <= t && t < end(c))
    .sort((a, b) => a.track - b.track);
export const frameTime = (i: number, num = 30, den = 1) =>
  Number((BigInt(i) * 1000000n * BigInt(den)) / BigInt(num));
function ease(u: number, mode: Easing): number {
  const t = Math.max(0, Math.min(1, u));
  switch (mode) {
    case "hold":
      return 0;
    case "easeIn":
      return t * t;
    case "easeOut":
      return 1 - (1 - t) * (1 - t);
    case "easeInOut":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    default:
      return t;
  }
}
export function evaluateParam(
  c: Clip,
  prop: string,
  base: number,
  timelineTimeUs: number,
  min = -Infinity,
  max = Infinity,
): number {
  const list = (c.keyframes ?? [])
    .filter((k) => k.prop === prop)
    .sort((a, b) => a.time - b.time);
  let val = base;
  if (list.length) {
    const local = Math.max(0, timelineTimeUs - c.start);
    if (local <= list[0].time) val = list[0].value;
    else if (local >= list[list.length - 1].time)
      val = list[list.length - 1].value;
    else {
      for (let i = 0; i < list.length - 1; i++) {
        const a = list[i],
          b = list[i + 1];
        if (local >= a.time && local <= b.time) {
          if (b.time === a.time) {
            val = b.value;
          } else {
            const u = ease((local - a.time) / (b.time - a.time), a.easing);
            val = a.value + (b.value - a.value) * u;
          }
          break;
        }
      }
    }
  }
  return Math.max(min, Math.min(max, val));
}
export function evaluateProp(
  c: Clip,
  prop: "x" | "y" | "scale" | "rotation" | "opacity" | "volume" | "crop",
  timelineTimeUs: number,
): number {
  return evaluateParam(c, prop, c[prop], timelineTimeUs);
}
export function evaluateClip(c: Clip, timelineTimeUs: number) {
  return {
    x: evaluateParam(c, "x", c.x, timelineTimeUs, -2, 2),
    y: evaluateParam(c, "y", c.y, timelineTimeUs, -2, 2),
    scale: evaluateParam(c, "scale", c.scale, timelineTimeUs, 0.1, 4),
    rotation: evaluateParam(c, "rotation", c.rotation, timelineTimeUs, -360, 360),
    opacity: evaluateParam(c, "opacity", c.opacity, timelineTimeUs, 0, 1),
    crop: evaluateParam(c, "crop", c.crop, timelineTimeUs, 0, 0.49),
    volume: evaluateParam(c, "volume", c.volume, timelineTimeUs, -60, 6),
  };
}
export function evaluateGrade(c: Clip, timelineTimeUs: number): Grade {
  const g = c.grade ?? defaultGrade();
  return {
    preset: g.preset,
    exposure: evaluateParam(c, "grade.exposure", g.exposure, timelineTimeUs, -1, 1),
    contrast: evaluateParam(c, "grade.contrast", g.contrast, timelineTimeUs, -1, 1),
    saturation: evaluateParam(c, "grade.saturation", g.saturation, timelineTimeUs, -1, 1),
    temperature: evaluateParam(c, "grade.temperature", g.temperature, timelineTimeUs, -1, 1),
    tint: evaluateParam(c, "grade.tint", g.tint, timelineTimeUs, -1, 1),
  };
}
export function evaluateMask(c: Clip, timelineTimeUs: number): Mask | null {
  if (!c.mask || c.mask.shape === "none") return null;
  if (
    c.mask.shape === "freeform" &&
    (!c.mask.closed || (c.mask.points ?? []).length < 3)
  ) {
    return null;
  }
  const pts = (c.mask.points ?? []).map((pt, idx) => ({
    x: evaluateParam(c, `mask.pt.${idx}.x`, pt.x, timelineTimeUs, 0, 1),
    y: evaluateParam(c, `mask.pt.${idx}.y`, pt.y, timelineTimeUs, 0, 1),
  }));
  return {
    shape: c.mask.shape,
    x: evaluateParam(c, "mask.x", c.mask.x, timelineTimeUs, 0, 1),
    y: evaluateParam(c, "mask.y", c.mask.y, timelineTimeUs, 0, 1),
    width: evaluateParam(c, "mask.width", c.mask.width, timelineTimeUs, 0.02, 1),
    height: evaluateParam(c, "mask.height", c.mask.height, timelineTimeUs, 0.02, 1),
    feather: evaluateParam(c, "mask.feather", c.mask.feather, timelineTimeUs, 0, 0.3),
    expansion: evaluateParam(c, "mask.expansion", c.mask.expansion, timelineTimeUs, -0.2, 0.2),
    inverted: c.mask.inverted,
    closed: c.mask.closed,
    points: pts,
  };
}
export function evaluateRotoscope(
  c: Clip,
  timelineTimeUs: number,
): Rotoscope | null {
  if (!c.rotoscope || !c.rotoscope.enabled) return null;
  return {
    ...c.rotoscope,
    seedX: evaluateParam(c, "roto.seedX", c.rotoscope.seedX, timelineTimeUs, 0, 1),
    seedY: evaluateParam(c, "roto.seedY", c.rotoscope.seedY, timelineTimeUs, 0, 1),
    tolerance: evaluateParam(
      c,
      "roto.tolerance",
      c.rotoscope.tolerance,
      timelineTimeUs,
      0.02,
      0.8,
    ),
    edgeSoftness: evaluateParam(
      c,
      "roto.edgeSoftness",
      c.rotoscope.edgeSoftness,
      timelineTimeUs,
      0,
      0.4,
    ),
    feather: evaluateParam(
      c,
      "roto.feather",
      c.rotoscope.feather,
      timelineTimeUs,
      0,
      0.2,
    ),
    choke: evaluateParam(
      c,
      "roto.choke",
      c.rotoscope.choke,
      timelineTimeUs,
      -0.2,
      0.2,
    ),
  };
}
export function evaluateEffectParams(
  c: Clip,
  fx: EffectInstance,
  timelineTimeUs: number,
): Record<string, number> {
  const def = EFFECT_REGISTRY.find((d) => d.type === fx.type);
  const out: Record<string, number> = { ...fx.params };
  if (def) {
    for (const p of def.params) {
      const base = fx.params[p.key] ?? p.defaultValue;
      out[p.key] = evaluateParam(
        c,
        `fx:${fx.id}:${p.key}`,
        base,
        timelineTimeUs,
        p.min,
        p.max,
      );
    }
  }
  return out;
}
export function activeTransition(p: Project, t: number) {
  for (const tr of p.transitions ?? []) {
    const from = p.clips.find((c) => c.id === tr.from);
    const to = p.clips.find((c) => c.id === tr.to);
    if (!from || !to) continue;
    const mid = to.start;
    const half = Math.floor(tr.duration / 2);
    const start = Math.max(from.start, mid - half);
    const stop = Math.min(end(to), mid + (tr.duration - half));
    if (t >= start && t < stop && stop > start) {
      return {
        transition: tr,
        from,
        to,
        progress: Math.max(0, Math.min(1, (t - start) / (stop - start))),
      };
    }
  }
  return null;
}
export function validate(p: Project) {
  p = projectSchema.parse(p);
  const cues=p.titles.filter(t=>t.caption).sort((a,b)=>a.start-b.start);
  if(cues.some((t,i)=>i>0&&t.start<cues[i-1].out))throw Error('Caption times overlap');
  for (const t of p.titles)
    if (t.out <= t.start) throw Error("Title end must follow start");
  for (const rows of [p.clips, p.assets, p.titles, p.transitions, p.markers])
    if (new Set(rows.map((r) => r.id)).size !== rows.length)
      throw Error("Duplicate identifier");
  for (const tr of p.transitions) {
    const from = p.clips.find((c) => c.id === tr.from);
    const to = p.clips.find((c) => c.id === tr.to);
    if (!from || !to) throw Error("Transition references missing clip");
    if (from.track !== to.track)
      throw Error("Transition clips must be on the same track");
    if (end(from) !== to.start)
      throw Error("Transition clips must be adjacent");
    if (tr.duration > Math.min(clipDuration(from), clipDuration(to)))
      throw Error("Transition exceeds clip duration");
  }
  for (const c of p.clips) {
    const a = p.assets.find((a) => a.id === c.asset);
    if (
      !a ||
      c.in >= c.out ||
      c.out > a.duration ||
      !Number.isSafeInteger(end(c))
    )
      throw Error("Clip exceeds source bounds");
    if (
      p.clips.some(
        (b) =>
          b !== c &&
          b.track === c.track &&
          b.start < end(c) &&
          c.start < end(b),
      )
    )
      throw Error("Clips overlap on this track");
  }
  return p;
}
function pruneTransitions(p: Project) {
  p.transitions = p.transitions.filter((tr) => {
    const from = p.clips.find((c) => c.id === tr.from);
    const to = p.clips.find((c) => c.id === tr.to);
    return (
      from &&
      to &&
      from.track === to.track &&
      end(from) === to.start &&
      tr.duration <= Math.min(clipDuration(from), clipDuration(to))
    );
  });
}
export function transact(
  original: Project,
  operations: Operation[],
  revision: number,
): Project {
  if (original.revision !== revision)
    throw Error("Timeline changed. Review a new plan.");
  const p = structuredClone(original);
  for (const o of z.array(op).min(1).max(200).parse(operations)) {
    if (o.type === "title") {
      const i = p.titles.findIndex((t) => t.id === o.title.id);
      if (i < 0) p.titles.push(o.title);
      else p.titles[i] = o.title;
      continue;
    }
    if (o.type === "delete_title") {
      if (!p.titles.some((t) => t.id === o.id)) throw Error("Unknown title");
      p.titles = p.titles.filter((t) => t.id !== o.id);
      continue;
    }
    if (o.type === "asset") {
      p.assets.push(o.asset);
      continue;
    }
    if (o.type === "remove_asset") {
      if (!p.assets.some((a) => a.id === o.id)) throw Error("Unknown media asset");
      for (const rc of p.clips.filter((b) => b.asset === o.id)) {
        if (p.locked[rc.track]) throw Error("Track is locked");
      }
      p.clips = p.clips.filter((b) => b.asset !== o.id);
      p.assets = p.assets.filter((a) => a.id !== o.id);
      continue;
    }
    if (o.type === "aspect") {
      p.aspect = o.value;
      continue;
    }
    if (o.type === "track_state") {
      if (p.locked[o.track]) throw Error("Track is locked");
      p[o.key][o.track] = o.value;
      continue;
    }
    if (o.type === "lock") {
      p.locked[o.track] = o.value;
      continue;
    }
    if (o.type === "add_transition") {
      const from = p.clips.find((c) => c.id === o.transition.from);
      const to = p.clips.find((c) => c.id === o.transition.to);
      if (!from || !to) throw Error("Select adjacent clips for transition");
      if (p.locked[from.track] || p.locked[to.track])
        throw Error("Track is locked");
      p.transitions = p.transitions.filter(
        (t) =>
          !(t.from === o.transition.from && t.to === o.transition.to) &&
          t.id !== o.transition.id,
      );
      p.transitions.push(o.transition);
      continue;
    }
    if (o.type === "remove_transition") {
      if (!p.transitions.some((t) => t.id === o.id))
        throw Error("Unknown transition");
      p.transitions = p.transitions.filter((t) => t.id !== o.id);
      continue;
    }
    if (o.type === "add_marker") {
      const i = p.markers.findIndex((m) => m.id === o.marker.id);
      if (i < 0) p.markers.push(o.marker);
      else p.markers[i] = o.marker;
      continue;
    }
    if (o.type === "remove_marker") {
      if (!p.markers.some((m) => m.id === o.id)) throw Error("Unknown marker");
      p.markers = p.markers.filter((m) => m.id !== o.id);
      continue;
    }
    if (o.type === "insert") {
      if (p.locked[o.clip.track]) throw Error("Track is locked");
      p.clips.push(o.clip);
      continue;
    }
    const c = p.clips.find((c) => c.id === o.id);
    if (!c) throw Error("Select an existing clip");
    if (p.locked[c.track]) throw Error("Track is locked");
    switch (o.type) {
      case "split": {
        if (o.at <= c.start || o.at >= end(c))
          throw Error("Split inside the selected clip");
        const localAt = o.at - c.start;
        const mid = c.in + Math.round(localAt * (c.speed ?? 1));
        if (mid <= c.in || mid >= c.out)
          throw Error("Split inside the selected clip");
        const leftKfs = (c.keyframes ?? []).filter((k) => k.time < localAt);
        const rightKfs = (c.keyframes ?? [])
          .filter((k) => k.time >= localAt)
          .map((k) => ({ ...k, time: k.time - localAt }));
        const leftMk = (c.markers ?? []).filter((m) => m.time < localAt);
        const rightMk = (c.markers ?? [])
          .filter((m) => m.time >= localAt)
          .map((m) => ({ ...m, time: m.time - localAt }));
        p.clips.push({
          ...structuredClone(c),
          id: o.right,
          start: o.at,
          in: mid,
          keyframes: rightKfs,
          markers: rightMk,
        });
        c.out = mid;
        c.keyframes = leftKfs;
        c.markers = leftMk;
        for (const tr of p.transitions) {
          if (tr.from === c.id) tr.from = o.right;
        }
        break;
      }
      case "properties":
        Object.assign(c, o.values);
        break;
      case "trim":
        c.start += Math.round((o.in - c.in) / (c.speed ?? 1));
        c.in = o.in;
        c.out = o.out;
        break;
      case "move":
        if (p.locked[o.track]) throw Error("Destination track is locked");
        c.start = o.start;
        c.track = o.track;
        break;
      case "delete":
        for (const b of p.clips) {
          if (b.linkedId === c.id) b.linkedId = undefined;
        }
        p.clips = p.clips.filter((b) => b.id !== c.id);
        break;
      case "unlink": {
        const partner = c.linkedId
          ? p.clips.find((b) => b.id === c.linkedId)
          : undefined;
        c.linkedId = undefined;
        if (partner) partner.linkedId = undefined;
        break;
      }
      case "mute":
        c.muted = o.value;
        break;
      case "speed":
        c.speed = o.value;
        break;
      case "grade":
        c.grade = o.grade;
        break;
      case "set_keyframe": {
        const list = (c.keyframes ?? []).filter(
          (k) =>
            !(k.prop === o.keyframe.prop && k.time === o.keyframe.time),
        );
        list.push(o.keyframe);
        c.keyframes = list.sort((a, b) => a.time - b.time);
        break;
      }
      case "remove_keyframe":
        c.keyframes = (c.keyframes ?? []).filter(
          (k) => !(k.prop === o.prop && k.time === o.time),
        );
        break;
      case "add_clip_marker": {
        const list = (c.markers ?? []).filter((m) => m.id !== o.marker.id);
        list.push(o.marker);
        c.markers = list.sort((a, b) => a.time - b.time);
        break;
      }
      case "remove_clip_marker":
        c.markers = (c.markers ?? []).filter((m) => m.id !== o.markerId);
        break;
      case "add_effect":
        if (!EFFECT_REGISTRY.some((d) => d.type === o.effect.type))
          throw Error("Unknown effect");
        c.effects = [...(c.effects ?? []), o.effect];
        break;
      case "update_effect":
        c.effects = (c.effects ?? []).map((fx) =>
          fx.id === o.effectId
            ? {
                ...fx,
                enabled: o.enabled ?? fx.enabled,
                params: o.params ? { ...fx.params, ...o.params } : fx.params,
              }
            : fx,
        );
        break;
      case "remove_effect":
        c.effects = (c.effects ?? []).filter((fx) => fx.id !== o.effectId);
        c.keyframes = (c.keyframes ?? []).filter(
          (k) => !k.prop.startsWith(`fx:${o.effectId}:`),
        );
        break;
      case "set_mask":
        c.mask = o.mask ?? undefined;
        if (!o.mask || o.mask.shape === "none") {
          c.keyframes = (c.keyframes ?? []).filter(
            (k) => !k.prop.startsWith("mask."),
          );
        }
        break;
      case "set_rotoscope":
        c.rotoscope = o.rotoscope ?? undefined;
        if (!o.rotoscope || !o.rotoscope.enabled) {
          c.keyframes = (c.keyframes ?? []).filter(
            (k) => !k.prop.startsWith("roto."),
          );
        }
        break;
      default:
        c[o.type] = o.value;
    }
  }
  pruneTransitions(p);
  p.revision++;
  return validate(p);
}
export function ripple(p: Project, c: Clip): Operation[] {
  const delta = clipDuration(c);
  return [
    { type: "delete", id: c.id },
    ...p.clips
      .filter((b) => b.track === c.track && b.start >= end(c))
      .map((b) => ({
        type: "move" as const,
        id: b.id,
        track: b.track,
        start: b.start - delta,
      })),
  ];
}
export function newClip(asset: Asset, start: number, track = 0): Clip {
  return {
    ...motion.parse({}),
    id: crypto.randomUUID(),
    asset: asset.id,
    start,
    track,
    in: 0,
    out: asset.duration,
    volume: 0,
    muted: false,
    scale: 1,
    rotation: 0,
    opacity: 1,
    speed: 1,
    grade: defaultGrade(),
    effects: [],
    keyframes: [],
    markers: [],
  };
}
export function insertAssetClips(
  asset: Asset,
  start: number,
  track = 0,
): Clip[] {
  if (asset.video && asset.audio && track < 3) {
    const vId = crypto.randomUUID();
    const aId = crypto.randomUUID();
    return [
      {
        ...newClip(asset, start, track),
        id: vId,
        picture: true,
        sound: false,
        linkedId: aId,
      },
      {
        ...newClip(asset, start, Math.min(5, track + 3)),
        id: aId,
        picture: false,
        sound: true,
        linkedId: vId,
      },
    ];
  }
  return [newClip(asset, start, track)];
}
