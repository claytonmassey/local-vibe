import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { BackLink, colors, PageScroll, Screen, serif } from "@/components/ui";

export default function PrivacyScreen() {
  const [price, setPrice] = useState("$7.99");
  const [email, setEmail] = useState("support@posternia.example");
  useEffect(() => {
    api.catalog().then((result) => {
      setPrice(result.edition.priceLabel);
      setEmail(result.edition.supportEmail);
    }).catch(() => undefined);
  }, []);
  return (
    <Legal title="Privacy" onTerms={() => router.push("/terms")}>
      <Text style={lede}>Posternia stores the account and planning details you give it. It does not post to Facebook for you, and it does not ask you to sign in with Facebook.</Text>
      <Heading>What we store</Heading>
      <Text style={body}>When you create an account we store your name, email, and a hashed password. A session keeps you signed in on this device until you sign out.</Text>
      <Text style={body}>If you add a business, we store the name, category, town, ZIP, timezone, what you offer, who it is for, where else you work, hours, how people reach you, anything you asked us to leave out, and the tone you prefer. If you turn reminders on, we also store that choice, the local time, and whether posting windows and personal reminders are included. This phone schedules those reminders on the device. We do not send reminder email.</Text>
      <Text style={body}>The planner stores the groups you submit, including the link, town, notes, and a cover photo if you add one or if a public cover is available. It also stores the groups you join, the days and times you say those groups can take a post, your week plan, drafts, and corrections you send.</Text>
      <Heading>Facebook</Heading>
      <Text style={body}>When you paste a public Facebook group link, the server requests that page and reads the public name, about text, and cover photo when Facebook includes them. It does not use your Facebook login, and it cannot publish, comment, or message anyone. From some networks Facebook returns a login page instead, and those details are left for you to add.</Text>
      <Heading>Payments</Heading>
      <Text style={body}>The founding edition is listed at {price}. Until Stripe is connected, checkout unlocks the edition on this account without charging a card. When Stripe is connected, Stripe processes the payment. Posternia stores the order status and does not store full card numbers.</Text>
      <Heading>Who else handles it</Heading>
      <Text style={body}>The site is hosted on Vercel. Accounts and sessions are stored in a Neon Postgres database. Facebook receives the group link you paste when we request the public preview. Stripe receives payment details only after live selling is turned on. We do not sell your personal information.</Text>
      <Heading>Deletion and questions</Heading>
      <Text style={body}>Email {email} from the address on the account to ask for a copy of your data or to delete the account. Deleting the account removes the business, sessions, plans, and drafts tied to it.</Text>
    </Legal>
  );
}

export function Legal({ title, children, onTerms }: { title: string; children: ReactNode; onTerms?: () => void }) {
  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink label="More" fallback="/(tabs)/more" />
          <View style={{ gap: 6 }}>
            <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.4, fontSize: 11 }}>POSTERNIA</Text>
            <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{title}</Text>
            <Text style={{ color: colors.muted }}>Updated December 1, 2026</Text>
          </View>
          {children}
          {onTerms ? <Pressable onPress={onTerms}><Text style={{ color: colors.forest, fontWeight: "700" }}>Terms</Text></Pressable> : (
            <Pressable onPress={() => router.push("/privacy")}><Text style={{ color: colors.forest, fontWeight: "700" }}>Privacy</Text></Pressable>
          )}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function Heading({ children }: { children: string }) {
  return <Text style={{ fontFamily: serif, fontSize: 24, lineHeight: 28, color: colors.ink }}>{children}</Text>;
}

const lede = { fontSize: 18, lineHeight: 26, color: colors.ink };
const body = { lineHeight: 22, color: colors.ink };
