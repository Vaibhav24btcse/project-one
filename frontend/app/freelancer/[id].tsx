import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, User } from "@/src/api";
import { useAuth } from "@/src/auth";
import { BADGE_COLOR, IMAGES, colors, font, radius, spacing } from "@/src/theme";
import { Badge, Card, Divider, ScoreGauge } from "@/src/ui";

export default function FreelancerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [fl, setFl] = useState<User | null>(null);

  useEffect(() => {
    api.getFreelancer(id).then(setFl).catch(() => {});
  }, [id]);

  if (!fl) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  const p = fl.profile || {};

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxxl + 80 }}>
        <View style={styles.cover}>
          <Image source={IMAGES.onboarding} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient colors={["rgba(28,31,28,0.1)", "rgba(28,31,28,0.85)"]} style={StyleSheet.absoluteFill} />
          <View style={[styles.coverHeader, { paddingTop: insets.top + spacing.sm }]}>
            <Pressable testID="fl-back" onPress={() => router.back()} hitSlop={12}>
              <Ionicons name="chevron-back" size={26} color="#fff" />
            </Pressable>
            <View style={styles.matchPill}>
              <Text style={styles.matchPillText}>AI Score {Math.round(p.overall_score || 0)}%</Text>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.avatarWrap}>
            <Image source={p.avatar_url || IMAGES.avatarFallback} style={styles.avatar} />
          </View>
          <Text style={styles.name}>{fl.name}</Text>
          <Text style={styles.bio}>{p.bio || "No bio yet."}</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", marginTop: spacing.sm }}>
            <Badge label={p.badge || "Beginner"} color={BADGE_COLOR[p.badge || "Beginner"]} />
            <Text style={styles.meta}>
              {p.experience_years || 0}y exp · ${p.hourly_rate || 0}/hr · {p.availability || "available"}
            </Text>
          </View>

          <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
            <Card>
              <Text style={styles.section}>Verified skills</Text>
              <Divider />
              <View style={styles.skillsRow}>
                {(p.skills || []).map((s: string) => (
                  <View key={s} style={styles.skillPill}>
                    <Ionicons name="checkmark-circle" size={14} color={colors.brand} />
                    <Text style={styles.skillPillText}>{s}</Text>
                  </View>
                ))}
                {(!p.skills || p.skills.length === 0) && <Text style={styles.empty}>No verified skills yet.</Text>}
              </View>
            </Card>

            <Card>
              <Text style={styles.section}>AI assessment results</Text>
              <Divider />
              <ScoreLine label="Technical" v={p.technical_score || 0} />
              <ScoreLine label="Communication" v={p.communication_score || 0} />
              <ScoreLine label="Problem-solving" v={p.problem_solving_score || 0} />
              <ScoreLine label="Reliability" v={p.reliability_score || 0} />
              <View style={{ alignItems: "center", marginTop: spacing.md }}>
                <ScoreGauge score={p.overall_score || 0} size={96} />
                <Text style={styles.gaugeCaption}>Overall AI skill score</Text>
              </View>
            </Card>

            <Card>
              <Text style={styles.section}>Track record</Text>
              <Divider />
              <Row k="Completed projects" v={String(p.completed_projects || 0)} />
              <Row k="Avg. rating" v={`${(p.avg_rating || 0).toFixed(1)} / 5 (${p.review_count || 0} reviews)`} />
              <Row k="Response speed" v={`${Math.round(p.response_speed || 0)} / 100`} />
            </Card>
          </View>
        </View>
      </ScrollView>

      {user?.role === "client" && (
        <View style={[styles.stickyBar, { paddingBottom: insets.bottom + spacing.sm }]}>
          <Pressable
            testID="fl-message"
            style={styles.secondaryBtn}
            onPress={() => router.push(`/chat/${fl.id}`)}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.brand} />
            <Text style={styles.secondaryText}>Message</Text>
          </Pressable>
          <Pressable
            testID="fl-invite"
            style={styles.primaryBtn}
            onPress={() => router.push(`/chat/${fl.id}`)}
          >
            <Ionicons name="paper-plane-outline" size={18} color={colors.onBrand} />
            <Text style={styles.primaryText}>Invite to project</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <View style={styles.rowKV}>
    <Text style={styles.rowK}>{k}</Text>
    <Text style={styles.rowV}>{v}</Text>
  </View>
);

const ScoreLine = ({ label, v }: { label: string; v: number }) => (
  <View style={styles.scoreRow}>
    <Text style={styles.scoreLabel}>{label}</Text>
    <View style={styles.barTrack}>
      <View
        style={[
          styles.barFill,
          { width: `${Math.min(v, 100)}%`, backgroundColor: v >= 80 ? colors.brand : colors.warning },
        ]}
      />
    </View>
    <Text style={styles.scoreVal}>{Math.round(v)}</Text>
  </View>
);

const styles = StyleSheet.create({
  cover: { height: 220 },
  coverHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
  },
  matchPill: {
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.4)",
  },
  matchPillText: { color: "#fff", fontWeight: "700", fontSize: font.sm },
  body: { paddingHorizontal: spacing.lg, marginTop: -36 },
  avatarWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 4,
    borderColor: colors.surface,
    overflow: "hidden",
    backgroundColor: colors.surfaceTertiary,
  },
  avatar: { width: "100%", height: "100%" },
  name: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface, marginTop: spacing.sm },
  bio: { fontSize: font.base, color: colors.onSurfaceSecondary, marginTop: 2 },
  meta: { color: colors.onSurfaceSecondary, fontSize: font.sm, flex: 1 },
  section: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  skillsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  skillPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  skillPillText: { color: colors.brand, fontWeight: "700", fontSize: font.sm },
  empty: { color: colors.onSurfaceSecondary, fontStyle: "italic" },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.sm },
  scoreLabel: { width: 120, color: colors.onSurfaceSecondary, fontSize: font.base },
  barTrack: { flex: 1, height: 8, backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: radius.pill },
  scoreVal: { width: 32, textAlign: "right", color: colors.onSurface, fontWeight: "700" },
  gaugeCaption: { color: colors.onSurfaceSecondary, marginTop: spacing.xs },
  rowKV: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  rowK: { color: colors.onSurfaceSecondary, fontSize: font.base },
  rowV: { color: colors.onSurface, fontWeight: "600" },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.brand,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  secondaryText: { color: colors.brand, fontWeight: "700" },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.brand,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  primaryText: { color: colors.onBrand, fontWeight: "700" },
});
