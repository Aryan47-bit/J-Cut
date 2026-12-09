# J Cut
A local browser video editor. Create a project, import your own files, cut and layer them on the timeline, review a prompt edit, then export the composition with its audio. No account or watermark.

## Run locally
Use Node 24 LTS and pnpm 10.34.9. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:5173/projects in desktop Chrome or Edge. Create a project and import media. Click a clip to edit source in/out, timeline position, track, volume or picture. Use the playhead and Split for a cut. Titles are under the inspector. Export video checks the selected resolution and available encoder pair on your device.

The local assistant accepts commands including `split at 2 s`, `trim end by 1 s`, `move to 3 s`, `set volume to -6 db`, `set opacity to 70%`, `rotate to 90 degrees`, `scale to 1.2x`, `mute`, `unmute` and `set aspect 9:16`. Review shows the draft composition. Apply commits one revision. Undo and redo survive reload.

## Media and recovery
This build supports eight bounded sources, 64 MiB and two minutes per source, and two-minute exports. Stills default to five seconds. Output uses 30 fps and 48 kHz stereo when audio is present. The codec probe determines whether MP4 H.264/AAC and WebM VP8/Opus are available. Keep originals. Browser storage can be cleared. Back up the manifest from Projects, then select it and the matching original media under Restore. Restoration checks SHA-256 and creates a new project.

## Optional provider
The manual editor and local commands work without Python. For optional **single-user loopback development only**, install uv and Python 3.12–3.14. Run `uv sync --locked --project apps/api` and `pnpm dev:api`. The service reads server environment variables AI_PROVIDER, AI_MODEL, AI_API_KEY and AI_SESSION_REQUEST_LIMIT (default five requests per server process). The provider is disabled by default. To enable it, configure your own model, set AI_PROVIDER=openai, and set VITE_ENABLE_CLOUD_AI=true in apps/web/.env.local before starting Vite. Review with OpenAI requests consent for each prompt and selection timing payload. No media is transmitted. Provider account charges and retention terms apply.

## Verify
```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm fixtures
pnpm test:e2e
pnpm test:integration
pnpm bench
```
Playwright uses installed desktop Chrome. The fixture generator and verifier use development-only native FFmpeg and ffprobe packages. Browser tests create fresh profiles and save exports under .artifacts. For API checks run `uv run --project apps/api python -m pytest apps/api` from the repository root (or run from apps/api), and `uv run --project apps/api ruff check apps/api`.

See docs/IMPLEMENTATION_STATUS.md for milestone coverage, docs/TEST_MATRIX.md for measured results and implementation.md for the full roadmap.
