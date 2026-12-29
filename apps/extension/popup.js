const STAFF = new Set(["publisher", "admin", "super_admin"]);
const statusEl = document.getElementById("status");
const signedOut = document.getElementById("signed-out");
const signedIn = document.getElementById("signed-in");
const form = document.getElementById("capture-form");
const reviewLink = document.getElementById("review-link");

function setStatus(text) {
  statusEl.textContent = text || "";
}

async function stored() {
  return chrome.storage.local.get({ token: "", apiBase: "https://local-vibe-one.vercel.app", email: "" });
}

async function api(path, init = {}) {
  const { token, apiBase } = await stored();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(`${apiBase.replace(/\/$/, "")}${path}`, { ...init, headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || "Request failed.");
  return payload;
}

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function extractFromTab(tab) {
  if (!tab?.id) throw new Error("Open a Facebook group page first.");
  try {
    return await chrome.tabs.sendMessage(tab.id, { type: "extract-group" });
  } catch {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extract.js", "content.js"] });
    return chrome.tabs.sendMessage(tab.id, { type: "extract-group" });
  }
}

function clip(value, max) {
  return String(value || "").trim().slice(0, max);
}

function fillForm(data) {
  document.getElementById("name").value = clip(data.name, 120);
  document.getElementById("url").value = clip(data.url, 400);
  document.getElementById("city").value = clip(data.city, 80);
  document.getElementById("memberCount").value = clip(data.memberCount, 12);
  document.getElementById("privacy").value = data.privacy || "unknown";
  document.getElementById("about").value = clip(data.about, 500);
  document.getElementById("rules").value = clip(data.rules, 2000);
  document.getElementById("notes").value = clip(data.notes, 1000);
  form.dataset.image = data.image || "";
  form.hidden = false;
}

async function showSession() {
  const session = await stored();
  document.getElementById("api-base").value = session.apiBase;
  if (!session.token) {
    signedOut.hidden = false;
    signedIn.hidden = true;
    if (session.email) document.getElementById("email").value = session.email;
    return;
  }
  try {
    const me = await api("/api/v1/me");
    if (!STAFF.has(me.user.role)) {
      await chrome.storage.local.set({ token: "" });
      throw new Error("Publisher or admin access is required.");
    }
    signedOut.hidden = true;
    signedIn.hidden = false;
    document.getElementById("password").value = "";
    document.getElementById("who").textContent = `${me.user.name} · ${me.user.role}`;
  } catch (error) {
    signedOut.hidden = false;
    signedIn.hidden = true;
    setStatus(error instanceof Error ? error.message : "Sign in to continue.");
  }
}

document.getElementById("sign-in").addEventListener("click", async () => {
  setStatus("Signing in…");
  const apiBase = document.getElementById("api-base").value;
  await chrome.storage.local.set({ apiBase });
  try {
    const session = await api("/api/v1/session", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("email").value,
        password: document.getElementById("password").value,
      }),
    });
    await chrome.storage.local.set({ token: session.token, email: session.user?.email || "" });
    document.getElementById("password").value = "";
    setStatus("");
    await showSession();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Could not sign in.");
  }
});

document.getElementById("extract").addEventListener("click", async () => {
  setStatus("Reading the open group page…");
  reviewLink.hidden = true;
  try {
    const tab = await currentTab();
    const data = await extractFromTab(tab);
    if (!data?.url) throw new Error("Open a facebook.com/groups page, then extract.");
    fillForm(data);
    if (!data.name) setStatus("Facebook hid the group name. Enter it before sending.");
    else if (!data.rules) setStatus("Rules were not on this page. Open the group About tab and extract again, or paste the rules before sending.");
    else setStatus("Review the extracted fields before sending.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Could not read that page.");
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus("Sending to Posternia…");
  try {
    const saved = await api("/api/v1/admin/groups/capture", {
      method: "POST",
      body: JSON.stringify({
        url: clip(document.getElementById("url").value, 400),
        name: clip(document.getElementById("name").value, 120),
        city: clip(document.getElementById("city").value, 80),
        memberCount: clip(document.getElementById("memberCount").value, 12),
        privacy: document.getElementById("privacy").value,
        about: clip(document.getElementById("about").value, 500),
        rules: clip(document.getElementById("rules").value, 2000),
        notes: clip(document.getElementById("notes").value, 1000),
        image: form.dataset.image || "",
      }),
    });
    const { apiBase } = await stored();
    reviewLink.href = `${apiBase.replace(/\/$/, "")}/publisher/groups/${saved.id}`;
    reviewLink.hidden = false;
    setStatus(saved.created ? "Saved to the research queue. Rules are still unverified." : "Updated the existing group record. Rules are still unverified.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Could not save that group.");
  }
});

document.getElementById("sign-out").addEventListener("click", async () => {
  try { await api("/api/v1/session", { method: "DELETE" }); } catch { /* token may already be gone */ }
  await chrome.storage.local.set({ token: "" });
  form.hidden = true;
  reviewLink.hidden = true;
  setStatus("");
  await showSession();
});

showSession();
