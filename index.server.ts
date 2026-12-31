import type { PluginServerContext } from "@getpaseo/plugin/server";
import { execCommand } from "@getpaseo/plugin/server";
import { createRunService } from "./server/service.mjs";
import { DEFAULT_KEEP_MINUTES, countRunsRpc, listRunsRpc, runSettings } from "./shared/runs";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(runSettings);
  const service = createRunService({ exec: execCommand, dataDir: server.dataDir });
  server.handle(countRunsRpc, async ({ agentIds }) => ({ active: await service.countActive(agentIds) }));
  server.handle(listRunsRpc, async ({ agentId }) => {
    const state = await settings.read();
    const minutes = state.status === "ready" ? state.values.keepMinutes : DEFAULT_KEEP_MINUTES;
    return { runs: await service.listRuns(agentId, minutes * 60_000) };
  });
  return () => {};
}
