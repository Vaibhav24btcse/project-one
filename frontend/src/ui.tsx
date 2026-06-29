import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";

import { colors, font, radius, spacing } from "@/src/theme";

export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[styles.card, style]}>{children}</View>
);

export const Chip = ({ label, selected, onPress, testID }: { label: string; selected?: boolean; onPress?: () => void; testID?: string }) => (
  <Pressable
    testID={testID}
    onPress={onPress}
    style={[styles.chip, selected && styles.chipSelected]}
  >
    <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
      {label}
    </Text>
  </Pressable>
);

export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  testID,
  variant = "primary",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
  variant?: "primary" | "secondary" | "ghost";
}) => {
  const bg =
    variant === "primary" ? colors.brand : variant === "secondary" ? colors.surfaceInverse : "transparent";
  const fg =
    variant === "ghost" ? colors.brand : colors.onBrand;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === "ghost" && { borderWidth: 1, borderColor: colors.brand },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
      )}
    </Pressable>
  );
};

export const ScoreGauge = ({ score, size = 84 }: { score: number; size?: number }) => {
  const ringColor = score >= 80 ? colors.brand : colors.warning;
  return (
    <View style={[styles.gauge, { width: size, height: size, borderColor: ringColor, borderWidth: size > 60 ? 5 : 3 }]}>
      <Text style={[styles.gaugeText, { color: ringColor, fontSize: size > 60 ? font.xl : font.lg }]}>
        {Math.round(score)}%
      </Text>
    </View>
  );
};

export const Badge = ({ label, color }: { label: string; color?: string }) => (
  <View style={[styles.badge, { borderColor: color || colors.brand }]}>
    <Text style={[styles.badgeText, { color: color || colors.brand }]}>{label}</Text>
  </View>
);

export const Divider = () => <View style={styles.divider} />;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chip: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
    borderWidth: 1,
    borderColor: "transparent",
  },
  chipSelected: {
    backgroundColor: colors.brandTertiary,
    borderColor: colors.brand,
  },
  chipText: { color: colors.onSurfaceSecondary, fontSize: font.base, fontWeight: "500" },
  chipTextSelected: { color: colors.brand, fontWeight: "700" },
  btn: {
    minHeight: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  btnText: { fontSize: font.lg, fontWeight: "700" },
  gauge: {
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceSecondary,
  },
  gaugeText: { fontWeight: "800" },
  badge: {
    borderWidth: 1.5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
  badgeText: { fontSize: font.sm, fontWeight: "700", letterSpacing: 0.3 },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: spacing.md },
});
