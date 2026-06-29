import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { BADGE_COLOR, colors, font, radius, spacing } from "@/src/theme";
import { Badge, Card, PrimaryButton, ScoreGauge } from "@/src/ui";

export default function Assessment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { refresh } = useAuth();
  const [assessment, setAssessment] = useState<any | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [idx, setIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const startRef = useRef(Date.now());

  useEffect(() => {
    api.getAssessment(id).then(setAssessment).catch(() => {});
  }, [id]);

  if (!assessment) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  const q = assessment.questions[idx];
  const total = assessment.questions.length;
  const selected = answers[idx];
  const isLast = idx === total - 1;
  const progress = ((idx + (selected !== undefined ? 1 : 0)) / total) * 100;

  const submit = async () => {
    setSubmitting(true);
    try {
      const arr = Array.from({ length: total }, (_, i) => answers[i] ?? -1);
      const time = Math.round((Date.now() - startRef.current) / 1000);
      const r = await api.submitAssessment({ assessment_id: id, answers: arr, time_taken_seconds: time });
      setResult(r);
      await refresh();
    } catch (e) {
      console.warn(e);
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface }}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: insets.top + spacing.xl, gap: spacing.lg }}>
          <View style={{ alignItems: "center", gap: spacing.md }}>
            <ScoreGauge score={result.overall_score} size={140} />
            <Text style={styles.resultTitle}>Assessment complete</Text>
            <Badge label={result.badge} color={BADGE_COLOR[result.badge]} />
          </View>
          <Card>
            <Text style={styles.section}>Breakdown</Text>
            <Row k="Technical" v={`${Math.round(result.technical_score)} / 100`} />
            <Row k="Communication" v={`${Math.round(result.communication_score)} / 100`} />
            <Row k="Problem-solving" v={`${Math.round(result.problem_solving_score)} / 100`} />
            <Row k="Correct" v={`${result.correct_count} / ${result.total_questions}`} />
          </Card>
          <Card>
            <Text style={styles.section}>AI feedback</Text>
            <Text style={styles.feedback}>{result.feedback}</Text>
          </Card>
          <PrimaryButton testID="assess-done" label="Back to dashboard" onPress={() => router.replace("/(tabs)")} />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} testID="a-back">
          <Ionicons name="close" size={26} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.htitle}>
          {idx + 1} / {total}
        </Text>
        <View style={{ width: 26 }} />
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress}%` }]} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl + 80, gap: spacing.lg }}>
        <Text style={styles.skillLabel}>{assessment.skill}</Text>
        <Text style={styles.question}>{q.question}</Text>

        <View style={{ gap: spacing.md, marginTop: spacing.md }}>
          {q.options.map((opt: string, i: number) => (
            <Pressable
              key={i}
              testID={`opt-${i}`}
              style={[styles.opt, selected === i && styles.optSel]}
              onPress={() => setAnswers({ ...answers, [idx]: i })}
            >
              <View style={[styles.radio, selected === i && styles.radioSel]}>
                {selected === i && <View style={styles.radioDot} />}
              </View>
              <Text style={[styles.optText, selected === i && { color: colors.brand, fontWeight: "700" }]}>{opt}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.stickyBar, { paddingBottom: insets.bottom + spacing.sm }]}>
        {idx > 0 && (
          <Pressable testID="a-prev" style={styles.prev} onPress={() => setIdx(idx - 1)}>
            <Ionicons name="chevron-back" size={20} color={colors.brand} />
            <Text style={styles.prevText}>Previous</Text>
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          <PrimaryButton
            testID={isLast ? "a-submit" : "a-next"}
            label={isLast ? "Submit assessment" : "Next"}
            disabled={selected === undefined}
            loading={submitting}
            onPress={isLast ? submit : () => setIdx(idx + 1)}
          />
        </View>
      </View>
    </View>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <View style={styles.rowKV}>
    <Text style={styles.rowK}>{k}</Text>
    <Text style={styles.rowV}>{v}</Text>
  </View>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  htitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  progressTrack: { height: 3, backgroundColor: colors.surfaceTertiary, marginHorizontal: spacing.lg, borderRadius: radius.pill, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.brand },
  skillLabel: { fontSize: font.sm, color: colors.brand, fontWeight: "700", letterSpacing: 1.5, textTransform: "uppercase" },
  question: { fontSize: font.xl, fontWeight: "700", color: colors.onSurface, lineHeight: 28 },
  opt: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  optSel: { borderColor: colors.brand, backgroundColor: colors.brandTertiary },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSel: { borderColor: colors.brand },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
  optText: { flex: 1, fontSize: font.lg, color: colors.onSurface },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  prev: { flexDirection: "row", alignItems: "center" },
  prevText: { color: colors.brand, fontWeight: "700" },
  resultTitle: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface },
  section: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface, marginBottom: spacing.sm },
  feedback: { fontSize: font.base, color: colors.onSurfaceSecondary, lineHeight: 22 },
  rowKV: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  rowK: { color: colors.onSurfaceSecondary },
  rowV: { color: colors.onSurface, fontWeight: "700" },
});
