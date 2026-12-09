import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const dir = "fixtures/generated/";
mkdirSync(dir, { recursive: true });
function generate(name, args) {
  execFileSync(
    ffmpeg.path,
    ["-hide_banner", "-loglevel", "error", "-y", ...args, dir + name],
    { stdio: "inherit" },
  );
}
const lavfi = (s) => ["-f", "lavfi", "-i", s];
generate("clock.webm", [
  ...lavfi(
    "color=black:s=320x180:r=30:d=10,drawbox=color=white:t=fill:enable='between(mod(t,1),0.5,0.57)'",
  ),
  ...lavfi(
    "aevalsrc=0.35*sin(2*PI*880*t)*between(mod(t\\,1)\\,0.5\\,0.57):s=48000:d=10",
  ),
  "-c:v",
  "libvpx",
  "-b:v",
  "250k",
  "-c:a",
  "libopus",
]);
generate("portrait.webm", [
  ...lavfi("color=red:s=180x320:r=30:d=1"),
  "-c:v",
  "libvpx",
  "-b:v",
  "200k",
]);
generate("variable.webm", [
  ...lavfi("testsrc2=s=320x180:r=30:d=3,select='if(lt(t,1),1,not(mod(n,3)))'"),
  "-vsync",
  "vfr",
  "-c:v",
  "libvpx",
  "-b:v",
  "250k",
]);
generate("tone.wav", [
  ...lavfi("sine=frequency=440:duration=2:sample_rate=48000"),
]);
generate("still.png", [...lavfi("color=blue:s=320x180"), "-frames:v", "1"]);
generate("unsupported.mkv", [
  ...lavfi("color=yellow:s=120x80:d=1"),
  "-c:v",
  "ffv1",
]);
writeFileSync(
  dir + "malformed.webm",
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0xff]),
);
console.log("Generated seven synthetic media fixtures.");
