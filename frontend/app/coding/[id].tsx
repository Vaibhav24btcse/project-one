import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { BADGE_COLOR, colors, font, radius, spacing } from "@/src/theme";
import { Badge, Card, PrimaryButton, ScoreGauge } from "@/src/ui";

export default function CodingChallenge() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { refresh } = useAuth();
  const [challenge, setChallenge] = useState<any | null>(null);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.getCoding(id).then((c) => {
      setChallenge(c);
      setCode(c.starter_code || "");
    }).catch(() => {});
  }, [id]);

  if (!challenge) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  const onSubmit = async () => {
    setSubmitting(true);
    try {
      const r = await api.submitCoding({ challenge_id: id, code });
      setResult(r);
      await refresh();
    } catch (e: any) {
      setResult({ error: e.message });
    } finally {
      setSubmitting(false);
    }
  };

  if (result && !result.error) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface }}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: insets.top + spacing.xl, gap: spacing.lg, paddingBottom: spacing.xxxl }}>
          <View style={{ alignItems: "center", gap: spacing.md }}>
            <ScoreGauge score={result.score} size={140} />
            <Text style={styles.resultTitle}>
              {result.passed} / {result.total} tests passed
            </Text>
            <Badge label={result.badge} color={BADGE_COLOR[result.badge]} />
          </View>
          <Card>
            <Text style={styles.section}>Per-test results</Text>
            {result.results.map((r: any, i: number) => (
              <View key={i} style={[styles.testRow, { borderColor: r.passed ? colors.brand : colors.error }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Ionicons
                    name={r.passed ? "checkmark-circle" : "close-circle"}
                    size={20}
                    color={r.passed ? colors.brand : colors.error}
                  />
                  <Text style={styles.testLabel}>Test {i + 1}</Text>
                </View>
                <Text style={styles.testIO} numberOfLines={2}>
                  in: <Text style={styles.mono}>{r.stdin}</Text>
                </Text>
                <Text style={styles.testIO} numberOfLines={2}>
                  expected: <Text style={styles.mono}>{r.expected}</Text>
                </Text>
                <Text style={styles.testIO} numberOfLines={2}>
                  your stdout: <Text style={styles.mono}>{r.stdout || "—"}</Text>
                </Text>
              </View>
            ))}
          </Card>
          <PrimaryButton testID="coding-done" label="Back to dashboard" onPress={() => router.replace("/(tabs)")} />
        </ScrollView>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} testID="cc-back">
          <Ionicons name="close" size={26} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.htitle} numberOfLines={1}>
          {challenge.title}
        </Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxxl + 80 }}>
        <Text style={styles.skillTag}>
          {challenge.skill} · {challenge.language}
        </Text>
        <Text style={styles.desc}>{challenge.description}</Text>
        <Text style={styles.hint}>
          {challenge.num_tests} hidden tests will run against your code (AI-graded).
        </Text>

        <Card style={{ padding: 0, overflow: "hidden" }}>
          <View style={styles.editorHeader}>
            <Ionicons name="code-slash" size={18} color={colors.brand} />
            <Text style={styles.editorTitle}>Your code</Text>
          </View>
          <TextInput
            testID="cc-editor"
            value={code}
            onChangeText={setCode}
            multiline
            spellCheck={false}
            autoCorrect={false}
            autoCapitalize="none"
            style={styles.editor}
            placeholder="Write your solution here…"
            placeholderTextColor={colors.onSurfaceTertiary}
          />
        </Card>

        {result?.error && <Text style={{ color: colors.error, textAlign: "center" }}>{result.error}</Text>}
      </ScrollView>

      <View style={[styles.stickyBar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <PrimaryButton testID="cc-submit" label="Run & submit" loading={submitting} onPress={onSubmit} />
      </View>
    </KeyboardAvoidingView>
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
  htitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface, flex: 1, textAlign: "center" },
  skillTag: { color: colors.brand, fontWeight: "700", letterSpacing: 1.5, textTransform: "uppercase", fontSize: font.sm },
  desc: { color: colors.onSurface, fontSize: font.base, lineHeight: 22 },
  hint: { color: colors.onSurfaceSecondary, fontSize: font.sm, fontStyle: "italic" },
  editorHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.brandTertiary,
  },
  editorTitle: { fontSize: font.sm, fontWeight: "700", color: colors.brand, letterSpacing: 1 },
  editor: {
    backgroundColor: colors.surfaceInverse,
    color: "#E6EDE8",
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: font.base,
    minHeight: 280,
    padding: spacing.md,
    textAlignVertical: "top",
  },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  resultTitle: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  section: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface, marginBottom: spacing.sm },
  testRow: {
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
    gap: 2,
  },
  testLabel: { fontWeight: "700", color: colors.onSurface },
  testIO: { fontSize: font.sm, color: colors.onSurfaceSecondary },
  mono: { fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }), color: colors.onSurface },
});
