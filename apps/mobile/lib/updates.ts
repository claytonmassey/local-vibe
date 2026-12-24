import { useEffect } from "react";
import { AppState } from "react-native";
import Constants from "expo-constants";
import * as Updates from "expo-updates";

export function appVersionLabel() {
  const version = Constants.expoConfig?.version || "1.0.0";
  if (__DEV__ || !Updates.isEnabled) return `Version ${version} · Development`;
  if (Updates.isEmbeddedLaunch || !Updates.updateId) return `Version ${version}`;
  const stamp = Updates.createdAt
    ? Updates.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "";
  const shortId = Updates.updateId.slice(0, 8);
  return stamp ? `Version ${version} · ${stamp} · ${shortId}` : `Version ${version} · ${shortId}`;
}

export function OtaSync() {
  useEffect(() => {
    function fetchUpdate() {
      if (__DEV__ || !Updates.isEnabled) return;
      void (async () => {
        try {
          const result = await Updates.checkForUpdateAsync();
          if (!result.isAvailable) return;
          const fetched = await Updates.fetchUpdateAsync();
          if (fetched.isNew) await Updates.reloadAsync();
        } catch {
          // A failed update check should leave the current build running.
        }
      })();
    }
    fetchUpdate();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") fetchUpdate();
    });
    return () => subscription.remove();
  }, []);
  return null;
}
