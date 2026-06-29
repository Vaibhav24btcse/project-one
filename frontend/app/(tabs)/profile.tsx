import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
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
import { BADGE_COLOR, IMAGES, colors, font, radius, spacing } from "@/src/theme";
import { Badge, Card, Divider, PrimaryButton, ScoreGauge } from "@/src/ui";

export default function Profile() {
  const { user, signout, refresh } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const profile = user?.profile || {};
  const [bio, setBio] = useState(profile.bio || "");
  const [skills, setSkills] = useState((profile.skills || []).join(", "));
  const [hourly, setHourly] = useState(String(profile.hourly_rate || ""));
  const [exp, setExp] = useState(String(profile.experience_years || ""));
  const [availability, setAvailability] = useState<"available" | "busy" | "away">(profile.availability || "available");

  const save = async () => {
    setBusy(true);
    try {
      await api.updateProfile({
        bio,
        skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
        hourly_rate: parseFloat(hourly) || 0,
        experience_years: parseInt(exp, 10) || 0,
        availability,
      });
      await refresh();
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        style={{ backgroundColor: colors.surface }}
        contentContainerStyle={{ padding: spacing.lg, paddingTop: insets.top + spacing.sm, paddingBottom: spacing.xxxl, gap: spacing.md }}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.h1}>Profile</Text>
            <Text style={styles.sub}>{user?.role === "client" ? "Client account" : "Freelancer account"}</Text>
          </View>
          <Pressable testID="signout-btn" onPress={signout} hitSlop={12}>
            <Ionicons name="log-out-outline" size={24} color={colors.error} />
          </Pressable>
        </View>

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Image source={profile.avatar_url || IMAGES.avatarFallback} style={styles.avatar} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.name}>{user?.name}</Text>
              <Text style={styles.email}>{user?.email}</Text>
              {user?.role === "freelancer" && (
                <Badge label={profile.badge || "Beginner"} color={BADGE_COLOR[profile.badge || "Beginner"]} />
              )}
            </View>
            {user?.role === "freelancer" && <ScoreGauge score={profile.overall_score || 0} size={64} />}
          </View>
        </Card>

        {user?.role === "freelancer" && (
          <>
            <Card>
              <View style={styles.editHeader}>
                <Text style={styles.cardTitle}>Details</Text>
                <Pressable testID="edit-toggle" onPress={() => setEditing((e) => !e)}>
                  <Text style={styles.link}>{editing ? "Cancel" : "Edit"}</Text>
                </Pressable>
              </View>

              {editing ? (
                <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
                  <Field label="Bio">
                    <TextInput
                      testID="profile-bio"
                      value={bio}
                      onChangeText={setBio}
                      multiline
                      style={[styles.input, { minHeight: 80, textAlignVertical: "top" }]}
                      placeholder="Tell clients what you do…"
                      placeholderTextColor={colors.onSurfaceTertiary}
                    />
                  </Field>
                  <Field label="Skills (comma separated)">
                    <TextInput
                      testID="profile-skills"
                      value={skills}
                      onChangeText={setSkills}
                      style={styles.input}
                      placeholder="React, Node.js, Figma"
                      placeholderTextColor={colors.onSurfaceTertiary}
                    />
                  </Field>
                  <View style={{ flexDirection: "row", gap: spacing.md }}>
                    <View style={{ flex: 1 }}>
                      <Field label="Hourly rate ($)">
                        <TextInput
                          testID="profile-rate"
                          value={hourly}
                          onChangeText={setHourly}
                          keyboardType="numeric"
                          style={styles.input}
                        />
                      </Field>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Field label="Experience (yrs)">
                        <TextInput
                          testID="profile-exp"
                          value={exp}
                          onChangeText={setExp}
                          keyboardType="numeric"
                          style={styles.input}
                        />
                      </Field>
                    </View>
                  </View>
                  <Field label="Availability">
                    <View style={{ flexDirection: "row", gap: spacing.sm }}>
                      {(["available", "busy", "away"] as const).map((a) => (
                        <Pressable
                          key={a}
                          testID={`avail-${a}`}
                          onPress={() => setAvailability(a)}
                          style={[styles.availPill, availability === a && styles.availActive]}
                        >
                          <Text style={[styles.availText, availability === a && { color: colors.brand, fontWeight: "700" }]}>
                            {a}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </Field>
                  <PrimaryButton testID="save-profile" label="Save" loading={busy} onPress={save} />
                </View>
              ) : (
                <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
                  <Row k="Bio" v={profile.bio || "—"} />
                  <Row k="Skills" v={(profile.skills || []).join(", ") || "—"} />
                  <Row k="Hourly" v={profile.hourly_rate ? `$${profile.hourly_rate}/hr` : "—"} />
                  <Row k="Experience" v={profile.experience_years ? `${profile.experience_years} yrs` : "—"} />
                  <Row k="Availability" v={profile.availability || "available"} />
                </View>
              )}
            </Card>

            <Card>
              <Text style={styles.cardTitle}>AI Skill Scores</Text>
              <Divider />
              <Row k="Technical" v={`${Math.round(profile.technical_score || 0)} / 100`} />
              <Row k="Communication" v={`${Math.round(profile.communication_score || 0)} / 100`} />
              <Row k="Problem-solving" v={`${Math.round(profile.problem_solving_score || 0)} / 100`} />
              <Row k="Reliability" v={`${Math.round(profile.reliability_score || 0)} / 100`} />
              <Divider />
              <Pressable
                testID="goto-assessments"
                onPress={() => router.push("/(tabs)")}
                style={styles.cta}
              >
                <Ionicons name="checkmark-done-outline" size={18} color={colors.onBrand} />
                <Text style={styles.ctaText}>Take an assessment</Text>
              </Pressable>
            </Card>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <View style={{ gap: 4 }}>
    <Text style={styles.fieldLabel}>{label}</Text>
    {children}
  </View>
);

const Row = ({ k, v }: { k: string; v: string }) => (
  <View style={styles.rowKV}>
    <Text style={styles.rowK}>{k}</Text>
    <Text style={styles.rowV}>{v}</Text>
  </View>
);

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  h1: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface },
  sub: { color: colors.onSurfaceSecondary, fontSize: font.base, marginTop: 2 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surfaceTertiary },
  name: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  email: { fontSize: font.sm, color: colors.onSurfaceSecondary },
  cardTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  editHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  link: { color: colors.brand, fontWeight: "700" },
  fieldLabel: { fontSize: font.sm, color: colors.onSurfaceSecondary, fontWeight: "600", marginLeft: 4 },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: font.base,
    color: colors.onSurface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 48,
  },
  availPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: "transparent",
  },
  availActive: { backgroundColor: colors.brandTertiary, borderColor: colors.brand },
  availText: { color: colors.onSurfaceSecondary, fontWeight: "500", textTransform: "capitalize" },
  rowKV: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  rowK: { color: colors.onSurfaceSecondary, fontSize: font.base },
  rowV: { color: colors.onSurface, fontWeight: "600", maxWidth: "60%", textAlign: "right" },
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
