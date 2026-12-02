import {
  normalizeToolbarOrder,
  TOOLBAR_LABELS,
  type ToolbarAction,
} from "../../src/lib/chaci/toolbar";
import {
  AI_PROVIDER_IDS,
  AI_PROVIDER_META,
  AI_TRANSLATION_TARGETS,
  GROUP_LABELS,
  GROUP_ORDER,
  LocalAIUnavailableError,
  normalizeAIProviderSettings,
  optimizePromptWithLocalAI,
  optimizeSnippetWithLocalAI,
  PIN_BAR_THEMES,
  SCOPE_LABELS,
  type AIProviderConfig,
  type AIOutputLanguage,
  type AIProviderId,
  type AIProviderSettings,
  type AITranslationTarget,
  type ChaciStore,
  type GroupId,
  type PinBarColors,
  type PinBarThemeId,
  type RemoteAIProviderId,
  type Scope,
  type SiteCategory,
  type Snippet,
} from "../../src/lib/chaci";
import { cloneDefaultStore, mergeStore } from "../../src/lib/chaci/default-store";
import { reorderById } from "../../src/lib/chaci/reorder";
import {
  readAIProviderSettings,
  setAIOutputLanguage,
  setAITranslationTarget,
  writeAIProviderSettings,
} from "./ai-storage";
import {
  prepareStore,
  readStore,
  writeStore,
  replaceStore,
  restoreStore,
  RECOVERY_KEY,
} from "./storage";
import { renderCreativeOptions } from "./creative-options";
import { TASK_LABELS } from "../../src/lib/chaci/creative-assistant";

import {
  siteAddress,
  originPattern,
  siteOrigins,
  grantedOrigins,
  makeSite,
  changeSite,
  requestAccess,
} from "./site-access";
import { LOCAL_DISCLOSURE, REMOTE_DISCLOSURE } from "../../src/lib/chaci/privacy";
import { findSite } from "../../src/lib/chaci/match-site";

import {
  apiOrigin, KEY_CONSOLES, keyConsoleLinks, keyPlatformName, platformBaseUrl,
  SILICONFLOW_BASE_URL, type KeyPlatform,
} from "./provider-keys";

const content = document.querySelector<HTMLElement>("#options-content")!;
const dialog = document.querySelector<HTMLDialogElement>("#snippet-dialog")!;
const toast = document.querySelector<HTMLElement>("#toast")!;
let store: ChaciStore;
let aiSettings: AIProviderSettings;
let tab: "snippets" | "sites" | "ai" | "settings" = "snippets";
let selectedAIProvider: AIProviderId = "local";
let aiSection: "models" | "keys" | "inspiration" | "recommendations" =
  location.hash === "#keys" ? "keys" : location.hash === "#inspiration" ? "inspiration" : "models";
let requestedKeyPlatform: KeyPlatform | null = null;
let query = "";
let group: "all" | GroupId = "enhance";
let siteCategory: "all" | SiteCategory = "chat";
let draggedSnippetId = "";

const PAGE_HEADINGS = {
  snippets: [
    "词条工作台",
    "管理你的表达积木",
    "启用、钉住和编辑词条；设置会立即同步到已打开的 AI 页面。",
  ],
  sites: ["站点管理", "在需要的地方启用插词", "按类型管理站点；只在已启用的页面显示词条工具。"],
  ai: [
    "AI 配置",
    "让润色与翻译更懂你的表达",
    "选择模型、润色语言与翻译目标；远程模型通过测试后才能保存激活。",
  ],
  settings: [
    "触发与数据",
    "按你的习惯使用插词",
    "调整触发方式与词条栏外观，管理词条的导入、导出和备份。",
  ],
} as const;

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );

function notify(message: string) {
  toast.textContent = message;
  toast.hidden = false;
  window.setTimeout(() => {
    toast.hidden = true;
  }, 1800);
}

function tabstopCount(value: string) {
  return value.match(/___/g)?.length ?? 0;
}

async function optimizeWithActiveAI(
  value: string,
  onDownloadProgress?: (progress: number) => void,
) {
  const response = await chrome.runtime.sendMessage({ type: "CHACI_AI_POLISH", text: value });
  if (!response?.ok) throw new Error(response?.error || "AI 优化失败，请重试");
  if (response.useLocal) {
    return optimizeSnippetWithLocalAI(
      value,
      onDownloadProgress,
      undefined,
      response.outputLanguage,
    );
  }
  const result = String(response.result ?? "").trim();
  if (!result) throw new Error("模型没有返回可用文字");
  if (tabstopCount(result) !== tabstopCount(value)) {
    throw new Error("AI 优化结果改变了 ___ 空位，已保留原文");
  }
  return result;
}

async function save(message?: string) {
  try {
    await writeStore(store);
    if (message) notify(message);
  } catch {
    store = await readStore();
    notify("保存失败，请检查扩展存储空间后重试");
  }
  render();
}

