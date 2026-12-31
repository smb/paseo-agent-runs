import type { PluginComposerPillItemProps, PluginComposerPillPopoverProps } from "@getpaseo/plugin/client";
import { useRpc, useTranslation } from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { Text, View } from "react-native";
import { listRunsRpc } from "../shared/runs";
import type { RunInfo } from "../shared/runs";
import { formatBytes, formatRelativeTime } from "./format";
import { messages } from "./messages";

const queryKey = (agentId: string | undefined) => ["agent-runs", agentId] as const;

function RunRow({ run, locale, theme }: {
  run: RunInfo;
  locale: string;
  theme: PluginComposerPillPopoverProps["theme"];
}) {
  const { t } = useTranslation(messages);
  const dotColor = {
    active: theme.colors.accent,
    success: theme.colors.statusSuccess,
    error: theme.colors.statusDanger,
    ended: theme.colors.foregroundMuted,
  }[run.status];
  const muted = { color: theme.colors.foregroundMuted, fontSize: theme.fontSize?.sm ?? 12 };
  return (
    <View
      style={{
        height: 82,
        paddingHorizontal: 4,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        justifyContent: "center",
        gap: 3,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />
        <Text
          numberOfLines={1}
          style={{ flex: 1, color: theme.colors.foreground, fontSize: theme.fontSize?.base ?? 14, fontWeight: "600" }}
        >
          {run.name} · {run.model ?? run.tool}
        </Text>
        <Text numberOfLines={1} style={muted}>{t(run.status)}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Text numberOfLines={1} style={muted}>{formatRelativeTime(run.lastActivityAt, locale)}</Text>
        <Text numberOfLines={1} style={muted}>{formatBytes(run.logBytes, locale) ?? t("noLog")}</Text>
        <Text numberOfLines={1} style={[muted, { flexShrink: 1 }]}>
          {run.changedFileCount === null ? t("filesUnknown") : t("files", { count: run.changedFileCount })}
        </Text>
      </View>
      <Text numberOfLines={1} style={muted}>{run.latestMessage || t("noMessage")}</Text>
    </View>
  );
}

function RunPopover({ agentId, layout, theme }: PluginComposerPillPopoverProps) {
  const listRuns = useRpc(listRunsRpc);
  const { t, locale } = useTranslation(messages);
  const query = useQuery({
    queryKey: queryKey(agentId),
    queryFn: () => listRuns({ agentId: agentId ?? "" }),
    enabled: Boolean(agentId),
    refetchInterval: 2000,
  });
  const runs = query.data?.runs ?? [];
  const fontSize = theme.fontSize?.base ?? 14;
  return (
    <View
      style={{
        width: layout.compact ? "100%" : 440,
        height: 360,
        paddingHorizontal: 12,
        paddingTop: 10,
        backgroundColor: theme.colors.surface0,
      }}
    >
      <Text style={{ height: 28, color: theme.colors.foreground, fontSize: fontSize + 1, fontWeight: "600" }}>
        {t("backgroundRuns")}
      </Text>
      <View style={{ flex: 1, minHeight: 0 }}>
        {query.isError ? (
          <Text style={{ color: theme.colors.statusDanger, fontSize }}>{t("loadError")}</Text>
        ) : runs.length === 0 ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize }}>{t("noRuns")}</Text>
        ) : (
          <ScrollView style={{ flex: 1 }}>
            {runs.map((run) => <RunRow key={run.id} run={run} locale={locale} theme={theme} />)}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

export function RunsPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const listRuns = useRpc(listRunsRpc);
  const { t } = useTranslation(messages);
  const query = useQuery({
    queryKey: queryKey(agentId),
    queryFn: () => listRuns({ agentId: agentId ?? "" }),
    enabled: Boolean(agentId),
    refetchInterval: 5000,
  });
  if (!agentId || !query.data?.runs.length) return null;
  const total = query.data.runs.length;
  const active = query.data.runs.filter((run) => run.status === "active").length;
  return (
    <ComposerPill
      icon="Activity"
      label={t("runCount", { count: total, active })}
      title={t("openRuns")}
      onPress={() => openPopover(RunPopover)}
    />
  );
}
