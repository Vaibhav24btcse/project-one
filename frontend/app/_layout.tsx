import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { LogBox, Platform, StatusBar } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useIconFonts } from "@/src/hooks/use-icon-fonts";
import { AuthProvider } from "@/src/auth";


LogBox.ignoreAllLogs(true);
SplashScreen.preventAutoHideAsync();

// Push notification handlers — MODULE SCOPE, native only.
// Using require() is intentional: expo-notifications is native-only and we must
// not even reach for it from the web bundle.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const NotificationsMod: any = Platform.OS !== "web" ? require("expo-notifications") : null;

if (NotificationsMod) {
  NotificationsMod.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

if (Platform.OS === "android" && NotificationsMod) {
  NotificationsMod.setNotificationChannelAsync("default", {
    name: "Default",
    importance: NotificationsMod.AndroidImportance.MAX,
    sound: "default",
  });
}

function NotificationTapHandler() {
  const router = useRouter();
  useEffect(() => {
    if (Platform.OS === "web") return;
    let sub: { remove: () => void } | null = null;
    (async () => {
      const Notifications = await import("expo-notifications");
      const Linking = await import("expo-linking");

      sub = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data || {};
        const url = (data as any).deeplink || (data as any).action_url;
        if (!url) return;
        if (url.startsWith("http")) {
          void Linking.openURL(url);
        } else {
          router.push(url);
        }
      });

      const last = await Notifications.getLastNotificationResponseAsync();
      if (last) {
        const data = last.notification.request.content.data || {};
        const url = (data as any).deeplink || (data as any).action_url;
        if (url) {
          if (url.startsWith("http")) {
            void Linking.openURL(url);
          } else {
            router.push(url);
          }
        }
      }
    })();
    return () => {
      sub?.remove();
    };
  }, [router]);
  return null;
}

export default function RootLayout() {
  const [loaded, error] = useIconFonts();

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <NotificationTapHandler />
          <StatusBar barStyle="dark-content" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#F8F9F7" } }} />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
