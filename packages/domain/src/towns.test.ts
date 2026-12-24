import { describe, expect, it } from "vitest";
import { groupDistanceMiles, groupWithinRadius, milesBetweenTowns, parseRadiusMiles, townPoint, townsWithinRadius } from "./towns";

describe("town radius", () => {
  it("looks up founding-area towns and measures nearby distances", () => {
    expect(townPoint("Magnolia, TX")).toEqual({ lat: 30.2094, lng: -95.7508 });
    expect(milesBetweenTowns("Magnolia", "Tomball")).toBeGreaterThan(8);
    expect(milesBetweenTowns("Magnolia", "Tomball")).toBeLessThan(16);
    expect(milesBetweenTowns("Magnolia", "Houston")).toBeGreaterThan(30);
  });

  it("keeps nearby groups inside a radius and drops farther towns", () => {
    expect(groupWithinRadius("Magnolia", { city: "Tomball" }, 15)).toBe(true);
    expect(groupWithinRadius("Magnolia", { city: "Houston" }, 15)).toBe(false);
    expect(groupWithinRadius("Magnolia", { city: "Houston" }, 50)).toBe(true);
    expect(groupDistanceMiles("Magnolia", { city: "Montgomery County" })).toBeGreaterThan(10);
  });

  it("accepts the listed radius choices", () => {
    expect(parseRadiusMiles("25")).toBe(25);
    expect(parseRadiusMiles("any")).toBeNull();
    expect(parseRadiusMiles("12")).toBeNull();
  });

  it("lists founding towns inside a coverage radius", () => {
    const nearby = townsWithinRadius("Magnolia", 15);
    expect(nearby.some((item) => item.town === "Tomball")).toBe(true);
    expect(nearby.some((item) => item.town === "Houston")).toBe(false);
    expect(nearby.every((item) => item.miles <= 15)).toBe(true);
  });
});
