function meta(name) {
  const node = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
  return node?.getAttribute("content") || "";
}

function visibleText() {
  return document.body?.innerText || "";
}

function htmlText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "\n")
    .replace(/<style[\s\S]*?<\/style>/gi, "\n")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

async function aboutPageText(groupUrl) {
  if (!groupUrl) return "";
  try {
    const response = await fetch(`${groupUrl}/about`, { credentials: "include" });
    if (!response.ok) return "";
    return htmlText(await response.text());
  } catch {
    return "";
  }
}

async function pageSnapshot() {
  const input = {
    href: location.href,
    title: document.title,
    ogTitle: meta("og:title"),
    ogDescription: meta("og:description") || meta("description"),
    ogImage: meta("og:image") || meta("og:image:secure_url"),
    text: visibleText(),
    selectedText: String(getSelection()?.toString() || ""),
  };
  let captured = PosterniaExtract.extractGroupCapture(input);
  if (!captured.rules || !captured.about) {
    const extra = await aboutPageText(captured.url);
    if (extra) {
      const fromAbout = PosterniaExtract.extractGroupCapture({
        ...input,
        href: captured.url || input.href,
        text: `${input.text}\n${extra}`,
      });
      captured = {
        ...captured,
        about: captured.about || fromAbout.about,
        rules: captured.rules || fromAbout.rules,
        city: captured.city || fromAbout.city,
        memberCount: captured.memberCount || fromAbout.memberCount,
        privacy: captured.privacy !== "unknown" ? captured.privacy : fromAbout.privacy,
      };
    }
  }
  return captured;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "extract-group") return;
  pageSnapshot().then(sendResponse).catch(() => sendResponse(null));
  return true;
});
