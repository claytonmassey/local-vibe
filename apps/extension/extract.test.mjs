import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const context = { URL, globalThis: {} };
context.globalThis = context;
vm.runInNewContext(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "extract.js"), "utf8"), context);
const extract = context.PosterniaExtract;

test("canonicalizes a Facebook group URL and reads listing fields from the open page", () => {
  const captured = extract.extractGroupCapture({
    href: "https://www.facebook.com/groups/magnolia-makers/about",
    title: "(20+) Magnolia Makers | Facebook",
    ogTitle: "Magnolia Makers | Facebook",
    ogDescription: "A public group for makers in Magnolia, Texas. See posts, photos and more on Facebook.",
    text: "Magnolia Makers Public group 2.4K members Group rules Business posts on Thursday with admin approval. Members 2,400",
    selectedText: "",
  });
  assert.equal(captured.url, "https://www.facebook.com/groups/magnolia-makers");
  assert.equal(captured.name, "Magnolia Makers");
  assert.equal(captured.city, "Magnolia");
  assert.equal(captured.memberCount, "2400");
  assert.equal(captured.privacy, "public");
  assert.match(captured.rules, /Thursday/);
});

test("uses selected text as the rules excerpt", () => {
  const captured = extract.extractGroupCapture({
    href: "https://web.facebook.com/groups/123456789",
    ogTitle: "Private Clay Group",
    text: "Private group 88 members",
    selectedText: "No business posts without admin approval.",
  });
  assert.equal(captured.url, "https://www.facebook.com/groups/123456789");
  assert.equal(captured.privacy, "private");
  assert.equal(captured.memberCount, "88");
  assert.equal(captured.rules, "No business posts without admin approval.");
});

test("reads About and Rules from the admins on a Facebook about page", () => {
  const captured = extract.extractGroupCapture({
    href: "https://www.facebook.com/groups/magnolia-makers/about",
    ogTitle: "Magnolia Makers",
    text: [
      "Magnolia Makers",
      "Public group",
      "2.4K members",
      "About this group",
      "A public group for makers in Magnolia, Texas.",
      "Rules from the admins",
      "1 Be kind and courteous",
      "2 Business posts on Thursday with admin approval",
      "3 No spam",
      "Members",
      "2,400",
    ].join("\n"),
    selectedText: "",
  });
  assert.match(captured.about, /makers in Magnolia/);
  assert.match(captured.rules, /Thursday/);
  assert.match(captured.rules, /No spam/);
});
