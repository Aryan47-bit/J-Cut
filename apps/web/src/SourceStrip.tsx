import React, { useEffect, useState } from "react";
import { readFile } from "./storage";
import type { Asset } from "../../../packages/editor-core";
export function SourceStrip({
  asset,
  onReady,
}: {
  asset: Asset;
  onReady?: (url: string) => void;
}) {
  const [url, setUrl] = useState(""),
    [error, fail] = useState("");
  const readyRef = React.useRef(onReady);
  readyRef.current = onReady;
  useEffect(() => {
    let active = true,
      link = "";
    const worker = new Worker(
      new URL("./analysis.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (e) => {
      if (active) {
        if (e.data.blob) {
          link = URL.createObjectURL(e.data.blob);
          setUrl(link);
          readyRef.current?.(link);
        } else fail(e.data.error);
      }
      worker.terminate();
    };
    worker.onerror = () => {
      fail("Source strip unavailable");
      worker.terminate();
    };
    readFile(asset.id)
      .then((row) => {
        if (active && row)
          worker.postMessage({
            file: row.file,
            id: asset.id,
            image: asset.kind === "image",
          });
      })
      .catch((e) => fail(String(e)));
    return () => {
      active = false;
      worker.terminate();
      if (link) URL.revokeObjectURL(link);
    };
  }, [asset.id, asset.kind]);
  return url ? (
    <img
      src={url}
      width="64"
      height="36"
      alt={"Source preview for " + asset.name}
    />
  ) : (
    <span title={error}>{error ? "◇" : "…"}</span>
  );
}
