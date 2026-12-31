import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsRow, SettingsSection, SettingsSelect, TextInput } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  DEFAULT_KEEP_MINUTES,
  KEEP_MODES,
  MAX_KEEP_MINUTES,
  MIN_KEEP_MINUTES,
  parseMinutes,
  stepMinutes,
} from "../shared/retention.mjs";
import type { KeepMode } from "../shared/retention.mjs";
import { runSettings } from "../shared/runs";
import { messages } from "./messages";

export function RunSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(runSettings);
  const { t } = useTranslation(messages);
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const ready = settings.status === "ready";
  const keepMode = settings.status === "ready" ? settings.values.keepMode : "timed";
  const keepMinutes = settings.status === "ready" ? settings.values.keepMinutes : DEFAULT_KEEP_MINUTES;
  const locked = !ready || settings.saving || keepMode !== "timed";
  const text = draft ?? String(keepMinutes);
  const invalid = draft !== null && parseMinutes(draft) === null;
  const fontSize = theme.fontSize?.base ?? 14;
  const range = { min: MIN_KEEP_MINUTES, max: MAX_KEEP_MINUTES };
  const box = {
    height: 36,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
  };

  async function save(change: { keepMode?: KeepMode; keepMinutes?: number }) {
    if (settings.status !== "ready") return;
    setFailed(false);
    const saved = await settings.save({ ...settings.values, ...change }, settings.revision);
    setFailed(!saved);
    if (saved) setDraft(null);
  }

  function commit() {
    const minutes = draft === null ? null : parseMinutes(draft);
    if (minutes === keepMinutes) setDraft(null);
    else if (minutes !== null) void save({ keepMinutes: minutes });
  }

  const stepper = (direction: 1 | -1) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(direction > 0 ? "increase" : "decrease")}
      disabled={locked}
      onPress={() => void save({ keepMinutes: stepMinutes(parseMinutes(text) ?? keepMinutes, direction) })}
      style={[box, { width: 36, alignItems: "center", justifyContent: "center" }]}
    >
      <Text style={{ color: theme.colors.foreground, fontSize: fontSize + 2 }}>{direction > 0 ? "+" : "−"}</Text>
    </Pressable>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      contentContainerStyle={{ padding: layout.compact ? 16 : 24, gap: 10 }}
    >
      <SettingsSection title={t("finishedRuns")}>
        <SettingsCard>
          <SettingsSelect
            label={t("keepMode")}
            value={keepMode}
            options={KEEP_MODES.map((mode) => ({ value: mode, label: t(`keep_${mode}`) }))}
            disabled={!ready || settings.saving}
            onValueChange={(mode) => void save({ keepMode: mode })}
          />
          <SettingsRow label={t("minutesLabel")} hint={t("minutesHint", range)}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, opacity: keepMode === "timed" ? 1 : 0.4 }}>
              {stepper(-1)}
              <TextInput
                accessibilityLabel={t("minutesLabel")}
                value={text}
                editable={ready && keepMode === "timed"}
                keyboardType="number-pad"
                maxLength={6}
                selectTextOnFocus
                onChangeText={setDraft}
                onBlur={commit}
                onSubmitEditing={commit}
                style={[
                  box,
                  {
                    width: 76,
                    textAlign: "center",
                    color: theme.colors.foreground,
                    fontSize,
                    borderColor: invalid ? theme.colors.statusDanger : theme.colors.border,
                  },
                ]}
              />
              {stepper(1)}
            </View>
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>
      <Text style={{ height: 22, color: theme.colors.statusDanger, fontSize: theme.fontSize?.sm ?? 12 }}>
        {invalid ? t("minutesInvalid", range) : failed ? t("saveFailed") : " "}
      </Text>
    </ScrollView>
  );
}
