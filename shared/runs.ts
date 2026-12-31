import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import {
  DEFAULT_KEEP_MINUTES,
  KEEP_MODES,
  MAX_KEEP_MINUTES,
  MIN_KEEP_MINUTES,
  migrateSettings,
} from "./retention.mjs";

export const runSettings = defineSettings({
  id: "run-settings",
  scope: "host",
  version: 3,
  migrate: migrateSettings,
  schema: z.object({
    keepMode: z.enum(KEEP_MODES).default("timed"),
    keepMinutes: z.number().int().min(MIN_KEEP_MINUTES).max(MAX_KEEP_MINUTES).default(DEFAULT_KEEP_MINUTES),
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
