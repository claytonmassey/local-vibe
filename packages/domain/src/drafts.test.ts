import { describe, expect, it } from "vitest";
import { checkPostAgainstRules } from "./drafts";

describe("checkPostAgainstRules", () => {
  it("flags links and prices when the group removes them", () => {
    const result = checkPostAgainstRules(
      "Book at https://example.com. Price list starts at $40.",
      {
        promotionStatus: "restricted",
        ruleSummary: "Value-first posts only. Direct booking links and price lists are removed.",
      },
    );
    expect(result.allowed).toBe(false);
    expect(result.issues.join(" ")).toMatch(/links/);
    expect(result.issues.join(" ")).toMatch(/prices/);
  });

  it("allows a plain local introduction when the rules do not ban it", () => {
    const result = checkPostAgainstRules(
      "Thankful Thursday for Clay's Hut. We are a photography business in Magnolia.",
      {
        promotionStatus: "confirmed_allowed",
        ruleSummary: "Business posts are welcome on Tuesday and Thursday mornings.",
      },
    );
    expect(result.allowed).toBe(true);
    expect(result.issues).toEqual([]);
  });
});
