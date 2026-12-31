import type { PluginClientContext } from "@getpaseo/plugin/client";
import { RunsPill } from "./client/pill";
import { messages } from "./client/messages";
import { RunSettingsScreen } from "./client/settings";

export default function contribute(client: PluginClientContext) {
  const removePill = client.addComposerPillItem({
    id: "agent-runs",
    title: messages.message("openRuns"),
    Component: RunsPill,
  });
  const removeSettings = client.addSettingsScreen({
    id: "settings",
    title: messages.message("settingsTitle"),
    icon: "Settings",
    Component: RunSettingsScreen,
  });
  return () => {
    removePill();
    removeSettings();
  };
}
