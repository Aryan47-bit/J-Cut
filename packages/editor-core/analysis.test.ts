import { it, expect } from "vitest";
import {
  readCues,
  writeCues,
  quietRanges,
  removeRanges,
  detectBeats,
  syncCutsToBeats,
  selectHighlights,
  smoothReframeKeyframes,
  searchCues,
  removeTranscriptCue,
} from "./analysis";
import { project, newClip, transact, duration } from "./index";

it("round trips UTF-8 subtitle timing in both containers", () => {
  const [cue] = readCues("1\n00:00:00,125 --> 00:00:02,250\nHello");
  for (const vtt of [true, false])
    expect(readCues(writeCues([cue], vtt))[0]).toMatchObject({
      text: "Hello",
      start: 125000,
      out: 2250000,
    });
});
it("rejects overlapping cues", () =>
  expect(() =>
    readCues(
      "1\n00:00:00,100 --> 00:00:02,000\nA\n\n2\n00:00:01,900 --> 00:00:03,000\nB",
    ),
  ).toThrow());
it("preserves padding and ripples only the selected track", () => {
  const a = {
      id: crypto.randomUUID(),
      duration: 3000000,
      name: "Speech",
      audio: true,
      video: false,
      origin: 0,
      kind: "media" as const,
    },
    c = newClip(a, 0);
  const p = transact(
      project(),
      [
        { type: "asset", asset: a },
        { type: "insert", clip: c },
      ],
      0,
    ),
    data = new Float32Array(3000).fill(0.4);
  data.fill(0, 1000, 2000);
  const ranges = quietRanges([data], 1000, c, 0.6, -45, 0.1);
  expect(ranges).toEqual([{ start: 1100000, out: 1900000 }]);
  expect(duration(transact(p, removeRanges(p, c, ranges), 1))).toBe(2200000);
});
it("detects audio onset beats and aligns cuts", () => {
  const rate = 1000;
  const a = {
    id: crypto.randomUUID(),
    duration: 4000000,
    name: "Beat",
    audio: true,
    video: false,
    origin: 0,
    kind: "media" as const,
  };
  const c = newClip(a, 0);
  const p = transact(
    project(),
    [
      { type: "asset", asset: a },
      { type: "insert", clip: c },
    ],
    0,
  );
  const pcm = new Float32Array(4000).fill(0.01);
  for (const ms of [1000, 2000, 3000]) {
    for (let i = ms; i < ms + 40; i++) pcm[i] = 0.9;
  }
  const beats = detectBeats([pcm], rate, c, 0.4);
  expect(beats.length).toBeGreaterThanOrEqual(2);
  const ops = syncCutsToBeats(p, 0, beats, 400000);
  const q = transact(p, ops, 1);
  expect(q.clips.length).toBeGreaterThan(1);
});
it("selects highlights under target duration", () => {
  const a = {
    id: crypto.randomUUID(),
    duration: 10000000,
    name: "Talk",
    audio: true,
    video: true,
    origin: 0,
    kind: "media" as const,
  };
  const c = newClip(a, 0);
  const p = transact(
    project(),
    [
      { type: "asset", asset: a },
      { type: "insert", clip: c },
    ],
    0,
  );
  const pcm = new Float32Array(10000).fill(0.05);
  pcm.fill(0.8, 3000, 6000);
  const ops = selectHighlights(c, [pcm], 1000, [3000000, 6000000], 3);
  const q = transact(p, ops, 1);
  expect(duration(q)).toBeLessThanOrEqual(3000000);
  expect(q.clips.length).toBeGreaterThanOrEqual(1);
});
it("smooths reframe keyframes and searches/removes transcript cues", () => {
  const kfs = smoothReframeKeyframes([
    { timeUs: 0, centerX: -0.2 },
    { timeUs: 500000, centerX: 0.2 },
  ]);
  expect(kfs).toHaveLength(2);
  expect(kfs[0].prop).toBe("x");
  const a = {
    id: crypto.randomUUID(),
    duration: 5000000,
    name: "Speech",
    audio: true,
    video: true,
    origin: 0,
    kind: "media" as const,
  };
  const c = newClip(a, 0);
  const cue = {
    id: crypto.randomUUID(),
    start: 1000000,
    out: 2000000,
    text: "remove this part",
    size: 38,
    color: "#ffffff",
    x: 0.5,
    y: 0.86,
    caption: true,
  };
  const p = transact(
    project(),
    [
      { type: "asset", asset: a },
      { type: "insert", clip: c },
      { type: "title", title: cue },
    ],
    0,
  );
  expect(searchCues(p.titles, "remove")).toHaveLength(1);
  const q = transact(p, removeTranscriptCue(p, cue, 0), 1);
  expect(q.titles).toHaveLength(0);
  expect(duration(q)).toBe(4000000);
});
