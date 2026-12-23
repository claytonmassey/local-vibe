import { useEffect } from "react";
import { AppState } from "react-native";
import * as Updates from "expo-updates";

export function OtaSync() {
  useEffect(() => {
    function fetchUpdate() {
      if (__DEV__ || !Updates.isEnabled) return;
      Updates.checkForUpdateAsync()
        .then((result) => (result.isAvailable ? Updates.fetchUpdateAsync() : null))
        .catch(() => undefined);
    }
    fetchUpdate();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") fetchUpdate();
    });
    return () => subscription.remove();
  }, []);
  return null;
}
