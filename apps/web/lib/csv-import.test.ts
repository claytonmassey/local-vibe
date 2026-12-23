import { describe, expect, it } from "vitest";
import { parseGroupCsv, sampleGroupCsv } from "./csv-import";

describe("group CSV import", () => {
  it("reads the sample directory columns", () => {
    const parsed = parseGroupCsv(sampleGroupCsv());
    expect(parsed.preview.accepted).toBe(1);
    expect(parsed.accepted[0]).toMatchObject({
      name: "Magnolia Makers",
      url: "https://www.facebook.com/groups/magnolia-makers",
      city: "Magnolia",
      county: "Montgomery",
      zips: "77354, 77355",
      memberCount: "1200",
      promotion: "conditional",
      privacy: "private",
    });
  });

  it("accepts short headers and a quoted member count", () => {
    const parsed = parseGroupCsv([
      "name,url,town,members",
      "Old Magnolia,https://www.facebook.com/groups/oldmagnolia/about,Magnolia,\"9,700\"",
    ].join("\n"));
    expect(parsed.accepted[0]?.url).toBe("https://www.facebook.com/groups/oldmagnolia");
    expect(parsed.accepted[0]?.memberCount).toBe("9700");
  });

  it("keeps several towns in the city column", () => {
    const parsed = parseGroupCsv([
      "Group Name,Facebook Group URL,City",
      "North County,https://www.facebook.com/groups/north-county,\"Oceanside, Carlsbad\"",
    ].join("\n"));
    expect(parsed.accepted[0]?.city).toBe("Oceanside, Carlsbad");
  });

  it("keeps a bad row out of the accepted list", () => {
    const parsed = parseGroupCsv([
      "Group Name,Facebook Group URL,City",
      "Good Group,https://www.facebook.com/groups/good-group,Magnolia",
      "Bad,https://example.com/groups/nope,Magnolia",
    ].join("\n"));
    expect(parsed.preview.accepted).toBe(1);
    expect(parsed.preview.issues[0]?.row).toBe(3);
  });
});
