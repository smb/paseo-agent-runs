import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const KEEP_MINUTES_CHOICES = [5, 15, 30, 60, 120];
export const DEFAULT_KEEP_MINUTES = 15;

export const runSettings = defineSettings({
  id: "run-settings",
  scope: "host",
  version: 2,
  // Version 1 held a script pattern that no longer exists.
  migrate: () => ({}),
  schema: z.object({
    keepMinutes: z.number().int().min(1).max(1440).default(DEFAULT_KEEP_MINUTES),
  }),
});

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

export const countRunsRpc = defineRpc({
  name: "runs.count",
  permissions: ["workspace.read"],
  input: z.object({ agentIds: z.array(z.string().max(256)).max(500) }),
  output: z.object({ active: z.number() }),
});

export const listRunsRpc = defineRpc({
  name: "runs.list",
  permissions: ["workspace.read"],
  input: z.object({ agentId: z.string().min(1).max(256) }),
  output: z.object({ runs: z.array(runInfo) }),
});
