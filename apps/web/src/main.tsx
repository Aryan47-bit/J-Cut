import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  type Project,
  type Clip,
  type Operation,
  type GradePreset,
  type Easing,
  type TransitionType,
  project,
  insertAssetClips,
  ripple,
  transact,
  validate,
  frameTime,
  duration,
  end,
  clipDuration,
  createEffectInstance,
} from "../../../packages/editor-core";
import { planDetailed } from "../../../packages/editor-core/planner";
import {
  inspect,
  dispose,
  mix,
  rate,
  supported,
  render,
  capabilities,
  type Library,
} from "../../../packages/media-engine";
import {
  detectScenes,
  analyzeReframe,
  trackMaskForward,
} from "../../../packages/media-engine/analysis";
import { db, readFile, reclaim, save, erase, type RecordState } from "./storage";
import { usePreferences } from "./preferences";
import { DndContext } from "@dnd-kit/core";
import { DragMedia, TrackDrop } from "./DragMedia";
import * as Dialog from "@radix-ui/react-dialog";
import {
  quietRanges,
  removeRanges,
  readCues,
  writeCues,
  detectBeats,
  syncCutsToBeats,
  selectHighlights,
  smoothReframeKeyframes,
  searchCues,
  removeTranscriptCue,
} from "../../../packages/editor-core/analysis";
import { cloudPlan } from "./provider";
import { backup, restore } from "./backup";
import { Titles } from "./Titles";
import { Preview } from "./Preview";
import { SourceStrip } from "./SourceStrip";
import { EffectsPanel } from "./EffectsPanel";
import { KeyframeParam } from "./KeyframeGraph";
import {
  IconSelect,
  IconRazor,
  IconSplit,
  IconMarker,
  IconClipMarker,
  IconTrash,
  IconMagnet,
  IconEye,
  IconMute,
  IconSolo,
  IconLock,
  IconUndo,
  IconRedo,
  IconPlay,
  IconPause,
  IconGuides,
  IconPlus,
  IconUnlink,
} from "./Icons";
import "./styles.css";
const seconds = (t: number) => (t / 1e6).toFixed(3);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const trackNames = [
  "Video track 1",
  "Video track 2",
  "Video track 3",
  "Audio track 1",
  "Audio track 2",
  "Audio track 3",
];
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function create(name: string) {
  const p = project(name);
  await save({ current: p, past: [], future: [] }, null);
  location.href = "/editor/" + p.id;
}
async function createFromTemplate(
  name: string,
  aspect: Project["aspect"],
  titleText: string,
) {
  const base = project(name);
  const p = transact(
    base,
    [
      { type: "aspect", value: aspect },
      {
        type: "title",
        title: {
          id: crypto.randomUUID(),
          start: 0,
          out: 3000000,
          text: titleText,
          size: 56,
          color: "#ffffff",
          x: 0.5,
          y: 0.5,
        },
      },
      {
        type: "add_marker",
        marker: {
          id: crypto.randomUUID(),
          time: 3000000,
          label: "Main section",
          color: "#baa1ff",
        },
      },
    ],
    0,
  );
  await save({ current: p, past: [], future: [] }, null);
  location.href = "/editor/" + p.id;
}
function Brand() {
  return (
    <a className="brand" href="/projects">
      <b>J</b> J Cut
    </a>
  );
}
function Home() {
  const [rows, setRows] = useState<RecordState[]>([]),
    [err, error] = useState(""),
    [name, setName] = useState("Untitled edit");
  const [manifest, setManifest] = useState<File>(),
    [originals, setOriginals] = useState<File[]>([]);
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(
    null,
  );
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const refresh = () => db.projects.toArray().then(setRows);
  useEffect(() => {
    reclaim().then(refresh).catch((e) => error(message(e)));
    if (navigator.storage?.estimate) {
      void navigator.storage.estimate().then((e) =>
        setQuota({
          usage: e.usage ?? 0,
          quota: e.quota ?? 0,
        }),
      );
    }
    if (navigator.storage?.persisted) {
      void navigator.storage.persisted().then(setPersisted);
    }
  }, []);
  const run = (f: () => Promise<unknown>) =>
    f().catch((e) => error(message(e)));
  const path = location.pathname;
  return (
    <main className="home">
      <header>
        <Brand />
        <nav>
          <a href="/projects">Projects</a>
          <a href="/templates">Templates</a>
          <a href="/settings">Device</a>
          <a href="/help">Help</a>
        </nav>
      </header>
      {path === "/" ? (
        <>
          <small>LOCAL-FIRST · WATERMARK-FREE</small>
          <h1>Edit video by timeline or conversation.</h1>
          <p>
            J Cut runs on your device using WebCodecs, WebGL/Canvas2D and
            OPFS. Your footage stays local by default and exports carry zero
            watermarks.
          </p>
          <div className="cta-row">
            <button
              className="accent"
              onClick={() => run(() => create("Untitled edit"))}
            >
              Start editing
            </button>
            <a href="/projects">
              <button type="button">Open projects ({rows.length})</button>
            </a>
            <a href="/templates">
              <button type="button">Starter templates</button>
            </a>
          </div>
          <div className="features-grid">
            <div>
              <strong>Frame-accurate engine</strong>
              <p>
                Integer microsecond timeline, multitrack layers, transitions,
                keyframes, speed and color presets.
              </p>
            </div>
            <div>
              <strong>Watermark-free export</strong>
              <p>
                Real MP4 (H.264/AAC) where supported and WebM (VP8/Opus)
                fallback at 720p/1080p.
              </p>
            </div>
            <div>
              <strong>AI with preview & undo</strong>
              <p>
                Local command parser and optional OpenAI planner propose
                validated, reversible timeline diffs.
              </p>
            </div>
            <div>
              <strong>Creator intelligence</strong>
              <p>
                Local silence removal, scene cuts, beat alignment, highlights,
                SRT/VTT captions and smart reframe.
              </p>
            </div>
          </div>
        </>
      ) : path === "/templates" ? (
        <>
          <small>STARTER TEMPLATES</small>
          <h1>Start from a preset layout</h1>
          <p>
            Each template initializes an editable local project with aspect
            ratio, starter title and markers.
          </p>
          <div className="templates-grid">
            {[
              {
                name: "YouTube Intro (16:9)",
                aspect: "16:9" as const,
                title: "Channel Title\nEpisode 01",
                desc: "Widescreen 16:9 composition with centered opener title and 3 s section marker.",
              },
              {
                name: "Vertical Reel / Short (9:16)",
                aspect: "9:16" as const,
                title: "HOOK TITLE",
                desc: "9:16 vertical frame ready for smart reframe and burned-in captions.",
              },
              {
                name: "Square Product Clip (1:1)",
                aspect: "1:1" as const,
                title: "Product Highlight",
                desc: "1:1 square layout for social feeds.",
              },
              {
                name: "Portrait Post (4:5)",
                aspect: "4:5" as const,
                title: "Featured Story",
                desc: "4:5 vertical-friendly feed format.",
              },
            ].map((tpl) => (
              <div className="template-card" key={tpl.name}>
                <small>{tpl.aspect}</small>
                <strong>{tpl.name}</strong>
                <p>{tpl.desc}</p>
                <button
                  className="accent"
                  onClick={() =>
                    run(() =>
                      createFromTemplate(tpl.name, tpl.aspect, tpl.title),
                    )
                  }
                >
                  Use template
                </button>
              </div>
            ))}
          </div>
        </>
      ) : path === "/settings" ? (
        <>
          <h1>Device capabilities & storage</h1>
          {Object.entries(capabilities()).map(([k, v]) => (
            <p key={k}>
              {k} · {v ? "Available" : "Unavailable"}
            </p>
          ))}
          {quota && (
            <p>
              Local storage used: {(quota.usage / (1024 * 1024)).toFixed(2)} MiB
              {" / "}
              {(quota.quota / (1024 * 1024 * 1024)).toFixed(2)} GiB
              {persisted !== null &&
                ` · Persistence: ${persisted ? "Granted" : "Best-effort"}`}
            </p>
          )}
          <div className="cta-row">
            {navigator.storage?.persist && (
              <button
                onClick={() =>
                  run(async () => {
                    const ok = await navigator.storage.persist();
                    setPersisted(ok);
                  })
                }
              >
                Request persistent storage
              </button>
            )}
            <button
              onClick={() =>
                run(async () => {
                  await reclaim();
                  await refresh();
                })
              }
            >
              Reclaim orphan media
            </button>
          </div>
          <p>
            Encoder combinations are checked against your project when you
            export.
          </p>
        </>
      ) : path === "/help" ? (
        <>
          <h1>Editing guide & shortcuts</h1>
          <p>
            Import files to add them to your media library, then drag them onto
            a track or click ＋ to place them on the timeline. Click a clip to
            trim, move, rotate, grade, keyframe or change its sound. Drag on the
            preview canvas to reposition the selected clip.
          </p>
          <p>
            Shortcuts (Sony Vegas Pro &amp; Premiere): <code>Space / Enter</code>{" "}
            Play/Pause · <code>J / K / L</code> Step/Pause/Play ·{" "}
            <code>Left / Right</code> Frame step · <code>S</code> Split at
            playhead · <code>I / O</code> Trim In/Out to playhead ·{" "}
            <code>U</code> Separate audio · <code>M</code> Timeline marker ·{" "}
            <code>Shift + M</code> Clip marker · <code>V / C</code> Select/Razor
            tool · <code>N</code> Toggle snap · <code>Delete</code> Delete ·{" "}
            <code>Shift + Delete</code> Ripple delete · <code>Ctrl/Cmd + D</code>{" "}
            Duplicate · <code>+ / -</code> Zoom · <code>Ctrl/Cmd + Z</code> Undo ·{" "}
            <code>Ctrl/Cmd + Y</code> Redo.
          </p>
          <p>
            Local AI commands include “split at 2 seconds”, “set speed to 1.5x”,
            “make this cinematic”, “zoom in”, “add dissolve transition”, “set
            volume to -6 db” and “set aspect 9:16”. Review the draft before
            applying.
          </p>
          <p>
            Projects and media live in browser storage. Clearing site data
            removes them. Back up manifests regularly and keep original files.
          </p>
        </>
      ) : (
        <>
          <small>LOCAL WORKSPACE</small>
          <h1>Your projects</h1>
          <p>Edit footage on this device and export without a watermark.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(() => create(name));
            }}
          >
            <input
              aria-label="Project name"
              required
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button className="accent">Create project</button>
          </form>
          <details>
            <summary>Restore a project backup</summary>
            <label>
              Manifest
              <input
                type="file"
                accept=".json"
                onChange={(e) => setManifest(e.target.files?.[0])}
              />
            </label>
            <label>
              Original media
              <input
                type="file"
                multiple
                onChange={(e) => setOriginals(Array.from(e.target.files ?? []))}
              />
            </label>
            <button
              disabled={!manifest}
              onClick={() =>
                run(async () => {
                  const id = await restore(manifest!, originals);
                  location.href = "/editor/" + id;
                })
              }
            >
              Restore project
            </button>
          </details>
          {rows.map(({ current: p }) => (
            <article key={p.id}>
              <a href={"/editor/" + p.id}>
                <strong>{p.name}</strong>
                <br />
                {p.clips.length} clips · {seconds(duration(p))} s
              </a>
              <button
                onClick={() =>
                  run(async () =>
                    download(await backup(p), p.name + ".jcut.json"),
                  )
                }
              >
                Back up manifest
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    const n = prompt("Project name", p.name);
                    if (!n) return;
                    const r = await db.projects.get(p.id);
                    if (!r) return;
                    await save(
                      {
                        ...r,
                        current: {
                          ...r.current,
                          name: n.trim(),
                          revision: r.current.revision + 1,
                        },
                      },
                      r.current.revision,
                    );
                    await refresh();
                  })
                }
              >
                Rename
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    await save(
                      {
                        current: {
                          ...p,
                          id: crypto.randomUUID(),
                          name: p.name + " copy",
                          revision: 0,
                        },
                        past: [],
                        future: [],
                      },
                      null,
                    );
                    await refresh();
                  })
                }
              >
                Duplicate
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    if (confirm("Delete " + p.name + " from this device?")) {
                      await erase(p.id);
                      await refresh();
                    }
                  })
                }
              >
                Delete
              </button>
            </article>
          ))}
        </>
      )}
      <p role="alert">{err}</p>
    </main>
  );
}
function Numeric({
  label,
  value,
  onEdit,
  step = "any",
}: {
  label: string;
  value: number;
  onEdit: (n: number) => void;
  step?: string;
}) {
  return (
    <label>
      {label}
      <input
        key={value}
        type="number"
        defaultValue={value}
        step={step}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n) && n !== value) onEdit(n);
          e.target.value = String(value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
type AuditEntry = {
  id: string;
  at: string;
  prompt: string;
  summary: string;
  opsCount: number;
  status: "applied" | "undone";
};
function Editor({ id }: { id: string }) {
  const [record, setRecord] = useState<RecordState>(),
    lib = useRef<Library>(new Map()),
    picker = useRef<HTMLInputElement>(null);
  const [status, report] = useState("Opening project…"),
    [busy, working] = useState(false),
    [selectedIds, setSelectedIds] = useState<string[]>([]),
    [selectedTracks, setSelectedTracks] = useState<number[]>([]),
    [selectedMarker, setSelectedMarker] = useState<
      | { kind: "timeline"; id: string }
      | { kind: "clip"; clipId: string; markerId: string }
      | null
    >(null),
    [selectedAssetId, setSelectedAssetId] = useState(""),
    [time, seek] = useState(0),
    [playing, play] = useState(false);
  const select = (clipId: string) => {
    setSelectedIds(clipId ? [clipId] : []);
    setSelectedMarker(null);
    setSelectedAssetId("");
  };
  const toggleClipSelect = (clipId: string) => {
    setSelectedIds((prev) =>
      prev.includes(clipId)
        ? prev.filter((x) => x !== clipId)
        : [...prev, clipId],
    );
    setSelectedMarker(null);
    setSelectedAssetId("");
  };
  const toggleTrackSelect = (track: number) => {
    setSelectedTracks((prev) =>
      prev.includes(track) ? prev.filter((x) => x !== track) : [...prev, track],
    );
  };
  const [prompt, setPrompt] = useState(""),
    [draft, setDraft] = useState<{
      ops: Operation[];
      after: Project;
      text: string;
      assumptions?: string[];
      warnings?: string[];
      fromAI?: boolean;
    } | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem("frameflow:audit:" + id) ?? "[]",
      ) as AuditEntry[];
    } catch {
      return [];
    }
  });
  const [guides, setGuides] = useState(false);
  const [snap, setSnap] = useState(true);
  const [tool, setTool] = useState<"select" | "razor">("select");
  const [leftTab, setLeftTab] = useState<"media" | "effects">("media");
  const [rightTab, setRightTab] = useState<"clip" | "effects">("clip");
  const [maskDrawMode, setMaskDrawMode] = useState(false);
  const [layout, setLayout] = useState<{
    leftW: number;
    rightW: number;
    timelinePct: number;
  }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("jcut:layout") ?? "null");
      if (saved && saved.leftW && saved.rightW && saved.timelinePct)
        return saved;
    } catch {
      // ignore
    }
    return { leftW: 250, rightW: 320, timelinePct: 42 };
  });
  const resizeRef = useRef<{
    kind: "left" | "right" | "timeline";
    startPos: number;
    startVal: number;
  } | null>(null);
  function saveLayout(next: typeof layout) {
    setLayout(next);
    try {
      localStorage.setItem("jcut:layout", JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  const [dropFxClip, setDropFxClip] = useState("");
  const trimDrag = useRef<{
    clip: Clip;
    side: "left" | "right";
    startX: number;
    laneWidth: number;
  } | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [draggingClip, setDraggingClip] = useState<{
    id: string;
    durUs: number;
    label: string;
  } | null>(null);
  const [dropPreview, setDropPreview] = useState<{
    track: number;
    startUs: number;
    durUs: number;
    label: string;
  } | null>(null);
  const [cueQuery, setCueQuery] = useState("");
  const [scenesCache, setScenesCache] = useState<Record<string, number[]>>({});
  const [kfProp, setKfProp] = useState<
    "x" | "y" | "scale" | "rotation" | "opacity" | "volume"
  >("scale");
  const [kfEasing, setKfEasing] = useState<Easing>("linear");
  const [trType, setTrType] = useState<TransitionType>("dissolve");
  const [trDur, setTrDur] = useState(0.5);
  const [direct, setDirect] = useState(false);
  const [height, setHeight] = useState(720),
    [fps, setFps] = useState(30),
    [bitrate, setBitrate] = useState(4000000),
    [exportName, setExportName] = useState(""),
    [hasAudioExport, setHasAudioExport] = useState(false),
    [formats, setFormats] = useState<string[]>([]),
    [dialog, show] = useState(false),
    abort = useRef<AbortController | null>(null);
  const { zoom, setZoom } = usePreferences();
  const p = record?.current,
    view = draft?.after ?? p,
    c = p?.clips.find((x) => x.id === selectedIds[0]),
    targetClips = p
      ? selectedIds.length
        ? p.clips.filter((x) => selectedIds.includes(x.id))
        : selectedTracks.length
          ? p.clips.filter((x) => selectedTracks.includes(x.track))
          : []
      : [],
    total = view ? duration(view) : 0;
  function recordAudit(entry: AuditEntry) {
    setAudit((prev) => {
      const next = [entry, ...prev].slice(0, 30);
      try {
        localStorage.setItem("frameflow:audit:" + id, JSON.stringify(next));
      } catch {
        // Ignore quota errors on local audit log
      }
      return next;
    });
  }
  useEffect(() => {
    let live = true;
    const media = lib.current;
    (async () => {
      const r = await db.projects.get(id);
      if (!r)
        throw Error("Project unavailable. Open Projects to choose another.");
      r.current = validate(r.current);
      r.past = r.past.map(validate);
      r.future = r.future.map(validate);
      for (const a of r.current.assets) {
        const row = await readFile(a.id);
        if (!row) throw Error("Missing local media: " + a.name);
        const m = await inspect(
          row.file,
          a.id as ReturnType<typeof crypto.randomUUID>,
        );
        if (!live) {
          dispose(m);
          return;
        }
        media.set(a.id, m);
      }
      if (live) {
        setRecord(r);
        report("Saved locally");
      }
    })().catch((e) => report(message(e)));
    return () => {
      live = false;
      media.forEach(dispose);
      media.clear();
    };
  }, [id]);
  const anchor = useRef(0);
  function toggle() {
    if (!playing) {
      anchor.current = time >= total ? 0 : time;
      seek(anchor.current);
    }
    play(!playing);
  }
  useEffect(() => {
    if (!playing || !view) return;
    const ctx = new AudioContext({ sampleRate: rate });
    let live = true,
      raf = 0;
    const start = anchor.current;
    let sample = Math.round((start * rate) / 1e6);
    ctx
      .resume()
      .then(() => {
        if (!live) return;
        const epoch = ctx.currentTime + 0.08;
        function tick() {
          if (!live) return;
          const t = start + Math.max(0, ctx.currentTime - epoch) * 1e6;
          if (t >= total) {
            seek(total);
            play(false);
            return;
          }
          while (
            sample < Math.ceil((total * rate) / 1e6) &&
            sample / rate < t / 1e6 + 0.25
          ) {
            const count = Math.min(
              4800,
              Math.ceil((total * rate) / 1e6) - sample,
            );
            const s = ctx.createBufferSource();
            s.buffer = mix(view!, lib.current, sample, count);
            s.connect(ctx.destination);
            s.start(epoch + sample / rate - start / 1e6);
            sample += count;
          }
          seek(Math.floor(t));
          raf = requestAnimationFrame(tick);
        }
        tick();
      })
      .catch((e) => {
        report(message(e));
        play(false);
      });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      void ctx.close();
    };
  }, [playing, view, total]);
  async function task(f: () => Promise<void>) {
    working(true);
    play(false);
    try {
      await f();
    } catch (e) {
      report(message(e));
    } finally {
      working(false);
    }
  }
  async function commit(
    ops: Operation[],
    files: { id: string; file: File }[] = [],
  ) {
    if (!p || !record) return;
    if (draft && draft.after.revision !== p.revision + 1)
      throw Error("Timeline changed. Review a new edit.");
    const next = {
      current: transact(p, ops, p.revision),
      past: [...record.past, p].slice(-100),
      future: [],
    };
    await save(next, p.revision, files);
    setRecord(next);
    setDraft(null);
    report("Saved locally");
  }
  function edit(op: Operation) {
    void task(() => commit([op]));
  }
  function history(undo: boolean) {
    void task(async () => {
      if (!record || !p) return;
      const stack = undo ? record.past : record.future,
        old = stack.at(-1);
      if (!old) return;
      const next = {
        current: { ...old, revision: p.revision + 1 },
        past: undo ? stack.slice(0, -1) : [...record.past, p],
        future: undo ? [...record.future, p] : stack.slice(0, -1),
      };
      // A history revision can restore a source omitted from the current manifest.
      for (const a of old.assets)
        if (!lib.current.has(a.id)) {
          const row = await readFile(a.id);
          if (!row) throw Error("Source unavailable");
          lib.current.set(
            a.id,
            await inspect(
              row.file,
              a.id as ReturnType<typeof crypto.randomUUID>,
            ),
          );
        }
      await save(next, p.revision);
      setRecord(next);
      setDraft(null);
      report("Saved locally");
    });
  }
  async function imports(files: File[]) {
    if (!p || !files.length) return;
    await task(async () => {
      const ops: Operation[] = [],
        pending: { id: string; file: File }[] = [],
        added = [] as string[];
      try {
        for (const file of files) {
          report("Reading " + file.name);
          if (lib.current.size >= 8)
            throw Error(
              "This bounded build supports eight sources per open project.",
            );
          const m = await inspect(file);
          lib.current.set(m.asset.id, m);
          added.push(m.asset.id);
          ops.push({ type: "asset", asset: m.asset });
          pending.push({ id: m.asset.id, file });
        }
        await commit(ops, pending);
        report("Added to media library");
      } catch (e) {
        for (const k of added) {
          dispose(lib.current.get(k)!);
          lib.current.delete(k);
        }
        throw e;
      }
    });
  }
  function editMany(buildOp: (clip: Clip) => Operation | Operation[]) {
    if (!targetClips.length) return;
    const ops = targetClips.flatMap((clip) => buildOp(clip));
    if (ops.length) void task(() => commit(ops));
  }
  function split() {
    if (!targetClips.length) return;
    const ops: Operation[] = [];
    for (const clip of targetClips) {
      if (clip.start < time && time < end(clip)) {
        ops.push({
          type: "split",
          id: clip.id,
          at: time,
          right: crypto.randomUUID(),
        });
      }
    }
    if (ops.length) void task(() => commit(ops));
  }
  function addClipMarker() {
    if (!targetClips.length) return;
    const ops: Operation[] = targetClips.map((clip) => ({
      type: "add_clip_marker",
      id: clip.id,
      marker: {
        id: crypto.randomUUID(),
        time: Math.max(0, Math.min(clipDuration(clip), time - clip.start)),
        label: "Clip " + ((clip.markers ?? []).length + 1),
        color: "#6ee7b7",
      },
    }));
    void task(() => commit(ops));
  }
  function removeAsset(assetId: string) {
    if (!p) return;
    void task(async () => {
      await commit([{ type: "remove_asset", id: assetId }]);
      const m = lib.current.get(assetId);
      if (m) {
        dispose(m);
        lib.current.delete(assetId);
      }
      if (selectedAssetId === assetId) setSelectedAssetId("");
      setSelectedIds((prev) =>
        prev.filter((id) => p.clips.some((x) => x.id === id && x.asset !== assetId)),
      );
    });
  }
  function deleteSelected(rippleMode = false) {
    if (!p) return;
    if (selectedMarker) {
      if (selectedMarker.kind === "timeline") {
        edit({ type: "remove_marker", id: selectedMarker.id });
      } else {
        edit({
          type: "remove_clip_marker",
          id: selectedMarker.clipId,
          markerId: selectedMarker.markerId,
        });
      }
      setSelectedMarker(null);
      return;
    }
    if (targetClips.length) {
      const toDelete =
        selectedIds.length === 0 && selectedTracks.length > 0
          ? targetClips.filter((x) => x.start <= time && time < end(x))
          : targetClips;
      const list = toDelete.length ? toDelete : targetClips;
      if (rippleMode && list.length === 1) {
        void task(() => commit(ripple(p, list[0])));
      } else {
        void task(() =>
          commit(list.map((clip) => ({ type: "delete", id: clip.id }))),
        );
      }
      setSelectedIds([]);
      return;
    }
    if (selectedAssetId) {
      removeAsset(selectedAssetId);
    }
  }
  function separateAudio() {
    if (!p || !c) return;
    if (c.linkedId) {
      void task(async () => {
        await commit([{ type: "unlink", id: c.id }]);
        setSelectedIds([c.id]);
      });
      return;
    }
    if (
      !c.sound ||
      !p.assets.find((a) => a.id === c.asset)?.audio ||
      c.track >= 3
    )
      return;
    void task(() =>
      commit([
        { type: "properties", id: c.id, values: { sound: false } },
        {
          type: "insert",
          clip: {
            ...c,
            id: crypto.randomUUID(),
            track: 3,
            picture: false,
          },
        },
      ]),
    );
  }
  function go(t: number) {
    play(false);
    seek(Math.max(0, Math.min(total, t)));
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.isComposing ||
        busy ||
        dialog ||
        draft ||
        !p ||
        (e.target instanceof HTMLElement &&
          e.target.closest(
            "input:not([type='range']):not([type='checkbox']),textarea,select,[contenteditable]",
          ))
      )
        return;
      const k = e.key.toLowerCase();
      if (e.code === "Space" || (e.key === "Enter" && !(e.target instanceof HTMLButtonElement))) {
        e.preventDefault();
        toggle();
      } else if (k === "s" && !e.ctrlKey && !e.metaKey) split();
      else if (k === "m" && e.shiftKey) addClipMarker();
      else if (k === "m") {
        edit({
          type: "add_marker",
          marker: {
            id: crypto.randomUUID(),
            time,
            label: "Marker " + (p.markers.length + 1),
            color: "#6ee7b7",
          },
        });
      } else if (k === "i" && c && time > c.start && time < end(c)) {
        const newIn = c.in + Math.round((time - c.start) * (c.speed ?? 1));
        if (newIn < c.out) edit({ type: "trim", id: c.id, in: newIn, out: c.out });
      } else if (k === "o" && c && time > c.start && time < end(c)) {
        const newOut = c.in + Math.round((time - c.start) * (c.speed ?? 1));
        if (newOut > c.in) edit({ type: "trim", id: c.id, in: c.in, out: newOut });
      } else if (k === "u") separateAudio();
      else if (k === "v") setTool("select");
      else if (k === "c" && !e.ctrlKey && !e.metaKey) setTool("razor");
      else if (k === "n") setSnap((v) => !v);
      else if (k === "k") play(false);
      else if (k === "l") {
        if (!playing) toggle();
      } else if (k === "j") {
        go(Math.max(0, time - 333333));
      } else if (e.key === "=" || e.key === "+") {
        setZoom(Math.min(8, zoom + 1));
      } else if (e.key === "-") {
        setZoom(Math.max(1, zoom - 1));
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelected(e.shiftKey);
      } else if ((e.ctrlKey || e.metaKey) && k === "d" && c) {
        e.preventDefault();
        edit({
          type: "insert",
          clip: { ...c, id: crypto.randomUUID(), start: duration(p) },
        });
      } else if ((e.ctrlKey || e.metaKey) && k === "y") {
        e.preventDefault();
        history(false);
      } else if ((e.ctrlKey || e.metaKey) && k === "z") {
        e.preventDefault();
        history(!e.shiftKey);
      } else if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        go(
          frameTime(
            Math.max(
              0,
              Math.round((time * fps) / 1e6) + (e.key === "ArrowLeft" ? -1 : 1),
            ),
            fps,
          ),
        );
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function exportMenu(h: number, nextFps = fps, nextBitrate = bitrate) {
    if (!p) return;
    await task(async () => {
      setHeight(h);
      setFps(nextFps);
      setBitrate(nextBitrate);
      if (!exportName) setExportName(p.name);
      const res = await supported(p, h, nextFps, nextBitrate);
      setFormats(res.choices.map((c) => c.ext));
      setHasAudioExport(res.audio);
      show(true);
    });
  }
  if (!p || !record || !view)
    return (
      <main className="home">
        <Brand />
        <p role="status">{status}</p>
      </main>
    );
  const locked = busy || !!draft || dialog;
  function snapTime(raw: number, excludeId?: string) {
    if (!snap || !p) return raw;
    const targets = [
      0,
      time,
      ...p.clips
        .filter((b) => b.id !== excludeId)
        .flatMap((b) => [b.start, end(b)]),
    ];
    for (const tgt of targets) {
      if (Math.abs(raw - tgt) <= 150000) return tgt;
    }
    return raw;
  }
  const timelineSpan = Math.max(
    1,
    total,
    dropPreview ? dropPreview.startUs + dropPreview.durUs : 0,
  );
  return (
    <DndContext
      onDragOver={({ active, over }) => {
        const track = over?.data.current?.track;
        const a = p.assets.find((x) => x.id === active.id);
        if (a && !locked && typeof track === "number") {
          const startUs = p.clips
            .filter((x) => x.track === track)
            .reduce((v, x) => Math.max(v, end(x)), 0);
          setDropPreview({
            track,
            startUs,
            durUs: a.duration,
            label: `${a.name} · ${seconds(startUs)} s`,
          });
        } else {
          setDropPreview(null);
        }
      }}
      onDragCancel={() => setDropPreview(null)}
      onDragEnd={({ active, over }) => {
        setDropPreview(null);
        const track = over?.data.current?.track;
        const a = p.assets.find((x) => x.id === active.id);
        if (a && !locked && typeof track === "number") {
          const start = p.clips
            .filter((x) => x.track === track)
            .reduce((v, x) => Math.max(v, end(x)), 0);
          const clips = insertAssetClips(a, start, track);
          void task(() =>
            commit(clips.map((clip) => ({ type: "insert", clip }))),
          );
          setSelectedIds(clips.map((cl) => cl.id));
        }
      }}
    ><main className="editor">
      <header>
        <Brand />
        <i>/</i>
        <strong>{p.name}</strong>
        <span className="status" role="status">
          {status}
        </span>
        <button
          className="icon-btn"
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          disabled={locked || !record.past.length}
          onClick={() => history(true)}
        >
          <IconUndo />
        </button>
        <button
          className="icon-btn"
          aria-label="Redo"
          title="Redo (Ctrl+Y)"
          disabled={locked || !record.future.length}
          onClick={() => history(false)}
        >
          <IconRedo />
        </button>
        <button
          className="accent"
          disabled={locked || !total}
          onClick={() => exportMenu(height)}
        >
          Export video
        </button>
      </header>
      <div
        className="workspace"
        style={{
          gridTemplateColumns: `${layout.leftW}px 5px minmax(220px, 1fr) 5px ${layout.rightW}px`,
          flex: `1 1 ${100 - layout.timelinePct}%`,
        }}
      >
        <aside>
          <div className="panel-tabs" role="tablist" aria-label="Left panels">
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === "media"}
              onClick={() => setLeftTab("media")}
            >
              Media
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === "effects"}
              onClick={() => setLeftTab("effects")}
            >
              Effects
            </button>
          </div>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            aria-label="Import files"
            accept="video/*,audio/*,image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void imports(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          {leftTab === "effects" ? (
            <EffectsPanel
              mode="browser"
              targetClips={targetClips}
              primaryClip={c}
              time={time}
              disabled={locked}
              onEdit={edit}
              onEditMany={editMany}
              onSeek={go}
            />
          ) : (
            <>
              <small>LIBRARY</small>
              <h2>Project media</h2>
              <button
                className="import"
                disabled={locked}
                onClick={() => picker.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!locked) void imports(Array.from(e.dataTransfer.files));
                }}
              >
                ＋ Import media
              </button>
              {p.assets.map((a) => (
                <div
                  className={
                    "asset" + (selectedAssetId === a.id ? " selected" : "")
                  }
                  key={a.id}
                  onClick={() => {
                    setSelectedAssetId(a.id);
                    setSelectedIds([]);
                    setSelectedMarker(null);
                  }}
                >
                  <DragMedia id={a.id} name={a.name} disabled={locked}>
                    <SourceStrip
                      asset={a}
                      onReady={(url) =>
                        setThumbs((prev) =>
                          prev[a.id] === url ? prev : { ...prev, [a.id]: url },
                        )
                      }
                    />
                  </DragMedia>
                  <div>
                    <strong>{a.name}</strong>
                    <small>{seconds(a.duration)} s</small>
                  </div>
                  <button
                    className="icon-btn"
                    title="Append source"
                    aria-label="Append source"
                    disabled={locked}
                    onClick={(e) => {
                      e.stopPropagation();
                      const clips = insertAssetClips(a, duration(p), 0);
                      void task(() =>
                        commit(clips.map((clip) => ({ type: "insert", clip }))),
                      );
                      setSelectedIds(clips.map((cl) => cl.id));
                    }}
                  >
                    <IconPlus />
                  </button>
                  <button
                    className="icon-btn"
                    title="Remove media"
                    aria-label={"Remove " + a.name}
                    disabled={locked}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeAsset(a.id);
                    }}
                  >
                    <IconTrash />
                  </button>
                </div>
              ))}
            </>
          )}
        </aside>
        <div
          className="resizer-v"
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize left panel"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            resizeRef.current = {
              kind: "left",
              startPos: e.clientX,
              startVal: layout.leftW,
            };
          }}
          onPointerMove={(e) => {
            if (resizeRef.current?.kind !== "left") return;
            const nextW = Math.max(
              170,
              Math.min(
                480,
                resizeRef.current.startVal +
                  (e.clientX - resizeRef.current.startPos),
              ),
            );
            setLayout((l) => ({ ...l, leftW: nextW }));
          }}
          onPointerUp={(e) => {
            if (resizeRef.current?.kind !== "left") return;
            e.currentTarget.releasePointerCapture(e.pointerId);
            resizeRef.current = null;
            saveLayout(layout);
          }}
        />
        <section className="monitor">
          <small>{draft ? "DRAFT PREVIEW" : "PROGRAM MONITOR"}</small>
          <div
            className="screen"
            onDragOver={(e) => {
              if (!locked && e.dataTransfer.types.includes("Files"))
                e.preventDefault();
            }}
            onDrop={(e) => {
              if (!locked && e.dataTransfer.files.length) {
                e.preventDefault();
                void imports(Array.from(e.dataTransfer.files));
              }
            }}
          >
            <Preview
              project={view}
              time={Math.min(time, Math.max(total - 1, 0))}
              library={lib.current}
              selectedClip={c}
              guides={guides}
              maskDrawMode={maskDrawMode}
              disabled={locked}
              onEdit={edit}
              onFinishMaskDraw={() => setMaskDrawMode(false)}
              onError={(m) => {
                play(false);
                report(m);
              }}
            />
            {!total && <p>Import media to start your edit</p>}
          </div>
          <div className="transport">
            <button
              className="icon-btn"
              aria-label={playing ? "Pause" : "Play"}
              title={playing ? "Pause (Space)" : "Play (Space)"}
              disabled={!total || busy || dialog}
              onClick={toggle}
            >
              {playing ? <IconPause /> : <IconPlay />}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={guides ? "Hide guides" : "Guides"}
              title={guides ? "Hide guides" : "Show safe-area guides"}
              aria-pressed={guides}
              onClick={() => setGuides((g) => !g)}
            >
              <IconGuides />
            </button>
            <code>
              {seconds(time)} / {seconds(total)} s
            </code>
            <span>{view.aspect}</span>
          </div>
        </section>
        <div
          className="resizer-v"
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize right panel"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            resizeRef.current = {
              kind: "right",
              startPos: e.clientX,
              startVal: layout.rightW,
            };
          }}
          onPointerMove={(e) => {
            if (resizeRef.current?.kind !== "right") return;
            const nextW = Math.max(
              220,
              Math.min(
                540,
                resizeRef.current.startVal -
                  (e.clientX - resizeRef.current.startPos),
              ),
            );
            setLayout((l) => ({ ...l, rightW: nextW }));
          }}
          onPointerUp={(e) => {
            if (resizeRef.current?.kind !== "right") return;
            e.currentTarget.releasePointerCapture(e.pointerId);
            resizeRef.current = null;
            saveLayout(layout);
          }}
        />
        <aside>
          <div className="panel-tabs" role="tablist" aria-label="Inspector tabs">
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "clip"}
              onClick={() => setRightTab("clip")}
            >
              Clip
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "effects"}
              onClick={() => setRightTab("effects")}
            >
              Effect Controls
            </button>
          </div>
          {rightTab === "effects" ? (
            <>
              <small>EFFECT CONTROLS</small>
              <h2>
                Effects, Mask &amp; Roto
                {targetClips.length > 1
                  ? ` (${targetClips.length} selected)`
                  : ""}
              </h2>
              {c || targetClips.length > 0 ? (
                (() => {
                  const insp = c ?? targetClips[0];
                  return (
                    <>
                      <EffectsPanel
                        mode="controls"
                        targetClips={targetClips}
                        primaryClip={insp}
                        time={time}
                        disabled={locked}
                        maskDrawMode={maskDrawMode}
                        onToggleMaskDraw={() => setMaskDrawMode((v) => !v)}
                        onStepFrame={(delta) =>
                          go(
                            frameTime(
                              Math.max(
                                0,
                                Math.round((time * fps) / 1e6) + delta,
                              ),
                              fps,
                            ),
                          )
                        }
                        onTrackMask={(clip) => {
                          void task(async () => {
                            const m = lib.current.get(clip.asset);
                            if (!m) throw Error("Source unavailable.");
                            const curMask = clip.mask;
                            if (!curMask || curMask.shape === "none") return;
                            const pts = curMask.points ?? [];
                            const initX =
                              curMask.shape === "freeform" && pts.length
                                ? pts.reduce((s, p) => s + p.x, 0) / pts.length
                                : curMask.x;
                            const initY =
                              curMask.shape === "freeform" && pts.length
                                ? pts.reduce((s, p) => s + p.y, 0) / pts.length
                                : curMask.y;
                            const track = await trackMaskForward(
                              m,
                              clip,
                              time,
                              initX,
                              initY,
                              150000,
                              (n) =>
                                report(`Tracking mask ${Math.round(n * 100)}%`),
                            );
                            const ops: Operation[] = [];
                            for (const tr of track) {
                              if (
                                curMask.shape === "freeform" &&
                                pts.length >= 3
                              ) {
                                const dx = tr.x - initX,
                                  dy = tr.y - initY;
                                pts.forEach((pt, idx) => {
                                  ops.push(
                                    {
                                      type: "set_keyframe",
                                      id: clip.id,
                                      keyframe: {
                                        prop: `mask.pt.${idx}.x`,
                                        time: tr.localTimeUs,
                                        value: Math.max(
                                          0,
                                          Math.min(1, pt.x + dx),
                                        ),
                                        easing: "linear",
                                      },
                                    },
                                    {
                                      type: "set_keyframe",
                                      id: clip.id,
                                      keyframe: {
                                        prop: `mask.pt.${idx}.y`,
                                        time: tr.localTimeUs,
                                        value: Math.max(
                                          0,
                                          Math.min(1, pt.y + dy),
                                        ),
                                        easing: "linear",
                                      },
                                    },
                                  );
                                });
                              } else {
                                ops.push(
                                  {
                                    type: "set_keyframe",
                                    id: clip.id,
                                    keyframe: {
                                      prop: "mask.x",
                                      time: tr.localTimeUs,
                                      value: tr.x,
                                      easing: "linear",
                                    },
                                  },
                                  {
                                    type: "set_keyframe",
                                    id: clip.id,
                                    keyframe: {
                                      prop: "mask.y",
                                      time: tr.localTimeUs,
                                      value: tr.y,
                                      easing: "linear",
                                    },
                                  },
                                );
                              }
                            }
                            if (ops.length) await commit(ops.slice(0, 190));
                          });
                        }}
                        onEdit={edit}
                        onEditMany={editMany}
                        onCommitBatch={(ops) => void task(() => commit(ops))}
                        onSeek={go}
                      />
                      <details>
                        <summary>Transform &amp; Grade Graphs</summary>
                        {(
                          [
                            ["x", "Position X", -2, 2, 0.02, insp.x],
                            ["y", "Position Y", -2, 2, 0.02, insp.y],
                            ["scale", "Scale", 0.1, 4, 0.05, insp.scale],
                            ["rotation", "Rotation (°)", -360, 360, 1, insp.rotation],
                            ["opacity", "Opacity", 0, 1, 0.02, insp.opacity],
                            ["crop", "Crop", 0, 0.49, 0.01, insp.crop],
                            ["volume", "Volume (dB)", -60, 6, 0.5, insp.volume],
                          ] as const
                        ).map(([prop, lbl, min, max, step, baseVal]) => (
                          <KeyframeParam
                            key={prop}
                            clip={insp}
                            prop={prop}
                            label={lbl}
                            min={min}
                            max={max}
                            step={step}
                            baseValue={baseVal}
                            clipDurUs={clipDuration(insp)}
                            localTimeUs={Math.max(
                              0,
                              Math.min(clipDuration(insp), time - insp.start),
                            )}
                            onBaseChange={(val) => {
                              if (
                                prop === "x" ||
                                prop === "y" ||
                                prop === "crop"
                              ) {
                                edit({
                                  type: "properties",
                                  id: insp.id,
                                  values: { [prop]: val },
                                });
                              } else {
                                edit({ type: prop, id: insp.id, value: val });
                              }
                            }}
                            onEdit={edit}
                            onCommitBatch={(ops) => void task(() => commit(ops))}
                            onSeek={go}
                          />
                        ))}
                        {(
                          [
                            ["exposure", "Grade Exposure"],
                            ["contrast", "Grade Contrast"],
                            ["saturation", "Grade Saturation"],
                            ["temperature", "Grade Temp"],
                            ["tint", "Grade Tint"],
                          ] as const
                        ).map(([k, lbl]) => (
                          <KeyframeParam
                            key={"grade." + k}
                            clip={insp}
                            prop={"grade." + k}
                            label={lbl}
                            min={-1}
                            max={1}
                            step={0.05}
                            baseValue={insp.grade?.[k] ?? 0}
                            clipDurUs={clipDuration(insp)}
                            localTimeUs={Math.max(
                              0,
                              Math.min(clipDuration(insp), time - insp.start),
                            )}
                            onBaseChange={(val) =>
                              edit({
                                type: "grade",
                                id: insp.id,
                                grade: {
                                  ...(insp.grade ?? {
                                    preset: "none",
                                    exposure: 0,
                                    contrast: 0,
                                    saturation: 0,
                                    temperature: 0,
                                    tint: 0,
                                  }),
                                  [k]: val,
                                },
                              })
                            }
                            onEdit={edit}
                            onCommitBatch={(ops) => void task(() => commit(ops))}
                            onSeek={go}
                          />
                        ))}
                      </details>
                    </>
                  );
                })()
              ) : (
                <p>Select a timeline clip or track to control effects.</p>
              )}
            </>
          ) : (
            <>
          <small>INSPECTOR</small>
          <h2>
            Clip properties
            {targetClips.length > 1 ? ` (${targetClips.length} selected)` : ""}
          </h2>
          {c || targetClips.length > 0 ? (
            (() => {
              const insp = c ?? targetClips[0];
              return (
                <fieldset disabled={locked}>
              <Numeric
                label="Timeline start (s)"
                value={+seconds(insp.start)}
                onEdit={(n) =>
                  editMany((clip) => ({
                    type: "move",
                    id: clip.id,
                    start: Math.round(n * 1e6),
                    track: clip.track,
                  }))
                }
              />
              <Numeric
                label="Source in (s)"
                value={insp.in / 1e6}
                onEdit={(n) =>
                  editMany((clip) => ({
                    type: "trim",
                    id: clip.id,
                    in: Math.round(n * 1e6),
                    out: clip.out,
                  }))
                }
              />
              <Numeric
                label="Source out (s)"
                value={insp.out / 1e6}
                onEdit={(n) =>
                  editMany((clip) => ({
                    type: "trim",
                    id: clip.id,
                    in: clip.in,
                    out: Math.round(n * 1e6),
                  }))
                }
              />
              {(["volume", "opacity", "rotation", "scale"] as const).map(
                (k) => (
                  <Numeric
                    key={k}
                    label={
                      {
                        volume: "Volume (dB)",
                        opacity: "Opacity (0–1)",
                        rotation: "Rotation (°)",
                        scale: "Scale",
                      }[k]
                    }
                    value={c![k]}
                    onEdit={(value) =>
                      editMany((clip) => ({ type: k, id: clip.id, value }))
                    }
                  />
                ),
              )}
              {(["x", "y", "crop", "fadeIn", "fadeOut"] as const).map((k) => (
                <Numeric
                  key={k}
                  label={
                    {
                      x: "X (canvas widths)",
                      y: "Y (canvas heights)",
                      crop: "Inset crop (0–0.49)",
                      fadeIn: "Source fade in (s)",
                      fadeOut: "Source fade out (s)",
                    }[k]
                  }
                  value={c![k] / (k.startsWith("fade") ? 1e6 : 1)}
                  onEdit={(n) =>
                    editMany((clip) => ({
                      type: "properties",
                      id: clip.id,
                      values: {
                        [k]: k.startsWith("fade") ? Math.round(n * 1e6) : n,
                      },
                    }))
                  }
                />
              ))}
              <label>
                Track
                <select
                  aria-label="Track" value={insp.track}
                  onChange={(e) =>
                    edit({
                      type: "move",
                      id: insp.id,
                      start: insp.start,
                      track: +e.target.value,
                    })
                  }
                >
                  {trackNames.map((n, i) => (
                    <option key={n} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              {(["hidden", "mutedTracks", "solo"] as const).map((key) => (
                <label key={key}>
                  {
                    {
                      hidden: "Hide track picture",
                      mutedTracks: "Mute track audio",
                      solo: "Solo track audio",
                    }[key]
                  }
                  <input
                    type="checkbox"
                    checked={p[key][insp.track]}
                    onChange={(e) =>
                      edit({
                        type: "track_state",
                        key,
                        track: insp.track,
                        value: e.target.checked,
                      })
                    }
                  />
                </label>
              ))}
              <Numeric
                label="Speed (0.25–4x)"
                value={insp.speed ?? 1}
                step="0.25"
                onEdit={(value) =>
                  editMany((clip) => ({ type: "speed", id: clip.id, value }))
                }
              />
              <button
                onClick={() =>
                  editMany((clip) => ({
                    type: "mute",
                    id: clip.id,
                    value: !insp.muted,
                  }))
                }
              >
                {insp.muted ? "Unmute" : "Mute"}
              </button>
              <button
                disabled={
                  !insp.linkedId &&
                  (!insp.sound ||
                    !p.assets.find((a) => a.id === insp.asset)?.audio ||
                    insp.track >= 3)
                }
                onClick={separateAudio}
              >
                {insp.linkedId ? "Detach audio (U)" : "Separate audio (U)"}
              </button>
              <button
                onClick={() =>
                  editMany((clip) => ({
                    type: "insert",
                    clip: {
                      ...clip,
                      id: crypto.randomUUID(),
                      start: duration(p),
                    },
                  }))
                }
              >
                Duplicate clip
              </button>
              <button onClick={() => deleteSelected(true)}>
                Ripple delete on track
              </button>
              <details>
                <summary>Color grading ({insp.grade?.preset ?? "none"})</summary>
                <label>
                  Preset
                  <select
                    aria-label="Color preset"
                    value={insp.grade?.preset ?? "none"}
                    onChange={(e) =>
                      editMany((clip) => ({
                        type: "grade",
                        id: clip.id,
                        grade: {
                          ...(clip.grade ?? {
                            exposure: 0,
                            contrast: 0,
                            saturation: 0,
                            temperature: 0,
                            tint: 0,
                          }),
                          preset: e.target.value as GradePreset,
                        },
                      }))
                    }
                  >
                    {["none", "cinematic", "warm", "cool", "bw", "vivid"].map(
                      (pr) => (
                        <option key={pr} value={pr}>
                          {pr}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                {(
                  [
                    ["exposure", "Exposure (-1..1)"],
                    ["contrast", "Contrast (-1..1)"],
                    ["saturation", "Saturation (-1..1)"],
                    ["temperature", "Temperature (-1..1)"],
                    ["tint", "Tint (-1..1)"],
                  ] as const
                ).map(([k, lbl]) => (
                  <Numeric
                    key={k}
                    label={lbl}
                    step="0.05"
                    value={insp.grade?.[k] ?? 0}
                    onEdit={(n) =>
                      editMany((clip) => ({
                        type: "grade",
                        id: clip.id,
                        grade: {
                          ...(clip.grade ?? {
                            preset: "none",
                            exposure: 0,
                            contrast: 0,
                            saturation: 0,
                            temperature: 0,
                            tint: 0,
                          }),
                          [k]: Math.max(-1, Math.min(1, n)),
                        },
                      }))
                    }
                  />
                ))}
              </details>
              <details>
                <summary>Keyframes ({(insp.keyframes ?? []).length})</summary>
                <label>
                  Property
                  <select
                    value={kfProp}
                    onChange={(e) =>
                      setKfProp(
                        e.target.value as
                          | "x"
                          | "y"
                          | "scale"
                          | "rotation"
                          | "opacity"
                          | "volume",
                      )
                    }
                  >
                    {["x", "y", "scale", "rotation", "opacity", "volume"].map(
                      (pr) => (
                        <option key={pr} value={pr}>
                          {pr}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Easing
                  <select
                    value={kfEasing}
                    onChange={(e) => setKfEasing(e.target.value as Easing)}
                  >
                    {["linear", "hold", "easeIn", "easeOut", "easeInOut"].map(
                      (ea) => (
                        <option key={ea} value={ea}>
                          {ea}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const local = Math.max(
                      0,
                      Math.min(clipDuration(insp), time - insp.start),
                    );
                    edit({
                      type: "set_keyframe",
                      id: insp.id,
                      keyframe: {
                        prop: kfProp,
                        time: local,
                        value: insp[kfProp],
                        easing: kfEasing,
                      },
                    });
                  }}
                >
                  Set keyframe at playhead
                </button>
                {(insp.keyframes ?? []).map((kf) => (
                  <div
                    key={kf.prop + ":" + kf.time}
                    style={{ display: "flex", gap: 6, alignItems: "center" }}
                  >
                    <small>
                      {kf.prop} @ {(kf.time / 1e6).toFixed(2)}s = {kf.value} (
                      {kf.easing})
                    </small>
                    <button
                      type="button"
                      onClick={() => go(insp.start + kf.time)}
                    >
                      Seek
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        edit({
                          type: "remove_keyframe",
                          id: insp.id,
                          prop: kf.prop,
                          time: kf.time,
                        })
                      }
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </details>
              <details>
                <summary>Clip markers ({(insp.markers ?? []).length})</summary>
                <button type="button" onClick={addClipMarker}>
                  + Add clip marker at playhead
                </button>
                {(insp.markers ?? []).map((m) => (
                  <div
                    key={m.id}
                    style={{ display: "flex", gap: 6, alignItems: "center" }}
                  >
                    <small>
                      {m.label} @ {(m.time / 1e6).toFixed(2)}s
                    </small>
                    <button
                      type="button"
                      onClick={() => go(insp.start + m.time)}
                    >
                      Seek
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        edit({
                          type: "remove_clip_marker",
                          id: insp.id,
                          markerId: m.id,
                        })
                      }
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </details>
              {(() => {
                const nextClip = p.clips.find(
                  (b) => b.track === insp.track && b.start === end(insp),
                );
                if (!nextClip) return null;
                const existing = (p.transitions ?? []).find(
                  (tr) => tr.from === insp.id && tr.to === nextClip.id,
                );
                return (
                  <details>
                    <summary>
                      Transition {existing ? `(${existing.type})` : ""}
                    </summary>
                    <label>
                      Type
                      <select
                        value={existing?.type ?? trType}
                        onChange={(e) =>
                          setTrType(e.target.value as TransitionType)
                        }
                      >
                        {[
                          "dissolve",
                          "wipe_left",
                          "wipe_right",
                          "slide_left",
                          "zoom",
                        ].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Numeric
                      label="Duration (s)"
                      step="0.1"
                      value={existing ? existing.duration / 1e6 : trDur}
                      onEdit={(n) => setTrDur(Math.max(0.1, Math.min(5, n)))}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        edit({
                          type: "add_transition",
                          transition: {
                            id: existing?.id ?? crypto.randomUUID(),
                            from: insp.id,
                            to: nextClip.id,
                            type: trType,
                            duration: Math.round(trDur * 1e6),
                          },
                        })
                      }
                    >
                      Apply transition
                    </button>
                    {existing && (
                      <button
                        type="button"
                        onClick={() =>
                          edit({
                            type: "remove_transition",
                            id: existing.id,
                          })
                        }
                      >
                        Remove transition
                      </button>
                    )}
                  </details>
                );
              })()}
            </fieldset>
              );
            })()
          ) : (
            <p>Select a timeline clip to edit its properties.</p>
          )}
          <Titles
            titles={p.titles}
            time={time}
            onEdit={edit}
            disabled={locked}
          />
          <details>
            <summary>Captions and silence</summary>
            <fieldset disabled={locked}>
              <label>
                Import SRT / VTT
                <input
                  type="file"
                  accept=".srt,.vtt"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f)
                      void task(async () => {
                        if (f.size > 1000000)
                          throw Error("Use a subtitle file under 1 MB.");
                        await commit(
                          readCues(await f.text()).map((title) => ({
                            type: "title",
                            title,
                          })),
                        );
                      });
                  }}
                />
              </label>
              {p.titles.some((t) => t.caption) && (
                <>
                  {(["srt", "vtt"] as const).map((ext) => (
                    <button
                      key={ext}
                      onClick={() =>
                        download(
                          new Blob([writeCues(p.titles, ext === "vtt")], {
                            type: "text/plain;charset=utf-8",
                          }),
                          p.name + "." + ext,
                        )
                      }
                    >
                      Save {ext.toUpperCase()}
                    </button>
                  ))}
                  <label>
                    Search transcript
                    <input
                      type="search"
                      placeholder="Filter cues…"
                      value={cueQuery}
                      onChange={(e) => setCueQuery(e.target.value)}
                    />
                  </label>
                  <ul className="audit-list">
                    {searchCues(p.titles, cueQuery)
                      .slice(0, 12)
                      .map((cue) => (
                        <li key={cue.id}>
                          <div>
                            <strong>{seconds(cue.start)} s:</strong> {cue.text}
                          </div>
                          <button type="button" onClick={() => go(cue.start)}>
                            Seek
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ops = removeTranscriptCue(p, cue, 0);
                              setDraft({
                                ops,
                                after: transact(p, ops, p.revision),
                                text: `Cut transcript phrase "${cue.text.slice(0, 30)}"`,
                              });
                            }}
                          >
                            Cut phrase
                          </button>
                        </li>
                      ))}
                  </ul>
                </>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!c) return;
                  const f = new FormData(e.currentTarget);
                  void task(async () => {
                    const audio = lib.current.get(c.asset)?.audio;
                    if (!audio) throw Error("Choose a clip with audio.");
                    const ranges = quietRanges(
                      [audio.getChannelData(0), audio.getChannelData(1)],
                      audio.sampleRate,
                      c,
                      Number(f.get("minimum")),
                      Number(f.get("threshold")),
                      Number(f.get("padding")),
                    );
                    const ops = removeRanges(p, c, ranges);
                    setDraft({
                      ops,
                      after: transact(p, ops, p.revision),
                      text:
                        "Remove " +
                        seconds(
                          ranges.reduce((n, r) => n + r.out - r.start, 0),
                        ) +
                        " s from " +
                        ranges.length +
                        " quiet intervals. Later clips on this track move earlier.",
                    });
                  });
                }}
              >
                <label>
                  Minimum quiet (s)
                  <input
                    type="number"
                    name="minimum"
                    min=".1"
                    step=".1"
                    defaultValue=".8"
                    required
                  />
                </label>
                <label>
                  Threshold (dB)
                  <input
                    type="number"
                    name="threshold"
                    min="-100"
                    max="0"
                    defaultValue="-45"
                    required
                  />
                </label>
                <label>
                  Keep at each edge (s)
                  <input
                    type="number"
                    name="padding"
                    min="0"
                    step=".01"
                    defaultValue=".15"
                    required
                  />
                </label>
                <button disabled={!c}>Review silence cuts</button>
              </form>
            </fieldset>
          </details>
          <details>
            <summary>Creator intelligence</summary>
            <fieldset disabled={locked || !c}>
              <button
                type="button"
                onClick={() =>
                  task(async () => {
                    if (!c) return;
                    const m = lib.current.get(c.asset);
                    if (!m) throw Error("Source unavailable.");
                    const cuts = await detectScenes(m, c, 0.22, 250000, (n) =>
                      report(`Detecting scenes ${Math.round(n * 100)}%`),
                    );
                    setScenesCache((prev) => ({ ...prev, [c.id]: cuts }));
                    if (!cuts.length) {
                      report("No sharp scene cuts detected.");
                      return;
                    }
                    const ops: Operation[] = cuts.slice(0, 30).map((t, i) => ({
                      type: "add_marker",
                      marker: {
                        id: crypto.randomUUID(),
                        time: t,
                        label: `Scene ${i + 1}`,
                        color: "#7dd3fc",
                      },
                    }));
                    setDraft({
                      ops,
                      after: transact(p, ops, p.revision),
                      text: `Add ${ops.length} scene markers.`,
                    });
                  })
                }
              >
                Detect scene cuts
              </button>
              <button
                type="button"
                onClick={() =>
                  task(async () => {
                    if (!c) return;
                    const audio = lib.current.get(c.asset)?.audio;
                    if (!audio) throw Error("Choose a clip with audio.");
                    const beats = detectBeats(
                      [audio.getChannelData(0), audio.getChannelData(1)],
                      audio.sampleRate,
                      c,
                    );
                    const ops = syncCutsToBeats(p, c.track, beats);
                    setDraft({
                      ops,
                      after: transact(p, ops, p.revision),
                      text: `Split track along ${beats.length} detected beats.`,
                    });
                  })
                }
              >
                Detect beats & sync cuts
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!c) return;
                  const target = Number(
                    new FormData(e.currentTarget).get("target"),
                  );
                  void task(async () => {
                    const m = lib.current.get(c.asset);
                    const audio = m?.audio;
                    const ops = selectHighlights(
                      c,
                      audio
                        ? [audio.getChannelData(0), audio.getChannelData(1)]
                        : undefined,
                      audio?.sampleRate ?? rate,
                      scenesCache[c.id] ?? [],
                      target,
                    );
                    setDraft({
                      ops,
                      after: transact(p, ops, p.revision),
                      text: `Select ${target} s highlight reel from clip.`,
                    });
                  });
                }}
              >
                <label>
                  Highlight target (s)
                  <input
                    type="number"
                    name="target"
                    min="1"
                    step="1"
                    defaultValue="5"
                    required
                  />
                </label>
                <button type="submit">Review highlights</button>
              </form>
              <button
                type="button"
                onClick={() =>
                  task(async () => {
                    if (!c) return;
                    const m = lib.current.get(c.asset);
                    if (!m) throw Error("Source unavailable.");
                    const samples = await analyzeReframe(
                      m,
                      c,
                      500000,
                      (n) =>
                        report(`Analyzing reframe ${Math.round(n * 100)}%`),
                    );
                    const kfs = smoothReframeKeyframes(samples);
                    const ops: Operation[] = [
                      { type: "aspect", value: "9:16" },
                      ...kfs.map((keyframe) => ({
                        type: "set_keyframe" as const,
                        id: c.id,
                        keyframe,
                      })),
                    ];
                    setDraft({
                      ops,
                      after: transact(p, ops, p.revision),
                      text: `Smart reframe to 9:16 with ${kfs.length} smooth pan keyframes.`,
                    });
                  })
                }
              >
                Smart reframe (9:16)
              </button>
            </fieldset>
          </details>
          <h2>Editing assistant</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              try {
                const targets = targetClips.length > 1 ? targetClips : [c];
                const allOps: Operation[] = [];
                let summary = "";
                const assumptions: string[] = [];
                const warnings: string[] = [];
                for (const tgt of targets) {
                  const res = planDetailed(prompt, tgt, time, p);
                  allOps.push(...res.operations);
                  summary = res.summary;
                  for (const a of res.assumptions)
                    if (!assumptions.includes(a)) assumptions.push(a);
                  for (const w of res.warnings)
                    if (!warnings.includes(w)) warnings.push(w);
                }
                setDraft({
                  after: transact(p, allOps, p.revision),
                  ops: allOps,
                  text:
                    targets.length > 1
                      ? `${summary} (${targets.length} clips)`
                      : summary,
                  assumptions,
                  warnings,
                  fromAI: true,
                });
                play(false);
              } catch (e) {
                report(message(e));
              }
            }}
          >
            <input
              aria-label="Editing request"
              placeholder="Split at 2 seconds"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
            <button disabled={locked || !prompt.trim()}>Review edit</button>
          </form>
          {import.meta.env.VITE_ENABLE_CLOUD_AI === "true" && (
            <button
              disabled={locked || !c || !prompt.trim()}
              onClick={() =>
                task(async () => {
                  if (!c) return;
                  const ok = confirm(
                    "Send this prompt and the selected clip start, end, playhead and revision through your local API to OpenAI? Your configured provider account may be billed. OpenAI retention terms apply. Prompt: " +
                      prompt,
                  );
                  if (ok) setDraft(await cloudPlan(p, c, time, prompt));
                })
              }
            >
              Review with OpenAI
            </button>
          )}
          {draft && (
            <div className="draft">
              <strong>{draft.text}</strong>
              {draft.assumptions?.map((a, i) => (
                <p key={i}>
                  <small>Note: {a}</small>
                </p>
              ))}
              {draft.warnings?.map((w, i) => (
                <p key={i}>
                  <small>Warning: {w}</small>
                </p>
              ))}
              <p>
                {c
                  ? p.assets.find((a) => a.id === c.asset)?.name
                  : "Composition"}{" "}
                ·{" "}
                {c
                  ? seconds(c.start) + "–" + seconds(end(c)) + " s"
                  : view.aspect}
              </p>
              <ol>
                {draft.ops.map((op, i) => (
                  <li key={i}>
                    {op.type}{" "}
                    {Object.entries(op)
                      .filter(([k]) => !["type", "id", "right"].includes(k))
                      .map(([k, v]) => k + " " + String(v))
                      .join(", ")}
                  </li>
                ))}
              </ol>
              <p>
                {p.clips.length} → {view.clips.length} clips ·{" "}
                {seconds(duration(p))} → {seconds(total)} s
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  task(async () => {
                    const snapPrompt = draft.fromAI ? prompt : draft.text;
                    const snapSummary = draft.text;
                    const snapCount = draft.ops.length;
                    await commit(draft.ops);
                    recordAudit({
                      id: crypto.randomUUID(),
                      at: new Date().toLocaleTimeString(),
                      prompt: snapPrompt,
                      summary: snapSummary,
                      opsCount: snapCount,
                      status: "applied",
                    });
                  })
                }
              >
                Apply edit
              </button>
              <button disabled={busy} onClick={() => setDraft(null)}>
                Discard
              </button>
            </div>
          )}
          {audit.length > 0 && (
            <details>
              <summary>AI edit history ({audit.length})</summary>
              <ul className="audit-list">
                {audit.map((a) => (
                  <li key={a.id}>
                    <strong>{a.at}</strong> · {a.opsCount} op(s)
                    <br />
                    {a.summary}
                  </li>
                ))}
              </ul>
            </details>
          )}
            </>
          )}
        </aside>
      </div>
      <div
        className="resizer-h"
        role="separator"
        aria-orientation="horizontal"
        title="Drag to resize timeline height"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          resizeRef.current = {
            kind: "timeline",
            startPos: e.clientY,
            startVal: layout.timelinePct,
          };
        }}
        onPointerMove={(e) => {
          if (resizeRef.current?.kind !== "timeline") return;
          const vh = window.innerHeight || 800;
          const deltaPct =
            ((resizeRef.current.startPos - e.clientY) / vh) * 100;
          const nextPct = Math.max(
            24,
            Math.min(68, Math.round(resizeRef.current.startVal + deltaPct)),
          );
          setLayout((l) => ({ ...l, timelinePct: nextPct }));
        }}
        onPointerUp={(e) => {
          if (resizeRef.current?.kind !== "timeline") return;
          e.currentTarget.releasePointerCapture(e.pointerId);
          resizeRef.current = null;
          saveLayout(layout);
        }}
      />
      <section
        className="timeline"
        style={{ flex: `1 1 ${layout.timelinePct}%` }}
      >
        <div className="bar">
          <h2>Timeline</h2>
          <button
            className="icon-btn"
            aria-label="Split"
            title="Split at playhead (S)"
            disabled={locked || !targetClips.length}
            onClick={split}
          >
            <IconSplit />
          </button>
          <button
            className="icon-btn"
            aria-label="Delete clip"
            title="Delete selected (Del)"
            disabled={locked || (!targetClips.length && !selectedMarker && !selectedAssetId)}
            onClick={() => deleteSelected(false)}
          >
            <IconTrash />
          </button>
          <button
            className="icon-btn"
            aria-label="+ Marker"
            title="Add timeline marker (M)"
            disabled={locked}
            onClick={() =>
              edit({
                type: "add_marker",
                marker: {
                  id: crypto.randomUUID(),
                  time,
                  label: "Marker " + (p.markers.length + 1),
                  color: "#6ee7b7",
                },
              })
            }
          >
            <IconMarker />
          </button>
          <label>
            <input
              type="checkbox"
              checked={snap}
              onChange={(e) => setSnap(e.target.checked)}
            />{" "}
            Snap
          </label>
          <label>
            Zoom{" "}
            <input
              aria-label="Timeline zoom"
              type="range"
              min="1"
              max="8"
              value={zoom}
              onChange={(e) => setZoom(+e.target.value)}
            />
          </label>
          <select
            aria-label="Composition aspect"
            disabled={locked}
            value={p.aspect}
            onChange={(e) =>
              edit({
                type: "aspect",
                value: e.target.value as Project["aspect"],
              })
            }
          >
            {["16:9", "9:16", "1:1", "4:5"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="timeline-shell">
          <aside className="quick-tools" aria-label="Quick tools">
            <button
              type="button"
              aria-label="Selection tool"
              title="Selection tool (V)"
              aria-pressed={tool === "select"}
              onClick={() => setTool("select")}
            >
              <IconSelect />
            </button>
            <button
              type="button"
              aria-label="Razor tool"
              title="Razor / Cut tool (C)"
              aria-pressed={tool === "razor"}
              onClick={() => setTool("razor")}
            >
              <IconRazor />
            </button>
            <button
              type="button"
              aria-label="Split at playhead"
              title="Split at playhead (S)"
              disabled={locked || !targetClips.length}
              onClick={split}
            >
              <IconSplit />
            </button>
            <button
              type="button"
              aria-label="Add timeline marker"
              title="Add timeline marker (M)"
              disabled={locked}
              onClick={() =>
                edit({
                  type: "add_marker",
                  marker: {
                    id: crypto.randomUUID(),
                    time,
                    label: "Marker " + (p.markers.length + 1),
                    color: "#6ee7b7",
                  },
                })
              }
            >
              <IconMarker />
            </button>
            <button
              type="button"
              aria-label="Add clip marker"
              title="Add clip marker (Shift+M)"
              disabled={locked || !targetClips.length}
              onClick={addClipMarker}
            >
              <IconClipMarker />
            </button>
            <button
              type="button"
              aria-label="Ripple delete"
              title="Ripple delete selected (Shift+Del)"
              disabled={locked || (!targetClips.length && !selectedMarker && !selectedAssetId)}
              onClick={() => deleteSelected(true)}
            >
              <IconTrash />
            </button>
            <button
              type="button"
              aria-label="Detach audio"
              title="Detach audio from video (U)"
              disabled={
                locked ||
                !c ||
                (!c.linkedId &&
                  (!c.sound ||
                    !p.assets.find((a) => a.id === c.asset)?.audio ||
                    c.track >= 3))
              }
              onClick={separateAudio}
            >
              <IconUnlink />
            </button>
            <button
              type="button"
              aria-label="Toggle snapping"
              title="Toggle snapping (N)"
              aria-pressed={snap}
              onClick={() => setSnap((v) => !v)}
            >
              <IconMagnet />
            </button>
          </aside>
          <div className="scroll">
            <div
              className="timeline-canvas"
              style={{ width: zoom * 100 + "%" }}
            >
              {(() => {
                const ratio = Math.min(time, timelineSpan) / timelineSpan;
                const playheadLeft = `calc(156px + (100% - 156px) * ${ratio})`;
                return (
                  <div
                    className="playhead-line"
                    style={{ left: playheadLeft }}
                  />
                );
              })()}
              {(view.markers ?? []).length > 0 && (
                <div className="ruler">
                  <small>Markers</small>
                  <div className="markers">
                    {(view.markers ?? []).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={
                          "marker-dot" +
                          (selectedMarker?.kind === "timeline" &&
                          selectedMarker.id === m.id
                            ? " active"
                            : "")
                        }
                        title={`${m.label} (${seconds(m.time)} s) — click to select/seek, Del to remove`}
                        style={{
                          left: (100 * m.time) / timelineSpan + "%",
                          borderColor: m.color,
                        }}
                        onClick={(e) => {
                          if (e.shiftKey && !locked) {
                            edit({ type: "remove_marker", id: m.id });
                          } else {
                            setSelectedMarker({ kind: "timeline", id: m.id });
                            setSelectedIds([]);
                            setSelectedAssetId("");
                            go(m.time);
                          }
                        }}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="ruler">
                <small>Time</small>
                <div className="ruler-track">
                  <div className="ruler-ticks" aria-hidden="true">
                    {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                      <span key={f}>
                        {((timelineSpan / 1e6) * f).toFixed(1)}s
                      </span>
                    ))}
                  </div>
                  <div
                    className="playhead-cap"
                    style={{
                      left:
                        (100 * Math.min(time, timelineSpan)) / timelineSpan +
                        "%",
                    }}
                  />
                  <input
                    className="ruler-input"
                    aria-label="Playhead"
                    type="range"
                    min="0"
                    max={Math.max(1, total)}
                    step="1"
                    value={Math.min(time, total)}
                    onChange={(e) => go(+e.target.value)}
                  />
                </div>
              </div>
            {trackNames.map((name, i) => (
              <TrackDrop
                track={i}
                key={name}
                selected={selectedTracks.includes(i)}
              >
                <div className="track-head">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-pressed={selectedTracks.includes(i)}
                    aria-label={"Select " + name}
                    title="Select track for targeted edits"
                    onClick={() => toggleTrackSelect(i)}
                  >
                    {selectedTracks.includes(i) ? "■ " : "□ "}
                    {name}
                  </button>
                  <div className="track-controls">
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={locked}
                      aria-pressed={p.locked[i]}
                      aria-label="Lock"
                      title="Toggle track lock"
                      onClick={() =>
                        edit({ type: "lock", track: i, value: !p.locked[i] })
                      }
                    >
                      <IconLock locked={p.locked[i]} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={locked || p.locked[i]}
                      aria-pressed={p.hidden[i]}
                      aria-label="Hide"
                      title="Hide track picture"
                      onClick={() =>
                        edit({
                          type: "track_state",
                          key: "hidden",
                          track: i,
                          value: !p.hidden[i],
                        })
                      }
                    >
                      <IconEye />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={locked || p.locked[i]}
                      aria-pressed={p.mutedTracks[i]}
                      aria-label="Mute"
                      title="Mute track audio"
                      onClick={() =>
                        edit({
                          type: "track_state",
                          key: "mutedTracks",
                          track: i,
                          value: !p.mutedTracks[i],
                        })
                      }
                    >
                      <IconMute />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={locked || p.locked[i]}
                      aria-pressed={p.solo[i]}
                      aria-label="Solo"
                      title="Solo track audio"
                      onClick={() =>
                        edit({
                          type: "track_state",
                          key: "solo",
                          track: i,
                          value: !p.solo[i],
                        })
                      }
                    >
                      <IconSolo />
                    </button>
                  </div>
                </div>
                <div
                  className="lane"
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (locked || !draggingClip) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    const rawStart = snapTime(
                      frameTime(
                        Math.max(
                          0,
                          Math.round(
                            (((e.clientX - r.left) / r.width) *
                              timelineSpan *
                              fps) /
                              1e6,
                          ),
                        ),
                        fps,
                      ),
                      draggingClip.id,
                    );
                    setDropPreview({
                      track: i,
                      startUs: rawStart,
                      durUs: draggingClip.durUs,
                      label: `${draggingClip.label} · ${seconds(rawStart)} s`,
                    });
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDropPreview((prev) =>
                        prev?.track === i ? null : prev,
                      );
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropPreview(null);
                    setDraggingClip(null);
                    const r = e.currentTarget.getBoundingClientRect(),
                      key = e.dataTransfer.getData("text/plain");
                    if (!locked && key) {
                      const rawStart = snapTime(
                        frameTime(
                          Math.max(
                            0,
                            Math.round(
                              (((e.clientX - r.left) / r.width) *
                                timelineSpan *
                                fps) /
                                1e6,
                            ),
                          ),
                        ),
                        key,
                      );
                      const dragged = p.clips.find((b) => b.id === key);
                      const partner = dragged?.linkedId
                        ? p.clips.find((b) => b.id === dragged.linkedId)
                        : undefined;
                      if (dragged && partner) {
                        const delta = rawStart - dragged.start;
                        void task(() =>
                          commit([
                            { type: "move", id: key, track: i, start: rawStart },
                            {
                              type: "move",
                              id: partner.id,
                              track: partner.track,
                              start: Math.max(0, partner.start + delta),
                            },
                          ]),
                        );
                      } else {
                        edit({
                          type: "move",
                          id: key,
                          track: i,
                          start: rawStart,
                        });
                      }
                    }
                  }}
                >
                  {dropPreview?.track === i && (
                    <div
                      className="drop-preview"
                      aria-label="Drop preview"
                      style={{
                        left: (100 * dropPreview.startUs) / timelineSpan + "%",
                        width: (100 * dropPreview.durUs) / timelineSpan + "%",
                      }}
                    >
                      {dropPreview.label}
                    </div>
                  )}
                  {view.clips
                    .filter((c) => c.track === i)
                    .map((clip) => (
                      <button
                        draggable={!locked}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", clip.id);
                          setDraggingClip({
                            id: clip.id,
                            durUs: clipDuration(clip),
                            label:
                              p.assets.find((a) => a.id === clip.asset)?.name ??
                              "Clip",
                          });
                        }}
                        onDragEnd={() => {
                          setDraggingClip(null);
                          setDropPreview(null);
                        }}
                        className={
                          "clip " +
                          (selectedIds.includes(clip.id) ? "active " : "") +
                          (tool === "razor" ? "razor-mode " : "") +
                          (dropFxClip === clip.id ? "fx-over" : "")
                        }
                        onDragOver={(e) => {
                          if (
                            !locked &&
                            e.dataTransfer.types.includes(
                              "application/x-jcut-effect",
                            )
                          ) {
                            e.preventDefault();
                            e.stopPropagation();
                            setDropFxClip(clip.id);
                          }
                        }}
                        onDragLeave={() => {
                          if (dropFxClip === clip.id) setDropFxClip("");
                        }}
                        onDrop={(e) => {
                          const fxType = e.dataTransfer.getData(
                            "application/x-jcut-effect",
                          );
                          if (fxType && !locked) {
                            e.preventDefault();
                            e.stopPropagation();
                            setDropFxClip("");
                            edit({
                              type: "add_effect",
                              id: clip.id,
                              effect: createEffectInstance(fxType),
                            });
                            select(clip.id);
                            setRightTab("effects");
                          }
                        }}
                        key={clip.id}
                        style={{
                          left: (100 * clip.start) / timelineSpan + "%",
                          width: (100 * clipDuration(clip)) / timelineSpan + "%",
                        }}
                        onClick={(e) => {
                          if (tool === "razor" && !locked) {
                            const r = e.currentTarget.getBoundingClientRect();
                            const frac = Math.max(
                              0.02,
                              Math.min(0.98, (e.clientX - r.left) / r.width),
                            );
                            const at =
                              clip.start +
                              Math.round(clipDuration(clip) * frac);
                            edit({
                              type: "split",
                              id: clip.id,
                              at,
                              right: crypto.randomUUID(),
                            });
                            return;
                          }
                          if (e.ctrlKey || e.metaKey || e.shiftKey) {
                            toggleClipSelect(clip.id);
                          } else {
                            setSelectedIds(
                              clip.linkedId ? [clip.id, clip.linkedId] : [clip.id],
                            );
                            setSelectedMarker(null);
                            setSelectedAssetId("");
                            go(clip.start);
                          }
                        }}
                      >
                        {clip.picture && thumbs[clip.asset] && (
                          <img
                            className="clip-thumb"
                            src={thumbs[clip.asset]}
                            alt=""
                          />
                        )}
                        <span
                          className="clip-edge left"
                          title="Drag to trim in"
                          onPointerDown={(e) => {
                            if (locked) return;
                            e.stopPropagation();
                            e.preventDefault();
                            const lane = e.currentTarget.closest(".lane");
                            if (!lane) return;
                            e.currentTarget.setPointerCapture(e.pointerId);
                            trimDrag.current = {
                              clip,
                              side: "left",
                              startX: e.clientX,
                              laneWidth: lane.getBoundingClientRect().width || 1,
                            };
                          }}
                          onPointerUp={(e) => {
                            const td = trimDrag.current;
                            if (!td || td.clip.id !== clip.id) return;
                            e.stopPropagation();
                            e.currentTarget.releasePointerCapture(e.pointerId);
                            trimDrag.current = null;
                            const dtTimeline = Math.round(
                              ((e.clientX - td.startX) / td.laneWidth) *
                                timelineSpan,
                            );
                            const dtSrc = Math.round(
                              dtTimeline * (clip.speed ?? 1),
                            );
                            const nextIn = Math.max(
                              0,
                              Math.min(clip.out - 100000, clip.in + dtSrc),
                            );
                            if (nextIn !== clip.in) {
                              edit({
                                type: "trim",
                                id: clip.id,
                                in: nextIn,
                                out: clip.out,
                              });
                            }
                          }}
                        />
                        <span
                          className="clip-edge right"
                          title="Drag to trim out"
                          onPointerDown={(e) => {
                            if (locked) return;
                            e.stopPropagation();
                            e.preventDefault();
                            const lane = e.currentTarget.closest(".lane");
                            if (!lane) return;
                            e.currentTarget.setPointerCapture(e.pointerId);
                            trimDrag.current = {
                              clip,
                              side: "right",
                              startX: e.clientX,
                              laneWidth: lane.getBoundingClientRect().width || 1,
                            };
                          }}
                          onPointerUp={(e) => {
                            const td = trimDrag.current;
                            if (!td || td.clip.id !== clip.id) return;
                            e.stopPropagation();
                            e.currentTarget.releasePointerCapture(e.pointerId);
                            trimDrag.current = null;
                            const assetDur =
                              p.assets.find((a) => a.id === clip.asset)
                                ?.duration ?? clip.out;
                            const dtTimeline = Math.round(
                              ((e.clientX - td.startX) / td.laneWidth) *
                                timelineSpan,
                            );
                            const dtSrc = Math.round(
                              dtTimeline * (clip.speed ?? 1),
                            );
                            const nextOut = Math.max(
                              clip.in + 100000,
                              Math.min(assetDur, clip.out + dtSrc),
                            );
                            if (nextOut !== clip.out) {
                              edit({
                                type: "trim",
                                id: clip.id,
                                in: clip.in,
                                out: nextOut,
                              });
                            }
                          }}
                        />
                        <span className="clip-label">
                          {p.assets.find((a) => a.id === clip.asset)?.name}
                        </span>
                        {(clip.markers ?? []).map((m) => (
                          <span
                            key={m.id}
                            role="button"
                            tabIndex={-1}
                            className={
                              "clip-marker" +
                              (selectedMarker?.kind === "clip" &&
                              selectedMarker.clipId === clip.id &&
                              selectedMarker.markerId === m.id
                                ? " active"
                                : "")
                            }
                            title={`${m.label} (${(m.time / 1e6).toFixed(2)} s) — click to select, Del to remove`}
                            style={{
                              left:
                                (100 * m.time) /
                                  Math.max(1, clipDuration(clip)) +
                                "%",
                              background: m.color,
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMarker({
                                kind: "clip",
                                clipId: clip.id,
                                markerId: m.id,
                              });
                              setSelectedIds([]);
                              setSelectedAssetId("");
                              go(clip.start + m.time);
                            }}
                          />
                        ))}
                      </button>
                    ))}
                </div>
              </TrackDrop>
            ))}
          </div>
        </div>
        </div>
      </section>
      {dialog && (
        <Dialog.Root
          open={dialog}
          onOpenChange={(v) => {
            if (!busy) show(v);
          }}
        >
          <Dialog.Portal>
            <div className="scrim">
              <Dialog.Overlay />
              <Dialog.Content asChild aria-describedby={undefined}>
                <section>
                  <small>LOCAL RENDER · WATERMARK-FREE</small>
                  <Dialog.Title>Export video</Dialog.Title>
                  <p>
                    {seconds(duration(p))} seconds · {fps} fps · {p.aspect} ·
                    Approx.{" "}
                    {(
                      (((bitrate + (hasAudioExport ? 128000 : 0)) *
                        (duration(p) / 1e6)) /
                        8 /
                        (1024 * 1024)) *
                      1.05
                    ).toFixed(2)}{" "}
                    MiB
                  </p>
                  <label>
                    Filename
                    <input
                      value={exportName || p.name}
                      disabled={busy}
                      onChange={(e) => setExportName(e.target.value)}
                    />
                  </label>
                  <label>
                    Resolution
                    <select
                      value={height}
                      disabled={busy}
                      onChange={(e) =>
                        exportMenu(+e.target.value, fps, bitrate)
                      }
                    >
                      <option value={720}>720p</option>
                      <option value={1080}>1080p</option>
                    </select>
                  </label>
                  <label>
                    Frame rate
                    <select
                      value={fps}
                      disabled={busy}
                      onChange={(e) =>
                        exportMenu(height, +e.target.value, bitrate)
                      }
                    >
                      {[24, 25, 30, 60].map((r) => (
                        <option key={r} value={r}>
                          {r} fps
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Video bitrate
                    <select
                      value={bitrate}
                      disabled={busy}
                      onChange={(e) =>
                        exportMenu(height, fps, +e.target.value)
                      }
                    >
                      <option value={4000000}>4 Mbps (Compact)</option>
                      <option value={8000000}>8 Mbps (Standard)</option>
                      <option value={12000000}>12 Mbps (High)</option>
                    </select>
                  </label>
                  {"showSaveFilePicker" in window && (
                    <label>
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={direct}
                        onChange={(e) => setDirect(e.target.checked)}
                      />
                      Stream directly to a file
                    </label>
                  )}
                  {formats.map((ext) => (
                    <button
                      className="accent"
                      disabled={busy}
                      key={ext}
                      onClick={() =>
                        task(async () => {
                          const ac = new AbortController();
                          abort.current = ac;
                          const outName = (exportName || p.name).trim() || p.name;
                          try {
                            const stream = direct
                              ? await (
                                  await window.showSaveFilePicker({
                                    suggestedName: outName + "." + ext,
                                  })
                                ).createWritable()
                              : undefined;
                            const file = await render(
                              structuredClone(p),
                              lib.current,
                              height,
                              ext,
                              ac.signal,
                              (n) =>
                                report("Rendering " + Math.round(n * 100) + "%"),
                              stream,
                              fps,
                              bitrate,
                            );
                            if (file) download(file, outName + "." + ext);
                            report("Export complete");
                            show(false);
                          } finally {
                            abort.current = null;
                          }
                        })
                      }
                    >
                      Download {ext.toUpperCase()}
                    </button>
                  ))}
                  {!formats.length && (
                    <p>
                      No supported encoder for this composition. Try desktop
                      Chrome or Edge.
                    </p>
                  )}
                  <p role="status">{status}</p>
                  <button
                    onClick={() => {
                      if (abort.current) abort.current.abort();
                      else show(false);
                    }}
                  >
                    {busy ? "Cancel render" : "Close"}
                  </button>
                </section>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </main></DndContext>
  );
}
const path = location.pathname.split("/");
createRoot(document.getElementById("root")!).render(
  path[1] === "editor" ? <Editor id={path[2]} /> : <Home />,
);

