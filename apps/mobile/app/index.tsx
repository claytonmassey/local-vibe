import { useState } from "react";
import { Redirect, router } from "expo-router";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Appear, Button, colors, Field, Flow, Screen, serif, Status } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function SignInScreen() {
  const { ready, me, signIn, signUp } = useSession();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const signingUp = mode === "signup";

  if (!ready) return <Screen><Status loading skeleton="form" /></Screen>;
  if (me) return <Redirect href="/(tabs)" />;

  async function submit() {
    if (signingUp && password !== confirm) {
      setError("Those passwords do not match.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const session = signingUp
        ? await signUp(name.trim(), email.trim(), password)
        : await signIn(email.trim(), password);
      router.replace(session.needsOnboarding ? "/onboarding" : "/(tabs)");
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      setError(/fetch failed|network request failed/i.test(message) ? "Could not reach Posternia. Check the connection and try again." : message || "The API did not answer. Start the web app, then try again.");
    } finally {
      setPending(false);
    }
  }

  function switchMode() {
    setMode(signingUp ? "signin" : "signup");
    setError(null);
    setPassword("");
    setConfirm("");
  }

  const readyToSubmit = email.includes("@") && password.length >= (signingUp ? 8 : 1) && (!signingUp || name.trim().length > 0);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24 }} keyboardShouldPersistTaps="handled">
            <Flow style={{ gap: 22 }}>
            <View style={{ alignItems: "center", gap: 10 }}>
              <Image source={require("../assets/icon.png")} style={{ width: 72, height: 72, borderRadius: 20 }} />
              <Text style={{ fontSize: 28, letterSpacing: -0.6, color: colors.ink }}>
                <Text style={{ fontFamily: serif, fontWeight: "600" }}>Postern</Text>
                <Text style={{ color: colors.forest, fontWeight: "700" }}>ia</Text>
              </Text>
              <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 21, textAlign: "center", maxWidth: 280 }}>A researched window, a draft you can edit, and a post you publish yourself.</Text>
            </View>

            <Appear initial={false} replayKey={mode} style={{ backgroundColor: colors.paper, borderRadius: 24, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.line }}>
              <View style={{ gap: 4, marginBottom: 4 }}>
                <Text style={{ color: colors.olive, letterSpacing: 1.3, fontSize: 11, fontWeight: "700" }}>{signingUp ? "CREATE ACCOUNT" : "WELCOME BACK"}</Text>
                <Text style={{ fontFamily: serif, fontSize: 30, lineHeight: 34, color: colors.ink }}>{signingUp ? "Create your account" : "Sign in"}</Text>
              </View>
              {signingUp ? <Field label="Name" value={name} onChangeText={setName} placeholder="Your name" autoComplete="name" textContentType="name" /> : null}
              <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" placeholder="you@studio.com" />
              <Field label="Password" value={password} onChangeText={setPassword} reveal secureTextEntry autoComplete={signingUp ? "new-password" : "password"} textContentType={signingUp ? "newPassword" : "password"} placeholder={signingUp ? "At least 8 characters" : "Password"} />
              {signingUp ? <Field label="Confirm password" value={confirm} onChangeText={setConfirm} reveal secureTextEntry textContentType="newPassword" placeholder="Repeat the password" /> : null}
              {error ? <Text accessibilityRole="alert" style={{ color: colors.clay, lineHeight: 20 }}>{error}</Text> : null}
              <Button label={pending ? "Please wait…" : signingUp ? "Create account" : "Sign in"} disabled={pending || !readyToSubmit} onPress={submit} />
            </Appear>

            <Pressable accessibilityRole="button" disabled={pending} onPress={switchMode} style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }}>
              <Text style={{ color: colors.muted, fontSize: 15 }}>
                {signingUp ? "Already have an account? " : "New to Posternia? "}
                <Text style={{ color: colors.forest, fontWeight: "700" }}>{signingUp ? "Sign in" : "Create an account"}</Text>
              </Text>
            </Pressable>
            </Flow>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}
