import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { IMAGES, colors, font, radius, spacing } from "@/src/theme";

export default function Messages() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [threads, setThreads] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const list = await api.threads();
    setThreads(list);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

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
          <Text style={styles.title}>Messages</Text>
          <Text style={styles.subtitle}>Chats and AI assistant</Text>
        </View>
      </View>

      <FlatList
        data={threads}
        keyExtractor={(t) => t.other_user.id}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
        ListHeaderComponent={
          <Pressable
            testID="chatbot-entry"
            style={styles.bot}
            onPress={() => router.push("/chatbot")}
          >
            <View style={styles.botIcon}>
              <Ionicons name="sparkles" size={22} color={colors.onBrand} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.botTitle}>Match — AI assistant</Text>
              <Text style={styles.botBody}>Ask anything about hiring, assessments, or your matches.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.onSurfaceTertiary} />
          </Pressable>
        }
        renderItem={({ item }) => (
          <Pressable
            testID={`thread-${item.other_user.id}`}
            style={styles.row}
            onPress={() => router.push(`/chat/${item.other_user.id}`)}
          >
            <Image source={item.other_user.profile?.avatar_url || IMAGES.avatarFallback} style={styles.avatar} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowName}>{item.other_user.name}</Text>
              <Text style={styles.rowLast} numberOfLines={1}>
                {item.last_message}
              </Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="chatbubbles-outline" size={48} color={colors.onSurfaceTertiary} />
            <Text style={styles.emptyTitle}>No conversations yet</Text>
            <Text style={styles.emptyBody}>Shortlist a freelancer or apply to a project to start messaging.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  title: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface },
  subtitle: { color: colors.onSurfaceSecondary, fontSize: font.base, marginTop: 2 },
  bot: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceInverse,
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  botIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  botTitle: { color: "#fff", fontWeight: "700", fontSize: font.lg },
  botBody: { color: "rgba(255,255,255,0.75)", fontSize: font.sm, marginTop: 2 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surfaceTertiary },
  rowName: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  rowLast: { fontSize: font.sm, color: colors.onSurfaceSecondary, marginTop: 2 },
  empty: { alignItems: "center", gap: spacing.sm, paddingTop: spacing.xxxl },
  emptyTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  emptyBody: { fontSize: font.base, color: colors.onSurfaceSecondary, textAlign: "center", paddingHorizontal: spacing.xl },
});
