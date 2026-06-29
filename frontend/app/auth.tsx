import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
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

import { useAuth } from "@/src/auth";
import { colors, font, radius, spacing } from "@/src/theme";
import { PrimaryButton } from "@/src/ui";

export default function AuthScreen() {
  const params = useLocalSearchParams<{ role?: string; mode?: string }>();
  const router = useRouter();
  const { signin, signup } = useAuth();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<"login" | "signup">((params.mode as any) || "login");
  const [role, setRole] = useState<"client" | "freelancer">((params.role as any) || "client");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onSubmit = async () => {
    setErr(null);
    setBusy(true);
    try {
      if (mode === "login") {
        await signin(email.trim(), password);
      } else {
        await signup({ email: email.trim(), password, name: name.trim() || email.split("@")[0], role });
      }
      router.replace("/(tabs)");
    } catch (e: any) {
      setErr(e.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (which: "client" | "freelancer") => {
    setMode("login");
    setEmail(which === "client" ? "client@skillmatch.ai" : "freelancer@skillmatch.ai");
    setPassword("Test@123");
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1, backgroundColor: colors.surface }}
    >
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} testID="auth-back" hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>{mode === "login" ? "Sign in" : "Create account"}</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {mode === "signup" && (
          <View style={styles.roleRow}>
            <Pressable
              testID="role-client"
              onPress={() => setRole("client")}
              style={[styles.roleCard, role === "client" && styles.roleCardActive]}
            >
              <Ionicons name="briefcase-outline" size={22} color={role === "client" ? colors.brand : colors.onSurfaceSecondary} />
              <Text style={[styles.roleTitle, role === "client" && { color: colors.brand }]}>Client</Text>
              <Text style={styles.roleHint}>Post projects, hire experts</Text>
            </Pressable>
            <Pressable
              testID="role-freelancer"
              onPress={() => setRole("freelancer")}
              style={[styles.roleCard, role === "freelancer" && styles.roleCardActive]}
            >
              <Ionicons name="ribbon-outline" size={22} color={role === "freelancer" ? colors.brand : colors.onSurfaceSecondary} />
              <Text style={[styles.roleTitle, role === "freelancer" && { color: colors.brand }]}>Freelancer</Text>
              <Text style={styles.roleHint}>Get AI-verified, win work</Text>
            </Pressable>
          </View>
        )}

        {mode === "signup" && (
          <View style={styles.field}>
            <Text style={styles.label}>Full name</Text>
            <TextInput
              testID="auth-name"
              value={name}
              onChangeText={setName}
              placeholder="Jane Doe"
              placeholderTextColor={colors.onSurfaceTertiary}
              style={styles.input}
              autoCapitalize="words"
            />
          </View>
        )}

        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            testID="auth-email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@email.com"
            placeholderTextColor={colors.onSurfaceTertiary}
            style={styles.input}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            testID="auth-password"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 6 characters"
            placeholderTextColor={colors.onSurfaceTertiary}
            secureTextEntry
            style={styles.input}
          />
        </View>

        {err && (
          <Text testID="auth-error" style={styles.error}>
            {err}
          </Text>
        )}

        <PrimaryButton
          testID="auth-submit"
          label={mode === "login" ? "Sign in" : "Create account"}
          loading={busy}
          onPress={onSubmit}
        />

        <Pressable
          testID="auth-toggle"
          onPress={() => setMode(mode === "login" ? "signup" : "login")}
          style={{ alignSelf: "center", marginTop: spacing.lg }}
        >
          <Text style={styles.toggle}>
            {mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}
          </Text>
        </Pressable>

        <View style={styles.demoBox}>
          <Text style={styles.demoTitle}>Try a demo account</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Pressable testID="demo-client" style={styles.demoBtn} onPress={() => fillDemo("client")}>
              <Text style={styles.demoBtnText}>Demo client</Text>
            </Pressable>
            <Pressable testID="demo-freelancer" style={styles.demoBtn} onPress={() => fillDemo("freelancer")}>
              <Text style={styles.demoBtnText}>Demo freelancer</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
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
  headerTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  scroll: { padding: spacing.xl, gap: spacing.lg },
  roleRow: { flexDirection: "row", gap: spacing.md },
  roleCard: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  roleCardActive: { borderColor: colors.brand, backgroundColor: colors.brandTertiary },
  roleTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  roleHint: { fontSize: font.sm, color: colors.onSurfaceSecondary },
  field: { gap: spacing.xs },
  label: { fontSize: font.sm, fontWeight: "600", color: colors.onSurfaceSecondary, marginLeft: spacing.xs },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: font.lg,
    color: colors.onSurface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 52,
  },
  error: { color: colors.error, fontSize: font.base, textAlign: "center" },
  toggle: { color: colors.brand, fontWeight: "600", fontSize: font.base },
  demoBox: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  demoTitle: { fontWeight: "700", color: colors.brand },
  demoBtn: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.brand,
  },
  demoBtnText: { color: colors.brand, fontWeight: "700" },
});
