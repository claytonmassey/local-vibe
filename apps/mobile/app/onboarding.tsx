import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { BackLink, PageScroll, Screen } from "@/components/ui";
import { BusinessProfileForm } from "@/components/business-profile-form";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { useSession } from "@/lib/session";

export default function OnboardingScreen() {
  const { me } = useSession();
  const business = me?.business;

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  }

  if (!business) {
    return (
      <Screen>
        <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
          <PageScroll keyboardShouldPersistTaps="handled">
            <OnboardingFlow />
          </PageScroll>
        </SafeAreaView>
      </Screen>
    );
  }

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          <BackLink onPress={leave} />
          <BusinessProfileForm
            title="Edit your listing"
            detail="Update the services, towns, and details other people see in the directory."
            onSaved={() => router.replace("/(tabs)")}
          />
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
