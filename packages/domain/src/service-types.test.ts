import { describe, expect, it } from "vitest";
import { displayCategories, joinCategories, joinServiceTypes, parseCategories, parseServiceTypes, serializeServiceTypes } from "./service-types";

describe("service types", () => {
  it("turns listed services into unique stored types", () => {
    expect(parseServiceTypes("Family sessions\nBrand portraits\nfamily sessions")).toEqual(["Family sessions", "Brand portraits"]);
    expect(parseServiceTypes(["Headshots", "  Headshots  ", "Brand portraits"])).toEqual(["Headshots", "Brand portraits"]);
    expect(joinServiceTypes(["Family sessions", "Brand portraits"])).toBe("Family sessions\nBrand portraits");
    expect(parseServiceTypes(serializeServiceTypes("Logo sessions, Tab portraits"))).toEqual(["Logo sessions", "Tab portraits"]);
  });

  it("turns listed categories into unique stored types", () => {
    expect(parseCategories("Photography, Portraits, photography")).toEqual(["Photography", "Portraits"]);
    expect(joinCategories(["Photography", "Portraits"])).toBe("Photography, Portraits");
    expect(displayCategories(["Photography", "Portraits"])).toBe("Photography · Portraits");
  });
});
