import {
  type Clip,
  type Keyframe,
  type Project,
  type Operation,
  type Title,
  clipDuration,
  end,
} from "./index";

export function readCues(text: string): Title[] {
  const blocks = text
    .replace(/^\uFEFF/, "")
    .replace(/\r/g, "")
    .trim()
    .split(/\n\s*\n/);
  if (blocks[0]?.startsWith("WEBVTT")) blocks.shift();
  if (!blocks.length || blocks.length > 200)
    throw Error(
      "Import between 1 and 200 plain-text subtitle cues at once.",
    );
  const stamp = (value: string) => {
    const match = /^(?:(\d+):)?(\d{2}):(\d{2})[,.](\d{3})$/.exec(value);
    if (!match || +match[2] > 59 || +match[3] > 59)
      throw Error("Invalid subtitle time: " + value);
    return (
      ((Number(match[1] ?? 0) * 3600 +
        Number(match[2]) * 60 +
        Number(match[3])) *
        1000 +
        Number(match[4])) *
      1000
    );
  };
  let previous = 0;
  return blocks.map((block) => {
    const lines = block.split("\n");
    if (!lines[0].includes("-->")) lines.shift();
    const range = lines.shift()?.trim().split(/\s+-->\s+/);
    if (!range || range.length !== 2)
      throw Error("Invalid subtitle time range.");
    const start = stamp(range[0]),
      out = stamp(range[1]),
      content = lines.join("\n");
    if (
      start < previous ||
      out <= start ||
      !content.trim() ||
      content.length > 1000
    )
      throw Error("Check cue order, duration and text.");
    previous = out;
    return {
      id: crypto.randomUUID(),
      start,
      out,
      text: content,
      size: 38,
      color: "#ffffff",
      x: 0.5,
      y: 0.86,
      caption: true,
    };
  });
}

export function writeCues(titles: Title[], vtt: boolean) {
  const stamp = (us: number) => {
    const ms = Math.round(us / 1000),
      pad = (n: number, w = 2) => String(n).padStart(w, "0");
    return (
      pad(Math.floor(ms / 3600000)) +
      ":" +
      pad(Math.floor(ms / 60000) % 60) +
      ":" +
      pad(Math.floor(ms / 1000) % 60) +
      (vtt ? "." : ",") +
      pad(ms % 1000, 3)
    );
  };
  return (
    (vtt ? "WEBVTT\n\n" : "") +
    titles
      .filter((t) => t.caption)
      .sort((a, b) => a.start - b.start)
      .map(
        (t, i) =>
          i + 1 + "\n" + stamp(t.start) + " --> " + stamp(t.out) + "\n" + t.text + "\n",
      )
      .join("\n")
  );
}

export type Interval = { start: number; out: number };

export function quietRanges(
  channels: Float32Array[],
  rate: number,
  clip: Clip,
  minSeconds: number,
  thresholdDb: number,
  paddingSeconds: number,
): Interval[] {
  if (
    !channels.length ||
    !Number.isFinite(minSeconds) ||
    minSeconds <= 0 ||
    !Number.isFinite(thresholdDb) ||
    thresholdDb > 0 ||
    thresholdDb < -100 ||
    paddingSeconds < 0 ||
    !Number.isFinite(paddingSeconds)
  )
    throw Error("Check the silence settings.");
  const ranges: Interval[] = [],
    from = Math.ceil((clip.in * rate) / 1e6),
    to = Math.min(channels[0].length, Math.ceil((clip.out * rate) / 1e6)),
    window = Math.max(1, Math.round(rate * 0.02)),
    threshold = 10 ** (thresholdDb / 20);
  let first = -1;
  function finish(at: number) {
    if (first >= 0 && at - first >= minSeconds * rate) {
      const start = Math.ceil((first / rate + paddingSeconds) * 1e6),
        out = Math.floor((at / rate - paddingSeconds) * 1e6);
      if (out > start) ranges.push({ start, out });
    }
    first = -1;
  }
  for (let i = from; i < to; i += window) {
    const last = Math.min(to, i + window);
    let loudest = 0;
    for (const data of channels) {
      let power = 0;
      for (let n = i; n < last; n++) power += data[n] * data[n];
      loudest = Math.max(loudest, Math.sqrt(power / (last - i)));
    }
    if (loudest <= threshold) {
      if (first < 0) first = i;
    } else finish(i);
  }
  finish(to);
  return ranges;
}

