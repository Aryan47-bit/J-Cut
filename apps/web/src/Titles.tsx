import React, { useState } from "react";
import type { Title, Operation } from "../../../packages/editor-core";
export function Titles({
  titles,
  time,
  onEdit,
  disabled,
}: {
  titles: Title[];
  time: number;
  onEdit: (op: Operation) => void;
  disabled: boolean;
}) {
  const [id, choose] = useState("");
  const current = titles.find((t) => t.id === id);
  return (
    <details>
      <summary>Text and titles ({titles.length})</summary>
      <fieldset disabled={disabled}>
        <label>
          Title
          <select
            value={current?.id ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">New title</option>
            {titles.map((t) => (
              <option key={t.id} value={t.id}>
                {t.text.slice(0, 30)}
              </option>
            ))}
          </select>
        </label>
        <form
          key={id + JSON.stringify(current)}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              key = current?.id ?? crypto.randomUUID();
            onEdit({
              type: "title",
              title: {
                id: key,caption:current?.caption,
                text: String(f.get("text")),
                size: Number(f.get("size")),
                color: String(f.get("color")),
                start: Math.round(Number(f.get("start")) * 1e6),
                out: Math.round(Number(f.get("out")) * 1e6),
                x: Number(f.get("x")),
                y: Number(f.get("y")),
              },
            });
            choose(key);
          }}
        >
          <textarea
            aria-label="Title text"
            name="text"
            required
            maxLength={1000}
            defaultValue={current?.text}
          />
          <label>
            Color
            <input
              name="color"
              type="color"
              defaultValue={current?.color ?? "#ffffff"}
            />
          </label>
          {(
            [
              ["size", "Type size", current?.size ?? 48],
              ["start", "Start (s)", (current?.start ?? time) / 1e6],
              ["out", "End (s)", (current?.out ?? time + 3000000) / 1e6],
              ["x", "Horizontal (0–1)", current?.x ?? 0.5],
              ["y", "Vertical (0–1)", current?.y ?? 0.8],
            ] as const
          ).map(([key, label, value]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                required
                step="any"
                name={key}
                defaultValue={value}
              />
            </label>
          ))}
          <button>{current ? "Update title" : "Add title"}</button>
        </form>
        {current && (
          <button
            onClick={() => onEdit({ type: "delete_title", id: current.id })}
          >
            Delete title
          </button>
        )}
      </fieldset>
    </details>
  );
}
