const MAX_TOWNS = 12;

/** Towns a group serves. `city` stays the first town for older records and covers. */
export function groupCities(group: { city?: string | null; cities?: string[] | null }): string[] {
  return normalizeCities(group.city, group.cities);
}

export function locationLabel(group: { city?: string | null; cities?: string[] | null }): string {
  return groupCities(group).join(" · ");
}

export function normalizeCities(city?: string | null, cities?: string[] | null): string[] {
  const source = cities?.length ? cities : splitTowns(city ?? "");
  const seen = new Set<string>();
  const towns: string[] = [];
  for (const value of source) {
    const town = value.trim().replace(/\s+/g, " ");
    if (town.length < 2) continue;
    const key = town.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    towns.push(town);
    if (towns.length === MAX_TOWNS) break;
  }
  return towns;
}

function splitTowns(value: string): string[] {
  return value.split(/[,;]/).map((item) => item.trim()).filter(Boolean);
}