export function removeRanges(p: Project, c: Clip, ranges: Interval[]): Operation[] {
  if (!ranges.length) throw Error("No qualifying quiet intervals found.");
  if (ranges.length > 80) throw Error("Select a shorter clip for one review.");
  const ops: Operation[] = [{ type: "delete", id: c.id }];
  let source = c.in,
    cursor = c.start;
  const spd = c.speed ?? 1;
  const keep = (out: number) => {
    if (out > source) {
      ops.push({
        type: "insert",
        clip: { ...c, id: crypto.randomUUID(), start: cursor, in: source, out },
      });
      cursor += Math.max(1, Math.round((out - source) / spd));
    }
  };
  for (const r of ranges) {
    if (r.start < source || r.out <= r.start || r.out > c.out)
      throw Error("Invalid source interval");
    keep(r.start);
    source = r.out;
  }
  keep(c.out);
  const removed = end(c) - cursor;
  for (const other of p.clips.filter(
    (b) => b.track === c.track && b.start >= end(c),
  ))
    ops.push({
      type: "move",
      id: other.id,
      track: c.track,
      start: other.start - removed,
    });
  return ops;
}

export function detectBeats(
  channels: Float32Array[],
  rate: number,
  clip: Clip,
  minGapSeconds = 0.28,
): number[] {
  if (!channels.length || rate <= 0) return [];
  const win = Math.max(1, Math.round(rate * 0.02));
  const from = Math.max(0, Math.floor((clip.in * rate) / 1e6));
  const to = Math.min(channels[0].length, Math.ceil((clip.out * rate) / 1e6));
  const energies: number[] = [];
  for (let i = from; i < to; i += win) {
    const last = Math.min(to, i + win);
    let sum = 0;
    for (const ch of channels) {
      for (let n = i; n < last; n++) sum += ch[n] * ch[n];
    }
    energies.push(Math.sqrt(sum / (channels.length * (last - i))));
  }
  if (energies.length < 3) return [];
  const flux = energies.map((e, i) => (i === 0 ? 0 : Math.max(0, e - energies[i - 1])));
  const beats: number[] = [];
  const spd = clip.speed ?? 1;
  const minGapUs = Math.round(minGapSeconds * 1e6);
  const halfWin = 15;
  for (let i = 1; i < flux.length - 1; i++) {
    const lo = Math.max(0, i - halfWin),
      hi = Math.min(flux.length, i + halfWin + 1);
    let mean = 0;
    for (let j = lo; j < hi; j++) mean += flux[j];
    mean /= hi - lo;
    let variance = 0;
    for (let j = lo; j < hi; j++) variance += (flux[j] - mean) ** 2;
    const thresh = mean + 1.4 * Math.sqrt(variance / (hi - lo)) + 0.005;
    if (flux[i] > thresh && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1]) {
      const srcOffsetUs = Math.round(((i * win) / rate) * 1e6);
      const tUs = clip.start + Math.round(srcOffsetUs / spd);
      if (!beats.length || tUs - beats[beats.length - 1] >= minGapUs) {
        beats.push(tUs);
      }
    }
  }
  return beats;
}

export function syncCutsToBeats(
  p: Project,
  track: number,
  beatsUs: number[],
  minClipUs = 400000,
): Operation[] {
  if (!beatsUs.length) throw Error("No beats detected to align.");
  const clips = p.clips
    .filter((c) => c.track === track)
    .sort((a, b) => a.start - b.start);
  if (!clips.length) throw Error("No clips on the selected track.");
  const ops: Operation[] = [];
  for (const c of clips) {
    const cEnd = end(c);
    const innerBeats = beatsUs.filter(
      (b) => b >= c.start + minClipUs && b <= cEnd - minClipUs,
    );
    if (!innerBeats.length) continue;
    // Split at evenly spaced beats (at most every 2nd beat if dense)
    let prevStart = c.start;
    let targetId = c.id;
    for (const b of innerBeats) {
      if (b - prevStart < minClipUs || cEnd - b < minClipUs) continue;
      const rightId = crypto.randomUUID();
      ops.push({ type: "split", id: targetId, at: b, right: rightId });
      targetId = rightId;
      prevStart = b;
      if (ops.length >= 60) break;
    }
    if (ops.length >= 60) break;
  }
  if (!ops.length) throw Error("No clip intervals long enough to split on beats.");
  return ops;
}

