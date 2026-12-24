import { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { apiBase } from "@/lib/api";
import { serif } from "@/components/ui";

const PALETTES = [
  ["#111111", "#e5e5e5"],
  ["#525252", "#ffffff"],
  ["#404040", "#f4f4f5"],
  ["#525252", "#ffffff"],
  ["#000000", "#e5e5e5"],
] as const;

export function GroupThumb({ name, city, image, size = 56, round = false }: { name: string; city: string; image?: string; size?: number; round?: boolean }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const uri = image ? (image.startsWith("http") ? image : `${apiBase()}${image}`) : "";
  useEffect(() => {
    if (!uri) {
      setPhoto(null);
      return;
    }
    let cancel = false;
    fetch(uri).then((response) => {
      const type = response.headers.get("content-type") || "";
      if (!cancel && response.ok && type.startsWith("image/") && !type.includes("svg")) setPhoto(uri);
      else if (!cancel) setPhoto(null);
    }).catch(() => {
      if (!cancel) setPhoto(null);
    });
    return () => { cancel = true; };
  }, [uri]);
  const [ground, ink] = PALETTES[hash(name + city) % PALETTES.length];
  return (
    <View style={{ width: size, height: size, borderRadius: round ? size / 2 : 14, overflow: "hidden", backgroundColor: ground, alignItems: "center", justifyContent: "center" }}>
      {photo ? <Image source={{ uri: photo }} style={{ width: size, height: size }} /> : (
        <Text style={{ fontFamily: serif, fontSize: size * 0.34, color: ink }}>{initials(name)}</Text>
      )}
    </View>
  );
}

function initials(name: string) {
  return name.split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
}

function hash(value: string) {
  let total = 0;
  for (const char of value) total = (total + char.charCodeAt(0) * 17) % 997;
  return total;
}
