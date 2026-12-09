import { z } from "zod";
import { projectSchema, validate } from "../../../packages/editor-core";
import { readFile, save } from "./storage";
import type { Project } from "../../../packages/editor-core";
const schema = z.strictObject({
  format: z.literal("frameflow-manifest-1"),
  project: projectSchema,
  files: z
    .array(
      z.strictObject({
        id: z.string().uuid(),
        name: z.string(),
        size: z
          .number()
          .int()
          .min(1)
          .max(64 * 1024 * 1024),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
      }),
    )
    .max(8),
});
async function hash(file: File) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function backup(p: Project) {
  const files = [];
  for (const a of p.assets) {
    const row = await readFile(a.id);
    if (!row) throw Error("Missing original: " + a.name);
    files.push({
      id: a.id,
      name: row.file.name,
      size: row.file.size,
      sha256: await hash(row.file),
    });
  }
  return new Blob(
    [
      JSON.stringify(
        { format: "frameflow-manifest-1", project: p, files },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
}
export async function restore(manifest: File, originals: File[]) {
  if (manifest.size > 2 * 1024 * 1024) throw Error("Manifest exceeds 2 MiB.");
  const data = schema.parse(JSON.parse(await manifest.text())),
    p = validate(data.project);
  if (
    p.assets.length !== data.files.length ||
    new Set(data.files.map((f) => f.id)).size !== p.assets.length
  )
    throw Error("Invalid source list");
  const files: { id: string; file: File }[] = [],
    digests = new Map<File, string>();
  for (const a of p.assets) {
    const meta = data.files.find((f) => f.id === a.id);
    if (!meta) throw Error("Missing source info");
    let match: File | undefined;
    const local = await readFile(a.id);
    for (const file of [...(local ? [local.file] : []), ...originals].filter(
      (f) => f.size === meta.size,
    )) {
      let digest = digests.get(file);
      if (!digest) {
        digest = await hash(file);
        digests.set(file, digest);
      }
      if (digest === meta.sha256) {
        match = file;
        break;
      }
    }
    if (!match)
      throw Error("Select the original file for " + meta.name + " and retry.");
    const id = crypto.randomUUID();
    files.push({ id, file: match });
    for (const c of p.clips) if (c.asset === a.id) c.asset = id;
    a.id = id;
  }
  p.id = crypto.randomUUID();
  p.revision = 0;
  await save({ current: p, past: [], future: [] }, null, files);
  return p.id;
}

