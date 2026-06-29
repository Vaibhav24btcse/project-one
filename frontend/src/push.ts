// Push notification registration helper.
// Native (iOS/Android) only — no-ops on web. The actual emergent push relay
// happens server-side via /api/register-push. We just fetch the native device
// token and ship it to the backend after the user authenticates.

import { useEffect } from "react";
import { Platform } from "react-native";

import { api } from "@/src/api";

export function usePushRegistration(userId: string | undefined | null) {
  useEffect(() => {
    if (!userId) return;
    if (Platform.OS === "web") return; // expo-notifications is native-only

    let cancelled = false;
    (async () => {
      try {
        const Notifications = await import("expo-notifications");
        const { status } = await Notifications.requestPermissionsAsync();
        if (status !== "granted") return;
        const token = await Notifications.getDevicePushTokenAsync();
        if (cancelled) return;
        await api.registerPush({
          user_id: userId,
          platform: Platform.OS,
          device_token: token.data,
        });
      } catch (e) {
        // Push registration is non-critical; swallow errors so app works in Expo Go.
        console.warn("[push] registration skipped:", (e as Error)?.message);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);
}
