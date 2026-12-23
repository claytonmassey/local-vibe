import * as SecureStore from "expo-secure-store";
import { createClient } from "@marketmap/api-client";

const KEY = "mm_token";

const LIVE_API = "https://local-vibe-one.vercel.app";

export function apiBase(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured;
  return __DEV__ ? "http://localhost:3010" : LIVE_API;
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export async function saveToken(token: string | null): Promise<void> {
  if (!token) await SecureStore.deleteItemAsync(KEY);
  else await SecureStore.setItemAsync(KEY, token);
}

export const api = createClient({ baseUrl: apiBase(), getToken });
