import { formatTown, stateCode, townPoint, type TownPoint } from "@marketmap/domain";
import { ApiError } from "./errors";

export type TownMatch = { name: string; state: string; label: string; lat?: number; lng?: number };

const cache = new Map<string, { at: number; items: TownMatch[] }>();
const pointCache = new Map<string, { at: number; point: TownPoint | null }>();
const CACHE_MS = 10 * 60 * 1000;

export async function searchTowns(query: string): Promise<TownMatch[]> {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < 2) return [];
  const cached = cache.get(q.toLowerCase());
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.items;

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "en");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: { accept: "application/json", "user-agent": "Posternia town search" },
    });
    if (!response.ok) throw new ApiError(502, "town_lookup_failed", "Town search is unavailable right now.");
    const payload = await response.json() as { features?: Array<{ properties?: Record<string, string>; geometry?: { coordinates?: number[] } }> };
    const seen = new Set<string>();
    const items: TownMatch[] = [];
    for (const feature of payload.features ?? []) {
      const props = feature.properties ?? {};
      if ((props.countrycode ?? "").toUpperCase() !== "US") continue;
      const kind = `${props.osm_value ?? ""} ${props.type ?? ""}`.toLowerCase();
      if (!/(city|town|village|hamlet|municipality)/.test(kind)) continue;
      const name = (props.name ?? "").trim();
      const state = stateCode(props.state ?? "");
      if (name.length < 2 || !state) continue;
      const label = formatTown(name, state);
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const [lng, lat] = feature.geometry?.coordinates ?? [];
      items.push({
        name,
        state,
        label,
        ...(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {}),
      });
    }
    cache.set(q.toLowerCase(), { at: Date.now(), items });
    return items;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "town_lookup_failed", "Town search is unavailable right now.");
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupTownPoint(town: string): Promise<TownPoint | null> {
  const local = townPoint(town);
  if (local) return local;
  const q = town.trim();
  if (q.length < 2) return null;
  const cached = pointCache.get(q.toLowerCase());
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.point;
  try {
    const items = await searchTowns(q);
    const match = items.find((item) => item.lat != null && item.lng != null) ?? items[0];
    const point = match?.lat != null && match.lng != null ? { lat: match.lat, lng: match.lng } : null;
    pointCache.set(q.toLowerCase(), { at: Date.now(), point });
    return point;
  } catch {
    pointCache.set(q.toLowerCase(), { at: Date.now(), point: null });
    return null;
  }
}
