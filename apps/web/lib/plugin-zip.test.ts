import { describe, expect, it } from "vitest";
import { packPluginZip } from "./plugin-zip";

describe("chrome plugin zip", () => {
  it("packs the installable plugin files", async () => {
    const zip = await packPluginZip();
    const text = zip.toString("utf8");
    expect(zip.subarray(0, 2).toString()).toBe("PK");
    expect(text).toContain("posternia-group-capture/manifest.json");
    expect(text).toContain("posternia-group-capture/popup.html");
    expect(text).toContain("posternia-group-capture/INSTALL.txt");
    expect(text).toContain("Load unpacked");
    expect(text).toContain("[hidden] { display: none !important; }");
    expect(text).toContain("\"version\": \"1.0.3\"");
    expect(text).toContain("rules from the admins");
    expect(text).toContain("/about");
    expect(text).not.toContain("Visible page text:");
  });
});
