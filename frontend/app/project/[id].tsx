import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, User } from "@/src/api";
import { useAuth } from "@/src/auth";
import { BADGE_COLOR, IMAGES, colors, font, radius, spacing } from "@/src/theme";
import { Badge, Card, PrimaryButton, ScoreGauge } from "@/src/ui";

const MS_STATUS_COLOR: Record<string, string> = {
  pending_funding: colors.warning,
  authorized: colors.brand,
  delivered: colors.brand,
  released: colors.success,
  refunded: colors.error,
  canceled: colors.error,
};

export default function ProjectDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [proj, setProj] = useState<any | null>(null);
  const [matches, setMatches] = useState<{ freelancer: User; match_score: number }[]>([]);
  const [milestones, setMilestones] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [shortlist, setShortlist] = useState<string[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  const loadMilestones = useCallback(async () => {
    try {
      const list = await api.projectMilestones(id);
      setMilestones(list);
    } catch {}
  }, [id]);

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
        await loadMilestones();
      } finally {
        setLoading(false);
      }
    })();
  }, [id, user, loadMilestones]);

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

        <MilestonesSection
          milestones={milestones}
          user={user}
          isOwner={isOwner}
          onCreate={() => setShowCreate(true)}
          onChange={loadMilestones}
        />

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

      <CreateMilestoneModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
        project={proj}
        shortlist={shortlist}
        onCreated={async () => {
          setShowCreate(false);
          await loadMilestones();
        }}
      />
    </View>
  );
}