function openEditor(snippet?: Snippet) {
  const initial: Snippet = snippet
    ? structuredClone(snippet)
    : {
        id: `custom-${crypto.randomUUID()}`,
        command: "",
        title: "",
        body: "",
        group: "enhance",
        pinned: false,
        appendOnSend: false,
        scope: { type: "all" },
        enabled: true,
        builtin: false,
        updatedAt: Date.now(),
      };
  const hostValue = initial.scope.type === "hosts" ? initial.scope.hosts.join(", ") : "";
  dialog.innerHTML = `
    <form method="dialog" id="snippet-form">
      <header class="dialog-head"><h2>${snippet ? "编辑词条" : "新建词条"}</h2><button type="button" data-close-dialog aria-label="关闭">✕</button></header>
      <div class="ext-form">
        <label class="ext-field">命令（无需 /）<input name="command" required value="${escapeHtml(initial.command)}" placeholder="法务"></label>
        <label class="ext-field">显示标题<input name="title" required value="${escapeHtml(initial.title)}" placeholder="法务口径"></label>
        <label class="ext-field">分组<select name="group">${Object.entries(GROUP_LABELS)
          .map(
            ([value, label]) =>
              `<option value="${value}" ${value === initial.group ? "selected" : ""}>${label}</option>`,
          )
          .join("")}</select></label>
        <label class="ext-field">作用范围<select name="scope">${Object.entries(SCOPE_LABELS)
          .map(
            ([value, label]) =>
              `<option value="${value}" ${value === initial.scope.type ? "selected" : ""}>${label}</option>`,
          )
          .join("")}</select></label>
        <label class="ext-field full" id="hosts-field" ${initial.scope.type === "hosts" ? "" : "hidden"}>指定域名（逗号分隔）<input name="hosts" value="${escapeHtml(hostValue)}" placeholder="example.com"></label>
        <fieldset class="ext-field full task-tags"><legend>适用任务（不选时自动判断）</legend>${Object.entries(
          TASK_LABELS,
        )
          .filter(([id]) => id !== "unknown")
          .map(
            ([id, label]) =>
              `<label><input type="checkbox" name="taskTags" value="${id}" ${initial.taskTags?.includes(id) ? "checked" : ""}>${label}</label>`,
          )
          .join("")}</fieldset>
        <label class="ext-field full body-field"><span class="body-field-head"><span>插入正文（用 ___ 标记 Tab 空位）</span><span class="body-tools"><button type="button" id="undo-ai" hidden>↶ 撤销优化</button><button type="button" id="ai-optimize">✦ AI 优化</button></span></span><textarea name="body" required placeholder="请按照 ___ 的口径检查：___">${escapeHtml(initial.body)}</textarea><small id="ai-note">使用当前已激活的 ${escapeHtml(AI_PROVIDER_META[aiSettings.activeProvider].label)}；优化后请确认再保存。</small></label>
      </div>
      <footer class="dialog-actions"><button type="button" class="ext-button" data-close-dialog>取消</button><button type="submit" class="ext-button primary" id="save-snippet" value="default">保存</button></footer>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#snippet-form")!;
  const bodyInput = form.elements.namedItem("body") as HTMLTextAreaElement;
  const aiButton = dialog.querySelector<HTMLButtonElement>("#ai-optimize")!;
  const undoAiButton = dialog.querySelector<HTMLButtonElement>("#undo-ai")!;
  const aiNote = dialog.querySelector<HTMLElement>("#ai-note")!;
  let bodyBeforeOptimization = "";
  dialog.querySelectorAll<HTMLButtonElement>("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => dialog.close());
  });
  const scope = form.elements.namedItem("scope") as HTMLSelectElement;
  scope.addEventListener("change", () => {
    const field = dialog.querySelector<HTMLElement>("#hosts-field")!;
    field.hidden = scope.value !== "hosts";
  });
  aiButton.addEventListener("click", async () => {
    if (!bodyInput.value.trim()) {
      notify("请先填写插入正文，再使用 AI 优化");
      bodyInput.focus();
      return;
    }
    bodyBeforeOptimization = bodyInput.value;
    aiButton.disabled = true;
    aiButton.textContent = "AI 优化中…";
    aiNote.textContent = "正在调用 Chrome 本地 AI…";
    try {
      const optimized = await optimizeWithActiveAI(bodyInput.value, (progress) => {
        aiNote.textContent = `正在下载本地 AI 模型… ${progress}%`;
      });
      bodyInput.value = optimized;
      bodyInput.dispatchEvent(new Event("input", { bubbles: true }));
      undoAiButton.hidden = false;
      aiNote.textContent = `已由 ${AI_PROVIDER_META[aiSettings.activeProvider].label} 优化；___ 空位已校验，请确认结果。`;
      notify("插入正文已优化");
    } catch (error) {
      aiNote.textContent =
        error instanceof LocalAIUnavailableError
          ? "当前 Chrome 没有可用的本地 AI；请升级桌面版 Chrome 并启用内置 Prompt API。"
          : error instanceof Error
            ? error.message
            : "AI 优化失败，请重试";
      notify(aiNote.textContent);
    } finally {
      aiButton.disabled = false;
      aiButton.textContent = "✦ AI 优化";
    }
  });
  undoAiButton.addEventListener("click", () => {
    bodyInput.value = bodyBeforeOptimization;
    bodyInput.dispatchEvent(new Event("input", { bubbles: true }));
    undoAiButton.hidden = true;
    aiNote.textContent = "已恢复优化前内容。";
    bodyInput.focus();
  });
  dialog.querySelector("#save-snippet")?.addEventListener("click", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const command = String(data.get("command") ?? "")
      .trim()
      .replace(/^\//, "");
    const duplicate = store.snippets.some(
      (item) =>
        item.id !== initial.id &&
        item.enabled &&
        item.command.toLowerCase() === command.toLowerCase(),
    );
    if (!command || /\s/.test(command)) return notify("命令不能为空或包含空格");
    if (duplicate) return notify(`命令 /${command} 已存在`);
    const scopeType = String(data.get("scope")) as Scope["type"];
    const nextScope: Scope =
      scopeType === "hosts"
        ? {
            type: "hosts",
            hosts: String(data.get("hosts") ?? "")
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean),
          }
        : { type: scopeType };
    const next: Snippet = {
      ...initial,
      command,
      title: String(data.get("title") ?? "").trim(),
      body: String(data.get("body") ?? "").trim(),
      group: String(data.get("group")) as GroupId,
      scope: nextScope,
      taskTags: data.getAll("taskTags").map(String),
      updatedAt: Date.now(),
    };
    const index = store.snippets.findIndex((item) => item.id === next.id);
    if (index >= 0) store.snippets[index] = next;
    else store.snippets.unshift(next);
    dialog.close();
    await save("词条已保存");
  });
  dialog.showModal();
}

function renderSnippets() {
  const q = query.trim().toLowerCase();
  const snippets = store.snippets.filter(
    (snippet) =>
      (group === "all" || snippet.group === group) &&
      (!q || `${snippet.command} ${snippet.title} ${snippet.body}`.toLowerCase().includes(q)),
  );
  const groupTabs: Array<["all" | GroupId, string]> = [
    ...GROUP_ORDER.map((value) => [value, GROUP_LABELS[value]] as [GroupId, string]),
    ["all", "全部"],
  ];
  content.innerHTML = `
    <div class="snippet-group-tabs" role="tablist" aria-label="词条分类">${groupTabs.map(([value, label]) => `<button role="tab" data-group="${value}" class="${value === group ? "active" : ""}" aria-selected="${value === group}">${label}<span>${value === "all" ? store.snippets.length : store.snippets.filter((item) => item.group === value).length}</span></button>`).join("")}</div>
    <div class="ext-toolbar"><input id="snippet-search" value="${escapeHtml(query)}" placeholder="搜索当前分类的命令、标题或正文…"><button class="ext-button primary" id="new-snippet">＋ 新建词条</button></div>
    <p class="reorder-help">拖动左侧手柄调整分类内顺序；钉住的词条优先进入预设推荐，最近常用按使用记录排序。</p>
    <div class="ext-list">${
      snippets.length
        ? snippets
            .map(
              (snippet) => `
      <article class="ext-snippet" data-id="${escapeHtml(snippet.id)}" style="${snippet.enabled ? "" : "opacity:.45"}">
        <button class="drag-handle" draggable="true" aria-label="拖动 /${escapeHtml(snippet.command)} 排序" title="拖动排序">⋮⋮</button>
        <span class="ext-command">/${escapeHtml(snippet.command)}</span>
        <div class="ext-copy"><b>${escapeHtml(snippet.title)}</b><small>${escapeHtml(snippet.body)}</small></div>
        <span class="ext-group">${GROUP_LABELS[snippet.group]} · ${SCOPE_LABELS[snippet.scope.type]}</span>
        <div class="ext-actions"><button data-action="pin" class="${snippet.pinned ? "on" : ""}" title="钉住">⌖</button><button data-action="enabled" class="${snippet.enabled ? "on" : ""}" title="启用">✓</button><button data-action="edit" title="编辑">✎</button>${snippet.builtin ? "" : '<button data-action="delete" title="删除">×</button>'}</div>
      </article>`,
            )
            .join("")
        : '<div class="ext-empty">没有匹配的词条</div>'
    }</div>`;
  const search = content.querySelector<HTMLInputElement>("#snippet-search")!;
  search.addEventListener("input", () => {
    query = search.value;
    renderSnippets();
    content.querySelector<HTMLInputElement>("#snippet-search")?.focus();
  });
  content.querySelectorAll<HTMLButtonElement>("[data-group]").forEach((button) =>
    button.addEventListener("click", () => {
      group = button.dataset.group as typeof group;
      renderSnippets();
    }),
  );
  content.querySelector("#new-snippet")?.addEventListener("click", () => openEditor());
  content.querySelectorAll<HTMLElement>(".ext-snippet").forEach((row) => {
    row.addEventListener("click", async (event) => {
      const action = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-action]")
        ?.dataset.action;
      if (!action) return;
      const snippet = store.snippets.find((item) => item.id === row.dataset.id);
      if (!snippet) return;
      if (action === "edit") return openEditor(snippet);
      if (action === "delete" && confirm(`删除 /${snippet.command}？`))
        store.snippets = store.snippets.filter((item) => item.id !== snippet.id);
      if (action === "pin") snippet.pinned = !snippet.pinned;
      if (action === "enabled") snippet.enabled = !snippet.enabled;
      snippet.updatedAt = Date.now();
      await save();
    });
    row.querySelector<HTMLElement>(".drag-handle")?.addEventListener("dragstart", (event) => {
      draggedSnippetId = row.dataset.id ?? "";
      event.dataTransfer!.effectAllowed = "move";
      event.dataTransfer!.setData("text/plain", draggedSnippetId);
      row.classList.add("dragging");
    });
    row.addEventListener("dragover", (event) => {
      if (!draggedSnippetId || draggedSnippetId === row.dataset.id) return;
      event.preventDefault();
      event.dataTransfer!.dropEffect = "move";
      const after = event.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
      row.classList.toggle("drop-after", after);
      row.classList.toggle("drop-before", !after);
    });
    row.addEventListener("dragleave", () => row.classList.remove("drop-before", "drop-after"));
    row.addEventListener("drop", async (event) => {
      event.preventDefault();
      const targetId = row.dataset.id ?? "";
      const after = event.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
      store.snippets = reorderById(
        store.snippets,
        draggedSnippetId,
        targetId,
        after ? "after" : "before",
      );
      draggedSnippetId = "";
      await save("词条顺序已保存");
    });
    row.addEventListener("dragend", () => {
      draggedSnippetId = "";
      content
        .querySelectorAll(".ext-snippet")
        .forEach((item) => item.classList.remove("dragging", "drop-before", "drop-after"));
    });
  });
}

function renderSites() {
  const tabs: Array<["all" | SiteCategory, string]> = [
    ["chat", "对话 AI"],
    ["visual", "视觉 AI"],
    ["other", "其他"],
    ["all", "全部"],
  ];
  const sites = store.sites.filter(
    (site) => siteCategory === "all" || site.category === siteCategory,
  );
  content.innerHTML = `
    <div class="site-category-tabs" role="tablist" aria-label="站点类型">${tabs.map(([value, label]) => `<button role="tab" data-site-category="${value}" class="${siteCategory === value ? "active" : ""}" aria-selected="${siteCategory === value}">${label}<span>${value === "all" ? store.sites.length : store.sites.filter((item) => item.category === value).length}</span></button>`).join("")}</div>
    <div class="site-add"><input id="new-host" aria-label="网站域名或网址" placeholder="域名（默认 HTTPS）或网址"><select id="new-category" aria-label="站点分类"><option value="other">其他</option><option value="chat">对话 AI</option><option value="visual">视觉 AI</option></select><button class="ext-button primary" id="add-site">添加站点</button></div>
    <div class="ext-list">${
      sites.length
        ? sites
            .map(
              (site) => `
      <article class="ext-site category-${site.category}" data-id="${escapeHtml(site.id)}"><span class="ext-site-icon">${site.category === "visual" ? "◇" : site.category === "chat" ? "◎" : "○"}</span><div><b>${escapeHtml(site.name)}</b><small>${site.hosts.map((host) => escapeHtml(site.protocol ? `${site.protocol}//${host}` : host)).join(" · ")}</small></div><div class="ext-actions"><button data-action="enabled" disabled>读取中</button>${site.builtin ? "" : '<button data-action="delete" aria-label="删除站点">×</button>'}</div></article>`,
            )
            .join("")
        : '<div class="ext-empty">这个分类还没有站点</div>'
    }</div>`;
  content.querySelectorAll<HTMLButtonElement>("[data-site-category]").forEach((button) =>
    button.addEventListener("click", () => {
      siteCategory = button.dataset.siteCategory as typeof siteCategory;
      renderSites();
    }),
  );
  content.querySelector("#add-site")?.addEventListener("click", async () => {
    const button = content.querySelector<HTMLButtonElement>("#add-site")!;
    button.disabled = true;
    try {
      const url = siteAddress(content.querySelector<HTMLInputElement>("#new-host")!.value);
      const category = content.querySelector<HTMLSelectElement>("#new-category")!
        .value as SiteCategory;
      const site = findSite(store.sites, url.hostname, url.protocol) ?? makeSite(url, category);
      if (!(await requestAccess([originPattern(url)]))) return notify("未获得网站权限，未启用");
      await changeSite(site, "enable");
      store = await readStore();
      siteCategory = site.category;
      renderSites();
      notify("站点已启用");
    } catch (error) {
      notify(error instanceof Error ? error.message : "无法启用站点");
    } finally {
      button.disabled = false;
    }
  });
  content.querySelectorAll<HTMLElement>(".ext-site").forEach((row) =>
    row.addEventListener("click", async (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-action]");
      const site = store.sites.find((item) => item.id === row.dataset.id);
      if (!site || !button) return;
      button.disabled = true;
      const action =
        button.dataset.action === "delete"
          ? "delete"
          : button.dataset.enabled === "yes"
            ? "disable"
            : "enable";
      try {
        if (action === "enable") {
          // Old custom sites carried no scheme. Request only HTTPS unless the saved row is explicitly HTTP.
          const origins = siteOrigins(site).filter(
            (origin) => site.protocol || origin.startsWith("https://"),
          );
          if (!(await requestAccess(origins))) return notify("未获得网站权限，未启用");
        }
        await changeSite(site, action);
        store = await readStore();
        renderSites();
      } catch (error) {
        notify(error instanceof Error ? error.message : "站点更新失败");
      } finally {
        button.disabled = false;
      }
    }),
  );
  void refreshSiteButtons();
}

async function refreshSiteButtons() {
  const rows = Array.from(content.querySelectorAll<HTMLElement>(".ext-site"));
  await Promise.all(
    rows.map(async (row) => {
      const site = store.sites.find((item) => item.id === row.dataset.id);
      if (!site) return;
      const button = row.querySelector<HTMLButtonElement>('[data-action="enabled"]')!;
      const origins = siteOrigins(site);
      const allowed = await grantedOrigins(origins);
      const enabled = site.enabled && allowed.length > 0;
      button.disabled = false;
      button.dataset.enabled = enabled ? "yes" : "no";
      button.classList.toggle("on", enabled);
      button.textContent = enabled
        ? allowed.length < origins.length && (site.builtin || site.hosts.length > 1)
          ? "部分启用"
          : "已启用"
        : site.enabled
          ? "待授权"
          : "未启用";
      button.setAttribute(
        "aria-label",
        `${site.name} · ${button.textContent}，点击${enabled ? "停用" : "授权启用"}`,
      );
      if (enabled) button.title = allowed.join("、");
    }),
  );
}
function refreshOpenSiteButtons() {
  if (tab === "sites") void refreshSiteButtons();
}
chrome.permissions.onRemoved.addListener(refreshOpenSiteButtons);
chrome.permissions.onAdded.addListener(refreshOpenSiteButtons);

function isRemoteProvider(provider: AIProviderId): provider is RemoteAIProviderId {
  return provider !== "local";
}

function aiField(
  key: keyof AIProviderConfig,
  label: string,
  value: string | number,
  options: { type?: string; placeholder?: string; hint?: string; full?: boolean } = {},
) {
  const inputType = options.type ?? "text";
  return `<label class="ai-field ${options.full ? "full" : ""}"><span>${label}</span><input data-ai-field="${key}" type="${inputType}" value="${escapeHtml(String(value))}" ${inputType === "number" ? 'step="any"' : ""} placeholder="${escapeHtml(options.placeholder ?? "")}" autocomplete="off"><small>${options.hint ?? ""}</small></label>`;
}

function providerSpecificFields(provider: RemoteAIProviderId, config: AIProviderConfig) {
  if (provider === "doubao") {
    return `<label class="ai-field"><span>思考模式</span><select data-ai-field="thinking"><option value="disabled" ${config.thinking === "disabled" ? "selected" : ""}>关闭（润色更快）</option><option value="enabled" ${config.thinking === "enabled" ? "selected" : ""}>开启</option></select><small>对应 Responses API 的 thinking.type</small></label>`;
  }
  if (provider === "openrouter") {
    return `${aiField("httpReferer", "HTTP-Referer（可选）", config.httpReferer, { placeholder: "https://your-site.example", hint: "用于 OpenRouter 应用归因" })}${aiField("appTitle", "应用名称（可选）", config.appTitle, { hint: "作为 X-OpenRouter-Title 发送" })}`;
  }
  if (provider === "openai") {
    return `${aiField("organization", "Organization ID（可选）", config.organization, { placeholder: "org_…" })}${aiField("project", "Project ID（可选）", config.project, { placeholder: "proj_…" })}`;
  }
  if (provider === "deepseek") {
    return `<label class="ai-field"><span>思考模式</span><select data-ai-field="thinking"><option value="disabled" ${config.thinking === "disabled" ? "selected" : ""}>关闭（润色更快）</option><option value="enabled" ${config.thinking === "enabled" ? "selected" : ""}>开启</option></select><small>对应 thinking.type</small></label>${config.thinking === "enabled" ? `<label class="ai-field"><span>推理强度</span><select data-ai-field="reasoningEffort"><option value="low" ${config.reasoningEffort === "low" ? "selected" : ""}>low</option><option value="high" ${config.reasoningEffort === "high" ? "selected" : ""}>high</option><option value="max" ${config.reasoningEffort === "max" ? "selected" : ""}>max</option></select><small>对应 reasoning_effort</small></label>` : ""}`;
  }
  if (provider === "anthropic") {
    return aiField("anthropicVersion", "Anthropic API 版本", config.anthropicVersion, {
      placeholder: "2023-06-01",
      hint: "作为 anthropic-version 请求头发送",
    });
  }
  if (provider === "custom") {
    return `<label class="ai-field full"><span>附加请求头（可选 JSON）</span><textarea data-ai-field="extraHeaders" placeholder='{"X-Custom-Header":"value"}'>${escapeHtml(config.extraHeaders)}</textarea><small>仅接受字符串值；可覆盖默认 Authorization 请求头</small></label>`;
  }
  return "";
}

function formatVerified(provider: AIProviderId) {
  const verified = aiSettings.verified[provider];
  if (!verified) return "尚未验证";
  return `${new Date(verified.verifiedAt).toLocaleString("zh-CN", { hour12: false })} 验证`;
}

async function ensureProviderPermission(config: AIProviderConfig) {
  const url = new URL(config.baseUrl);
  const origin = originPattern(url);
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) throw new Error(`需要允许访问 ${url.origin} 才能调用该 API`);
}

async function autoMatchModel(
  provider: RemoteAIProviderId,
  config: AIProviderConfig,
  status?: HTMLElement | null,
) {
  if (status) {
    status.className = "ai-action-status loading";
    status.textContent = "正在读取服务商的可用模型…";
  }
  const response = await chrome.runtime.sendMessage({
    type: "CHACI_AI_DISCOVER_MODELS",
    provider,
    config,
  });
  if (!response?.ok) throw new Error(response?.error || "自动匹配模型失败");
  const recommended = String(response.recommended ?? "").trim();
  if (!recommended) throw new Error("没有找到适合润色和翻译的文本模型");
  config.model = recommended;
  aiSettings.providers[provider].model = recommended;
  const modelInput = content.querySelector<HTMLInputElement>("#ai-model");
  if (modelInput) modelInput.value = recommended;
  const models = Array.isArray(response.models) ? response.models.map(String) : [];
  const datalist = content.querySelector<HTMLDataListElement>("#ai-model-suggestions");
  if (datalist) {
    datalist.innerHTML = models
      .slice(0, 200)
      .map((model: string) => `<option value="${escapeHtml(model)}"></option>`)
      .join("");
  }
  const hint = content.querySelector<HTMLElement>("#ai-model-hint");
  if (hint) {
    hint.textContent =
      response.source === "preset"
        ? `已匹配官方预设：${recommended}；接下来会通过实际调用确认。`
        : `已从服务商返回的 ${models.length} 个模型中匹配：${recommended}`;
  }
  return recommended;
}

async function runAIAction(action: "test" | "activate") {
  const status = content.querySelector<HTMLElement>("#ai-action-status");
  const buttons = content.querySelectorAll<HTMLButtonElement>(".ai-actions button");
  buttons.forEach((button) => (button.disabled = true));
  if (status) {
    status.className = "ai-action-status loading";
    status.textContent =
      action === "test" ? "正在实际调用模型测试…" : "正在验证模型，成功后才会保存并激活…";
  }
  try {
    if (selectedAIProvider === "local") {
      await optimizePromptWithLocalAI(
        "帮我写一个清晰的每周计划",
        (progress) => {
          if (status) status.textContent = `正在下载 Chrome 本地模型… ${progress}%`;
        },
        undefined,
        aiSettings.outputLanguage,
      );
      if (action === "activate") {
        const savedSettings = await readAIProviderSettings();
        savedSettings.activeProvider = "local";
        savedSettings.verified.local = { model: "Chrome 内置模型", verifiedAt: Date.now() };
        await writeAIProviderSettings(savedSettings);
        aiSettings = await readAIProviderSettings();
        renderAI();
        notify("Chrome 本地 AI 已验证并激活");
        return;
      }
      if (status) {
        status.className = "ai-action-status success";
        status.textContent = "连接成功：Chrome 本地模型可以生成润色结果。";
      }
      return;
    }

    const provider = selectedAIProvider;
    const normalized = normalizeAIProviderSettings(aiSettings);
    const config = normalized.providers[provider];
    await ensureProviderPermission(config);
    let modelWasMatched = false;
    try {
      await autoMatchModel(provider, config, status);
      modelWasMatched = true;
    } catch (discoveryError) {
      if (!config.model) throw discoveryError;
      if (status) {
        status.className = "ai-action-status loading";
        status.textContent = `服务商未提供可读取的模型列表，将直接验证已填写的 ${config.model}…`;
      }
    }
    if (status && modelWasMatched) {
      status.textContent =
        action === "test"
          ? `已匹配 ${config.model}，正在实际调用测试…`
          : `已匹配 ${config.model}，正在验证，成功后才会保存…`;
    }
    const response = await chrome.runtime.sendMessage({
      type: action === "test" ? "CHACI_AI_TEST" : "CHACI_AI_SAVE_ACTIVATE",
      provider,
      config,
    });
    if (!response?.ok) throw new Error(response?.error || "模型连接失败");
    if (action === "activate") {
      aiSettings = await readAIProviderSettings();
      renderAI();
      notify(`${AI_PROVIDER_META[provider].label} 已验证并激活`);
      return;
    }
    if (status) {
      status.className = "ai-action-status success";
      status.textContent = `连接成功 · ${response.model} · ${response.latencyMs} ms。测试生成：${String(response.preview).slice(0, 90)}`;
    }
  } catch (error) {
    if (status) {
      status.className = "ai-action-status error";
      status.textContent =
        error instanceof LocalAIUnavailableError
          ? "当前 Chrome 没有可用的本地 AI，请升级桌面版 Chrome 并启用内置 Prompt API。"
          : error instanceof Error
            ? error.message
            : "模型连接失败，请检查配置";
    }
  } finally {
    buttons.forEach((button) => (button.disabled = false));
  }
}

function openKeyForm(platform: KeyPlatform | "custom") {
  aiSection = "models";
  requestedKeyPlatform = platform === "custom" ? null : platform;
  selectedAIProvider = platform === "siliconflow" ? "custom" : platform;
  const config = aiSettings.providers[selectedAIProvider];
  // Only prefill a new custom connection. Changing an existing destination needs a user edit.
  if (platform === "siliconflow" && !config.baseUrl && !config.apiKey && !config.model && !config.extraHeaders) {
    config.baseUrl = SILICONFLOW_BASE_URL;
  }
  renderAI();
  const mismatch = requestedKeyPlatform && apiOrigin(config.baseUrl) !== apiOrigin(platformBaseUrl(requestedKeyPlatform));
  const field = content.querySelector<HTMLInputElement>(mismatch ? '[data-ai-field="baseUrl"]' : "#ai-api-key");
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center" });
}

function renderKeyDirectory(nav: HTMLElement) {
  const platforms = Object.keys(KEY_CONSOLES) as KeyPlatform[];
  content.innerHTML = `
    <section class="ai-config-card keys-directory" aria-labelledby="keys-title">
      <h2 id="keys-title">获取 API Key</h2>
      <p>基础插词无需 Key。要用远程 AI，请从下面选择服务。登录官网创建并复制 Key，回到此标签页粘贴，点「保存并激活」。验证会发送示例请求，可能产生费用。</p>
      ${platforms.map(id => `<section class="keys-entry">
        <div><h3>${keyPlatformName(id)}</h3><p>${KEY_CONSOLES[id].guide}</p><small>请求地址 <code>${platformBaseUrl(id)}</code></small></div>
        <div class="keys-actions">${keyConsoleLinks(id)}<button type="button" class="ext-button" data-fill-platform="${id}">回到设置填写</button></div>
      </section>`).join("")}
      <section class="keys-entry"><div><h3>其他自定义兼容接口</h3><p>请向该接口的运营方获取专用 Key 和基础地址。各平台分别签发密钥。</p></div><button type="button" class="ext-button" data-fill-platform="custom">填写自定义接口</button></section>
    </section>`;
  content.prepend(nav);
  content.querySelectorAll<HTMLButtonElement>("[data-fill-platform]").forEach(button =>
    button.addEventListener("click", () => openKeyForm(button.dataset.fillPlatform as KeyPlatform | "custom")));
  content.querySelectorAll<HTMLAnchorElement>("a[data-key-platform]").forEach(link =>
    link.addEventListener("click", () => {
      // Native navigation opens the official console. Prepare the originating tab for the return trip.
      window.setTimeout(() => openKeyForm(link.dataset.keyPlatform as KeyPlatform), 0);
    }));
}

function renderAI() {
  const subnav = document.createElement("nav");
  subnav.className = "ai-subnav";
  subnav.setAttribute("aria-label", "AI 配置分类");
  subnav.innerHTML = (
    [
      ["models", "模型服务"],
      ["keys", "获取 API Key"],
      ["inspiration", "场景技能"],
      ["recommendations", "输入推荐"],
    ] as const
  )
    .map(
      ([id, label]) =>
        `<button type="button" data-ai-section="${id}" aria-pressed="${aiSection === id}" class="${aiSection === id ? "active" : ""}">${label}</button>`,
    )
    .join("");
  subnav.querySelectorAll<HTMLButtonElement>("button").forEach((button) =>
    button.addEventListener("click", () => {
      aiSection = button.dataset.aiSection as typeof aiSection;
      renderAI();
    }),
  );
  if (aiSection === "keys") {
    renderKeyDirectory(subnav);
    return;
  }
  if (aiSection !== "models") {
    content.innerHTML = "";
    content.append(subnav);
    const body = document.createElement("div");
    content.append(body);
    renderCreativeOptions(body, store, aiSection, () => writeStore(store), notify);
    return;
  }
  const provider = selectedAIProvider;
  const meta = AI_PROVIDER_META[provider];
  const activeMeta = AI_PROVIDER_META[aiSettings.activeProvider];
  const verified = aiSettings.verified[aiSettings.activeProvider];
  let form = `
    <section class="ai-config-card local-ai-card">
      <div class="ai-config-head"><div><span class="ai-eyebrow">本地优先 · 默认</span><h2>${meta.label}</h2><p>${meta.description}</p></div><a href="${meta.docsUrl}" target="_blank" rel="noreferrer">查看官方说明 ↗</a></div>
      <div class="local-ai-points"><span>✓ 不上传输入内容</span><span>✓ 无 API 费用</span><span>✓ Chrome 自动管理模型</span></div>
    </section>`;
  if (isRemoteProvider(provider)) {
    const config = aiSettings.providers[provider];
    const keyHelp = `<div class="provider-key-help" id="provider-key-help"></div>`;
    form = `
      <section class="ai-config-card">
        <div class="ai-config-head"><div><span class="ai-eyebrow">远程 API</span><h2>${meta.label}</h2><p>${meta.description}</p></div></div>
        <div class="ai-form-grid">
          ${aiField("baseUrl", "API 基础地址", config.baseUrl, { full: true, hint: "保存时会按该提供方自动补全接口路径" })}
          <div class="ai-field full"><label for="ai-api-key">API Key</label><div class="secret-input"><input data-ai-field="apiKey" id="ai-api-key" type="password" value="${escapeHtml(config.apiKey)}" placeholder="粘贴 API Key" autocomplete="off" aria-describedby="ai-key-storage"><button type="button" id="toggle-api-key">显示</button></div>${keyHelp}<small id="ai-key-storage">激活成功后保存在本机，扩展未单独加密。词条备份不含密钥。</small></div>
          <label class="ai-field ai-model-field full"><span>模型 <i>可留空</i></span><div class="ai-model-row"><input data-ai-field="model" id="ai-model" list="ai-model-suggestions" value="${escapeHtml(config.model)}" placeholder="留空即可，由插词自动匹配" autocomplete="off"><button type="button" class="ext-button" id="discover-models">自动匹配</button></div><datalist id="ai-model-suggestions"></datalist><small id="ai-model-hint">不需要猜模型名称；测试连接和保存激活时也会先自动匹配。</small></label>
          ${aiField("maxOutputTokens", "最大输出 Tokens", config.maxOutputTokens, { type: "number", hint: "64–8192；润色通常 600–1200 足够" })}
          ${aiField("temperature", "Temperature", config.temperature, { type: "number", hint: "0–2；较低值更稳定" })}
          ${providerSpecificFields(provider, config)}
        </div>
      </section>`;
  }
  content.innerHTML = `
    <section class="ai-active-card"><div><span class="ai-status-dot"></span><div><small>当前已激活</small><b>${escapeHtml(activeMeta.label)}${verified?.model ? ` · ${escapeHtml(verified.model)}` : ""}</b></div></div><span>${formatVerified(aiSettings.activeProvider)}</span></section>
    <p class="ai-privacy-note">${LOCAL_DISCLOSURE} ${REMOTE_DISCLOSURE} 自动推荐默认关闭。<a href="privacy.html" target="_blank" rel="noopener">隐私政策 ↗</a></p>
    ${aiSettings.activeProvider !== "local" ? '<button class="ext-button" id="stop-remote">停用远程模型</button>' : ""}
    <section class="ai-language-card"><div><h2>润色输出语言</h2><p>默认简体中文；适用于输入框润色和词条正文优化。切换立即保存，无需重新激活模型。</p></div><div class="ai-language-tabs" role="group" aria-label="润色输出语言"><button type="button" data-ai-language="zh-CN" class="${aiSettings.outputLanguage === "zh-CN" ? "active" : ""}" aria-pressed="${aiSettings.outputLanguage === "zh-CN"}">简体中文</button><button type="button" data-ai-language="en" class="${aiSettings.outputLanguage === "en" ? "active" : ""}" aria-pressed="${aiSettings.outputLanguage === "en"}">English</button></div></section>
    <section class="ai-language-card translation-language-card"><div><h2>翻译目标语言</h2><p>输入框翻译默认转为简体中文。翻译与润色使用同一个已激活模型，但目标语言设置彼此独立。</p></div><div class="translation-language-control"><label><span>目标语言</span><select id="translation-target">${AI_TRANSLATION_TARGETS.map((item) => `<option value="${item.id}" ${aiSettings.translationTarget === item.id ? "selected" : ""}>${item.label}</option>`).join("")}</select></label><label class="translation-custom" ${aiSettings.translationTarget === "custom" ? "" : "hidden"}><span>自定义目标语言</span><input id="translation-custom-target" maxlength="40" value="${escapeHtml(aiSettings.customTranslationTarget)}" placeholder="例如：繁体中文、泰语"></label></div></section>
    <div class="ai-provider-tabs" role="tablist" aria-label="AI 提供方">${AI_PROVIDER_IDS.map((value) => `<button role="tab" data-ai-provider="${value}" class="${value === provider ? "active" : ""}" aria-selected="${value === provider}"><span>${AI_PROVIDER_META[value].shortLabel}</span>${aiSettings.activeProvider === value ? "<i>使用中</i>" : ""}</button>`).join("")}</div>
    ${form}
    <section class="ai-action-card"><div id="ai-action-status" class="ai-action-status" role="status">${provider === "local" ? "验证时 Chrome 可能需要下载本地模型。" : "测试或激活都会发送示例请求，可能产生 API 费用。激活成功后保存。"} </div><div class="ai-actions"><button class="ext-button" id="test-ai">测试连接</button><button class="ext-button primary" id="activate-ai">保存并激活</button></div></section>`;

  content.prepend(subnav);
  content.querySelector("#stop-remote")?.addEventListener("click", async () => {
    try {
      const saved = await readAIProviderSettings();
      saved.activeProvider = "local";
      await writeAIProviderSettings(saved);
      aiSettings = saved;
      selectedAIProvider = "local";
      renderAI();
      notify("已停止新的远程调用，服务商配置仍保存在本机");
    } catch {
      notify("未能保存，请重试");
    }
  });
  const languageButtons = content.querySelectorAll<HTMLButtonElement>("[data-ai-language]");
  languageButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      const language = button.dataset.aiLanguage as AIOutputLanguage;
      languageButtons.forEach((item) => (item.disabled = true));
      try {
        await setAIOutputLanguage(language);
        aiSettings.outputLanguage = language;
        languageButtons.forEach((item) => {
          const selected = item.dataset.aiLanguage === language;
          item.classList.toggle("active", selected);
          item.setAttribute("aria-pressed", String(selected));
        });
        notify(language === "en" ? "润色输出已切换为英文" : "润色输出已切换为简体中文");
      } catch {
        notify("语言设置保存失败，请重试");
      } finally {
        languageButtons.forEach((item) => (item.disabled = false));
      }
    });
  });

  const translationSelect = content.querySelector<HTMLSelectElement>("#translation-target")!;
  const customTranslationField = content.querySelector<HTMLElement>(".translation-custom")!;
  const customTranslationInput = content.querySelector<HTMLInputElement>(
    "#translation-custom-target",
  )!;
  translationSelect.addEventListener("change", async () => {
    const target = translationSelect.value as AITranslationTarget;
    translationSelect.disabled = true;
    try {
      await setAITranslationTarget(target);
      aiSettings.translationTarget = target;
      customTranslationField.hidden = target !== "custom";
      if (target === "custom") customTranslationInput.focus();
      notify(
        target === "custom"
          ? "请填写自定义目标语言"
          : `翻译目标已切换为 ${AI_TRANSLATION_TARGETS.find((item) => item.id === target)?.label}`,
      );
    } catch {
      translationSelect.value = aiSettings.translationTarget;
      notify("翻译语言设置保存失败，请重试");
    } finally {
      translationSelect.disabled = false;
    }
  });
  customTranslationInput.addEventListener("change", async () => {
    const value = customTranslationInput.value.trim();
    if (!value) {
      notify("自定义目标语言不能为空");
      customTranslationInput.focus();
      return;
    }
    customTranslationInput.disabled = true;
    try {
      await setAITranslationTarget("custom", value);
      aiSettings.translationTarget = "custom";
      aiSettings.customTranslationTarget = value;
      notify(`翻译目标已设置为 ${value}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "翻译语言设置保存失败，请重试");
    } finally {
      customTranslationInput.disabled = false;
    }
  });

  content.querySelectorAll<HTMLButtonElement>("[data-ai-provider]").forEach((button) => {
    button.addEventListener("click", () => {
      requestedKeyPlatform = null;
      selectedAIProvider = button.dataset.aiProvider as AIProviderId;
      renderAI();
    });
  });
  if (isRemoteProvider(provider)) {
    const config = aiSettings.providers[provider];
    const refreshKeyHelp = () => {
      const help = content.querySelector<HTMLElement>("#provider-key-help")!;
      const origin = apiOrigin(config.baseUrl);
      const platform = provider === "custom" ? "siliconflow" : provider;
      const official = origin && origin === apiOrigin(platformBaseUrl(platform));
      const destination = origin ? `请求将发往 <code>${escapeHtml(origin)}</code>。` : "请先填写服务商提供的 API 基础地址。";
      if (official) {
        help.innerHTML = `<p class="key-console-links">${keyConsoleLinks(platform)}</p>
          <p>登录官网创建并复制 Key，回到这里粘贴并保存。基础插词无需 Key。</p>
          <p>${destination}${platform === "openrouter" ? "OpenRouter 会将请求转交给所选模型的提供方。" : ""}${KEY_CONSOLES[platform].billing ? "余额不足时再充值。" : ""}</p>`;
      } else {
        const expected = requestedKeyPlatform && platform === requestedKeyPlatform
          ? `该平台的官方基础地址为 <code>${platformBaseUrl(platform)}</code>。已保留原配置，切换前请核对地址、密钥、模型和附加请求头。`
          : "请使用该地址运营方签发的密钥。";
        help.innerHTML = `<p>${destination}${expected}</p>`;
      }
    };
    refreshKeyHelp();
    content
      .querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        "[data-ai-field]",
      )
      .forEach((input) => {
        const update = () => {
          const key = input.dataset.aiField as keyof AIProviderConfig;
          if (key === "maxOutputTokens" || key === "temperature") {
            (config[key] as number) = Number(input.value);
          } else {
            (config[key] as string) = input.value;
          }
          if (key === "baseUrl") refreshKeyHelp();
        };
        input.addEventListener("input", update);
        input.addEventListener("change", () => {
          update();
          if (input.dataset.aiField === "thinking") renderAI();
        });
      });
    content
      .querySelector<HTMLButtonElement>("#toggle-api-key")
      ?.addEventListener("click", (event) => {
        const input = content.querySelector<HTMLInputElement>("#ai-api-key")!;
        input.type = input.type === "password" ? "text" : "password";
        (event.currentTarget as HTMLButtonElement).textContent =
          input.type === "password" ? "显示" : "隐藏";
      });
    content
      .querySelector<HTMLButtonElement>("#discover-models")
      ?.addEventListener("click", async (event) => {
        const button = event.currentTarget as HTMLButtonElement;
        const status = content.querySelector<HTMLElement>("#ai-action-status");
        button.disabled = true;
        try {
          const normalized = normalizeAIProviderSettings(aiSettings);
          const currentConfig = normalized.providers[provider];
          await ensureProviderPermission(currentConfig);
          const model = await autoMatchModel(provider, currentConfig, status);
          if (status) {
            status.className = "ai-action-status success";
            status.textContent = `已自动匹配 ${model}。再点“测试连接”可确认当前 Key 能否实际生成内容。`;
          }
        } catch (error) {
          if (status) {
            status.className = "ai-action-status error";
            status.textContent = error instanceof Error ? error.message : "自动匹配模型失败";
          }
        } finally {
          button.disabled = false;
        }
      });
  }
  content.querySelector("#test-ai")?.addEventListener("click", () => void runAIAction("test"));
  content
    .querySelector("#activate-ai")
    ?.addEventListener("click", () => void runAIAction("activate"));
}

