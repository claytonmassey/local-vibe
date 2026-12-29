import { reminderTimeLabel } from "@marketmap/domain";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, Menu, MenuRow, PageScroll, Screen, serif } from "@/components/ui";
import { BusinessLogo } from "@/components/business-logo";
import { useSession } from "@/lib/session";
import { appVersionLabel } from "@/lib/updates";

const staffRoles = new Set(["publisher", "admin", "super_admin"]);

export default function MoreScreen() {
  const { me, signOut } = useSession();
  const role = me?.user.role ?? "";
  const roleLabel = role === "super_admin" ? "Super admin" : role === "admin" ? "Admin" : role === "publisher" ? "Publisher" : "Member";
  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll>
          <View style={{ gap: 4 }}>
            <Text style={{ color: colors.olive, letterSpacing: 1.4, fontSize: 11, fontWeight: "700" }}>ACCOUNT</Text>
            <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{me?.user.name ?? "Account"}</Text>
            <Text style={{ color: colors.muted }}>{me?.user.email}</Text>
          </View>

          <View style={{ backgroundColor: colors.forest, borderRadius: 22, padding: 16, gap: 12 }}>
            {me?.business ? <BusinessLogo name={me.business.name} logoUrl={me.business.logoUrl} size={56} radius={16} light /> : null}
            <Text style={{ color: "#d4d4d4", letterSpacing: 1.2, fontSize: 11, fontWeight: "700" }}>YOUR BUSINESS</Text>
            <Text style={{ color: "#ffffff", fontSize: 22, fontWeight: "700" }}>{me?.business ? me.business.name : "No business profile yet"}</Text>
            <Text style={{ color: "#e5e5e5" }}>{me?.business ? [me.business.ownerName || me.user.name, me.business.categories?.length ? me.business.categories.join(" · ") : me.business.category, me.business.town, me.business.zip].filter(Boolean).join(" · ") : "Add your location and business type so groups can be recommended."}</Text>
            {me?.business?.serviceTypes?.length ? <Text style={{ color: "#e5e5e5" }}>{me.business.serviceTypes.join(" · ")}</Text> : null}
            <Text style={{ color: "#d4d4d4" }}>{roleLabel}{me?.entitled ? ` · ${me.editionName}` : " · No paid edition yet"}</Text>
          </View>

          <Menu>
            <MenuRow label="Today" onPress={() => router.push("/today")} />
            <MenuRow label="Businesses" detail="Search people by service, town, or type" onPress={() => router.push("/businesses")} />
            <MenuRow label="Networking and events" onPress={() => router.push("/events")} />
            <MenuRow label="Library" onPress={() => router.push("/library")} />
            <MenuRow label="The edition" detail={me?.entitled ? "On this account" : "Not unlocked"} onPress={() => router.push("/edition")} last={!staffRoles.has(role)} />
            {staffRoles.has(role) ? <MenuRow label={role === "publisher" ? "Publisher" : "Approvals"} onPress={() => router.push("/approvals")} last /> : null}
          </Menu>

          <Menu>
            <MenuRow label={me?.business ? "Edit listing" : "Add your business"} onPress={() => me?.business ? router.push({ pathname: "/businesses/[id]/edit", params: { id: me.business.id } }) : router.push("/onboarding")} />
            <MenuRow label="Settings" detail={me?.business?.remindersOptIn ? `On · ${reminderTimeLabel(me.business.notificationTime)}` : "Reminders off"} onPress={() => router.push("/notifications")} last />
          </Menu>

          <Menu>
            <MenuRow label="Privacy" onPress={() => router.push("/privacy")} />
            <MenuRow label="Terms" onPress={() => router.push("/terms")} last />
          </Menu>

          <Menu>
            <MenuRow label="Sign out" destructive last onPress={async () => { await signOut(); router.replace("/"); }} />
          </Menu>
          <Text style={{ color: colors.muted, lineHeight: 20, fontSize: 13 }}>Settings holds the hour and minutes for a notification when you can post in a group. Corrections from a group page land in the publisher queue.</Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{appVersionLabel()}</Text>
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