function MilestonesSection({
  milestones,
  user,
  isOwner,
  onCreate,
  onChange,
}: {
  milestones: any[];
  user: any;
  isOwner: boolean;
  onCreate: () => void;
  onChange: () => void;
}) {
  if (!user) return null;
  const isFreelancer = user.role === "freelancer";
  const mine = isFreelancer ? milestones.filter((m) => m.freelancer_id === user.id) : milestones;

  const act = async (m: any, action: "fund" | "deliver" | "release" | "refund") => {
    try {
      if (action === "fund") await api.fundMilestone(m.id);
      if (action === "deliver") await api.deliverMilestone(m.id);
      if (action === "release") await api.releaseMilestone(m.id);
      if (action === "refund") await api.refundMilestone(m.id);
      await onChange();
    } catch (e: any) {
      console.warn("milestone action failed", e?.message);
    }
  };

  return (
    <Card>
      <View style={styles.msHead}>
        <Text style={styles.section}>Escrow milestones</Text>
        {isOwner && (
          <Pressable testID="ms-add" onPress={onCreate} style={styles.msAddBtn}>
            <Ionicons name="add" size={18} color={colors.onBrand} />
            <Text style={styles.msAddText}>New</Text>
          </Pressable>
        )}
      </View>
      {mine.length === 0 ? (
        <Text style={styles.empty}>
          {isOwner
            ? "No milestones yet. Break the project into payable phases."
            : "No milestones assigned to you on this project yet."}
        </Text>
      ) : (
        mine.map((m) => (
          <View key={m.id} testID={`ms-${m.id}`} style={styles.msRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.msTitle}>{m.title}</Text>
              <Text style={styles.msMeta}>
                ${(m.amount_cents / 100).toFixed(0)} · {m.freelancer_name}
                {m.simulated ? " · sim mode" : ""}
              </Text>
              <View style={[styles.msPill, { borderColor: MS_STATUS_COLOR[m.status] || colors.border }]}>
                <Text style={[styles.msPillText, { color: MS_STATUS_COLOR[m.status] || colors.onSurface }]}>
                  {m.status.replace("_", " ")}
                </Text>
              </View>
            </View>
            <View style={{ gap: spacing.xs, alignItems: "flex-end" }}>
              {isOwner && m.status === "pending_funding" && (
                <Pressable testID={`ms-fund-${m.id}`} onPress={() => act(m, "fund")} style={styles.msBtnPrimary}>
                  <Text style={styles.msBtnPrimaryText}>Fund</Text>
                </Pressable>
              )}
              {isFreelancer && m.status === "authorized" && (
                <Pressable testID={`ms-deliver-${m.id}`} onPress={() => act(m, "deliver")} style={styles.msBtnPrimary}>
                  <Text style={styles.msBtnPrimaryText}>Mark delivered</Text>
                </Pressable>
              )}
              {isOwner && (m.status === "authorized" || m.status === "delivered") && (
                <>
                  <Pressable testID={`ms-release-${m.id}`} onPress={() => act(m, "release")} style={styles.msBtnPrimary}>
                    <Text style={styles.msBtnPrimaryText}>Release</Text>
                  </Pressable>
                  <Pressable testID={`ms-refund-${m.id}`} onPress={() => act(m, "refund")} style={styles.msBtnGhost}>
                    <Text style={styles.msBtnGhostText}>Cancel</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        ))
      )}
    </Card>
  );
}

function CreateMilestoneModal({
  visible,
  onClose,
  project,
  shortlist,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  project: any;
  shortlist: string[];
  onCreated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [freelancers, setFreelancers] = useState<User[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    api.listFreelancers().then((list) => {
      // prefer shortlisted, but include any freelancer for flexibility
      const sl = list.filter((f) => shortlist.includes(f.id));
      const rest = list.filter((f) => !shortlist.includes(f.id));
      setFreelancers([...sl, ...rest]);
      if (sl[0]) setChosen(sl[0].id);
      else if (list[0]) setChosen(list[0].id);
    });
  }, [visible, shortlist]);

  const submit = async () => {
    if (!chosen || !title || !amount) return;
    setBusy(true);
    setErr(null);
    try {
      await api.createMilestone({
        project_id: project.id,
        title: title.trim(),
        amount_usd: parseFloat(amount),
        freelancer_id: chosen,
      });
      setTitle("");
      setAmount("");
      onCreated();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="formSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: colors.surface }}>
        <View style={styles.modalHeader}>
          <Pressable testID="ms-modal-close" onPress={onClose} hitSlop={12}>
            <Ionicons name="close" size={26} color={colors.onSurface} />
          </Pressable>
          <Text style={styles.modalTitle}>New milestone</Text>
          <View style={{ width: 26 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <Text style={styles.modalLabel}>Milestone title</Text>
          <TextInput
            testID="ms-title"
            value={title}
            onChangeText={setTitle}
            placeholder="Phase 1 — wireframes"
            placeholderTextColor={colors.onSurfaceTertiary}
            style={styles.modalInput}
          />
          <Text style={styles.modalLabel}>Amount (USD)</Text>
          <TextInput
            testID="ms-amount"
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            placeholder="500"
            placeholderTextColor={colors.onSurfaceTertiary}
            style={styles.modalInput}
          />
          <Text style={styles.modalLabel}>Assign to freelancer</Text>
          {freelancers.slice(0, 8).map((f) => (
            <Pressable
              key={f.id}
              testID={`ms-fl-${f.id}`}
              onPress={() => setChosen(f.id)}
              style={[styles.flPick, chosen === f.id && styles.flPickActive]}
            >
              <Text style={[styles.flPickName, chosen === f.id && { color: colors.brand, fontWeight: "700" }]}>
                {f.name}
              </Text>
              <Text style={styles.flPickMeta}>
                {(f.profile?.badge || "Beginner") + " · $" + (f.profile?.hourly_rate || 0) + "/hr"}
              </Text>
            </Pressable>
          ))}
          {err && <Text style={{ color: colors.error, textAlign: "center" }}>{err}</Text>}
          <PrimaryButton
            testID="ms-submit"
            label="Create milestone"
            loading={busy}
            disabled={!chosen || !title || !amount}
            onPress={submit}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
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
  msHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm },
  msAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  msAddText: { color: colors.onBrand, fontWeight: "700", fontSize: font.sm },
  msRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  msTitle: { fontSize: font.base, fontWeight: "700", color: colors.onSurface },
  msMeta: { fontSize: font.sm, color: colors.onSurfaceSecondary, marginTop: 2 },
  msPill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    marginTop: spacing.xs,
  },
  msPillText: { fontSize: font.sm, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  msBtnPrimary: {
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  msBtnPrimaryText: { color: colors.onBrand, fontWeight: "700", fontSize: font.sm },
  msBtnGhost: {
    borderWidth: 1,
    borderColor: colors.error,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  msBtnGhostText: { color: colors.error, fontWeight: "700", fontSize: font.sm },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  modalTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  modalLabel: { fontSize: font.sm, color: colors.onSurfaceSecondary, fontWeight: "600", marginLeft: 4 },
  modalInput: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: font.base,
    color: colors.onSurface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 48,
  },
  flPick: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  flPickActive: { borderColor: colors.brand, backgroundColor: colors.brandTertiary },
  flPickName: { fontSize: font.base, color: colors.onSurface },
  flPickMeta: { fontSize: font.sm, color: colors.onSurfaceSecondary, marginTop: 2 },
});
