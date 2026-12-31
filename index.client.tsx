import type { PluginClientContext } from "@getpaseo/plugin/client";
import { RunsPill } from "./client/pill";
import { messages } from "./client/messages";

export default function contribute(client: PluginClientContext) {
  const removePill = client.addComposerPillItem({
    id: "agent-runs",
    title: messages.message("openRuns"),
    Component: RunsPill,
  });
  return removePill;
}
