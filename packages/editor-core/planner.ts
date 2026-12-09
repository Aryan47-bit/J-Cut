import {
  type Clip,
  type GradePreset,
  type Operation,
  type Project,
  type TransitionType,
  end,
  gradePresetSchema,
  projectSchema,
  transitionTypeSchema,
} from "./index";

export interface PlanResult {
  operations: Operation[];
  summary: string;
  assumptions: string[];
  warnings: string[];
}

export function plan(
  prompt: string,
  clip: Clip | undefined,
  playhead: number,
  project?: Project,
): Operation[] {
  return planDetailed(prompt, clip, playhead, project).operations;
}

export function planDetailed(
  prompt: string,
  clip: Clip | undefined,
  playhead: number,
  project?: Project,
): PlanResult {
  const raw = prompt.trim();
  const s = raw.toLowerCase();

  const aspect = /^set aspect (16:9|9:16|1:1|4:5)$/.exec(s);
  if (aspect) {
    return {
      operations: [
        { type: "aspect", value: projectSchema.shape.aspect.parse(aspect[1]) },
      ],
      summary: `Set composition aspect ratio to ${aspect[1]}.`,
      assumptions: [],
      warnings: [],
    };
  }

  const markerMatch = /^add marker(?:\s+(.+))?$/i.exec(raw);
  if (markerMatch) {
    const label = (markerMatch[1] ?? "Marker").trim().slice(0, 120);
    return {
      operations: [
        {
          type: "add_marker",
          marker: {
            id: crypto.randomUUID(),
            time: Math.max(0, Math.round(playhead)),
            label,
            color: "#baa1ff",
          },
        },
      ],
      summary: `Add marker "${label}" at ${(playhead / 1e6).toFixed(2)} s.`,
      assumptions: ["Placed at current playhead."],
      warnings: [],
    };
  }

  const titleMatch = /^add title\s+(.+)$/i.exec(raw);
  if (titleMatch) {
    const text = titleMatch[1].trim().slice(0, 1000);
    const start = Math.max(0, Math.round(playhead));
    return {
      operations: [
        {
          type: "title",
          title: {
            id: crypto.randomUUID(),
            start,
            out: start + 3000000,
            text,
            size: 48,
            color: "#ffffff",
            x: 0.5,
            y: 0.8,
          },
        },
      ],
      summary: `Add 3-second title "${text}" at ${(start / 1e6).toFixed(2)} s.`,
      assumptions: ["Default 3-second duration at playhead."],
      warnings: [],
    };
  }

  if (!clip) throw Error("Select the clip you want to edit.");
  const id = clip.id;

  if (s === "mute" || s === "unmute") {
    return {
      operations: [{ type: "mute", id, value: s === "mute" }],
      summary: `${s === "mute" ? "Mute" : "Unmute"} selected clip.`,
      assumptions: [],
      warnings: [],
    };
  }
  if (s === "delete clip") {
    return {
      operations: [{ type: "delete", id }],
      summary: "Delete selected clip.",
      assumptions: [],
      warnings: ["Timeline gap is preserved unless you ripple delete."],
    };
  }
  if (s === "split at playhead") {
    return {
      operations: [{ type: "split", id, at: playhead, right: crypto.randomUUID() }],
      summary: `Split selected clip at ${(playhead / 1e6).toFixed(2)} s.`,
      assumptions: [],
      warnings: [],
    };
  }

  // Color presets
  if (
    s === "make this cinematic" ||
    s === "apply cinematic look" ||
    s === "black and white" ||
    /^apply (cinematic|warm|cool|bw|vivid|none)(?: look| grade)?$/.test(s) ||
    /^set grade (cinematic|warm|cool|bw|vivid|none)$/.test(s)
  ) {
    let preset: GradePreset = "cinematic";
    if (s === "black and white") preset = "bw";
    else {
      const m = /(cinematic|warm|cool|bw|vivid|none)/.exec(s);
      if (m) preset = gradePresetSchema.parse(m[1]);
    }
    return {
      operations: [
        {
          type: "grade",
          id,
          grade: {
            preset,
            exposure: 0,
            contrast: 0,
            saturation: 0,
            temperature: 0,
            tint: 0,
          },
        },
      ],
      summary: `Apply "${preset}" color preset to selected clip.`,
      assumptions: ["Applied in SDR Rec.709/sRGB space."],
      warnings: [],
    };
  }

  // Zoom in keyframe
  const zoomMatch = /^zoom in(?: at (-?\d+(?:\.\d+)?)\s*(s|seconds)?)?$/.exec(s);
  if (zoomMatch) {
    const atUs = zoomMatch[1] ? Math.round(Number(zoomMatch[1]) * 1e6) : playhead;
    const local = Math.max(0, atUs - clip.start);
    return {
      operations: [
        {
          type: "set_keyframe",
          id,
          keyframe: { prop: "scale", time: local, value: clip.scale, easing: "easeInOut" },
        },
        {
          type: "set_keyframe",
          id,
          keyframe: {
            prop: "scale",
            time: local + 500000,
            value: Math.min(4, Number((clip.scale * 1.25).toFixed(2))),
            easing: "easeInOut",
          },
        },
      ],
      summary: `Add 0.5 s zoom-in keyframes starting at ${(atUs / 1e6).toFixed(2)} s.`,
      assumptions: ["Zooms 1.25x over 0.5 seconds."],
      warnings: [],
    };
  }

  // Transitions
  const trMatch =
    /^add (dissolve|wipe_left|wipe_right|slide_left|zoom) transition(?:\s+(\d+(?:\.\d+)?)\s*(s|seconds)?)?$/.exec(
      s,
    );
  if (trMatch) {
    if (!project)
      throw Error("Project context required to locate adjacent clip for transition.");
    const nextClip = project.clips.find(
      (b) => b.track === clip.track && b.start === end(clip),
    );
    if (!nextClip)
      throw Error(
        "Place an adjacent clip immediately after the selected clip on the same track.",
      );
    const durUs = trMatch[2] ? Math.round(Number(trMatch[2]) * 1e6) : 500000;
    const trType: TransitionType = transitionTypeSchema.parse(trMatch[1]);
    return {
      operations: [
        {
          type: "add_transition",
          transition: {
            id: crypto.randomUUID(),
            from: clip.id,
            to: nextClip.id,
            type: trType,
            duration: durUs,
          },
        },
      ],
      summary: `Add ${(durUs / 1e6).toFixed(2)} s ${trType} transition after selected clip.`,
      assumptions: [],
      warnings: [],
    };
  }

  const match =
    /^(split at|move to|trim start by|trim end by|set volume to|set opacity to|rotate to|scale to|set speed to) (-?\d+(?:\.\d+)?)\s*(s|seconds|db|%|degrees|x)?$/.exec(
      s,
    );
  if (!match)
    throw Error(
      "Try “split at 2 seconds”, “mute”, “set speed to 1.5x”, “make this cinematic”, “zoom in”, or “set aspect 9:16”.",
    );
  const [, action, amount, unit] = match;
  const allowed =
    action === "set volume to"
      ? ["db"]
      : action === "set opacity to"
        ? ["%"]
        : action === "rotate to"
          ? ["degrees"]
          : action === "scale to" || action === "set speed to"
            ? ["x"]
            : ["s", "seconds"];
  if (unit && !allowed.includes(unit))
    throw Error("Use " + allowed[0] + " for this edit.");
  const n = Number(amount),
    t = Math.round(n * 1e6);
  let ops: Operation[];
  switch (action) {
    case "move to":
      ops = [{ type: "move", id, start: t, track: clip.track }];
      break;
    case "split at":
      ops = [{ type: "split", id, at: t, right: crypto.randomUUID() }];
      break;
    case "trim start by":
      ops = [{ type: "trim", id, in: clip.in + t, out: clip.out }];
      break;
    case "trim end by":
      ops = [{ type: "trim", id, in: clip.in, out: clip.out - t }];
      break;
    case "set volume to":
      ops = [{ type: "volume", id, value: n }];
      break;
    case "set opacity to":
      ops = [{ type: "opacity", id, value: n / 100 }];
      break;
    case "rotate to":
      ops = [{ type: "rotation", id, value: n }];
      break;
    case "set speed to":
      ops = [{ type: "speed", id, value: n }];
      break;
    default:
      ops = [{ type: "scale", id, value: n }];
  }
  return {
    operations: ops,
    summary: `${action} ${amount}${unit ? " " + unit : ""}.`,
    assumptions: [],
    warnings: [],
  };
}
