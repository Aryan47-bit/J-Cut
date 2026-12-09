import React, { useState } from "react";
import {
  type Clip,
  type Mask,
  type Operation,
  type Rotoscope,
  EFFECT_REGISTRY,
  clipDuration,
  createEffectInstance,
} from "../../../packages/editor-core";
import { KeyframeParam } from "./KeyframeGraph";

export function EffectsPanel({
  targetClips,
  primaryClip,
  time,
  disabled,
  mode = "both",
  maskDrawMode = false,
  onToggleMaskDraw,
  onTrackMask,
  onStepFrame,
  onEdit,
  onEditMany,
  onCommitBatch,
  onSeek,
}: {
  targetClips: Clip[];
  primaryClip?: Clip;
  time: number;
  disabled: boolean;
  mode?: "browser" | "controls" | "both";
  maskDrawMode?: boolean;
  onToggleMaskDraw?: () => void;
  onTrackMask?: (clip: Clip) => void;
  onStepFrame?: (delta: number) => void;
  onEdit: (op: Operation) => void;
  onEditMany: (build: (clip: Clip) => Operation | Operation[]) => void;
  onCommitBatch?: (ops: Operation[]) => void;
  onSeek: (timelineUs: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const clip = primaryClip ?? targetClips[0];
  const categories = [
    "All",
    "Blur & Sharpen",
    "Color & Tone",
    "Stylize",
    "Distortion",
    "Keying",
  ] as const;
  const filtered = EFFECT_REGISTRY.filter(
    (fx) =>
      (cat === "All" || fx.category === cat) &&
      (!query.trim() ||
        fx.name.toLowerCase().includes(query.trim().toLowerCase()) ||
        fx.source.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const grouped = (
    cat === "All"
      ? categories.slice(1)
      : [cat as Exclude<(typeof categories)[number], "All">]
  )
    .map((cName) => ({
      category: cName,
      items: filtered
        .filter((f) => f.category === cName)
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .filter((g) => g.items.length > 0);

  const localTimeUs = clip
    ? Math.max(0, Math.min(clipDuration(clip), time - clip.start))
    : 0;
  const durUs = clip ? clipDuration(clip) : 1;

  const mask: Mask = clip?.mask ?? {
    shape: "none",
    x: 0.5,
    y: 0.5,
    width: 0.6,
    height: 0.6,
    feather: 0.02,
    expansion: 0,
    inverted: false,
    closed: true,
    points: [],
  };

  const roto: Rotoscope = clip?.rotoscope ?? {
    enabled: false,
    mode: "brush",
    seedX: 0.5,
    seedY: 0.5,
    tolerance: 0.22,
    edgeSoftness: 0.08,
    feather: 0.01,
    choke: 0,
    inverted: false,
    points: [
      { x: 0.3, y: 0.2 },
      { x: 0.7, y: 0.2 },
      { x: 0.7, y: 0.8 },
      { x: 0.3, y: 0.8 },
    ],
  };

  return (
    <div className="effects-panel">
      {mode !== "controls" && (
        <>
          <small>EFFECTS BROWSER · DRAG ONTO CLIP OR + ADD</small>
          <div className="fx-filter">
            <input
              type="search"
              aria-label="Search effects"
              placeholder="Search effects (Blur, Glow, Ultra Key…)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="Effect category"
              value={cat}
              onChange={(e) => setCat(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="fx-catalog">
            {grouped.map((grp) => (
              <React.Fragment key={grp.category}>
                <small className="fx-cat-head">{grp.category}</small>
                {grp.items.map((def) => (
                  <div
                    className="fx-card"
                    key={def.type}
                    draggable={!disabled}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        "application/x-jcut-effect",
                        def.type,
                      );
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                  >
                    <div>
                      <strong>{def.name}</strong>
                      <small>{def.source}</small>
                    </div>
                    <button
                      type="button"
                      disabled={disabled || !targetClips.length}
                      onClick={() =>
                        onEditMany((c) => ({
                          type: "add_effect",
                          id: c.id,
                          effect: createEffectInstance(def.type),
                        }))
                      }
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </React.Fragment>
            ))}
          </div>
        </>
      )}

      {mode !== "browser" &&
        (clip ? (
          <fieldset disabled={disabled}>
            <small>APPLIED EFFECTS ({(clip.effects ?? []).length})</small>
            {(clip.effects ?? []).length === 0 && (
              <p>
                Drag an effect from the Effects tab onto a timeline clip, or
                click + Add.
              </p>
            )}
            {(clip.effects ?? []).map((fx) => {
              const def = EFFECT_REGISTRY.find((d) => d.type === fx.type);
              if (!def) return null;
              return (
                <details open className="fx-applied" key={fx.id}>
                  <summary>
                    <span>{def.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        onEdit({
                          type: "update_effect",
                          id: clip.id,
                          effectId: fx.id,
                          enabled: !fx.enabled,
                        });
                      }}
                    >
                      {fx.enabled ? "On" : "Off"}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        onEdit({
                          type: "remove_effect",
                          id: clip.id,
                          effectId: fx.id,
                        });
                      }}
                    >
                      ✕
                    </button>
                  </summary>
                  {def.params.map((p) => (
                    <KeyframeParam
                      key={p.key}
                      clip={clip}
                      prop={`fx:${fx.id}:${p.key}`}
                      label={p.label}
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      baseValue={fx.params[p.key] ?? p.defaultValue}
                      clipDurUs={durUs}
                      localTimeUs={localTimeUs}
                      onBaseChange={(val) =>
                        onEdit({
                          type: "update_effect",
                          id: clip.id,
                          effectId: fx.id,
                          params: { [p.key]: val },
                        })
                      }
                      onEdit={onEdit}
                      onCommitBatch={onCommitBatch}
                      onSeek={onSeek}
                    />
                  ))}
                </details>
              );
            })}

            <details open className="fx-applied">
              <summary>
                Masking ({mask.shape}
                {mask.shape === "freeform" &&
                  ` · ${mask.closed ? "closed" : "unfinished"} · ${(mask.points ?? []).length} pts`}
                )
              </summary>
              <label>
                Mask shape
                <select
                  aria-label="Mask shape"
                  value={mask.shape}
                  onChange={(e) => {
                    const shape = e.target.value as Mask["shape"];
                    onEdit({
                      type: "set_mask",
                      id: clip.id,
                      mask:
                        shape === "none"
                          ? null
                          : {
                              ...mask,
                              shape,
                              closed:
                                shape === "freeform"
                                  ? (mask.points ?? []).length >= 3 &&
                                    mask.closed
                                  : true,
                            },
                    });
                  }}
                >
                  <option value="none">None</option>
                  <option value="rectangle">Rectangle (4-point)</option>
                  <option value="ellipse">Ellipse</option>
                  <option value="freeform">Freeform (Click Corners)</option>
                </select>
              </label>
              {mask.shape !== "none" && (
                <>
                  <div className="fx-btn-row">
                    {onToggleMaskDraw && (
                      <button
                        type="button"
                        className={maskDrawMode ? "accent" : ""}
                        onClick={() => {
                          if (mask.shape !== "freeform") {
                            onEdit({
                              type: "set_mask",
                              id: clip.id,
                              mask: {
                                ...mask,
                                shape: "freeform",
                                closed: false,
                              },
                            });
                          }
                          onToggleMaskDraw();
                        }}
                      >
                        {maskDrawMode
                          ? "Stop Adding Corners"
                          : "+ Add Mask Corner"}
                      </button>
                    )}
                    {mask.shape === "freeform" &&
                      !mask.closed &&
                      (mask.points ?? []).length >= 3 && (
                        <button
                          type="button"
                          className="accent"
                          onClick={() => {
                            onEdit({
                              type: "set_mask",
                              id: clip.id,
                              mask: { ...mask, closed: true },
                            });
                            if (maskDrawMode && onToggleMaskDraw)
                              onToggleMaskDraw();
                          }}
                        >
                          Join Ends
                        </button>
                      )}
                    {mask.shape === "freeform" && mask.closed && (
                      <button
                        type="button"
                        onClick={() =>
                          onEdit({
                            type: "set_mask",
                            id: clip.id,
                            mask: { ...mask, closed: false },
                          })
                        }
                      >
                        Reopen Path
                      </button>
                    )}
                    {mask.shape === "freeform" &&
                      (mask.points ?? []).length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onEdit({
                              type: "set_mask",
                              id: clip.id,
                              mask: { ...mask, closed: false, points: [] },
                            })
                          }
                        >
                          Clear
                        </button>
                      )}
                  </div>
                  <div className="fx-btn-row">
                    {onStepFrame && (
                      <button type="button" onClick={() => onStepFrame(-1)}>
                        ◀ Prev Frame
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const ops: Operation[] = (
                          ["x", "y", "width", "height"] as const
                        ).map((k) => ({
                          type: "set_keyframe",
                          id: clip.id,
                          keyframe: {
                            prop: `mask.${k}`,
                            time: localTimeUs,
                            value: mask[k],
                            easing: "linear",
                          },
                        }));
                        (mask.points ?? []).forEach((pt, idx) => {
                          ops.push(
                            {
                              type: "set_keyframe",
                              id: clip.id,
                              keyframe: {
                                prop: `mask.pt.${idx}.x`,
                                time: localTimeUs,
                                value: pt.x,
                                easing: "linear",
                              },
                            },
                            {
                              type: "set_keyframe",
                              id: clip.id,
                              keyframe: {
                                prop: `mask.pt.${idx}.y`,
                                time: localTimeUs,
                                value: pt.y,
                                easing: "linear",
                              },
                            },
                          );
                        });
                        if (onCommitBatch) onCommitBatch(ops);
                        else ops.forEach(onEdit);
                      }}
                    >
                      ◆ Keyframe Mask
                    </button>
                    {onStepFrame && (
                      <button type="button" onClick={() => onStepFrame(1)}>
                        Next Frame ▶
                      </button>
                    )}
                  </div>
                  {onTrackMask && (
                    <button
                      type="button"
                      className="accent"
                      style={{ width: "100%", marginTop: 4 }}
                      onClick={() => onTrackMask(clip)}
                    >
                      ▶ Track Mask Forward
                    </button>
                  )}
                  <label>
                    Inverted
                    <input
                      type="checkbox"
                      checked={mask.inverted}
                      onChange={(e) =>
                        onEdit({
                          type: "set_mask",
                          id: clip.id,
                          mask: { ...mask, inverted: e.target.checked },
                        })
                      }
                    />
                  </label>
                  {(
                    [
                      ["x", "Mask Center X", 0, 1, 0.01],
                      ["y", "Mask Center Y", 0, 1, 0.01],
                      ["width", "Mask Width", 0.02, 1, 0.01],
                      ["height", "Mask Height", 0.02, 1, 0.01],
                      ["feather", "Mask Feather", 0, 0.3, 0.01],
                      ["expansion", "Mask Expansion", -0.2, 0.2, 0.01],
                    ] as const
                  ).map(([k, lbl, min, max, step]) => (
                    <KeyframeParam
                      key={k}
                      clip={clip}
                      prop={`mask.${k}`}
                      label={lbl}
                      min={min}
                      max={max}
                      step={step}
                      baseValue={mask[k]}
                      clipDurUs={durUs}
                      localTimeUs={localTimeUs}
                      onBaseChange={(val) =>
                        onEdit({
                          type: "set_mask",
                          id: clip.id,
                          mask: { ...mask, [k]: val },
                        })
                      }
                      onEdit={onEdit}
                      onCommitBatch={onCommitBatch}
                      onSeek={onSeek}
                    />
                  ))}
                </>
              )}
            </details>

            <details open className="fx-applied">
              <summary>
                Rotoscoping ({roto.enabled ? roto.mode : "off"})
              </summary>
              <label>
                Enable rotoscope
                <input
                  type="checkbox"
                  checked={roto.enabled}
                  onChange={(e) =>
                    onEdit({
                      type: "set_rotoscope",
                      id: clip.id,
                      rotoscope: { ...roto, enabled: e.target.checked },
                    })
                  }
                />
              </label>
              {roto.enabled && (
                <>
                  <label>
                    Roto mode
                    <select
                      aria-label="Rotoscope mode"
                      value={roto.mode}
                      onChange={(e) =>
                        onEdit({
                          type: "set_rotoscope",
                          id: clip.id,
                          rotoscope: {
                            ...roto,
                            mode: e.target.value as Rotoscope["mode"],
                          },
                        })
                      }
                    >
                      <option value="brush">
                        Edge-Aware Matting (Roto Brush)
                      </option>
                      <option value="polygon">Multi-Point Polygon Path</option>
                    </select>
                  </label>
                  <label>
                    Invert matte
                    <input
                      type="checkbox"
                      checked={roto.inverted}
                      onChange={(e) =>
                        onEdit({
                          type: "set_rotoscope",
                          id: clip.id,
                          rotoscope: { ...roto, inverted: e.target.checked },
                        })
                      }
                    />
                  </label>
                  {roto.mode === "brush" ? (
                    (
                      [
                        ["seedX", "Sample X", 0, 1, 0.01],
                        ["seedY", "Sample Y", 0, 1, 0.01],
                        ["tolerance", "Color Tolerance", 0.02, 0.8, 0.02],
                        ["edgeSoftness", "Edge Softness", 0, 0.4, 0.02],
                        ["choke", "Matte Choke", -0.2, 0.2, 0.01],
                        ["feather", "Feather", 0, 0.2, 0.005],
                      ] as const
                    ).map(([k, lbl, min, max, step]) => (
                      <KeyframeParam
                        key={k}
                        clip={clip}
                        prop={`roto.${k}`}
                        label={lbl}
                        min={min}
                        max={max}
                        step={step}
                        baseValue={roto[k]}
                        clipDurUs={durUs}
                        localTimeUs={localTimeUs}
                        onBaseChange={(val) =>
                          onEdit({
                            type: "set_rotoscope",
                            id: clip.id,
                            rotoscope: { ...roto, [k]: val },
                          })
                        }
                        onEdit={onEdit}
                        onSeek={onSeek}
                      />
                    ))
                  ) : (
                    <>
                      <KeyframeParam
                        clip={clip}
                        prop="roto.feather"
                        label="Polygon Feather"
                        min={0}
                        max={0.2}
                        step={0.005}
                        baseValue={roto.feather}
                        clipDurUs={durUs}
                        localTimeUs={localTimeUs}
                        onBaseChange={(val) =>
                          onEdit({
                            type: "set_rotoscope",
                            id: clip.id,
                            rotoscope: { ...roto, feather: val },
                          })
                        }
                        onEdit={onEdit}
                        onSeek={onSeek}
                      />
                      <small>POLYGON VERTICES ({roto.points.length})</small>
                      {roto.points.map((pt, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: "flex",
                            gap: 4,
                            alignItems: "center",
                            marginTop: 4,
                          }}
                        >
                          <small>#{idx + 1}</small>
                          <input
                            type="number"
                            className="kf-num"
                            min={0}
                            max={1}
                            step={0.02}
                            value={pt.x}
                            onChange={(e) => {
                              const pts = roto.points.map((p, i) =>
                                i === idx
                                  ? { ...p, x: Math.max(0, Math.min(1, e.target.valueAsNumber || 0)) }
                                  : p,
                              );
                              onEdit({
                                type: "set_rotoscope",
                                id: clip.id,
                                rotoscope: { ...roto, points: pts },
                              });
                            }}
                          />
                          <input
                            type="number"
                            className="kf-num"
                            min={0}
                            max={1}
                            step={0.02}
                            value={pt.y}
                            onChange={(e) => {
                              const pts = roto.points.map((p, i) =>
                                i === idx
                                  ? { ...p, y: Math.max(0, Math.min(1, e.target.valueAsNumber || 0)) }
                                  : p,
                              );
                              onEdit({
                                type: "set_rotoscope",
                                id: clip.id,
                                rotoscope: { ...roto, points: pts },
                              });
                            }}
                          />
                          {roto.points.length > 3 && (
                            <button
                              type="button"
                              onClick={() =>
                                onEdit({
                                  type: "set_rotoscope",
                                  id: clip.id,
                                  rotoscope: {
                                    ...roto,
                                    points: roto.points.filter((_, i) => i !== idx),
                                  },
                                })
                              }
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        style={{ marginTop: 6 }}
                        onClick={() =>
                          onEdit({
                            type: "set_rotoscope",
                            id: clip.id,
                            rotoscope: {
                              ...roto,
                              points: [...roto.points, { x: 0.5, y: 0.5 }],
                            },
                          })
                        }
                      >
                        + Add vertex
                      </button>
                    </>
                  )}
                </>
              )}
            </details>
          </fieldset>
        ) : (
          <p>Select a clip or track to inspect Effect Controls and Masking.</p>
        ))}
    </div>
  );
}
