import type { PluginWorkspaceRowBadgeItemProps } from "@getpaseo/plugin/client";
import { useAgents, useRpc, useTranslation } from "@getpaseo/plugin/client";
import { WorkspaceRowBadge } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { countRunsRpc } from "../shared/runs";
import { messages } from "./messages";

export function RunsBadge({ workspaceId }: PluginWorkspaceRowBadgeItemProps) {
  const agentIds = useAgents({ where: (agent) => agent.workspaceId === workspaceId }).map((ref) => ref.id);
  const countRuns = useRpc(countRunsRpc);
  const { t } = useTranslation(messages);
  const query = useQuery({
    queryKey: ["agent-runs-count", ...agentIds],
    queryFn: () => countRuns({ agentIds }),
    enabled: agentIds.length > 0,
    refetchInterval: 5000,
  });
  const active = query.data?.active;
  if (!active) return null;
  return (
    <WorkspaceRowBadge
      icon="Activity"
      label={String(active)}
      tone="info"
      accessibilityLabel={t("activeRuns", { count: active })}
    />
  );
}
