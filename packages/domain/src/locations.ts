const MAX_TOWNS = 12;

const STATE_CODES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO",
  connecticut: "CT", delaware: "DE", "district of columbia": "DC", florida: "FL", georgia: "GA",
  hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY",
  louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH",
  "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND",
  ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC",
  "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA",
  washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};

/** Towns a group serves. `city` stays the first town for older records and covers. */
export function groupCities(group: { city?: string | null; cities?: string[] | null }): string[] {
  return normalizeCities(group.city, group.cities);
}

export function locationLabel(group: { city?: string | null; cities?: string[] | null }): string {
  return groupCities(group).join(" · ");
}

export function townName(value: string): string {
  return splitTownState(value).name;
}

export function townState(value: string): string {
  return splitTownState(value).state;
}

export function formatTown(name: string, state?: string | null): string {
  const town = name.trim().replace(/\s+/g, " ");
  const code = stateCode(state ?? "");
  return code ? `${town}, ${code}` : town;
}

export function sameTown(left: string, right: string): boolean {
  if (townName(left).toLowerCase() !== townName(right).toLowerCase()) return false;
  const leftState = townState(left);
  const rightState = townState(right);
  return !leftState || !rightState || leftState === rightState;
}

export function stateCode(value: string): string {
  const trimmed = value.trim();
  if (/^[A-Za-z]{2}$/.test(trimmed)) return trimmed.toUpperCase();
  return STATE_CODES[trimmed.toLowerCase()] ?? "";
}

export function normalizeCities(city?: string | null, cities?: string[] | null): string[] {
  const source = cities?.length ? cities.flatMap((item) => splitTowns(item)) : splitTowns(city ?? "");
  const seen = new Set<string>();
  const towns: string[] = [];
  for (const value of source) {
    const town = value.trim().replace(/\s+/g, " ");
    if (townName(town).length < 2) continue;
    const key = `${townName(town).toLowerCase()}|${townState(town)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    towns.push(town);
    if (towns.length === MAX_TOWNS) break;
  }
  return towns;
}

function splitTownState(value: string): { name: string; state: string } {
  const trimmed = value.trim().replace(/\s+/g, " ");
  const match = /^(.*),\s*([A-Za-z]{2}|[A-Za-z][A-Za-z .]+)$/.exec(trimmed);
  if (!match) return { name: trimmed, state: "" };
  const state = stateCode(match[2]);
  if (!state) return { name: trimmed, state: "" };
  return { name: match[1].trim(), state };
}

function splitTowns(value: string): string[] {
  const parts = value.split(/[,;]/).map((item) => item.trim()).filter(Boolean);
  const towns: string[] = [];
  for (const part of parts) {
    const state = stateCode(part);
    if (state && towns.length) {
      const previous = towns[towns.length - 1];
      towns[towns.length - 1] = townState(previous) ? previous : `${townName(previous)}, ${state}`;
      continue;
    }
    towns.push(part);
  }
  return towns;
}
