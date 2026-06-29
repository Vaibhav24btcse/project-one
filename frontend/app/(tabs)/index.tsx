import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, User } from "@/src/api";
import { useAuth } from "@/src/auth";
import { BADGE_COLOR, IMAGES, colors, font, radius, spacing } from "@/src/theme";
import { Badge, Card, ScoreGauge } from "@/src/ui";

export default function Home() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [freelancers, setFreelancers] = useState<User[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [coding, setCoding] = useState<any[]>([]);
  const [matchedProjects, setMatchedProjects] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (user?.role === "client") {
      const list = await api.listFreelancers();
      setFreelancers(list.slice(0, 6));
    } else {
      const [a, c, p] = await Promise.all([api.listAssessments(), api.listCoding(), api.listProjects(false)]);
      setAssessments(a);
      setCoding(c);
      setMatchedProjects(p);
    }
  }, [user]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } catch {}
    setRefreshing(false);
  };

  if (user?.role === "client") {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface }}>
        <FlatList
          data={freelancers}
          keyExtractor={(it) => it.id}
          contentContainerStyle={{
            paddingTop: insets.top + spacing.md,
            paddingBottom: spacing.xxl,
            paddingHorizontal: spacing.lg,
            gap: spacing.md,
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
          ListHeaderComponent={
            <View style={{ gap: spacing.lg, marginBottom: spacing.md }}>
              <View>
                <Text style={styles.greeting}>Hi {user.name.split(" ")[0]}</Text>
                <Text style={styles.title}>Find AI-verified experts</Text>
              </View>

              <View style={styles.hero}>
                <Image source={IMAGES.onboarding} style={StyleSheet.absoluteFill} contentFit="cover" />
                <View style={styles.heroOverlay} />
                <View style={styles.heroContent}>
                  <Text style={styles.heroLabel}>NEW</Text>
                  <Text style={styles.heroTitle}>AI matches every project to verified talent</Text>
                  <Pressable
                    testID="post-project-btn"
                    style={styles.heroCta}
                    onPress={() => router.push("/project/new")}
                  >
                    <Text style={styles.heroCtaText}>Post a project</Text>
                    <Ionicons name="arrow-forward" size={18} color={colors.onBrand} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Top verified experts</Text>
                <Pressable onPress={() => router.push("/(tabs)/projects")}>
                  <Text style={styles.linkText}>See all</Text>
                </Pressable>
              </View>
            </View>
          }
          renderItem={({ item }) => <FreelancerRow item={item} onPress={() => router.push(`/freelancer/${item.id}`)} />}
        />
      </View>
    );
  }

  // Freelancer dashboard
  const profile = user?.profile || {};
  const overall = profile.overall_score || 0;
  const completed = (profile.completed_assessments || []) as string[];
  const pending = assessments.filter((a) => !completed.includes(a.id));

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <FlatList
        data={pending}
        keyExtractor={(it) => it.id}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingBottom: spacing.xxl,
          paddingHorizontal: spacing.lg,
          gap: spacing.md,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
        ListHeaderComponent={
          <View style={{ gap: spacing.lg, marginBottom: spacing.md }}>
            <View>
              <Text style={styles.greeting}>Hi {user!.name.split(" ")[0]}</Text>
              <Text style={styles.title}>Your AI skill score</Text>
            </View>

            <Card style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
              <ScoreGauge score={overall} size={96} />
              <View style={{ flex: 1, gap: spacing.xs }}>
                <Badge label={profile.badge || "Beginner"} color={BADGE_COLOR[profile.badge || "Beginner"]} />
                <Text style={styles.gaugeHelp}>
                  {completed.length === 0
                    ? "Take your first AI assessment to unlock matches."
                    : `${completed.length} assessment${completed.length > 1 ? "s" : ""} completed.`}
                </Text>
              </View>
            </Card>

            <Card>
              <Text style={styles.cardTitle}>Sub-scores</Text>
              <ScoreRow label="Technical" value={profile.technical_score || 0} />
              <ScoreRow label="Communication" value={profile.communication_score || 0} />
              <ScoreRow label="Problem-solving" value={profile.problem_solving_score || 0} />
              <ScoreRow label="Reliability" value={profile.reliability_score || 0} />
            </Card>

            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Available assessments</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            testID={`assessment-${item.id}`}
            style={styles.assessCard}
            onPress={() => router.push(`/assessment/${item.id}`)}
          >
            <View style={styles.assessIcon}>
              <Ionicons name="checkmark-done-outline" size={22} color={colors.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.assessTitle}>{item.title}</Text>
              <Text style={styles.assessSub}>
                {item.category} · {item.duration_minutes} min
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.onSurfaceTertiary} />
          </Pressable>
        )}
        ListEmptyComponent={
          <Card>
            <Text style={styles.emptyTitle}>All assessments complete</Text>
            <Text style={styles.emptyBody}>{`You've taken every assessment. Browse projects to find work.`}</Text>
          </Card>
        }
        ListFooterComponent={
          <>
            {coding.length > 0 && (
              <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
                <Text style={styles.sectionTitle}>Coding challenges</Text>
                {coding.map((c) => {
                  const taken = (profile.completed_assessments || []).includes(`coding:${c.id}`);
                  return (
                    <Pressable
                      key={c.id}
                      testID={`coding-${c.id}`}
                      style={styles.assessCard}
                      onPress={() => router.push(`/coding/${c.id}`)}
                    >
                      <View style={[styles.assessIcon, { backgroundColor: "#1C1F1C" }]}>
                        <Ionicons name="code-slash" size={20} color={colors.brandSecondary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.assessTitle}>{c.title}</Text>
                        <Text style={styles.assessSub}>
                          {c.skill} · {c.language}
                          {taken ? " · completed" : ""}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={colors.onSurfaceTertiary} />
                    </Pressable>
                  );
                })}
              </View>
            )}
            {matchedProjects.length > 0 && (
              <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
                <Text style={styles.sectionTitle}>Open projects</Text>
                {matchedProjects.slice(0, 5).map((p) => (
                  <Pressable
                    key={p.id}
                    testID={`open-project-${p.id}`}
                    style={styles.projCard}
                    onPress={() => router.push(`/project/${p.id}`)}
                  >
                    <Text style={styles.projTitle}>{p.title}</Text>
                    <Text style={styles.projMeta}>
                      ${p.budget} · {p.category} · {p.duration_weeks}w
                    </Text>
                    <View style={styles.skillsRow}>
                      {p.required_skills.slice(0, 3).map((s: string) => (
                        <View key={s} style={styles.skillPill}>
                          <Text style={styles.skillPillText}>{s}</Text>
                        </View>
                      ))}
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        }
      />
    </View>
  );
}

const ScoreRow = ({ label, value }: { label: string; value: number }) => (
  <View style={styles.scoreRow}>
    <Text style={styles.scoreLabel}>{label}</Text>
    <View style={styles.barTrack}>
      <View
        style={[
          styles.barFill,
          { width: `${Math.min(value, 100)}%`, backgroundColor: value >= 80 ? colors.brand : colors.warning },
        ]}
      />
    </View>
    <Text style={styles.scoreVal}>{Math.round(value)}</Text>
  </View>
);

const FreelancerRow = ({ item, onPress }: { item: User; onPress: () => void }) => {
  const p = item.profile || {};
  return (
    <Pressable testID={`freelancer-row-${item.id}`} onPress={onPress} style={styles.flCard}>
      <Image source={p.avatar_url || IMAGES.avatarFallback} style={styles.avatar} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.flName}>{item.name}</Text>
        <Text style={styles.flBio} numberOfLines={1}>
          {(p.skills || []).slice(0, 3).join(" · ")}
        </Text>
        <Badge label={p.badge || "Beginner"} color={BADGE_COLOR[p.badge || "Beginner"]} />
      </View>
      <ScoreGauge score={p.overall_score || 0} size={54} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  greeting: { color: colors.onSurfaceSecondary, fontSize: font.base, fontWeight: "500" },
  title: { color: colors.onSurface, fontSize: font.xxl, fontWeight: "800", marginTop: 2 },
  hero: {
    height: 180,
    borderRadius: radius.lg,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  heroOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(28,31,28,0.55)" },
  heroContent: { padding: spacing.lg, gap: spacing.sm },
  heroLabel: { color: colors.brandSecondary, fontSize: font.sm, fontWeight: "700", letterSpacing: 2 },
  heroTitle: { color: "#fff", fontSize: font.xl, fontWeight: "800", lineHeight: 26 },
  heroCta: {
    flexDirection: "row",
    alignSelf: "flex-start",
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  heroCtaText: { color: colors.onBrand, fontWeight: "700" },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  linkText: { color: colors.brand, fontWeight: "600" },
  flCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    borderRadius: radius.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surfaceTertiary },
  flName: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  flBio: { fontSize: font.sm, color: colors.onSurfaceSecondary },
  cardTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface, marginBottom: spacing.md },
  gaugeHelp: { color: colors.onSurfaceSecondary, fontSize: font.base },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.sm },
  scoreLabel: { width: 110, color: colors.onSurfaceSecondary, fontSize: font.base },
  barTrack: { flex: 1, height: 8, backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: radius.pill },
  scoreVal: { width: 32, textAlign: "right", color: colors.onSurface, fontWeight: "700" },
  assessCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.lg,
    borderRadius: radius.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  assessIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  assessTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  assessSub: { fontSize: font.sm, color: colors.onSurfaceSecondary, marginTop: 2 },
  emptyTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  emptyBody: { fontSize: font.base, color: colors.onSurfaceSecondary, marginTop: spacing.xs },
  projCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  projTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  projMeta: { fontSize: font.sm, color: colors.onSurfaceSecondary },
  skillsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xs },
  skillPill: {
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  skillPillText: { color: colors.brand, fontSize: font.sm, fontWeight: "600" },
});
