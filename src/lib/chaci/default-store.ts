import type { ChaciStore, GroupId, Scope, Site, Snippet } from "./types";
import { GROUP_ORDER } from "./types.ts";
import { DEFAULT_PIN_BAR_CUSTOM_COLORS, normalizePinBarColors, PIN_BAR_THEMES } from "./pin-bar.ts";
import { PRESET_SNIPPET_SEEDS } from "./preset-snippets.ts";
import { DEFAULT_ASSISTANCE, normalizeAssistance } from "./creative-assistant.ts";
import { normalizeToolbarOrder, normalizeToolbarHidden } from "./toolbar.ts";

const BUILTIN_TIME = 1_788_451_200_000;

const scopeForGroup = (group: GroupId): Scope =>
  group === "visual" || group === "video" ? { type: "visual" } : { type: "all" };

export const DEFAULT_SNIPPETS: Snippet[] = PRESET_SNIPPET_SEEDS.map((seed) => ({
  id: `builtin-${seed.group}-${seed.command}`,
  command: seed.command,
  title: seed.title,
  body: seed.body,
  group: seed.group,
  pinned: seed.pinned,
  appendOnSend: false,
  scope: scopeForGroup(seed.group),
  enabled: true,
  builtin: true,
  updatedAt: BUILTIN_TIME,
}));

const legacyGroups: Record<string, GroupId> = {
  constraint: "enhance",
  thinking: "research",
  role: "content",
  output: "content",
  custom: "enhance",
};

function normalizeGroup(group: unknown): GroupId {
  if (typeof group === "string" && (GROUP_ORDER as readonly string[]).includes(group))
    return group as GroupId;
  return typeof group === "string" ? (legacyGroups[group] ?? "enhance") : "enhance";
}

const site = (id: string, name: string, category: Site["category"], hosts: string[]): Site => ({
  id,
  name,
  category,
  hosts,
  enabled: true,
  builtin: true,
});

export const DEFAULT_SITES: Site[] = [
  site("chatgpt", "ChatGPT", "chat", ["chatgpt.com", "chat.openai.com"]),
  site("claude", "Claude", "chat", ["claude.ai"]),
  site("gemini", "Gemini", "chat", ["gemini.google.com"]),
  site("grok", "Grok", "chat", ["grok.com", "x.com"]),
  site("doubao", "豆包", "chat", ["doubao.com", "www.doubao.com"]),
  site("perplexity", "Perplexity", "chat", ["perplexity.ai"]),
  site("deepseek", "DeepSeek", "chat", ["chat.deepseek.com"]),
  site("kimi", "Kimi", "chat", ["kimi.com", "kimi.moonshot.cn"]),
  site("tongyi", "通义", "chat", ["tongyi.aliyun.com"]),
  site("wenxin", "文心", "chat", ["yiyan.baidu.com"]),
  site("yuanbao", "腾讯元宝", "chat", ["yuanbao.tencent.com"]),
  site("poe", "Poe", "chat", ["poe.com"]),
  site("copilot", "Copilot", "chat", ["copilot.microsoft.com"]),
  site("lovart", "Lovart", "visual", ["lovart.ai"]),
  site("liblib", "Liblib", "visual", ["liblib.tv", "liblib.ai"]),
  site("midjourney", "Midjourney", "visual", ["midjourney.com"]),
  site("runway", "Runway", "visual", ["runwayml.com"]),
  site("pika", "Pika", "visual", ["pika.art"]),
  site("luma", "Luma", "visual", ["lumalabs.ai"]),
];

export const DEFAULT_SETTINGS: ChaciStore["settings"] = {
  assistance: DEFAULT_ASSISTANCE,
  slashEnabled: true,
  paletteEnabled: true,
  paletteKey: "mod+k",
  autocompleteEnabled: false,
  pinBarEnabled: true,
  pinBarLayout: "horizontal",
  pinBarPlacement: "editor",
  pinBarOrder: normalizeToolbarOrder(null),
  pinBarHidden: [],
  pinBarOpacity: 0.98,
  pinBarTheme: "cream",
  pinBarCustomColors: DEFAULT_PIN_BAR_CUSTOM_COLORS,
};

export const DEFAULT_STORE: ChaciStore = {
  version: 1,
  snippets: DEFAULT_SNIPPETS,
  sites: DEFAULT_SITES,
  settings: DEFAULT_SETTINGS,
  extraHosts: [],
};

export function cloneDefaultStore(): ChaciStore {
  return structuredClone(DEFAULT_STORE);
}

