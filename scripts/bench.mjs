import { performance } from "node:perf_hooks";
import { cpus, platform } from "node:os";
import { execFileSync } from "node:child_process";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { existsSync } from "node:fs";
const file = ".artifacts/sequence.webm";
if (!existsSync(file))
  throw Error("Run pnpm test:e2e to create the real export first.");
const samples = [];
for (let i = 0; i < 5; i++) {
  const t = performance.now();
  execFileSync(ffmpeg.path, ["-v", "error", "-i", file, "-f", "null", "-"]);
  samples.push(Math.round(performance.now() - t));
}
samples.sort((a, b) => a - b);
console.log(
  JSON.stringify({
    benchmark: "Independent decode of 3s 720p WebM including process startup",
    cpu: cpus()[0].model,
    os: platform(),
    milliseconds: samples,
    median: samples[2],
  }),
);
