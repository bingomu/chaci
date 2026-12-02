import { makeSite, originPattern } from "./site-access";
import { findSite, isSiteActive } from "../../src/lib/chaci/match-site";
import type { ChaciStore } from "../../src/lib/chaci/types";
import { readStore, writeStore } from "./storage";

const hostnameEl = document.querySelector<HTMLElement>("#hostname")!;
const statusEl = document.querySelector<HTMLElement>("#site-status")!;
const toggleEl = document.querySelector<HTMLButtonElement>("#toggle-site")!;
const pinEl = document.querySelector<HTMLButtonElement>("#pin-toggle")!;
const noticeEl = document.querySelector<HTMLElement>("#notice")!;
const readyEl = document.querySelector<HTMLElement>("#ready-dot")!;

let tabId: number | undefined;
let host = "";
let pageUrl: URL | null = null;
let currentStore: ChaciStore | null = null;
let currentActive = false;
let busy = false;

function showNotice(message = "") {
  noticeEl.hidden = !message;
  noticeEl.textContent = message;
}

async function render() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab.id;
  try {
    const parsed = new URL(tab.url ?? "");
    pageUrl = ["http:", "https:"].includes(parsed.protocol) ? parsed : null;
    host = pageUrl ? pageUrl.hostname : "";
  } catch {
    pageUrl = null;
    host = "";
  }
  hostnameEl.textContent = host || "此页面不支持";
  const store = await readStore();
  currentStore = store;
  const active = Boolean(
    pageUrl &&
    isSiteActive(store, host, pageUrl.protocol) &&
    (await chrome.permissions.contains({ origins: [originPattern(pageUrl)] })),
  );
  currentActive = active;
  statusEl.textContent = active ? "已启用" : "未启用";
  statusEl.classList.toggle("active", active);
  toggleEl.textContent = active ? "在此站点停用" : "在此站点启用";
  toggleEl.classList.toggle("active", active);
  toggleEl.disabled = !host;
  pinEl.classList.toggle("active", store.settings.pinBarEnabled);
  pinEl.setAttribute("aria-checked", String(store.settings.pinBarEnabled));
  readyEl.classList.toggle("active", active);
}

toggleEl.addEventListener("click", async () => {
  showNotice();
  if (!host || tabId === undefined || !pageUrl || !currentStore) return;
  if (busy) return;
  busy = true;
  const active = currentActive;
  const site = findSite(currentStore.sites, host, pageUrl.protocol) ?? makeSite(pageUrl, "other");
  toggleEl.disabled = true;
  try {
    // Chrome may close this popup while its native permission sheet is open.
    // The worker receives the click's user gesture and owns the full transaction.
    const result = await chrome.runtime.sendMessage({
      type: "CHACI_TOGGLE_CURRENT_SITE",
      origin: originPattern(pageUrl),
      site,
      enabled: !active,
    });
    if (!result?.ok) showNotice(result?.error || "未获得当前站点权限，插词没有启用。");
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "站点操作失败，请重试");
  } finally {
    busy = false;
    await render();
  }
});

function refreshPopup() {
  if (!busy) void render();
}
chrome.permissions.onRemoved.addListener(refreshPopup);
chrome.permissions.onAdded.addListener(refreshPopup);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.chaciStore) refreshPopup();
});
document.querySelector("#popup-version")!.textContent = "v" + chrome.runtime.getManifest().version;

pinEl.addEventListener("click", async () => {
  const store = await readStore();
  store.settings.pinBarEnabled = !store.settings.pinBarEnabled;
  await writeStore(store);
  await render();
});

document
  .querySelector("#open-options")
  ?.addEventListener("click", () => chrome.runtime.openOptionsPage());
render().catch((error) => showNotice(error instanceof Error ? error.message : "无法读取当前页面"));
