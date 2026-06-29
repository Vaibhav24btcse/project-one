import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { colors, font, radius, spacing } from "@/src/theme";
import { Chip, PrimaryButton } from "@/src/ui";

const CATEGORIES = ["Engineering", "Design", "AI / ML", "Media"];

export default function NewProject() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [skills, setSkills] = useState("");
  const [budget, setBudget] = useState("");
  const [category, setCategory] = useState("Engineering");
  const [duration, setDuration] = useState("4");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const proj = await api.createProject({
        title: title.trim(),
        description: description.trim(),
        required_skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
        budget: parseFloat(budget) || 0,
        category,
        duration_weeks: parseInt(duration, 10) || 4,
      });
      router.replace(`/project/${proj.id}`);
    } catch (e: any) {
      setErr(e.message || "Failed to create");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} testID="new-back">
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.htitle}>New project</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Field label="Title">
          <TextInput
            testID="np-title"
            value={title}
            onChangeText={setTitle}
            placeholder="MERN dev for AI chatbot dashboard"
            placeholderTextColor={colors.onSurfaceTertiary}
            style={styles.input}
          />
        </Field>

        <Field label="Description">
          <TextInput
            testID="np-desc"
            value={description}
            onChangeText={setDescription}
            multiline
            placeholder="Describe scope, deliverables and timeline…"
            placeholderTextColor={colors.onSurfaceTertiary}
            style={[styles.input, { minHeight: 110, textAlignVertical: "top" }]}
          />
        </Field>

        <Field label="Required skills (comma-separated)">
          <TextInput
            testID="np-skills"
            value={skills}
            onChangeText={setSkills}
            placeholder="React, Node.js, MongoDB"
            placeholderTextColor={colors.onSurfaceTertiary}
            style={styles.input}
          />
        </Field>

        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Field label="Budget ($)">
              <TextInput
                testID="np-budget"
                value={budget}
                onChangeText={setBudget}
                keyboardType="numeric"
                placeholder="2500"
                placeholderTextColor={colors.onSurfaceTertiary}
                style={styles.input}
              />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Duration (weeks)">
              <TextInput
                testID="np-duration"
                value={duration}
                onChangeText={setDuration}
                keyboardType="numeric"
                style={styles.input}
              />
            </Field>
          </View>
        </View>

        <Field label="Category">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {CATEGORIES.map((c) => (
              <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} testID={`np-cat-${c}`} />
            ))}
          </View>
        </Field>

        {err && <Text style={styles.err}>{err}</Text>}

        <PrimaryButton
          testID="np-submit"
          label="Publish project"
          loading={busy}
          disabled={!title || !description || !skills || !budget}
          onPress={submit}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <View style={{ gap: 4 }}>
    <Text style={styles.label}>{label}</Text>
    {children}
  </View>
);

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  htitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  scroll: { padding: spacing.lg, gap: spacing.lg, backgroundColor: colors.surface, paddingBottom: spacing.xxxl },
  label: { fontSize: font.sm, fontWeight: "600", color: colors.onSurfaceSecondary, marginLeft: 4 },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: font.base,
    color: colors.onSurface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 50,
  },
  err: { color: colors.error, textAlign: "center" },
});
