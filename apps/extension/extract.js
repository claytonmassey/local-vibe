(function (root) {
  function facebookGroupUrl(raw) {
    const trimmed = String(raw || "").trim();
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsed;
    try {
      parsed = new URL(withScheme);
    } catch {
      return null;
    }
    const host = parsed.hostname.replace(/^(www|m|mbasic|web)\./, "").toLowerCase();
    if (host !== "facebook.com" && host !== "fb.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts[0]?.toLowerCase() !== "groups" || !parts[1]) return null;
    let slug;
    try {
      slug = decodeURIComponent(parts[1]).replace(/\/+$/, "");
    } catch {
      return null;
    }
    if (!/^[A-Za-z0-9._-]+$/.test(slug) || /^(feed|discover|joins|create|search)$/i.test(slug)) return null;
    return `https://www.facebook.com/groups/${slug}`;
  }

  function cleanName(raw) {
    const name = String(raw || "").replace(/\s+/g, " ").replace(/\s*[|–—-]\s*Facebook\s*$/i, "").replace(/^\(\d+\+?\)\s*/, "").trim();
    if (name.length < 2 || /^(facebook|error|log in|login|log in to facebook|log into facebook)$/i.test(name)) return "";
    return name.slice(0, 120);
  }

  function cleanAbout(raw) {
    let text = String(raw || "").replace(/\s+/g, " ").replace(/See posts, photos and more on Facebook\.?/gi, "").trim();
    if (text.length < 12 || /log in to facebook|scan the qr code|create new account/i.test(text)) return "";
    if (text.length > 500) text = `${text.slice(0, 497).trimEnd()}…`;
    return text;
  }

  function memberCountFrom(text) {
    const match = String(text || "").match(/([\d,.]+)\s*([KMB])?\s+members\b/i);
    if (!match) return "";
    const base = Number(match[1].replace(/,/g, ""));
    if (!Number.isFinite(base)) return "";
    const factor = match[2] ? { k: 1_000, m: 1_000_000, b: 1_000_000_000 }[match[2].toLowerCase()] : 1;
    const count = Math.round(base * factor);
    return Number.isSafeInteger(count) && count >= 0 ? String(count) : "";
  }

  function privacyFrom(text) {
    if (/\bprivate group\b/i.test(text)) return "private";
    if (/\bpublic group\b/i.test(text)) return "public";
    return "unknown";
  }

  function linesOf(text) {
    return String(text || "").split(/\n+/).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  }

  function sectionAfter(text, heading, stop) {
    const lines = linesOf(text);
    const start = lines.findIndex((line) => heading.test(line));
    if (start < 0) return "";
    const collected = [];
    for (const line of lines.slice(start + 1)) {
      if (stop.test(line)) break;
      collected.push(line.replace(/^\d+[\).\:-]\s*/, ""));
    }
    return collected.join(" ").replace(/\s+/g, " ").trim();
  }

  function aboutFrom(text, fallback) {
    const section = sectionAfter(
      text,
      /^(about this group|about)$/i,
      /^(rules from the admins|group rules|admin rules|members|activity|privacy|featured|discussion|events|media)$/i,
    );
    return cleanAbout(section) || cleanAbout(fallback);
  }

  function rulesFrom(text, selected) {
    const chosen = String(selected || "").replace(/\s+/g, " ").trim();
    if (chosen.length >= 8) return chosen.slice(0, 2000);
    const source = String(text || "");
    const section = sectionAfter(
      source,
      /^(rules from the admins|group rules|admin rules|rules)$/i,
      /^(about this group|about|members|activity|privacy|featured|discussion|events|media)$/i,
    );
    if (section.length >= 8) return section.slice(0, 2000);
    const block = source.match(/(?:rules from the admins|group rules|admin rules)\s*[:\-]?\s*([\s\S]{8,1800}?)(?:about this group|members|activity|featured|privacy|$)/i);
    return (block?.[1] || "").replace(/\s+/g, " ").trim().slice(0, 2000);
  }

  function cityFrom(text) {
    const match = String(text || "").match(/\b([A-Z][A-Za-z.'’]+(?:[ -][A-Z][A-Za-z.'’]+){0,3}),?\s+(?:TX|Texas)\b/);
    return match ? match[1].trim().slice(0, 80) : "";
  }

  function extractGroupCapture(input) {
    const url = facebookGroupUrl(input.href || input.url || "");
    const text = String(input.text || "");
    const name = cleanName(input.ogTitle || input.title || "");
    const about = aboutFrom(text, input.ogDescription || input.description || "");
    return {
      url: url || "",
      name,
      city: cityFrom(`${name} ${about} ${text}`),
      about,
      rules: rulesFrom(text, input.selectedText),
      notes: "",
      memberCount: memberCountFrom(text),
      privacy: privacyFrom(text),
      image: String(input.ogImage || "").trim(),
      pageText: text.replace(/\s+/g, " ").trim().slice(0, 1000),
    };
  }

  root.PosterniaExtract = { facebookGroupUrl, extractGroupCapture, memberCountFrom, privacyFrom, cleanName, aboutFrom, rulesFrom };
})(globalThis);
