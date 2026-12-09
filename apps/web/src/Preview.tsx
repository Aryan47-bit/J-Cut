import React, { useEffect, useRef, useState } from "react";
import {
  draw,
  dimensions,
  releaseSurface,
  type Library,
} from "../../../packages/media-engine";
import {
  type Clip,
  type Operation,
  type Project,
  evaluateClip,
  evaluateMask,
} from "../../../packages/editor-core";

export function Preview({
  project,
  time,
  library,
  selectedClip,
  guides,
  maskDrawMode,
  disabled,
  onEdit,
  onFinishMaskDraw,
  onError,
}: {
  project: Project;
  time: number;
  library: Library;
  selectedClip?: Clip;
  guides?: boolean;
  maskDrawMode?: boolean;
  disabled?: boolean;
  onEdit?: (op: Operation) => void;
  onFinishMaskDraw?: () => void;
  onError: (message: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    pending = useRef<{ p: Project; t: number } | null>(null),
    drawing = useRef(false);
  const surface = useRef<HTMLCanvasElement | null>(null);
  const [dragOffset, setDragOffset] = useState<{ dx: number; dy: number } | null>(
    null,
  );
  const [dragScale, setDragScale] = useState<number | null>(null);
  const dragStart = useRef<{
    mode: "move" | "scale";
    clientX: number;
    clientY: number;
    baseX: number;
    baseY: number;
    baseScale: number;
    centerX: number;
    centerY: number;
    startDist: number;
  } | null>(null);

  useEffect(
    () => () => {
      if (surface.current) releaseSurface(surface.current);
    },
    [],
  );
  const fail = useRef(onError);
  fail.current = onError;

  useEffect(() => {
    pending.current = { p: project, t: time };
    async function paint() {
      if (drawing.current) return;
      drawing.current = true;
      const scratch =
        surface.current ?? (surface.current = document.createElement("canvas"));
      try {
        while (pending.current && canvas.current) {
          const { p, t } = pending.current;
          pending.current = null;
          [scratch.width, scratch.height] = dimensions(p, 360);
          await draw(p, t, library, scratch);
          const cv = canvas.current;
          if (!cv) break;
          if (cv.width !== scratch.width || cv.height !== scratch.height) {
            cv.width = scratch.width;
            cv.height = scratch.height;
          }
          cv.dataset.renderer = scratch.dataset.renderer;
          cv.getContext("2d")?.drawImage(scratch, 0, 0);
        }
      } catch (e) {
        fail.current(e instanceof Error ? e.message : String(e));
      } finally {
        drawing.current = false;
      }
    }
    void paint();
  }, [project, time, library]);

  const ev = selectedClip ? evaluateClip(selectedClip, time) : null;
  const evalMask = selectedClip ? evaluateMask(selectedClip, time) : null;
  const rawFreeform =
    selectedClip?.mask?.shape === "freeform" ? selectedClip.mask : null;
  const displayPts = evalMask?.points ?? rawFreeform?.points ?? [];
  const activeX = (ev?.x ?? 0) + (dragOffset?.dx ?? 0);
  const activeY = (ev?.y ?? 0) + (dragOffset?.dy ?? 0);
  const activeScale = dragScale ?? ev?.scale ?? 1;

  function beginScale(e: React.PointerEvent) {
    if (disabled || !selectedClip || !onEdit || !canvas.current) return;
    e.stopPropagation();
    const wrap = e.currentTarget.closest(".preview-wrap") as HTMLElement | null;
    wrap?.setPointerCapture(e.pointerId);
    const rect = canvas.current.getBoundingClientRect();
    const cx = rect.left + rect.width * (0.5 + (ev?.x ?? selectedClip.x));
    const cy = rect.top + rect.height * (0.5 + (ev?.y ?? selectedClip.y));
    const startDist = Math.max(
      10,
      Math.hypot(e.clientX - cx, e.clientY - cy),
    );
    dragStart.current = {
      mode: "scale",
      clientX: e.clientX,
      clientY: e.clientY,
      baseX: ev?.x ?? selectedClip.x,
      baseY: ev?.y ?? selectedClip.y,
      baseScale: ev?.scale ?? selectedClip.scale,
      centerX: cx,
      centerY: cy,
      startDist,
    };
    setDragScale(ev?.scale ?? selectedClip.scale);
  }

  return (
    <div
      className={"preview-wrap" + (maskDrawMode ? " mask-draw" : "")}
      onPointerDown={(e) => {
        if (disabled || !selectedClip || !onEdit || !canvas.current) return;
        if (maskDrawMode) {
          const rect = canvas.current.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const px = Math.max(
            0,
            Math.min(1, Number(((e.clientX - rect.left) / rect.width).toFixed(3))),
          );
          const py = Math.max(
            0,
            Math.min(1, Number(((e.clientY - rect.top) / rect.height).toFixed(3))),
          );
          const curMask = selectedClip.mask ?? {
            shape: "freeform" as const,
            x: 0.5,
            y: 0.5,
            width: 0.6,
            height: 0.6,
            feather: 0.02,
            expansion: 0,
            inverted: false,
            closed: false,
            points: [],
          };
          const pts = curMask.points ?? [];
          if (
            !curMask.closed &&
            pts.length >= 3 &&
            Math.hypot(px - pts[0].x, py - pts[0].y) <= 0.035
          ) {
            onEdit({
              type: "set_mask",
              id: selectedClip.id,
              mask: { ...curMask, shape: "freeform", closed: true },
            });
            onFinishMaskDraw?.();
            return;
          }
          onEdit({
            type: "set_mask",
            id: selectedClip.id,
            mask: {
              ...curMask,
              shape: "freeform",
              closed: false,
              points: [...pts, { x: px, y: py }],
            },
          });
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        dragStart.current = {
          mode: "move",
          clientX: e.clientX,
          clientY: e.clientY,
          baseX: ev?.x ?? selectedClip.x,
          baseY: ev?.y ?? selectedClip.y,
          baseScale: ev?.scale ?? selectedClip.scale,
          centerX: 0,
          centerY: 0,
          startDist: 1,
        };
        setDragOffset({ dx: 0, dy: 0 });
      }}
      onPointerMove={(e) => {
        if (!dragStart.current || !canvas.current) return;
        if (dragStart.current.mode === "scale") {
          const dist = Math.max(
            4,
            Math.hypot(
              e.clientX - dragStart.current.centerX,
              e.clientY - dragStart.current.centerY,
            ),
          );
          const next = Math.max(
            0.1,
            Math.min(
              4,
              Number(
                (
                  dragStart.current.baseScale *
                  (dist / dragStart.current.startDist)
                ).toFixed(3),
              ),
            ),
          );
          setDragScale(next);
          return;
        }
        const rect = canvas.current.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        setDragOffset({
          dx: (e.clientX - dragStart.current.clientX) / rect.width,
          dy: (e.clientY - dragStart.current.clientY) / rect.height,
        });
      }}
      onPointerUp={(e) => {
        if (!dragStart.current || !selectedClip || !onEdit || !canvas.current)
          return;
        e.currentTarget.releasePointerCapture(e.pointerId);
        if (dragStart.current.mode === "scale") {
          const finalScale = dragScale ?? dragStart.current.baseScale;
          const changed =
            Math.abs(finalScale - dragStart.current.baseScale) > 0.01;
          dragStart.current = null;
          setDragScale(null);
          if (changed) {
            onEdit({
              type: "scale",
              id: selectedClip.id,
              value: finalScale,
            });
          }
          return;
        }
        const rect = canvas.current.getBoundingClientRect();
        const dx = rect.width
          ? (e.clientX - dragStart.current.clientX) / rect.width
          : 0;
        const dy = rect.height
          ? (e.clientY - dragStart.current.clientY) / rect.height
          : 0;
        const nx = Math.max(
          -2,
          Math.min(2, Number((dragStart.current.baseX + dx).toFixed(3))),
        );
        const ny = Math.max(
          -2,
          Math.min(2, Number((dragStart.current.baseY + dy).toFixed(3))),
        );
        dragStart.current = null;
        setDragOffset(null);
        if (Math.abs(dx) > 0.005 || Math.abs(dy) > 0.005) {
          onEdit({
            type: "properties",
            id: selectedClip.id,
            values: { x: nx, y: ny },
          });
        }
      }}
    >
      <canvas ref={canvas} aria-label="Composition preview" />
      {(guides || selectedClip) && (
        <div className={guides ? "guides" : "guides-minimal"} aria-hidden="true">
          {guides && (
            <>
              <div className="safe-box" />
              <div className="cross-h" />
              <div className="cross-v" />
            </>
          )}
          {rawFreeform && displayPts.length > 0 && (
            <svg className="mask-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
              {rawFreeform.closed && displayPts.length >= 3 ? (
                <polygon
                  points={displayPts
                    .map((pt) => `${pt.x * 100},${pt.y * 100}`)
                    .join(" ")}
                  fill="none"
                  stroke="#22c55e"
                  strokeWidth="0.6"
                />
              ) : (
                <polyline
                  points={displayPts
                    .map((pt) => `${pt.x * 100},${pt.y * 100}`)
                    .join(" ")}
                  fill="none"
                  stroke="#ef4444"
                  strokeDasharray="1.8 1.2"
                  strokeWidth="0.7"
                />
              )}
              {displayPts.map((pt, idx) => {
                const isJoinTarget =
                  idx === 0 && !rawFreeform.closed && displayPts.length >= 3;
                return (
                  <rect
                    key={idx}
                    x={pt.x * 100 - (isJoinTarget ? 2.1 : 1.4)}
                    y={pt.y * 100 - (isJoinTarget ? 2.1 : 1.4)}
                    width={isJoinTarget ? "4.2" : "2.8"}
                    height={isJoinTarget ? "4.2" : "2.8"}
                    fill={isJoinTarget ? "#22c55e" : "#ef4444"}
                    stroke="#0a0a0c"
                    strokeWidth="0.4"
                  />
                );
              })}
            </svg>
          )}
          {selectedClip && (
            <div
              className="sel-box"
              style={{
                left: `${(0.5 + activeX) * 100}%`,
                top: `${(0.5 + activeY) * 100}%`,
                transform: `translate(-50%, -50%) scale(${activeScale}) rotate(${ev?.rotation ?? 0}deg)`,
              }}
            >
              {!disabled && (
                <>
                  <span
                    className="resize-handle tl"
                    onPointerDown={beginScale}
                  />
                  <span
                    className="resize-handle tr"
                    onPointerDown={beginScale}
                  />
                  <span
                    className="resize-handle bl"
                    onPointerDown={beginScale}
                  />
                  <span
                    className="resize-handle br"
                    onPointerDown={beginScale}
                  />
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
