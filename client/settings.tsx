import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { KEEP_MINUTES_CHOICES, runSettings } from "../shared/runs";
import { messages } from "./messages";

export function RunSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(runSettings);
  const { t } = useTranslation(messages);
  const [failed, setFailed] = useState(false);
  const ready = settings.status === "ready";
  const fontSize = theme.fontSize?.base ?? 14;

  async function select(keepMinutes: number) {
    if (settings.status !== "ready") return;
    setFailed(false);
    setFailed(!(await settings.save({ keepMinutes }, settings.revision)));
  }

  return (
    <View style={{ flex: 1, padding: layout.compact ? 16 : 24, gap: 10, backgroundColor: theme.colors.surface0 }}>
      <Text style={{ color: theme.colors.foreground, fontSize }}>{t("keepFinished")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {KEEP_MINUTES_CHOICES.map((minutes) => {
          const selected = ready && settings.values.keepMinutes === minutes;
          return (
            <Pressable
              key={minutes}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              disabled={!ready || settings.saving}
              onPress={() => void select(minutes)}
              style={{
                minHeight: 38,
                paddingHorizontal: 14,
                justifyContent: "center",
                borderRadius: 6,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: selected ? theme.colors.accent : theme.colors.surface1,
              }}
            >
              <Text style={{ color: selected ? theme.colors.accentForeground : theme.colors.foreground, fontSize }}>
                {t("minutes", { count: minutes })}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ height: 22, color: theme.colors.statusDanger, fontSize: theme.fontSize?.sm ?? 12 }}>
        {failed ? t("saveFailed") : " "}
      </Text>
    </View>
  );
}
