import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const runInfo = z.object({
  id: z.string(),
  name: z.string(),
  tool: z.string(),
  model: z.string().nullable(),
  status: z.enum(["active", "success", "error", "ended"]),
  lastActivityAt: z.number(),
  logBytes: z.number().nullable(),
  changedFileCount: z.number().nullable(),
  latestMessage: z.string().nullable(),
});

export type RunInfo = z.infer<typeof runInfo>;

export const listRunsRpc = defineRpc({
  name: "runs.list",
  permissions: ["workspace.read"],
  input: z.object({ agentId: z.string().min(1).max(256) }),
  output: z.object({ runs: z.array(runInfo) }),
});
