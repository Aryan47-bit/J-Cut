import React, { useRef, useState } from "react";
import {
  type Clip,
  type Easing,
  type Keyframe,
  type Operation,
  evaluateParam,
} from "../../../packages/editor-core";

export function KeyframeParam({
  clip,
  prop,
  label,
  min,
  max,
  step,
  baseValue,
  clipDurUs,
  localTimeUs,
  onBaseChange,
  onEdit,
  onCommitBatch,
  onSeek,
}: {
  clip: Clip;
  prop: string;
  label: string;
  min: number;
  max: number;
  step: number;
  baseValue: number;
  clipDurUs: number;
  localTimeUs: number;
  onBaseChange: (val: number) => void;
  onEdit: (op: Operation) => void;
  onCommitBatch?: (ops: Operation[]) => void;
  onSeek: (timelineUs: number) => void;
}) {
  const [easing, setEasing] = useState<Easing>("linear");
  const [showGraph, setShowGraph] = useState(true);
  const [dragKf, setDragKf] = useState<{
    origTime: number;
    time: number;
    value: number;
    easing: Easing;
  } | null>(null);
  const dragRef = useRef<{
    origTime: number;
    easing: Easing;
    moved: boolean;
  } | null>(null);

  const rawKfs = (clip.keyframes ?? [])
    .filter((k) => k.prop === prop)
    .sort((a, b) => a.time - b.time);

  const kfs = dragKf
    ? rawKfs
        .map((k) =>
          k.time === dragKf.origTime
            ? { ...k, time: dragKf.time, value: dragKf.value }
            : k,
        )
        .sort((a, b) => a.time - b.time)
    : rawKfs;

  const currentVal = evaluateParam(
    clip,
    prop,
    baseValue,
    clip.start + localTimeUs,
    min,
    max,
  );
  const atKf = rawKfs.find((k) => Math.abs(k.time - localTimeUs) < 20000);
  const span = Math.max(1, clipDurUs);
  const valSpan = Math.max(1e-6, max - min);

  function evalWithList(list: Keyframe[], tUs: number): number {
    if (!list.length) return baseValue;
    if (tUs <= list[0].time) return list[0].value;
    if (tUs >= list[list.length - 1].time) return list[list.length - 1].value;
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i],
        b = list[i + 1];
      if (tUs >= a.time && tUs <= b.time) {
        if (b.time === a.time) return b.value;
        const u = Math.max(0, Math.min(1, (tUs - a.time) / (b.time - a.time)));
        const eased =
          a.easing === "hold"
            ? 0
            : a.easing === "easeIn"
              ? u * u
              : a.easing === "easeOut"
                ? 1 - (1 - u) * (1 - u)
                : a.easing === "easeInOut"
                  ? u < 0.5
                    ? 2 * u * u
                    : 1 - Math.pow(-2 * u + 2, 2) / 2
                  : u;
        return a.value + (b.value - a.value) * eased;
      }
    }
    return baseValue;
  }

  const pts: string[] = [];
  const samples = 40;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const tUs = Math.round(u * span);
    const v = Math.max(min, Math.min(max, evalWithList(kfs, tUs)));
    const x = (u * 220).toFixed(1);
    const y = (48 - ((v - min) / valSpan) * 42).toFixed(1);
    pts.push(`${x},${y}`);
  }

  return (
    <div className="kf-param">
      <div className="kf-head">
        <button
          type="button"
          className="icon-btn kf-toggle"
          title={
            atKf ? "Remove keyframe at playhead" : "Add keyframe at playhead"
          }
          aria-pressed={!!atKf}
          onClick={() => {
            if (atKf) {
              onEdit({
                type: "remove_keyframe",
                id: clip.id,
                prop,
                time: atKf.time,
              });
            } else {
              onEdit({
                type: "set_keyframe",
                id: clip.id,
                keyframe: {
                  prop,
                  time: localTimeUs,
                  value: Number(currentVal.toFixed(3)),
                  easing,
                },
              });
            }
          }}
        >
          {atKf ? "◆" : "◇"}
        </button>
        <span className="kf-label">{label}</span>
        <input
          type="number"
          className="kf-num"
          min={min}
          max={max}
          step={step}
          value={Number(currentVal.toFixed(3))}
          onChange={(e) => {
            const n = e.target.valueAsNumber;
            if (!Number.isFinite(n)) return;
            const clamped = Math.max(min, Math.min(max, n));
            if (rawKfs.length > 0) {
              onEdit({
                type: "set_keyframe",
                id: clip.id,
                keyframe: {
                  prop,
                  time: atKf ? atKf.time : localTimeUs,
                  value: clamped,
                  easing: atKf?.easing ?? easing,
                },
              });
            } else {
              onBaseChange(clamped);
            }
          }}
        />
        <select
          aria-label={label + " easing"}
          className="kf-ease"
          value={atKf?.easing ?? easing}
          onChange={(e) => {
            const nextE = e.target.value as Easing;
            setEasing(nextE);
            if (atKf) {
              onEdit({
                type: "set_keyframe",
                id: clip.id,
                keyframe: { ...atKf, easing: nextE },
              });
            }
          }}
        >
          {["linear", "hold", "easeIn", "easeOut", "easeInOut"].map((ea) => (
            <option key={ea} value={ea}>
              {ea}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="kf-graph-btn"
          title="Toggle curve graph"
          aria-pressed={showGraph}
          onClick={() => setShowGraph((v) => !v)}
        >
          ∿
        </button>
      </div>
      {showGraph && (
        <svg
          className="kf-graph"
          viewBox="0 0 220 54"
          aria-label={label + " keyframe graph"}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            dragRef.current.moved = true;
            const r = e.currentTarget.getBoundingClientRect();
            const u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
            const vNorm = Math.max(
              0,
              Math.min(1, 1 - (e.clientY - r.top - 4) / (r.height - 8)),
            );
            setDragKf({
              origTime: dragRef.current.origTime,
              time: Math.round(u * span),
              value: Number((min + vNorm * valSpan).toFixed(3)),
              easing: dragRef.current.easing,
            });
          }}
          onPointerUp={(e) => {
            if (!dragRef.current) return;
            const info = dragRef.current;
            const finalKf = dragKf;
            dragRef.current = null;
            setDragKf(null);
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            if (info.moved && finalKf) {
              const ops: Operation[] = [];
              if (finalKf.time !== info.origTime) {
                ops.push({
                  type: "remove_keyframe",
                  id: clip.id,
                  prop,
                  time: info.origTime,
                });
              }
              ops.push({
                type: "set_keyframe",
                id: clip.id,
                keyframe: {
                  prop,
                  time: finalKf.time,
                  value: finalKf.value,
                  easing: finalKf.easing,
                },
              });
              if (onCommitBatch) onCommitBatch(ops);
              else ops.forEach(onEdit);
              onSeek(clip.start + finalKf.time);
            }
          }}
          onClick={(e) => {
            if (dragRef.current) return;
            const r = e.currentTarget.getBoundingClientRect();
            const u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
            const vNorm = Math.max(
              0,
              Math.min(1, 1 - (e.clientY - r.top - 4) / (r.height - 8)),
            );
            const tUs = Math.round(u * span);
            const val = Number((min + vNorm * valSpan).toFixed(3));
            onEdit({
              type: "set_keyframe",
              id: clip.id,
              keyframe: { prop, time: tUs, value: val, easing },
            });
            onSeek(clip.start + tUs);
          }}
        >
          <line x1="0" y1="6" x2="220" y2="6" className="kf-grid" />
          <line x1="0" y1="27" x2="220" y2="27" className="kf-grid" />
          <line x1="0" y1="48" x2="220" y2="48" className="kf-grid" />
          <polyline
            fill="none"
            stroke="#22c55e"
            strokeWidth="1.5"
            points={pts.join(" ")}
          />
          <line
            x1={(localTimeUs / span) * 220}
            y1="0"
            x2={(localTimeUs / span) * 220}
            y2="54"
            stroke="#ef4444"
            strokeWidth="1"
          />
          {kfs.map((kf: Keyframe) => {
            const cx = (kf.time / span) * 220;
            const cy = 48 - ((kf.value - min) / valSpan) * 42;
            return (
              <rect
                key={kf.time}
                x={cx - 4}
                y={cy - 4}
                width="8"
                height="8"
                className="kf-node"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const svg = e.currentTarget.ownerSVGElement;
                  svg?.setPointerCapture(e.pointerId);
                  dragRef.current = {
                    origTime: kf.time,
                    easing: kf.easing,
                    moved: false,
                  };
                  setDragKf({
                    origTime: kf.time,
                    time: kf.time,
                    value: kf.value,
                    easing: kf.easing,
                  });
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.shiftKey) {
                    onEdit({
                      type: "remove_keyframe",
                      id: clip.id,
                      prop,
                      time: kf.time,
                    });
                  } else {
                    onSeek(clip.start + kf.time);
                  }
                }}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}
