import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, User } from "@/src/api";
import { useAuth } from "@/src/auth";
import { BADGE_COLOR, IMAGES, colors, font, radius, spacing } from "@/src/theme";
import { Badge, Card, ScoreGauge } from "@/src/ui";

export default function ProjectDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [proj, setProj] = useState<any | null>(null);
  const [matches, setMatches] = useState<{ freelancer: User; match_score: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [shortlist, setShortlist] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const p = await api.getProject(id);
        setProj(p);
        setShortlist(p.shortlisted || []);
        if (user?.role === "client" && p.client_id === user.id) {
          const m = await api.projectMatches(id);
          setMatches(m);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [id, user]);

  const toggle = async (fid: string) => {
    const res = await api.shortlist(id, fid);
    setShortlist(res.shortlisted);
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (!proj) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface, justifyContent: "center", alignItems: "center" }}>
        <Text style={{ color: colors.onSurface }}>Project not found.</Text>
      </View>
    );
  }

  const isOwner = user?.role === "client" && proj.client_id === user.id;

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} testID="proj-back" hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.htitle} numberOfLines={1}>
          Project
        </Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxxl }}>
        <Card>
          <Text style={styles.title}>{proj.title}</Text>
          <Text style={styles.meta}>
            Posted by {proj.client_name} · ${proj.budget} · {proj.duration_weeks}w
          </Text>
          <Text style={styles.desc}>{proj.description}</Text>
          <View style={styles.skillsRow}>
            {proj.required_skills.map((s: string) => (
              <View key={s} style={styles.skillPill}>
                <Text style={styles.skillPillText}>{s}</Text>
              </View>
            ))}
          </View>
        </Card>

        {isOwner ? (
          <>
            <Text style={styles.section}>AI-ranked matches</Text>
            {matches.length === 0 ? (
              <Card>
                <Text style={styles.empty}>No verified freelancers yet. Encourage skill-tested talent to join.</Text>
              </Card>
            ) : (
              matches.map((m) => (
                <Pressable
                  key={m.freelancer.id}
                  testID={`match-${m.freelancer.id}`}
                  style={styles.matchCard}
                  onPress={() => router.push(`/freelancer/${m.freelancer.id}`)}
                >
                  <Image
                    source={m.freelancer.profile?.avatar_url || IMAGES.avatarFallback}
                    style={styles.avatar}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.flName}>{m.freelancer.name}</Text>
                    <Text style={styles.flSkills} numberOfLines={1}>
                      {(m.freelancer.profile?.skills || []).slice(0, 3).join(" · ")}
                    </Text>
                    <Badge
                      label={m.freelancer.profile?.badge || "Beginner"}
                      color={BADGE_COLOR[m.freelancer.profile?.badge || "Beginner"]}
                    />
                  </View>
                  <View style={{ alignItems: "center", gap: spacing.xs }}>
                    <ScoreGauge score={m.match_score} size={54} />
                    <Pressable
                      testID={`shortlist-${m.freelancer.id}`}
                      onPress={() => toggle(m.freelancer.id)}
                      hitSlop={8}
                    >
                      <Ionicons
                        name={shortlist.includes(m.freelancer.id) ? "bookmark" : "bookmark-outline"}
                        size={22}
                        color={shortlist.includes(m.freelancer.id) ? colors.brand : colors.onSurfaceTertiary}
                      />
                    </Pressable>
                  </View>
                </Pressable>
              ))
            )}
          </>
        ) : user?.role === "freelancer" ? (
          <>
            <Card>
              <Text style={styles.section}>Apply / get noticed</Text>
              <Text style={styles.helpText}>
                Make sure your skill assessments are completed — the client will see AI-matched freelancers
                first.
              </Text>
              <Pressable
                testID="dm-client"
                style={styles.cta}
                onPress={() => router.push(`/chat/${proj.client_id}`)}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.onBrand} />
                <Text style={styles.ctaText}>Message client</Text>
              </Pressable>
            </Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  htitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  title: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  meta: { color: colors.onSurfaceSecondary, marginTop: spacing.xs },
  desc: { color: colors.onSurfaceSecondary, marginTop: spacing.md, lineHeight: 20 },
  skillsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.md },
  skillPill: {
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  skillPillText: { color: colors.brand, fontSize: font.sm, fontWeight: "600" },
  section: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface, marginTop: spacing.md },
  empty: { color: colors.onSurfaceSecondary },
  helpText: { color: colors.onSurfaceSecondary, marginTop: spacing.sm },
  matchCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  flName: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  flSkills: { fontSize: font.sm, color: colors.onSurfaceSecondary },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.brand,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    marginTop: spacing.sm,
  },
  ctaText: { color: colors.onBrand, fontWeight: "700" },
});
