import {
  AI_PROVIDER_META,
  discoverAIModels,
  normalizeAIProviderSettings,
  polishPromptWithRemoteAI,
  translateTextWithRemoteAI,
  generateCreativeWithRemoteAI,
  type AIProviderConfig,
  type RemoteAIProviderId,
} from "../../src/lib/chaci/ai-provider";
import { readAIProviderSettings, writeAIProviderSettings } from "./ai-storage";
import { readStore } from "./storage";
import { recordUsageInBackground } from "./snippet-usage";
import {
  creativeSystem,
  creativePayload,
  resolveCreativeContext,
  creativeSiteRule,
} from "../../src/lib/chaci/creative-assistant";
import { findSite, isSiteActive } from "../../src/lib/chaci/match-site";
import { snippetMatchesContext } from "../../src/lib/chaci/match-site";

import type { ChaciStore, Site } from "../../src/lib/chaci/types";
import {
  persistSiteChange,
  type SiteAction,
  requestAccess,
  grantedOrigins,
  siteOrigins,
  originPattern,
} from "./site-access";

const DYNAMIC_ID = "chaci-custom-hosts";

let scriptQueue: Promise<void> = Promise.resolve();
function syncDynamicContentScripts() {
  const next = scriptQueue.catch(() => undefined).then(syncScriptsNow);
  scriptQueue = next;
  return next;
}
let siteWrites: Promise<void> = Promise.resolve();
function applySiteChange(site: Site, action: SiteAction) {
  const next = siteWrites
    .catch(() => undefined)
    .then(async () => {
      await persistSiteChange(site, action);
      await syncDynamicContentScripts();
      if (action === "enable") await refreshOpenSites(siteOrigins(site));
    });
  siteWrites = next;
  return next;
}
async function syncScriptsNow() {
  const store = await readStore();
  const staticMatches = new Set(
    chrome.runtime.getManifest().content_scripts?.flatMap((script) => script.matches ?? []),
  );
  const desired = [
    ...new Set(store.sites.filter((site) => site.enabled).flatMap(siteOrigins)),
  ].filter((origin) => !staticMatches.has(origin));
  const matches = (await grantedOrigins(desired)).sort();
  const [registration] = await chrome.scripting.getRegisteredContentScripts({ ids: [DYNAMIC_ID] });
  if (registration && JSON.stringify(registration.matches?.sort()) === JSON.stringify(matches))
    return;
  if (!matches.length) {
    if (registration) await chrome.scripting.unregisterContentScripts({ ids: [DYNAMIC_ID] });
    return;
  }
  const script = {
    id: DYNAMIC_ID,
    matches,
    js: ["content.js"],
    runAt: "document_idle" as const,
    persistAcrossSessions: true,
  };
  if (registration) await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);
  // A restored tab may already be loaded before a cold-start registration completes.
  await refreshOpenSites(matches.filter((origin) => !registration?.matches?.includes(origin)));
}

async function refreshOpenSites(patterns: string[]) {
  const origins = await grantedOrigins(patterns);
  if (!origins.length) return;
  const tabs = await chrome.tabs.query({ url: origins });
  await Promise.all(
    tabs
      .filter((tab) => tab.id !== undefined)
      .map(async (tab) => {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id! },
            files: ["content.js"],
          });
          await chrome.tabs.sendMessage(tab.id!, { type: "CHACI_ENSURE_READY" }, { frameId: 0 });
        } catch {
          /* A tab may close or navigate during registration. */
        }
      }),
  );
}
chrome.runtime.onInstalled.addListener(() => {
  void syncDynamicContentScripts().catch(console.error);
});
chrome.runtime.onStartup.addListener(() => {
  void syncDynamicContentScripts().catch(console.error);
});
function permissionChanged() {
  void syncDynamicContentScripts().catch(console.error);
  // Existing injected documents also need to stop after a browser-side revocation.
  void chrome.storage.local.set({ chaciPermissionRevision: crypto.randomUUID() });
}
chrome.permissions.onRemoved.addListener(permissionChanged);
chrome.permissions.onAdded.addListener(permissionChanged);
chrome.storage.onChanged.addListener((changes, area) => {
  const update = changes.chaciStore as { oldValue?: ChaciStore; newValue?: ChaciStore } | undefined;
  if (
    area === "local" &&
    update &&
    (JSON.stringify(update.oldValue?.sites) !== JSON.stringify(update.newValue?.sites) ||
      JSON.stringify(update.oldValue?.extraHosts) !== JSON.stringify(update.newValue?.extraHosts))
  )
    void syncDynamicContentScripts().catch(console.error);
});

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : "AI 请求失败，请重试";
  if (/ISO-8859-1|headers.*RequestInit/i.test(message)) {
    return "请求头包含浏览器无法发送的字符；请将应用名称改为英文后重试";
  }
  return message;
}

