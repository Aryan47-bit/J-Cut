import ffmpeg from "@ffmpeg-installer/ffmpeg";
import probe from "ffprobe-static";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const file = process.argv[2] ?? ".artifacts/sequence.webm";
const data = JSON.parse(
  execFileSync(probe.path, [
    "-v",
    "error",
    "-show_streams",
    "-show_format",
    "-of",
    "json",
    file,
  ]),
);
const v = data.streams.find((s) => s.codec_type === "video"),
  a = data.streams.find((s) => s.codec_type === "audio");
assert.equal(v.width, 1280);
assert.equal(v.height, 720);
assert.equal(v.r_frame_rate, "30/1");
const mp4 = file.endsWith(".mp4");
assert.equal(v.codec_name, mp4 ? "h264" : "vp8");
assert.equal(a.codec_name, mp4 ? "aac" : "opus");
assert.ok(Math.abs(Number(data.format.duration) - 3) < 0.05);
const decode = (args) =>
  execFileSync(ffmpeg.path, ["-v", "error", "-i", file, ...args, "pipe:1"], {
    maxBuffer: 4000000,
  });
const frames = decode([
  "-an",
  "-vf",
  "crop=2:2:(iw-2)/2:(ih-2)/2,scale=1:1",
  "-pix_fmt",
  "rgb24",
  "-f",
  "rawvideo",
]);
assert.equal(frames.length, 90 * 3);
const pixel = (i) => Array.from(frames.subarray(i * 3, i * 3 + 3));
assert.ok(pixel(0).every((v) => v < 20));
const flashFrame = Array.from({ length: 30 }, (_, i) => i).find((i) =>
  pixel(i).every((v) => v > 230),
);
assert.equal(flashFrame, 16);
assert.ok(pixel(59).every((v) => v < 20));
assert.ok(pixel(60)[0] > 225 && pixel(60)[1] < 35);
const pcm = decode(["-vn", "-ac", "1", "-ar", "48000", "-f", "f32le"]);
let first = -1;
for (let i = 0; i < pcm.length / 4; i++)
  if (Math.abs(pcm.readFloatLE(i * 4)) > 0.08) {
    first = i / 48000;
    break;
  }
assert.ok(Math.abs(first - 0.5) < 1 / 30, "First tone onset " + first);
assert.ok(Math.abs(first - flashFrame / 30) < 1 / 30 + 0.021);
console.log(
  JSON.stringify({
    frames: 90,
    video: v.codec_name,
    audio: a.codec_name,
    seconds: data.format.duration,
    firstToneSeconds: first,
    flashSeconds: flashFrame / 30,
    cutSeconds: 2,
  }),
);
