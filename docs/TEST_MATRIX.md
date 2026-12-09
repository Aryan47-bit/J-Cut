# Verification record

Windows desktop, Intel Core i5-13420H, headless installed Chrome, Node 24.13.1, pnpm 10.34.9. The browser used real encoders. The acceleration path was not measured.

| Command | Observed result |
|---|---|
| `pnpm lint` | Passed (0 errors) |
| `pnpm typecheck` | Passed (0 errors) |
| `pnpm test` | 33 tests passed across 3 files (`analysis.test.ts`: 6, `core.test.ts`: 18, `planner.test.ts`: 9) |
| `pnpm build` | Passed (`vite build apps/web` in 1.76 s; chunk size warning on main bundle) |
| `pnpm test:e2e` | 3 Playwright Chrome workflows passed (`creator.e2e.ts`: 1.5 s, `editor.e2e.ts`: 5.2 s, `recovery.e2e.ts`: 2.4 s; total 10.8 s), including independent FFmpeg/ffprobe export verification |
| `pnpm test:integration` | Verified 90 VP8 frames, 1280×720, 30 fps, Opus, first portrait frame at index 60 |
| `uv run` / `apps/api/.venv` `pytest` & `ruff` | 2 tests passed, lint passed. No live provider request. |

The edited clock lasts 2 seconds, split at 1 second, followed by a 1-second portrait source. Native ffprobe measured 3.020000 s (WebM) and 3.008003 s (MP4). Each contained 90 decoded frames. FFmpeg measured the first tone above the test threshold at 0.506542 s and the first white frame at 0.533333 s (offset 26.79 ms; the fixture's first white source packet PTS is 0.507 s, between two output ticks). The verifier checks black, flash and portrait center pixels, frame count, track codecs, dimensions and rate.

The recovery workflow exercised corrupt and unsupported input, worker preview strips, two tracks plus a title, persistence, manifest backup, deletion, missing-original refusal, checksum relinking, reopen and cancellation. The creator workflow exercised `/` landing, `/templates` initialization, color grading (`cinematic`), keyframes (`zoom in`), split, transitions (`dissolve`), AI edit history, and safe-area guides.

Missing coverage includes long-project and 1 GB workloads, Firefox/Safari/macOS, measured hardware acceleration, quota exhaustion, networked model accuracy and public deployment. CI configuration is checked in.