async function handleAIMessage(message: {
  type?: string;
  provider?: RemoteAIProviderId;
  config?: AIProviderConfig;
  text?: string;
}) {
  if (message.type === "CHACI_AI_DISCOVER_MODELS") {
    if (!message.provider || !message.config) throw new Error("缺少 AI 提供方配置");
    return {
      ok: true,
      ...(await discoverAIModels(message.provider, message.config)),
    };
  }
  if (message.type === "CHACI_AI_TEST") {
    if (!message.provider || !message.config) throw new Error("缺少 AI 提供方配置");
    const { outputLanguage } = await readAIProviderSettings();
    const startedAt = performance.now();
    const preview = await polishPromptWithRemoteAI(
      message.provider,
      message.config,
      "帮我写一份清晰的项目计划，要简洁",
      undefined,
      outputLanguage,
    );
    return {
      ok: true,
      provider: message.provider,
      model: message.config.model,
      preview,
      latencyMs: Math.round(performance.now() - startedAt),
    };
  }
  if (message.type === "CHACI_AI_SAVE_ACTIVATE") {
    if (!message.provider || !message.config) throw new Error("缺少 AI 提供方配置");
    const { outputLanguage } = await readAIProviderSettings();
    const startedAt = performance.now();
    await polishPromptWithRemoteAI(
      message.provider,
      message.config,
      "把这个需求写清楚：做一个每周内容计划",
      undefined,
      outputLanguage,
    );
    const settings = await readAIProviderSettings();
    settings.providers[message.provider] = message.config;
    settings.activeProvider = message.provider;
    settings.verified[message.provider] = {
      model: message.config.model,
      verifiedAt: Date.now(),
    };
    await writeAIProviderSettings(normalizeAIProviderSettings(settings));
    return {
      ok: true,
      provider: message.provider,
      model: message.config.model,
      latencyMs: Math.round(performance.now() - startedAt),
    };
  }
  if (message.type === "CHACI_AI_POLISH") {
    const text = message.text?.trim();
    if (!text) throw new Error("请先输入需要润色的内容");
    const settings = await readAIProviderSettings();
    if (settings.activeProvider === "local") {
      return {
        ok: true,
        useLocal: true,
        outputLanguage: settings.outputLanguage,
        providerLabel: AI_PROVIDER_META.local.label,
      };
    }
    const provider = settings.activeProvider;
    const result = await polishPromptWithRemoteAI(
      provider,
      settings.providers[provider],
      text,
      undefined,
      settings.outputLanguage,
    );
    return {
      ok: true,
      result,
      providerLabel: AI_PROVIDER_META[provider].label,
      model: settings.providers[provider].model,
    };
  }
  if (message.type === "CHACI_AI_TRANSLATE") {
    const text = message.text?.trim();
    if (!text) throw new Error("请先输入需要翻译的内容");
    const settings = await readAIProviderSettings();
    if (settings.activeProvider === "local") {
      return {
        ok: true,
        useLocal: true,
        translationTarget: settings.translationTarget,
        customTranslationTarget: settings.customTranslationTarget,
        providerLabel: AI_PROVIDER_META.local.label,
      };
    }
    const provider = settings.activeProvider;
    const result = await translateTextWithRemoteAI(
      provider,
      settings.providers[provider],
      text,
      settings.translationTarget,
      settings.customTranslationTarget,
    );
    return {
      ok: true,
      result,
      translationTarget: settings.translationTarget,
      customTranslationTarget: settings.customTranslationTarget,
      providerLabel: AI_PROVIDER_META[provider].label,
      model: settings.providers[provider].model,
    };
  }
  return null;
}

