import type { PluginServerContext } from "@getpaseo/plugin/server";
import { execCommand } from "@getpaseo/plugin/server";
import { createRunService } from "./server/service.mjs";
import { keepMilliseconds } from "./shared/retention.mjs";
import { countRunsRpc, listRunsRpc, runSettings } from "./shared/runs";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(runSettings);
  const service = createRunService({ exec: execCommand, dataDir: server.dataDir });
  server.handle(countRunsRpc, async ({ agentIds }) => ({ active: await service.countActive(agentIds) }));
  server.handle(listRunsRpc, async ({ agentId }) => {
    const state = await settings.read();
    const keepMs = state.status === "ready" ? keepMilliseconds(state.values) : undefined;
    return { runs: await service.listRuns(agentId, keepMs) };
  });
  return () => {};
}
