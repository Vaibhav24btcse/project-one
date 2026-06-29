import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, font, radius, spacing } from "@/src/theme";
import { Chip } from "@/src/ui";

const CATEGORIES = ["All", "Engineering", "Design", "AI / ML", "Media"];

export default function Projects() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [projects, setProjects] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [category, setCategory] = useState("All");

  const load = useCallback(async () => {
    const list = await api.listProjects(user?.role === "client");
    setProjects(list);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const filtered = projects.filter((p) => category === "All" || p.category === category);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } catch {}
    setRefreshing(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <View>
          <Text style={styles.title}>{user?.role === "client" ? "My projects" : "Browse projects"}</Text>
          <Text style={styles.subtitle}>
            {user?.role === "client" ? "Posted briefs and AI matches" : "Open opportunities ranked by fit"}
          </Text>
        </View>
        {user?.role === "client" && (
          <Pressable
            testID="new-project-btn"
            onPress={() => router.push("/project/new")}
            style={styles.headerBtn}
          >
            <Ionicons name="add" size={22} color={colors.onBrand} />
          </Pressable>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm, paddingVertical: spacing.md }}
      >
        {CATEGORIES.map((c) => (
          <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} testID={`cat-${c}`} />
        ))}
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(it) => it.id}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
        renderItem={({ item }) => (
          <Pressable
            testID={`project-${item.id}`}
            style={styles.card}
            onPress={() => router.push(`/project/${item.id}`)}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={styles.cardTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <View style={[styles.statusPill, item.status !== "open" && { backgroundColor: colors.surfaceTertiary }]}>
                <Text style={styles.statusText}>{item.status}</Text>
              </View>
            </View>
            <Text style={styles.cardMeta}>
              ${item.budget} · {item.category} · {item.duration_weeks}w
            </Text>
            <Text style={styles.desc} numberOfLines={2}>
              {item.description}
            </Text>
            <View style={styles.skillsRow}>
              {item.required_skills.slice(0, 4).map((s: string) => (
                <View key={s} style={styles.skillPill}>
                  <Text style={styles.skillPillText}>{s}</Text>
                </View>
              ))}
            </View>
            {user?.role === "client" && (
              <Text style={styles.shortlistCount}>
                {item.shortlisted?.length || 0} shortlisted · tap to view AI matches
              </Text>
            )}
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="briefcase-outline" size={48} color={colors.onSurfaceTertiary} />
            <Text style={styles.emptyTitle}>No projects yet</Text>
            <Text style={styles.emptyBody}>
              {user?.role === "client" ? "Post your first project to get AI matches." : "No open projects match this category."}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  title: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface },
  subtitle: { color: colors.onSurfaceSecondary, fontSize: font.base, marginTop: 2 },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  cardTitle: { flex: 1, fontSize: font.lg, fontWeight: "700", color: colors.onSurface, marginRight: spacing.sm },
  cardMeta: { fontSize: font.sm, color: colors.onSurfaceSecondary },
  desc: { fontSize: font.base, color: colors.onSurfaceSecondary },
  skillsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  skillPill: {
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  skillPillText: { color: colors.brand, fontSize: font.sm, fontWeight: "600" },
  statusPill: {
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
  statusText: { fontSize: font.sm, color: colors.brand, fontWeight: "700", textTransform: "uppercase" },
  shortlistCount: { fontSize: font.sm, color: colors.brand, fontWeight: "600", marginTop: spacing.xs },
  empty: { alignItems: "center", gap: spacing.sm, paddingTop: spacing.xxxl },
  emptyTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  emptyBody: { fontSize: font.base, color: colors.onSurfaceSecondary, textAlign: "center", paddingHorizontal: spacing.xl },
});