const creativeRequests = new Map<string, AbortController>();
const completeTimes = new Map<string, number>();
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (
    message?.type === "CHACI_APPLY_SITE" &&
    _sender.url?.split("#")[0] === chrome.runtime.getURL("options.html")
  ) {
    applySiteChange(message.site, message.action)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: safeError(error) }));
    return true;
  }
  if (
    message?.type === "CHACI_TOGGLE_CURRENT_SITE" &&
    _sender.url === chrome.runtime.getURL("popup.html")
  ) {
    // Call permissions.request synchronously in the forwarded click handler.
    // Persist the choice even if the popup disappears before Chrome answers.
    void (async () => {
      if (message.enabled && !(await requestAccess([message.origin]))) return { ok: false };
      await applySiteChange(message.site, message.enabled ? "enable" : "disable");
      return { ok: true };
    })()
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: safeError(error) }));
    return true;
  }
  if (message?.type === "CHACI_LEGACY_WWW_GRANTS" && Array.isArray(message.hosts)) {
    chrome.permissions
      .getAll()
      .then(({ origins = [] }) =>
        sendResponse(
          origins.filter((origin) =>
            message.hosts.some(
              (host: unknown) =>
                origin === `https://www.${host}/*` || origin === `http://www.${host}/*`,
            ),
          ),
        ),
      )
      .catch(() => sendResponse([]));
    return true;
  }
  if (message?.type === "CHACI_CHECK_ACCESS" && _sender.url) {
    chrome.permissions
      .contains({ origins: [originPattern(new URL(_sender.url))] })
      .then(sendResponse)
      .catch(() => sendResponse(false));
    return true;
  }
  if (message?.type === "CHACI_OPEN_CREATIVE_SETTINGS") {
    chrome.tabs.create({ url: chrome.runtime.getURL("options.html#inspiration") });
    sendResponse({ ok: true });
    return;
  }
  if (message?.type === "CHACI_AI_CANCEL_CREATIVE") {
    creativeRequests.get(`${_sender.tab?.id}:${_sender.frameId}:${message.requestId}`)?.abort();
    sendResponse({ ok: true });
    return;
  }
  if (message?.type === "CHACI_AI_CREATIVE") {
    const key = `${_sender.tab?.id}:${_sender.frameId}:${message.requestId}`;
    const controller = new AbortController();
    creativeRequests.set(key, controller);
    void (async () => {
      const store = await readStore();
      const action = message.action === "complete" ? "complete" : "inspire";
      if (!_sender.url) throw new Error("未找到当前站点");
      const page = new URL(_sender.url);
      const host = page.hostname;
      if (
        !isSiteActive(store, host, page.protocol) ||
        !(await chrome.permissions.contains({ origins: [originPattern(page)] }))
      )
        throw new Error("请先在当前站点启用插词");
      if (action === "complete") {
        if (
          !store.settings.autocompleteEnabled ||
          store.settings.assistance.recommendationMode === "preset" ||
          creativeSiteRule(store.settings.assistance, host)?.recommendations === false
        )
          throw new Error("AI 自动推荐尚未开启");
        const rateKey = `${_sender.tab?.id}:${_sender.frameId}`;
        if (Date.now() - (completeTimes.get(rateKey) ?? 0) < 2500)
          throw new Error("推荐请求过于频繁，请稍候");
        completeTimes.set(rateKey, Date.now());
      }
      const text = typeof message.text === "string" ? message.text.slice(0, 12000) : "";
      const context = resolveCreativeContext(store.settings.assistance, {
        host,
        draft: text,
        skill: String(message.context?.skill ?? "").slice(0, 200),
        mode: String(message.context?.mode ?? "").slice(0, 200),
        category: findSite(store.sites, host, page.protocol)?.category,
      });
      const settings = await readAIProviderSettings();
      const system = creativeSystem(action, settings.outputLanguage);
      const category = findSite(store.sites, host, page.protocol)?.category ?? "other";
      const input = creativePayload(
        context,
        text,
        store.snippets.filter((s) => snippetMatchesContext(s, category, host)),
        action === "inspire" ? crypto.randomUUID() : "",
      );
      if (settings.activeProvider === "local")
        return { ok: true, useLocal: true, system, input, providerLabel: "Chrome 本地 AI" };
      const provider = settings.activeProvider;
      const result = await generateCreativeWithRemoteAI(
        provider,
        settings.providers[provider],
        input,
        system,
        controller.signal,
      );
      return { ok: true, result, providerLabel: AI_PROVIDER_META[provider].label };
    })()
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: safeError(error) }))
      .finally(() => creativeRequests.delete(key));
    return true;
  }
  if (message?.type === "CHACI_RECORD_SNIPPET_USE" && typeof message.id === "string") {
    recordUsageInBackground(message.id)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (message?.type === "CHACI_SYNC_SCRIPTS") {
    if (_sender.tab && !_sender.url?.startsWith(chrome.runtime.getURL(""))) return;
    syncDynamicContentScripts()
      .then(() => refreshOpenSites(Array.isArray(message.refresh) ? message.refresh : []))
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false, error: "站点脚本注册失败，请重试" }));
    return true;
  }
  if (typeof message?.type === "string" && message.type.startsWith("CHACI_AI_")) {
    handleAIMessage(message)
      .then((response) => sendResponse(response))
      .catch((error) => sendResponse({ ok: false, error: safeError(error) }));
    return true;
  }
});

// A versioned worker may first wake without receiving an install/startup event.
void syncDynamicContentScripts().catch(console.error);