function switchMarkup(checked: boolean, key: string, label: string) {
  return `<button type="button" class="switch ${checked ? "active" : ""}" data-setting="${key}" role="switch" aria-label="${label}" aria-checked="${checked}"><span></span></button>`;
}

function renderSettings() {
  content.innerHTML = `
    <div class="ext-settings">
      <section class="ext-card"><h2>浮窗与图标</h2><p>只在可编辑的聊天、写作输入框显示，搜索框不显示。</p>
        <div class="ext-setting"><div><b>显示浮窗</b><small>关闭后仍可使用斜杠菜单和 Cmd/Ctrl + K；下面可单独开关各个图标。</small></div>${switchMarkup(store.settings.pinBarEnabled, "pinBarEnabled", "显示浮窗")}</div>
        <label class="ext-setting"><div><b>浮窗排列</b><small>默认横排；也可切换为竖排</small></div><select id="toolbar-layout"><option value="vertical" ${store.settings.pinBarLayout === "vertical" ? "selected" : ""}>竖排</option><option value="horizontal" ${store.settings.pinBarLayout === "horizontal" ? "selected" : ""}>横排</option></select></label>
        <label class="ext-setting"><div><b>浮窗定位</b><small>侧边模式可拖到左侧历史栏旁；输入框模式跟随外框。双击拖动手柄恢复当前模式默认位置。</small></div><select id="toolbar-placement"><option value="right" ${store.settings.pinBarPlacement === "right" ? "selected" : ""}>页面右侧（可拖动）</option><option value="editor" ${store.settings.pinBarPlacement === "editor" ? "selected" : ""}>贴合输入框左上角</option></select></label>
        <div class="ext-setting"><div><b>图标显示与顺序</b><small>拖拽排序或使用上下按钮；横排从左到右，竖排从上到下。恢复原文仅在可撤销时出现。</small></div></div>
        <div id="toolbar-order">${normalizeToolbarOrder(store.settings.pinBarOrder)
          .map(
            (id, index, items) =>
              `<div class="ext-setting" draggable="true" data-toolbar-id="${id}"><span>⋮⋮ ${TOOLBAR_LABELS[id]}</span><div class="toolbar-icon-actions"><button type="button" class="switch ${store.settings.pinBarHidden.includes(id) ? "" : "active"}" data-toolbar-visible="${id}" role="switch" aria-label="显示${TOOLBAR_LABELS[id]}图标" aria-checked="${!store.settings.pinBarHidden.includes(id)}"><span></span></button><button type="button" class="ext-button" data-toolbar-up="${id}" ${index === 0 ? "disabled" : ""} aria-label="上移${TOOLBAR_LABELS[id]}">↑</button><button type="button" class="ext-button" data-toolbar-down="${id}" ${index === items.length - 1 ? "disabled" : ""} aria-label="下移${TOOLBAR_LABELS[id]}">↓</button></div></div>`,
          )
          .join("")}</div>
        <div class="ext-setting"><div><b>斜杠菜单</b><small>在边界处输入 / 时打开</small></div>${switchMarkup(store.settings.slashEnabled, "slashEnabled", "斜杠菜单")}</div>
        <div class="ext-setting"><div><b>搜索面板</b><small>Cmd/Ctrl + K 打开</small></div>${switchMarkup(store.settings.paletteEnabled, "paletteEnabled", "搜索面板")}</div>
        <label class="ext-setting opacity-setting"><div><b>钉住条透明度</b><small>只调整背景，文字仍保持清晰</small></div><span class="opacity-control"><input id="pin-opacity" type="range" min="35" max="100" step="1" value="${Math.round(store.settings.pinBarOpacity * 100)}"><output id="pin-opacity-value">${Math.round(store.settings.pinBarOpacity * 100)}%</output></span></label>
        <div class="ext-setting"><div><b>输入推荐</b><small>按当前网站与 Skill 推荐；在 AI 配置 → 输入推荐中开启和设置。</small></div></div>
      </section>
      <div class="settings-secondary"><section class="ext-card appearance-card"><h2>词条栏外观</h2><p>选择一套高对比配色，或精确设置自己的颜色。</p>
        <div class="theme-grid">
          ${Object.entries(PIN_BAR_THEMES)
            .map(
              ([value, theme]) =>
                `<button class="theme-choice ${store.settings.pinBarTheme === value ? "active" : ""}" data-theme="${value}"><span style="background:${theme.colors.background};border-color:${theme.colors.border};color:${theme.colors.text}">Aa <i style="color:${theme.colors.hover}">Aa</i></span><b>${theme.name}</b></button>`,
            )
            .join("")}
          <button class="theme-choice ${store.settings.pinBarTheme === "custom" ? "active" : ""}" data-theme="custom"><span style="background:${store.settings.pinBarCustomColors.background};border-color:${store.settings.pinBarCustomColors.border};color:${store.settings.pinBarCustomColors.text}">Aa <i style="color:${store.settings.pinBarCustomColors.hover}">Aa</i></span><b>自定义</b></button>
        </div>
        ${
          store.settings.pinBarTheme === "custom"
            ? `<div class="custom-color-grid">${(
                [
                  ["background", "背景"],
                  ["chip", "按钮底色"],
                  ["text", "默认文字"],
                  ["hover", "悬停文字"],
                  ["border", "边框"],
                ] as Array<[keyof PinBarColors, string]>
              )
                .map(
                  ([key, label]) =>
                    `<label><span>${label}</span><input type="color" data-custom-color="${key}" value="${store.settings.pinBarCustomColors[key]}"><code>${store.settings.pinBarCustomColors[key]}</code></label>`,
                )
                .join("")}</div>`
            : ""
        }
      </section>
      <section class="ext-card"><h2>导入与导出</h2><p>备份包含词条、站点和触发设置，不含 API Key。导入和恢复默认前会自动保留上一份数据。</p><div class="data-buttons"><button class="ext-button" id="export-data">导出 JSON 备份</button><button class="ext-button" id="import-data">导入 JSON 备份</button><button class="ext-button" id="restore-data">恢复上次替换前数据</button><button class="ext-button" id="export-recovery">导出恢复副本</button><button class="ext-button danger" id="reset-data">恢复全部默认设置</button><input id="import-file" type="file" accept=".json,application/json" hidden></div></section></div>
    </div>`;
  content.querySelectorAll<HTMLButtonElement>("[data-setting]").forEach((button) =>
    button.addEventListener("click", async () => {
      const key = button.dataset.setting as
        "slashEnabled" | "paletteEnabled" | "pinBarEnabled" | "disabled";
      if (key === "disabled") return;
      store.settings[key] = !store.settings[key];
      await save();
      content
        .querySelector<HTMLButtonElement>(`[data-setting="${key}"]`)
        ?.focus({ preventScroll: true });
    }),
  );
  content.querySelectorAll<HTMLButtonElement>("[data-toolbar-visible]").forEach((button) => {
    button.addEventListener("click", async () => {
      const action = button.dataset.toolbarVisible as ToolbarAction;
      const hidden = new Set(store.settings.pinBarHidden);
      if (hidden.has(action)) hidden.delete(action);
      else hidden.add(action);
      store.settings.pinBarHidden = [...hidden];
      await save();
      content
        .querySelector<HTMLButtonElement>(`[data-toolbar-visible="${action}"]`)
        ?.focus({ preventScroll: true });
    });
  });
  const opacity = content.querySelector<HTMLInputElement>("#pin-opacity")!;
  for (const [selector, key] of [
    ["#toolbar-layout", "pinBarLayout"],
    ["#toolbar-placement", "pinBarPlacement"],
  ] as const) {
    content
      .querySelector<HTMLSelectElement>(selector)!
      .addEventListener("change", async (event) => {
        const value = (event.target as HTMLSelectElement).value;
        if (key === "pinBarLayout")
          store.settings.pinBarLayout = value === "horizontal" ? "horizontal" : "vertical";
        else store.settings.pinBarPlacement = value === "editor" ? "editor" : "right";
        await save();
      });
  }
  const moveToolbar = async (id: ToolbarAction, target: number) => {
    const order = normalizeToolbarOrder(store.settings.pinBarOrder);
    order.splice(order.indexOf(id), 1);
    order.splice(Math.max(0, Math.min(target, order.length)), 0, id);
    store.settings.pinBarOrder = order;
    await save();
    renderSettings();
  };
  content.querySelectorAll<HTMLElement>("[data-toolbar-id]").forEach((row) => {
    row.draggable = false;
    const handle = row.querySelector<HTMLElement>("span")!;
    handle.style.cssText =
      "cursor:grab;touch-action:none;user-select:none;font-size:15px;padding:8px 0";
    handle.title = "拖动调整顺序，也可使用右侧上下按钮";
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const id = row.dataset.toolbarId as ToolbarAction;
      row.style.opacity = ".55";
      const finish = (end: PointerEvent) => {
        window.removeEventListener("pointerup", finish, true);
        window.removeEventListener("pointercancel", finish, true);
        row.style.opacity = "";
        if (end.type === "pointercancel") return;
        const target = document
          .elementFromPoint(end.clientX, end.clientY)
          ?.closest<HTMLElement>("[data-toolbar-id]");
        if (target && target !== row)
          void moveToolbar(
            id,
            store.settings.pinBarOrder.indexOf(target.dataset.toolbarId as ToolbarAction),
          );
      };
      window.addEventListener("pointerup", finish, true);
      window.addEventListener("pointercancel", finish, true);
    });
  });
  for (const [attribute, delta] of [
    ["toolbarUp", -1],
    ["toolbarDown", 1],
  ] as const) {
    const selector = attribute === "toolbarUp" ? "[data-toolbar-up]" : "[data-toolbar-down]";
    content.querySelectorAll<HTMLButtonElement>(selector).forEach((button) =>
      button.addEventListener("click", () => {
        const id = button.dataset[attribute] as ToolbarAction;
        void moveToolbar(id, store.settings.pinBarOrder.indexOf(id) + delta);
      }),
    );
  }
  const opacityValue = content.querySelector<HTMLOutputElement>("#pin-opacity-value")!;
  opacity.addEventListener("input", () => {
    store.settings.pinBarOpacity = Number(opacity.value) / 100;
    opacityValue.value = `${opacity.value}%`;
  });
  opacity.addEventListener("change", () => {
    void save("钉住条透明度已保存");
  });
  content.querySelectorAll<HTMLButtonElement>("[data-theme]").forEach((button) =>
    button.addEventListener("click", async () => {
      store.settings.pinBarTheme = button.dataset.theme as PinBarThemeId;
      await save("词条栏配色已保存");
    }),
  );
  content.querySelectorAll<HTMLInputElement>("[data-custom-color]").forEach((input) => {
    input.addEventListener("input", () => {
      const key = input.dataset.customColor as keyof PinBarColors;
      store.settings.pinBarCustomColors[key] = input.value;
      const code = input.nextElementSibling;
      if (code) code.textContent = input.value;
    });
    input.addEventListener("change", () => {
      void save("自定义配色已保存");
    });
  });
  content.querySelector("#export-data")?.addEventListener("click", () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(store, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `chaci-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  });
  const file = content.querySelector<HTMLInputElement>("#import-file")!;
  content.querySelector("#import-data")?.addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    try {
      const selected = file.files?.[0];
      if (!selected) return;
      if (selected.size > 5 * 1024 * 1024) throw new Error("备份过大");
      const next = await prepareStore(JSON.parse(await selected.text()));
      await replaceStore(next);
      store = next;
      render();
      notify("备份已导入，原数据可恢复");
    } catch {
      notify("导入失败：请检查备份格式、大小和存储空间；现有数据未改变");
    } finally {
      file.value = "";
    }
  });
  content.querySelector("#restore-data")?.addEventListener("click", async () => {
    if (!confirm("用上次替换前的数据恢复？当前数据会保留为新的恢复副本。")) return;
    try {
      store = await restoreStore();
      render();
      notify("已恢复上次数据");
    } catch (error) {
      notify(error instanceof Error ? error.message : "恢复失败");
    }
  });
  content.querySelector("#export-recovery")?.addEventListener("click", async () => {
    const result = await chrome.storage.local.get(RECOVERY_KEY);
    if (!result[RECOVERY_KEY]) {
      notify("还没有可恢复的副本");
      return;
    }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result[RECOVERY_KEY], null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "chaci-recovery.json";
    anchor.click();
    URL.revokeObjectURL(url);
  });
  content.querySelector("#reset-data")?.addEventListener("click", async () => {
    if (!confirm("恢复默认设置会清除自定义词条，继续吗？")) return;
    try {
      const next = cloneDefaultStore();
      await replaceStore(next);
      store = next;
      render();
      notify("已恢复默认，原数据可恢复");
    } catch {
      notify("恢复默认失败，现有数据未改变");
    }
  });
}

function render() {
  document.querySelectorAll<HTMLButtonElement>(".options-tabs [data-tab]").forEach((button) => {
    const selected = button.dataset.tab === tab;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected)
      document.querySelector("#options-panel")!.setAttribute("aria-labelledby", button.id);
  });
  const [eyebrow, title, description] = PAGE_HEADINGS[tab];
  document.querySelector("#options-eyebrow")!.textContent = eyebrow;
  document.querySelector("#options-title")!.textContent = title;
  document.querySelector("#options-description")!.textContent = description;
  if (tab === "snippets") renderSnippets();
  else if (tab === "sites") renderSites();
  else if (tab === "ai") renderAI();
  else renderSettings();
}

const primaryTabs = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".options-tabs [data-tab]"),
);
primaryTabs.forEach((button, index) => {
  button.addEventListener("click", () => {
    const next = button.dataset.tab as typeof tab;
    if (!store || !aiSettings || tab === next) return;
    tab = next;
    primaryTabs.forEach((item) => {
      const selected = item === button;
      item.classList.toggle("active", selected);
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    document.querySelector("#options-panel")!.setAttribute("aria-labelledby", button.id);
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  button.addEventListener("keydown", (event) => {
    const next =
      event.key === "ArrowDown"
        ? (index + 1) % primaryTabs.length
        : event.key === "ArrowUp"
          ? (index + primaryTabs.length - 1) % primaryTabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? primaryTabs.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    primaryTabs[next].click();
    primaryTabs[next].focus({ preventScroll: true });
  });
});

// Refresh scalar trigger settings without replacing the assistance object held
// by an open creative editor. That editor owns its draft until it is saved.
chrome.storage.onChanged.addListener((changes, area) => {
  if (!["settings", "sites"].includes(tab) || area !== "local" || !changes.chaciStore?.newValue)
    return;
  try {
    store = mergeStore(changes.chaciStore.newValue);
    if (
      tab === "sites" &&
      JSON.stringify((changes.chaciStore.oldValue as ChaciStore | undefined)?.sites) !==
        JSON.stringify(store.sites)
    )
      renderSites();
  } catch {
    /* Unreadable originals remain available through recovery. */
  }
});

window.addEventListener("focus", () => {
  if (store && tab === "settings") render();
});

Promise.all([readStore(), readAIProviderSettings()])
  .then(([storeValue, aiValue]) => {
    store = storeValue;
    aiSettings = aiValue;
    selectedAIProvider = aiSettings.activeProvider;
    if (aiSection !== "models") tab = "ai";
    render();
  })
  .catch(() => notify("无法读取本地数据"));
