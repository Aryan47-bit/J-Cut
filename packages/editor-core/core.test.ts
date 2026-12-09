import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  project,
  newClip,
  transact,
  scene,
  frameTime,
  evaluateClip,
  evaluateEffectParams,
  evaluateMask,
  activeTransition,
  clipDuration,
  createEffectInstance,
  insertAssetClips,
} from "./index";
import { plan } from "./planner";
const asset = {
  id: crypto.randomUUID(),
  name: "Tone",
  duration: 10000000,
  audio: true,
  video: true,
  origin: 0,
  kind: "media" as const,
};
const c = newClip(asset, 0),
  p = transact(
    project(),
    [
      { type: "asset", asset },
      { type: "insert", clip: c },
    ],
    0,
  );
describe("timeline", () => {
  it("partitions every interior source position without overlap", () =>
    fc.assert(
      fc.property(fc.integer({ min: 1, max: asset.duration - 1 }), (at) => {
        const q = transact(
          p,
          [{ type: "split", id: c.id, at, right: crypto.randomUUID() }],
          1,
        );
        expect(scene(q, at)).toHaveLength(1);
        expect(scene(q, at)[0].in).toBe(at);
        expect(q.clips[0].out).toBe(at);
      }),
    ));
  it("rejects locked, stale and partially invalid batches", () => {
    expect(() =>
      transact(
        p,
        [
          { type: "lock", track: 0, value: true },
          { type: "delete", id: c.id },
        ],
        1,
      ),
    ).toThrow();
    expect(p.locked[0]).toBe(false);
    expect(() => transact(p, [{ type: "delete", id: c.id }], 0)).toThrow();
  });
  it("derives fractional frame timestamps independently", () =>
    expect(frameTime(30000, 30000, 1001)).toBe(1001000000));
  it.each([
    "mute",
    "unmute",
    "split at playhead",
    "split at 2 seconds",
    "move to 1 s",
    "trim start by 1 s",
    "trim end by 1 s",
    "set volume to -3 db",
    "set opacity to 80%",
    "rotate to 90 degrees",
    "scale to 2x",
    "set aspect 9:16",
    "delete clip",
  ])("validates prompt %s", (s) =>
    expect(transact(p, plan(s, c, 2000000), 1).revision).toBe(2),
  );
  it("rejects unsupported intent and invalid numbers", () => {
    expect(() => plan("upload my footage", c, 0)).toThrow();
    expect(() => transact(p, plan("set opacity to 120%", c, 0), 1)).toThrow();
  });
  it("evaluates keyframes, speed, transitions, grades and markers", () => {
    const rightId = crypto.randomUUID();
    const trId = crypto.randomUUID();
    const mkId = crypto.randomUUID();
    const q = transact(
      p,
      [
        { type: "speed", id: c.id, value: 2 },
        {
          type: "set_keyframe",
          id: c.id,
          keyframe: { prop: "scale", time: 0, value: 1, easing: "linear" },
        },
        {
          type: "set_keyframe",
          id: c.id,
          keyframe: {
            prop: "scale",
            time: 2000000,
            value: 2,
            easing: "linear",
          },
        },
        {
          type: "grade",
          id: c.id,
          grade: {
            preset: "cinematic",
            exposure: 0,
            contrast: 0,
            saturation: 0,
            temperature: 0,
            tint: 0,
          },
        },
        {
          type: "add_marker",
          marker: {
            id: mkId,
            time: 1000000,
            label: "Intro",
            color: "#baa1ff",
          },
        },
      ],
      1,
    );
    expect(clipDuration(q.clips[0])).toBe(5000000);
    expect(evaluateClip(q.clips[0], 1000000).scale).toBeCloseTo(1.5, 5);
    expect(q.markers).toHaveLength(1);

    const r = transact(
      q,
      [
        { type: "split", id: c.id, at: 2000000, right: rightId },
        {
          type: "add_transition",
          transition: {
            id: trId,
            from: c.id,
            to: rightId,
            type: "dissolve",
            duration: 1000000,
          },
        },
      ],
      2,
    );
    expect(r.clips).toHaveLength(2);
    expect(r.transitions).toHaveLength(1);
    const active = activeTransition(r, 2000000);
    expect(active?.progress).toBeCloseTo(0.5, 5);

    const cmId = crypto.randomUUID();
    const withClipMarker = transact(
      r,
      [
        {
          type: "add_clip_marker",
          id: r.clips[1].id,
          marker: {
            id: cmId,
            time: 500000,
            label: "Beat",
            color: "#6ee7b7",
          },
        },
      ],
      3,
    );
    expect(withClipMarker.clips[1].markers).toHaveLength(1);
    const removedClipMarker = transact(
      withClipMarker,
      [{ type: "remove_clip_marker", id: r.clips[1].id, markerId: cmId }],
      4,
    );
    expect(removedClipMarker.clips[1].markers).toHaveLength(0);

    const movedToAudio3 = transact(
      removedClipMarker,
      [{ type: "move", id: r.clips[1].id, start: 0, track: 5 }],
      5,
    );
    expect(movedToAudio3.clips[1].track).toBe(5);
    const removedAsset = transact(
      movedToAudio3,
      [{ type: "remove_asset", id: asset.id }],
      6,
    );
    expect(removedAsset.assets).toHaveLength(0);
    expect(removedAsset.clips).toHaveLength(0);

    const fx = createEffectInstance("gaussian_blur");
    const withFx = transact(
      p,
      [
        { type: "add_effect", id: c.id, effect: fx },
        {
          type: "set_keyframe",
          id: c.id,
          keyframe: {
            prop: `fx:${fx.id}:radius`,
            time: 0,
            value: 0,
            easing: "linear",
          },
        },
        {
          type: "set_keyframe",
          id: c.id,
          keyframe: {
            prop: `fx:${fx.id}:radius`,
            time: 2000000,
            value: 20,
            easing: "linear",
          },
        },
        {
          type: "set_mask",
          id: c.id,
          mask: {
            shape: "ellipse",
            x: 0.5,
            y: 0.5,
            width: 0.5,
            height: 0.5,
            feather: 0.05,
            expansion: 0,
            inverted: false,
            closed: true,
            points: [],
          },
        },
      ],
      1,
    );
    expect(
      evaluateEffectParams(withFx.clips[0], withFx.clips[0].effects[0], 1000000)
        .radius,
    ).toBeCloseTo(10, 5);
    expect(evaluateMask(withFx.clips[0], 0)?.shape).toBe("ellipse");

    const linked = insertAssetClips(asset, 0, 0);
    expect(linked).toHaveLength(2);
    expect(linked[0].track).toBe(0);
    expect(linked[1].track).toBe(3);
    expect(linked[0].linkedId).toBe(linked[1].id);
    const lp = transact(
      project(),
      [
        { type: "asset", asset },
        ...linked.map((clip) => ({ type: "insert" as const, clip })),
      ],
      0,
    );
    const unlinked = transact(lp, [{ type: "unlink", id: linked[0].id }], 1);
    expect(unlinked.clips[0].linkedId).toBeUndefined();
    expect(unlinked.clips[1].linkedId).toBeUndefined();
  });
});
