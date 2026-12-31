import type { PluginServerContext } from "@getpaseo/plugin/server";
import { execCommand } from "@getpaseo/plugin/server";
import { createRunService } from "./server/service.mjs";
import { listRunsRpc } from "./shared/runs";

export default function contribute(server: PluginServerContext) {
  const service = createRunService({ exec: execCommand, dataDir: server.dataDir });
  server.handle(listRunsRpc, async ({ agentId }) => ({ runs: await service.listRuns(agentId) }));
  return () => {};
}