function validateEntries(candidate: Partial<ChaciStore>) {
  const fail = () => {
    throw new Error("备份中的词条或站点格式无效，未替换现有数据");
  };
  const validHosts = (value: unknown): value is string[] =>
    Array.isArray(value) &&
    value.every(
      (host) =>
        typeof host === "string" &&
        /^(?:localhost|[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)$/i.test(host) &&
        !host.includes(".."),
    );
  const snippetIds = new Set<string>();
  for (const item of candidate.snippets!) {
    if (
      !item ||
      typeof item !== "object" ||
      !["id", "command", "title", "body"].every(
        (key) => typeof item[key as keyof Snippet] === "string",
      ) ||
      !item.id ||
      snippetIds.has(item.id) ||
      !["enabled", "pinned", "builtin", "appendOnSend"].every(
        (key) => typeof item[key as keyof Snippet] === "boolean",
      ) ||
      !Number.isFinite(item.updatedAt) ||
      !item.scope ||
      !["all", "chat", "visual", "hosts"].includes(item.scope.type) ||
      (item.scope.type === "hosts" && !validHosts(item.scope.hosts))
    )
      fail();
    snippetIds.add(item.id);
  }
  const siteIds = new Set<string>();
  for (const item of candidate.sites!) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.id !== "string" ||
      !item.id ||
      siteIds.has(item.id) ||
      typeof item.name !== "string" ||
      (item.protocol !== undefined && !["https:", "http:"].includes(item.protocol)) ||
      !validHosts(item.hosts) ||
      !item.hosts.length ||
      !["chat", "visual", "other"].includes(item.category) ||
      typeof item.enabled !== "boolean" ||
      typeof item.builtin !== "boolean"
    )
      fail();
    siteIds.add(item.id);
  }
  if (candidate.extraHosts !== undefined && !validHosts(candidate.extraHosts)) fail();
}

export function mergeStore(input: unknown): ChaciStore {
  if (!input || typeof input !== "object" || (input as { version?: unknown }).version !== 1) {
    throw new Error("仅支持版本为 1 的插词备份文件");
  }
  const candidate = input as Partial<ChaciStore>;
  if (!Array.isArray(candidate.snippets) || !Array.isArray(candidate.sites)) {
    throw new Error("备份文件缺少词条或站点数据");
  }
  validateEntries(candidate);
  const defaultSnippetIds = new Set(DEFAULT_SNIPPETS.map((item) => item.id));
  const importedSnippets = candidate.snippets
    .filter((item) => !item.builtin || defaultSnippetIds.has(item.id))
    .map((item) => ({
      ...item,
      group: normalizeGroup(item.group),
      taskTags: Array.isArray(item.taskTags)
        ? item.taskTags.filter((t) => typeof t === "string").slice(0, 8)
        : [],
    }));
  const importedSnippetIds = new Set(importedSnippets.map((item) => item.id));
  const snippets = [
    ...importedSnippets,
    ...DEFAULT_SNIPPETS.filter((item) => !importedSnippetIds.has(item.id)),
  ];
  const importedSiteIds = new Set(candidate.sites.map((item) => item.id));
  const sites = [
    ...candidate.sites.map((item) =>
      item.builtin && item.id === "doubao" && item.hosts.includes("doubao.com") && !item.hosts.includes("www.doubao.com")
        ? { ...item, hosts: [...item.hosts, "www.doubao.com"] } : item
    ),
    ...DEFAULT_SITES.filter((item) => !importedSiteIds.has(item.id)),
  ];
  // Older popup releases kept enabled hosts in a separate list without a scheme.
  // Materialize these as editable rows; older backups still pass validation.
  for (const host of new Set(candidate.extraHosts ?? [])) {
    const index = sites.findIndex((item) => item.hosts.includes(host));
    if (index < 0) sites.push({ id: `legacy-host:${host}`, name: host, hosts: [host], builtin: false, enabled: true, category: "other" });
    else if (!sites[index].enabled) sites[index] = { ...sites[index], enabled: true };
  }
  const opacity = Number(candidate.settings?.pinBarOpacity);
  const requestedTheme = candidate.settings?.pinBarTheme;
  const pinBarTheme =
    requestedTheme === "custom" ||
    (typeof requestedTheme === "string" && Object.hasOwn(PIN_BAR_THEMES, requestedTheme))
      ? requestedTheme
      : DEFAULT_SETTINGS.pinBarTheme;
  return {
    version: 1,
    snippets,
    sites,
    settings: {
      ...DEFAULT_SETTINGS,
      slashEnabled:
        typeof candidate.settings?.slashEnabled === "boolean"
          ? candidate.settings.slashEnabled
          : DEFAULT_SETTINGS.slashEnabled,
      paletteEnabled:
        typeof candidate.settings?.paletteEnabled === "boolean"
          ? candidate.settings.paletteEnabled
          : DEFAULT_SETTINGS.paletteEnabled,
      autocompleteEnabled: candidate.settings?.autocompleteEnabled === true,
      pinBarEnabled:
        typeof candidate.settings?.pinBarEnabled === "boolean"
          ? candidate.settings.pinBarEnabled
          : DEFAULT_SETTINGS.pinBarEnabled,
      assistance: normalizeAssistance(candidate.settings?.assistance),
      pinBarLayout: candidate.settings?.pinBarLayout === "vertical" ? "vertical" : "horizontal",
      pinBarPlacement: candidate.settings?.pinBarPlacement === "right" ? "right" : "editor",
      pinBarOrder: normalizeToolbarOrder(candidate.settings?.pinBarOrder),
      pinBarHidden: normalizeToolbarHidden(candidate.settings?.pinBarHidden),
      paletteKey: "mod+k",
      pinBarOpacity: Number.isFinite(opacity)
        ? Math.min(1, Math.max(0.35, opacity))
        : DEFAULT_SETTINGS.pinBarOpacity,
      pinBarTheme,
      pinBarCustomColors: normalizePinBarColors(candidate.settings?.pinBarCustomColors),
    },
    extraHosts: [],
  };
}
