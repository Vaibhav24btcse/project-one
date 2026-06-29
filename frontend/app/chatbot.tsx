import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { colors, font, radius, spacing } from "@/src/theme";

type Msg = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "How does AI skill scoring work?",
  "Help me find a React + AI freelancer.",
  "Tips to ace my assessment?",
];

export default function Chatbot() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "Hey! I'm Match, your SkillMatch assistant. Ask me anything." },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<FlatList>(null);

  const send = async (overrideText?: string) => {
    const content = (overrideText ?? text).trim();
    if (!content || busy) return;
    setText("");
    const next: Msg[] = [...messages, { role: "user", content }];
    setMessages(next);
    setBusy(true);
    try {
      const { reply } = await api.chatbot(content, messages);
      setMessages((m) => [...m, { role: "assistant", content: reply }]);
    } catch (e: any) {
      setMessages((m) => [...m, { role: "assistant", content: `Sorry, I hit an error: ${e.message}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} testID="bot-back">
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </Pressable>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Ionicons name="sparkles" size={20} color={colors.brand} />
          <Text style={styles.htitle}>Match — AI assistant</Text>
        </View>
        <View style={{ width: 26 }} />
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, flexGrow: 1 }}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.role === "user" ? styles.user : styles.assistant]}>
            <Text style={[styles.text, item.role === "user" && { color: colors.onBrand }]}>{item.content}</Text>
          </View>
        )}
        ListFooterComponent={
          busy ? (
            <View style={[styles.bubble, styles.assistant, { alignSelf: "flex-start" }]}>
              <ActivityIndicator color={colors.brand} />
            </View>
          ) : null
        }
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      />

      {messages.length <= 1 && (
        <View style={styles.suggestions}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s} testID={`sugg-${s}`} style={styles.sugg} onPress={() => send(s)}>
              <Text style={styles.suggText}>{s}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={[styles.inputBar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <TextInput
          testID="bot-input"
          value={text}
          onChangeText={setText}
          placeholder="Ask Match anything…"
          placeholderTextColor={colors.onSurfaceTertiary}
          style={styles.input}
          multiline
        />
        <Pressable testID="bot-send" onPress={() => send()} style={styles.send} disabled={!text.trim() || busy}>
          <Ionicons name="send" size={20} color={colors.onBrand} />
        </Pressable>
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
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  htitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  bubble: { maxWidth: "85%", padding: spacing.md, borderRadius: radius.lg },
  user: { backgroundColor: colors.brand, alignSelf: "flex-end" },
  assistant: { backgroundColor: colors.surfaceSecondary, alignSelf: "flex-start", borderWidth: 1, borderColor: colors.border },
  text: { fontSize: font.base, color: colors.onSurface, lineHeight: 22 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  sugg: {
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  suggText: { color: colors.brand, fontWeight: "600", fontSize: font.sm },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: font.base,
    color: colors.onSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
});
