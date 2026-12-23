import { describe, expect, it } from "vitest";
import { groupCities, locationLabel, normalizeCities } from "./locations";

describe("group locations", () => {
  it("keeps a single town and accepts several towns", () => {
    expect(normalizeCities("Magnolia")).toEqual(["Magnolia"]);
    expect(normalizeCities("Magnolia, Tomball; The Woodlands")).toEqual(["Magnolia", "Tomball", "The Woodlands"]);
    expect(normalizeCities("Magnolia, TX, Tomball, Texas")).toEqual(["Magnolia, TX", "Tomball, TX"]);
    expect(normalizeCities("Magnolia", ["Tomball", "magnolia", "Conroe"])).toEqual(["Tomball", "magnolia", "Conroe"]);
  });

  it("falls back to the saved city when a group has no town list", () => {
    expect(groupCities({ city: "Oceanside" })).toEqual(["Oceanside"]);
    expect(locationLabel({ city: "Oceanside", cities: ["Oceanside", "Carlsbad"] })).toBe("Oceanside · Carlsbad");
  });
});
