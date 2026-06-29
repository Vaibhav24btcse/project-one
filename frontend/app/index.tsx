import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { IMAGES, colors, font, radius, spacing } from "@/src/theme";

export default function Landing() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (user) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <View style={styles.container} testID="landing-screen">
      <Image source={IMAGES.onboarding} style={StyleSheet.absoluteFill} contentFit="cover" />
      <LinearGradient
        colors={["transparent", "rgba(28,31,28,0.55)", "rgba(28,31,28,0.95)"]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.content, { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl }]}>
        <View>
          <Text style={styles.brandTag}>SKILLMATCH AI</Text>
          <Text style={styles.headline}>Hire on{"\n"}verified skill,{"\n"}not on bios.</Text>
          <Text style={styles.subtext}>
            AI-graded assessments unlock real talent. Match clients with the right experts in minutes.
          </Text>
        </View>

        <View style={styles.cta}>
          <Pressable
            testID="cta-client"
            style={({ pressed }) => [styles.btnPrimary, pressed && { opacity: 0.9 }]}
            onPress={() => router.push({ pathname: "/auth", params: { role: "client", mode: "signup" } })}
          >
            <Text style={styles.btnPrimaryText}>I want to hire</Text>
          </Pressable>
          <Pressable
            testID="cta-freelancer"
            style={({ pressed }) => [styles.btnSecondary, pressed && { opacity: 0.9 }]}
            onPress={() => router.push({ pathname: "/auth", params: { role: "freelancer", mode: "signup" } })}
          >
            <Text style={styles.btnSecondaryText}>{`I'm a freelancer`}</Text>
          </Pressable>
          <Pressable
            testID="cta-login"
            style={styles.linkBtn}
            onPress={() => router.push({ pathname: "/auth", params: { mode: "login" } })}
          >
            <Text style={styles.linkText}>Already on SkillMatch{`?`} Sign in</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surfaceInverse },
  content: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: "space-between" },
  brandTag: { color: colors.brandSecondary, fontSize: font.sm, letterSpacing: 2.5, fontWeight: "700" },
  headline: {
    color: "#fff",
    fontSize: 40,
    fontWeight: "800",
    lineHeight: 46,
    marginTop: spacing.md,
  },
  subtext: { color: "rgba(255,255,255,0.85)", fontSize: font.lg, marginTop: spacing.lg, lineHeight: 22 },
  cta: { gap: spacing.md },
  btnPrimary: {
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    alignItems: "center",
  },
  btnPrimaryText: { color: colors.onBrand, fontWeight: "700", fontSize: font.lg },
  btnSecondary: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  btnSecondaryText: { color: "#fff", fontWeight: "700", fontSize: font.lg },
  linkBtn: { alignItems: "center", paddingVertical: spacing.md },
  linkText: { color: "rgba(255,255,255,0.85)", fontSize: font.base, fontWeight: "500" },
});
