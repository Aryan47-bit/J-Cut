import { z } from "zod";
import {
  type Clip,
  type Project,
  type Operation,
  transact,
  end,
} from "../../../packages/editor-core";
import { plan } from "../../../packages/editor-core/planner";
const commands = {
  split_at: "split at",
  move_to: "move to",
  rotate_to: "rotate to",
  volume_db: "set volume to",
  opacity_percent: "set opacity to",
  scale_to: "scale to",
  trim_start_by: "trim start by",
  trim_end_by: "trim end by",
  mute: "mute",
  unmute: "unmute",
} as const;
const responseSchema = z.strictObject({
  revision: z.number().int(),
  proposal: z.strictObject({
    status: z.enum(["plan", "clarification", "unsupported"]),
    summary: z.string().min(1).max(600),
    steps: z
      .array(
        z.strictObject({
          action: z.enum(
            Object.keys(commands) as [
              keyof typeof commands,
              ...(keyof typeof commands)[],
            ],
          ),
          value: z.number().finite(),
        }),
      )
      .max(20),
  }),
});
export async function cloudPlan(
  p: Project,
  c: Clip,
  time: number,
  prompt: string,
) {
  const resp = await fetch("http://127.0.0.1:8000/v1/ai/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      revision: p.revision,
      start_seconds: c.start / 1e6,
      end_seconds: end(c) / 1e6,
      playhead_seconds: time / 1e6,
      prompt,
      consent: true,
    }),
  });
  if (!resp.ok)
    throw Error(
      "Planner unavailable (" +
        resp.status +
        "). Check the local API and request budget.",
    );
  const { revision, proposal } = responseSchema.parse(await resp.json());
  if (revision !== p.revision) throw Error("Stale provider response");
  if (proposal.status !== "plan" || !proposal.steps.length)
    throw Error(proposal.summary);
  const ops: Operation[] = [];
  let snapshot = p;
  for (const step of proposal.steps) {
    const action = commands[step.action],
      line =
        step.action === "mute" || step.action === "unmute"
          ? action
          : action + " " + step.value;
    ops.push(
      ...plan(
        line,
        snapshot.clips.find((x) => x.id === c.id),
        time,
      ),
    );
    snapshot = transact(p, ops, revision);
  }
  return { ops, after: snapshot, text: proposal.summary };
}
