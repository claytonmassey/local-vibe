import { haversineMiles } from "./distance";
import { groupCities, townName, townState } from "./locations";

export type TownPoint = { lat: number; lng: number };

export const RADIUS_MILES = [5, 10, 15, 25, 50] as const;
export const DEFAULT_RADIUS_MILES = 25;
export const FOUNDING_TOWNS = [
  "Magnolia",
  "Old Magnolia",
  "Montgomery",
  "The Woodlands",
  "Tomball",
  "Conroe",
  "Willis",
  "Waller",
  "Spring",
  "Klein",
  "Cypress",
  "Hockley",
  "Hempstead",
  "Houston",
] as const;

/** Approximate town centroids for the founding area. Not surveyed boundaries. */
const TOWN_POINTS: Record<string, TownPoint> = {
  magnolia: { lat: 30.2094, lng: -95.7508 },
  "old magnolia": { lat: 30.2094, lng: -95.7508 },
  montgomery: { lat: 30.3883, lng: -95.6963 },
  "the woodlands": { lat: 30.1658, lng: -95.4613 },
  woodlands: { lat: 30.1658, lng: -95.4613 },
  tomball: { lat: 30.0972, lng: -95.6161 },
  conroe: { lat: 30.3119, lng: -95.4561 },
  willis: { lat: 30.4252, lng: -95.4799 },
  waller: { lat: 30.0566, lng: -95.9269 },
  spring: { lat: 30.0799, lng: -95.4172 },
  klein: { lat: 30.0213, lng: -95.5163 },
  cypress: { lat: 29.9691, lng: -95.6972 },
  hockley: { lat: 30.0277, lng: -95.8416 },
  hempstead: { lat: 30.0974, lng: -96.0783 },
  houston: { lat: 29.7604, lng: -95.3698 },
  "montgomery county": { lat: 30.3213, lng: -95.4778 },
  "harris county": { lat: 29.857, lng: -95.393 },
  "harris/montgomery": { lat: 30.08, lng: -95.45 },
  "greater houston": { lat: 29.7604, lng: -95.3698 },
  "tomball/spring": { lat: 30.088, lng: -95.516 },
};

export function townPoint(value: string): TownPoint | null {
  const points = townPoints(value);
  return points[0] ?? null;
}

export function townPoints(value: string): TownPoint[] {
  const raw = value.trim();
  if (!raw) return [];
  const direct = lookupPoint(raw);
  if (direct) return [direct];
  const parts = raw.split(/[\/·|]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1) {
    return parts.flatMap((part) => {
      const point = lookupPoint(part);
      return point ? [point] : [];
    });
  }
  return [];
}

export function milesBetweenTowns(from: string, to: string): number | null {
  const origin = townPoint(from);
  const points = townPoints(to);
  if (!origin || points.length === 0) return null;
  return Math.min(...points.map((point) => haversineMiles(origin, point)));
}

export function groupDistanceMiles(origin: string | TownPoint, group: { city?: string | null; cities?: string[] | null }): number | null {
  const from = typeof origin === "string" ? townPoint(origin) : origin;
  if (!from) return null;
  const points = groupCities(group).flatMap((town) => townPoints(town));
  if (points.length === 0) return null;
  return Math.min(...points.map((point) => haversineMiles(from, point)));
}

export function groupWithinRadius(
  origin: string | TownPoint,
  group: { city?: string | null; cities?: string[] | null },
  radiusMiles: number,
): boolean {
  const miles = groupDistanceMiles(origin, group);
  return miles != null && miles <= radiusMiles;
}

export function parseRadiusMiles(value: string | undefined): number | null {
  if (!value || value === "any") return null;
  const miles = Number(value);
  return RADIUS_MILES.includes(miles as (typeof RADIUS_MILES)[number]) ? miles : null;
}

export function nearbyTownLabels(
  origin: string | TownPoint,
  towns: string[],
  limit = 8,
  maxMiles: number | null = null,
): Array<{ town: string; miles: number }> {
  const from = typeof origin === "string" ? townPoint(origin) : origin;
  if (!from) return [];
  const seen = new Set<string>();
  const rows: Array<{ town: string; miles: number }> = [];
  for (const town of towns) {
    const label = townName(town);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    const miles = groupDistanceMiles(from, { city: town });
    if (miles == null) continue;
    if (maxMiles != null && miles > maxMiles) continue;
    seen.add(key);
    rows.push({ town: label, miles });
  }
  return rows.sort((left, right) => left.miles - right.miles || left.town.localeCompare(right.town)).slice(0, limit);
}

export function townsWithinRadius(
  origin: string | TownPoint,
  radiusMiles: number,
  towns: readonly string[] = FOUNDING_TOWNS,
): Array<{ town: string; miles: number }> {
  return nearbyTownLabels(origin, [...towns], towns.length, radiusMiles).filter((item) => item.miles > 0);
}

function lookupPoint(value: string): TownPoint | null {
  const name = townName(value).toLowerCase();
  const state = townState(value);
  if (state && state !== "TX") return null;
  return TOWN_POINTS[name] ?? TOWN_POINTS[value.trim().toLowerCase()] ?? null;
}
