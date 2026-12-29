import { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { colors } from "@/components/ui";
import { apiBase, getToken } from "@/lib/api";

export function BusinessLogo({
  name,
  logoUrl,
  size = 48,
  radius = 14,
  light = false,
}: {
  name: string;
  logoUrl?: string | null;
  size?: number;
  radius?: number;
  light?: boolean;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!logoUrl) {
      setSrc(null);
      return;
    }
    void loadLogo(logoUrl).then((value) => {
      if (!cancelled) setSrc(value);
    });
    return () => {
      cancelled = true;
    };
  }, [logoUrl]);

  return (
    <View style={{ width: size, height: size, borderRadius: radius, overflow: "hidden", backgroundColor: light ? "#ffffff" : colors.forest, alignItems: "center", justifyContent: "center" }}>
      {src ? (
        <Image source={{ uri: src }} style={{ width: size, height: size }} resizeMode="cover" accessibilityLabel={`${name} logo`} />
      ) : (
        <Text style={{ color: light ? colors.ink : "#ffffff", fontWeight: "700", fontSize: size > 56 ? 20 : 16 }}>{initials(name)}</Text>
      )}
    </View>
  );
}

async function loadLogo(path: string) {
  const token = await getToken();
  const response = await fetch(`${apiBase()}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!response.ok) return null;
  const mime = response.headers.get("content-type") || "image/jpeg";
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return `data:${mime};base64,${btoa(binary)}`;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "B";
}
