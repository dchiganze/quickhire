import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import {
  registerVendorPushToken,
  unregisterVendorPushToken,
} from "@workspace/api-client-react";

const NOTIFICATIONS_ENABLED_KEY = "qh_notifications_enabled";
const PUSH_TOKEN_KEY = "qh_expo_push_token";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

function projectId(): string | undefined {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

async function getExpoPushToken(): Promise<string> {
  if (Platform.OS === "web") throw new Error("Push notifications are only available in the native app.");
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "QuickHire updates",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#f15a24",
      sound: "default",
    });
  }

  const id = projectId();
  if (!id) {
    throw new Error("Push notifications need an Expo project ID in the native build configuration.");
  }

  const token = await Notifications.getExpoPushTokenAsync({ projectId: id });
  return token.data;
}

export function useNotificationPermission(vendorId = 1) {
  const [enabled, setEnabledState] = useState(false);
  const [activeVendorId, setActiveVendorId] = useState(vendorId);

  useEffect(() => {
    AsyncStorage.getItem("qh_vendor_id").then((storedId) => {
      const parsedId = Number(storedId);
      if (Number.isInteger(parsedId) && parsedId > 0) setActiveVendorId(parsedId);
    }).catch(() => {});
  }, [vendorId]);

  const register = useCallback(async () => {
    const token = await getExpoPushToken();
    await registerVendorPushToken({
      vendorId: activeVendorId,
      expoPushToken: token,
      platform: Platform.OS === "ios" ? "ios" : "android",
    });
    await AsyncStorage.multiSet([
      [NOTIFICATIONS_ENABLED_KEY, "true"],
      [PUSH_TOKEN_KEY, token],
    ]);
    setEnabledState(true);
  }, [activeVendorId]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (Platform.OS === "web") return;
      const permission = await Notifications.getPermissionsAsync();
      const saved = await AsyncStorage.getItem(NOTIFICATIONS_ENABLED_KEY);
      if (!active || !permission.granted || saved !== "true") return;
      setEnabledState(true);
      try {
        await register();
      } catch {
        if (active) setEnabledState(false);
      }
    })();
    return () => { active = false; };
  }, [register]);

  const requestPermission = useCallback(async () => {
    if (Platform.OS === "web") {
      Alert.alert("Notifications unavailable", "Notification permissions can be enabled from the native mobile app.");
      return false;
    }

    try {
      const current = await Notifications.getPermissionsAsync();
      const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
      if (!permission.granted) {
        setEnabledState(false);
        await AsyncStorage.setItem(NOTIFICATIONS_ENABLED_KEY, "false");
        Alert.alert(
          "Notifications remain off",
          "Allow notifications in Settings if you want to receive booking updates.",
          [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => { void Linking.openSettings(); } },
          ],
        );
        return false;
      }

      await register();
      return true;
    } catch (error) {
      setEnabledState(false);
      await AsyncStorage.setItem(NOTIFICATIONS_ENABLED_KEY, "false");
      Alert.alert("Could not enable notifications", error instanceof Error ? error.message : "Please try again from your device settings.");
      return false;
    }
  }, [register]);

  const setEnabled = useCallback(async (nextValue: boolean) => {
    if (nextValue) return requestPermission();
    setEnabledState(false);
    const token = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (token) {
      await unregisterVendorPushToken({ vendorId: activeVendorId, expoPushToken: token }).catch(() => {});
    }
    await AsyncStorage.multiRemove([NOTIFICATIONS_ENABLED_KEY, PUSH_TOKEN_KEY]);
    return false;
  }, [activeVendorId, requestPermission]);

  return { enabled, requestPermission, setEnabled };
}