import { useLocalSearchParams, router } from "expo-router";
import { Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BackLink, colors, PageScroll, Screen } from "@/components/ui";
import { BusinessProfileForm } from "@/components/business-profile-form";
import { useSession } from "@/lib/session";

export default function EditBusinessScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const mine = Boolean(me?.business && me.business.id === id);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          <BackLink label="Listing" onPress={() => router.replace({ pathname: "/businesses/[id]", params: { id: id ?? "" } })} />
          {mine ? (
            <BusinessProfileForm
              title="Edit listing"
              detail="Update the services, towns, and details other people see in the directory."
              saveLabel="Save listing"
              onSaved={() => router.replace({ pathname: "/businesses/[id]", params: { id: id ?? "" } })}
            />
          ) : (
            <Text style={{ color: colors.muted }}>Only the owner can edit this listing.</Text>
          )}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