export function selectHighlights(
  clip: Clip,
  channels: Float32Array[] | undefined,
  rate: number,
  scenesUs: number[],
  targetSeconds: number,
): Operation[] {
  if (!Number.isFinite(targetSeconds) || targetSeconds <= 0)
    throw Error("Target highlight duration must be positive.");
  const targetUs = Math.round(targetSeconds * 1e6);
  const dur = clipDuration(clip);
  if (dur <= targetUs)
    throw Error("Clip is already shorter than the requested highlight length.");
  const spd = clip.speed ?? 1;
  // Convert timeline scene cuts to source boundaries
  const boundaries = [clip.in];
  for (const s of scenesUs) {
    const src = clip.in + Math.round((s - clip.start) * spd);
    if (src > boundaries[boundaries.length - 1] + 500000 && src < clip.out - 500000) {
      boundaries.push(src);
    }
  }
  if (boundaries.length === 1) {
    const step = 3000000;
    for (let t = clip.in + step; t < clip.out - 1000000; t += step) {
      boundaries.push(t);
    }
  }
  boundaries.push(clip.out);

  const candidates = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const segIn = boundaries[i],
      segOut = boundaries[i + 1];
    let score = 0.5;
    if (channels?.length) {
      const from = Math.max(0, Math.floor((segIn * rate) / 1e6));
      const to = Math.min(channels[0].length, Math.ceil((segOut * rate) / 1e6));
      let sum = 0;
      const count = Math.max(1, to - from);
      for (let n = from; n < to; n += 16) sum += Math.abs(channels[0][n]);
      score = (sum / Math.max(1, count / 16)) * 10 + 0.1;
    }
    candidates.push({ in: segIn, out: segOut, score, idx: i });
  }
  const ranked = [...candidates].sort((a, b) => b.score - a.score);
  const chosen: typeof candidates = [];
  let accUs = 0;
  for (const seg of ranked) {
    const segDur = Math.round((seg.out - seg.in) / spd);
    if (accUs + segDur <= targetUs || chosen.length === 0) {
      chosen.push(seg);
      accUs += segDur;
      if (accUs >= targetUs) break;
    }
  }
  chosen.sort((a, b) => a.idx - b.idx);
  const ops: Operation[] = [{ type: "delete", id: clip.id }];
  let cursor = clip.start;
  for (const seg of chosen) {
    const segDur = Math.round((seg.out - seg.in) / spd);
    const clampedOut =
      accUs > targetUs && seg === chosen[chosen.length - 1]
        ? Math.min(seg.out, seg.in + Math.round((targetUs - (accUs - segDur)) * spd))
        : seg.out;
    if (clampedOut > seg.in) {
      ops.push({
        type: "insert",
        clip: {
          ...clip,
          id: crypto.randomUUID(),
          start: cursor,
          in: seg.in,
          out: clampedOut,
          keyframes: [],
        },
      });
      cursor += Math.max(1, Math.round((clampedOut - seg.in) / spd));
    }
  }
  return ops;
}

export function smoothReframeKeyframes(
  samples: { timeUs: number; centerX: number }[],
): Keyframe[] {
  if (!samples.length) return [];
  const smoothed: Keyframe[] = [];
  let ema = samples[0].centerX;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (Math.abs(s.centerX - ema) > 0.25) {
      ema = s.centerX;
    } else {
      ema = ema * 0.65 + s.centerX * 0.35;
    }
    const val = Math.max(-0.45, Math.min(0.45, Number((-ema).toFixed(3))));
    smoothed.push({
      prop: "x",
      time: Math.max(0, Math.round(s.timeUs)),
      value: val,
      easing: "easeInOut",
    });
  }
  return smoothed;
}

export function searchCues(titles: Title[], query: string): Title[] {
  const q = query.trim().toLowerCase();
  if (!q) return titles.filter((t) => t.caption);
  return titles.filter((t) => t.caption && t.text.toLowerCase().includes(q));
}

export function removeTranscriptCue(
  p: Project,
  cue: Title,
  track?: number,
): Operation[] {
  const ops: Operation[] = [{ type: "delete_title", id: cue.id }];
  if (typeof track !== "number") return ops;
  const target = p.clips.find(
    (c) => c.track === track && c.start <= cue.start && end(c) >= cue.out,
  );
  if (!target) return ops;
  const dur = cue.out - cue.start;
  const spd = target.speed ?? 1;
  const cutIn = target.in + Math.round((cue.start - target.start) * spd);
  const cutOut = target.in + Math.round((cue.out - target.start) * spd);
  if (cutIn > target.in && cutOut < target.out) {
    ops.push(
      { type: "trim", id: target.id, in: target.in, out: cutIn },
      {
        type: "insert",
        clip: {
          ...target,
          id: crypto.randomUUID(),
          start: cue.start,
          in: cutOut,
          out: target.out,
          keyframes: [],
        },
      },
    );
    for (const b of p.clips.filter(
      (x) => x.track === track && x.start >= end(target),
    )) {
      ops.push({ type: "move", id: b.id, track, start: b.start - dur });
    }
  } else if (cutIn <= target.in && cutOut < target.out) {
    ops.push({ type: "trim", id: target.id, in: cutOut, out: target.out });
    ops.push({ type: "move", id: target.id, track, start: target.start });
  } else if (cutIn > target.in && cutOut >= target.out) {
    ops.push({ type: "trim", id: target.id, in: target.in, out: cutIn });
  }
  for (const t of p.titles.filter((x) => x.caption && x.id !== cue.id && x.start >= cue.out)) {
    ops.push({
      type: "title",
      title: { ...t, start: t.start - dur, out: t.out - dur },
    });
  }
  return ops;
}
