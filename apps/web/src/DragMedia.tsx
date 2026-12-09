import React from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
export function DragMedia({
  id,
  name,
  children,
  disabled,
}: {
  id: string;
  name: string;
  children: React.ReactNode;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id, disabled });
  return (
    <button
      ref={setNodeRef}
      className="drag-source"
      {...attributes}
      {...listeners}
      disabled={disabled}
      aria-label={"Drag " + name + " to a track"}
    >
      {children}
    </button>
  );
}
export function TrackDrop({
  track,
  selected,
  children,
}: {
  track: number;
  selected?: boolean;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: "track-" + track,
    data: { track },
  });
  return (
    <div
      ref={setNodeRef}
      className={
        "row" + (isOver ? " over" : "") + (selected ? " track-selected" : "")
      }
    >
      {children}
    </div>
  );
}
