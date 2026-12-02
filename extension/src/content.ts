import {
  filterSnippets,
  findSite,
  findSlashContext,
  findTabstops,
  hexToRgbChannels,
  isSiteActive,
  mergeStore,
  optimizePromptWithLocalAI,
  translateTextWithLocalAI,
  resolveTranslationTarget,
  resolvePinBarColors,
  snippetMatchesContext,
  slashMenuLayout,
  clampFloatingPoint,
  SNIPPET_MENU_TABS,
  SNIPPET_USAGE_KEY,
  normalizeSnippetUsage,
  recordSnippetUse,
  snippetMenuItems,
  quickSnippetItems,
  type SnippetMenuTab,
  type FloatingPosition,
  type SlashContext,
  type Snippet,
  type TextRange,
} from "../../src/lib/chaci";
import { readStore, writeStore } from "./storage";
import { normalizeToolbarOrder } from "../../src/lib/chaci/toolbar";
import { readSnippetUsage } from "./snippet-usage";
import {
  contextLabel,
  relevantSnippets,
  creativeSiteRule,
  type CreativeContext,
} from "../../src/lib/chaci/creative-assistant";
import { runLocalOptimization } from "../../src/lib/chaci/local-ai";
import { withAIDeadline } from "../../src/lib/chaci/ai-deadline";
import { composerRoot, readCreativeContext, hasNativePopup } from "./creative-context";
import { isSearchField } from "./search-field";
import { isWritingField } from "./writing-field";

declare global {
  interface Window {
    __chaciLoaded?: boolean;
    __chaciRefresh?: () => Promise<boolean>;
  }
}

if (window.__chaciLoaded) {
  // The popup may ask Chrome to inject immediately after granting permission.
} else {
  window.__chaciLoaded = true;
  const ready = start();
  ready.catch(() => {
    window.__chaciLoaded = false;
  });
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type !== "CHACI_ENSURE_READY") return;
    ready
      .then(() => window.__chaciRefresh?.())
      .then((ok) => reply({ ok }))
      .catch(() => reply({ ok: false }));
    return true;
  });
}

type Editable = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

interface EditorSessionState {
  relativePins?: boolean;
  hidden: string[];
  positions: Record<string, FloatingPosition>;
  menuHidden: string[];
  menuPositions: Record<string, FloatingPosition>;
}

const EDITOR_SESSION_KEY = "chaci-editor-state-v1";

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );

const UI_CSS = `
  .pins .pin-inspire{width:27px;flex:none;padding:0;border-color:transparent;background:transparent;display:grid;place-items:center}.pin-inspire svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.pin-inspire:disabled{opacity:.5;cursor:wait}.pins button:hover{background:var(--pin-chip);color:var(--pin-hover)}.pins .pin-fix.active{background:var(--pin-hover);color:var(--pin-bg)}.pins .pin-drag:disabled{cursor:default;opacity:.4}
  .suggestion{position:fixed;pointer-events:auto;width:min(430px,calc(100vw - 16px));padding:10px 12px;border:1px solid var(--l);border-radius:9px;background:var(--p);box-shadow:0 6px 24px #0002;color:var(--t);font-size:13px}.suggestion p{margin:0 0 8px;white-space:pre-wrap;max-height:90px;overflow:auto}.suggestion footer{display:flex;gap:8px;align-items:center;color:var(--m);font-size:11px}.suggestion button{cursor:pointer;border:1px solid var(--l);border-radius:5px;background:var(--p2);color:var(--t);padding:4px 7px}.suggestion .suggestion-dismiss{margin-left:auto}.creative-pending{position:fixed;pointer-events:auto;right:16px;bottom:18px;width:min(420px,calc(100vw - 32px));padding:14px;border:1px solid var(--l);border-radius:12px;background:var(--p);color:var(--t);box-shadow:0 16px 45px #0004}.creative-pending p{font-size:13px;line-height:1.6;max-height:220px;overflow:auto;white-space:pre-wrap}.creative-pending button{margin:4px;padding:7px;border:1px solid var(--l);border-radius:6px;background:var(--p2);color:var(--t);cursor:pointer}
  .chaci-ui.themed :is(.quick-menu,.menu,.palette,.toast,.dismiss-prompt){background:var(--p);border-color:var(--l)}.chaci-ui.themed .menu-tabs{background:var(--p2)}.chaci-ui.themed .menu-tab:not(.active){color:var(--t)}.chaci-ui.themed .copy small{color:var(--m)}.chaci-ui.themed .item:is(:hover,.active){background:var(--p2)}.chaci-ui.themed .pins .pin-close:hover{background:#f7d5c9;color:#8b251b}.chaci-ui.themed button:focus-visible{outline:2px solid var(--a);outline-offset:-2px}
  .quick-menu{z-index:1}.quick-menu .results{min-height:0;flex:1;max-height:none}.quick-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-top:1px solid var(--l);font-size:11px;color:var(--m)}.quick-footer button{border:0;background:transparent;color:var(--a);padding:6px;cursor:pointer}.quick-menu .copy b{font-size:13px}.quick-menu .copy small{font-size:11px;color:var(--m)}.quick-menu .cmd{font-size:12px}.pins button:focus-visible,.quick-menu button:focus-visible{outline:2px solid var(--a);outline-offset:-2px}
  :host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;color-scheme:dark;font-family:Inter,"PingFang SC","Microsoft YaHei",system-ui,sans-serif}
  *{box-sizing:border-box}.chaci-ui{--p:#15171c;--p2:#1d2027;--t:#f3f1eb;--m:#96999f;--d:#666a72;--l:#373c45;--a:#f2c966;color:var(--t);font-size:12px}
  button,input{font:inherit}.pins,.quick-menu,.menu,.palette,.scrim,.toast,.dismiss-prompt{pointer-events:auto}
  .pins{position:fixed;width:max-content;max-width:calc(100vw - 16px);min-height:36px;padding:4px 8px;border:1px solid var(--pin-border,var(--l));border-radius:9px;background:rgba(var(--pin-bg-rgb,20,22,27),var(--pin-opacity,.92));backdrop-filter:blur(10px);box-shadow:0 12px 35px rgba(0,0,0,.35);display:flex;flex-wrap:wrap;align-items:center;gap:5px;overflow:hidden}
  .pin-controls{display:contents}.pins.vertical{flex-direction:column;flex-wrap:nowrap;max-height:calc(100dvh - 16px);overflow-y:auto;overflow-x:hidden}.pins button{flex-shrink:0}.pin-trailing{border:0;padding:0}
  .pins button{height:27px;padding:0 9px;border:1px solid var(--pin-border,var(--l));border-radius:6px;background:var(--pin-chip,var(--p2));color:var(--pin-text,var(--m));font-size:10px;white-space:nowrap;cursor:pointer}.pins button:hover{color:var(--pin-hover,var(--a))}
  .pins .pin-layout,.pins .pin-quick,.pins .pin-undo,.pins .pin-drag,.pins .pin-fix,.pins .pin-translate,.pins .pin-polish,.pins .pin-close{width:27px;flex:none;padding:0;border-color:transparent;background:transparent;display:grid;place-items:center}.pins .pin-drag{font-size:14px;letter-spacing:-3px;cursor:grab;touch-action:none}.pins .pin-drag:active{cursor:grabbing}.pins .pin-quick svg,.pins .pin-undo svg,.pins .pin-fix svg,.pins .pin-translate svg,.pins .pin-polish svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.pins .pin-quick.active,.pins .pin-fix.active{background:var(--pin-chip,var(--p2));color:var(--pin-hover,var(--a))}.pins :is(.pin-translate,.pin-polish):disabled{cursor:wait;opacity:.75}.pins :is(.pin-translate,.pin-polish).loading svg{animation:chaci-spin .9s linear infinite}@keyframes chaci-spin{to{transform:rotate(360deg)}}.pins .pin-close{font-size:16px}.pins .pin-close:hover{background:rgba(238,129,123,.12);color:#ffaaa4}
  .menu,.quick-menu{position:fixed;width:min(360px,calc(100vw - 16px));max-height:420px;border:1px solid var(--l);border-radius:11px;background:rgba(20,22,27,.985);box-shadow:0 22px 65px rgba(0,0,0,.52);overflow:hidden;display:flex;flex-direction:column}
  .menu-tabs{flex:none;padding:6px;border-top:1px solid var(--l);display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;background:#171a20}.menu-tab{min-width:0;height:29px;padding:0 2px;border:1px solid transparent;border-radius:6px;background:transparent;color:rgb(var(--tab-rgb));font-size:12px;white-space:nowrap;cursor:pointer;transition:background .15s,border-color .15s,color .15s}.menu-tab:not(.active):is(:hover,:focus-visible){background:rgba(var(--tab-rgb),.13);border-color:rgba(var(--tab-rgb),.4)}.menu-tab.active{background:rgb(var(--tab-rgb));color:#11151c;font-weight:700}.menu-tab:focus-visible{outline:2px solid rgb(var(--tab-rgb));outline-offset:1px}
  .menu-head{height:42px;flex:none;padding:0 8px;border-bottom:1px solid #2a2e35;display:flex;align-items:center;gap:6px;color:var(--m);font-size:11px}.menu-count{margin-left:auto;font-size:10px}.menu-tool{width:28px;height:28px;flex:none;display:grid;place-items:center;padding:0;border:0;border-radius:6px;background:transparent;color:var(--m);cursor:pointer}.menu-tool:hover,.menu-tool:focus-visible{background:var(--p2);color:var(--a)}.menu-drag{cursor:grab;touch-action:none;font-size:15px;letter-spacing:-3px}.menu-drag:active{cursor:grabbing}.menu-fix svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.menu-fix.active{color:var(--a);background:rgba(242,201,102,.12)}.menu-close{font-size:18px}.menu-close:hover{color:#ffaaa4}.menu .results{min-height:0;max-height:none;flex:1}.menu .cmd{overflow-wrap:anywhere}.restore-menu{margin-left:auto;border:0;background:transparent;color:var(--a);cursor:pointer;font-size:10px}
  .results{max-height:315px;padding:5px;overflow-y:auto}.item{width:100%;min-height:50px;padding:7px 9px;border:0;border-radius:7px;background:transparent;color:var(--t);display:grid;grid-template-columns:75px minmax(0,1fr) 16px;gap:9px;align-items:center;text-align:left;cursor:pointer}.item.active{background:rgba(242,201,102,.12)}.cmd{color:var(--a);font:10px ui-monospace,monospace}.copy{min-width:0;display:grid;gap:3px}.copy b{font-size:11px}.copy small{overflow:hidden;color:var(--d);font-size:9px;white-space:nowrap;text-overflow:ellipsis}.enter{color:var(--d);font-size:11px}.empty{padding:30px 12px;color:var(--d);font-size:10px;text-align:center}
  .scrim{position:fixed;inset:0;background:rgba(5,6,8,.68);backdrop-filter:blur(5px)}.palette{position:fixed;top:11vh;left:50%;transform:translateX(-50%);width:min(600px,calc(100vw - 22px));border:1px solid var(--l);border-radius:12px;background:#15171c;box-shadow:0 35px 100px rgba(0,0,0,.62);overflow:hidden}.search{height:57px;padding:0 14px;border-bottom:1px solid #2a2e35;display:flex;align-items:center;gap:9px}.search span{color:var(--d)}.search input{flex:1;height:100%;border:0;outline:0;background:transparent;color:var(--t);font-size:13px}.palette .results{max-height:440px}.help{height:36px;padding:0 12px;border-top:1px solid #2a2e35;display:flex;align-items:center;gap:14px;color:var(--d);font-size:8px}
  .toast{position:fixed;left:50%;bottom:25px;transform:translateX(-50%);padding:10px 14px;border:1px solid var(--l);border-radius:8px;background:#1b1e24;color:var(--t);box-shadow:0 15px 45px rgba(0,0,0,.4);font-size:10px}
  .dismiss-prompt{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:calc(100vw - 24px);padding:11px 12px;border:1px solid var(--l);border-radius:10px;background:#171a20;color:var(--t);box-shadow:0 18px 55px rgba(0,0,0,.5);display:flex;align-items:center;gap:13px;font-size:11px}.dismiss-prompt span{white-space:nowrap}.dismiss-actions{display:flex;gap:6px}.dismiss-actions button{height:29px;padding:0 10px;border:1px solid var(--l);border-radius:7px;background:var(--p2);color:var(--m);font-size:10px;white-space:nowrap}.dismiss-actions button:last-child{border-color:rgba(242,201,102,.35);color:var(--a)}
`;

async function start() {
  let [store, usage] = await Promise.all([readStore(), readSnippetUsage()]);
  const hostname = location.hostname;
  const checkAccess = () => chrome.runtime.sendMessage({ type: "CHACI_CHECK_ACCESS" }).then((value) => value === true).catch(() => false);
  let permitted = await checkAccess();
  let uiHost: HTMLDivElement | null = null;
  let shadow: ShadowRoot | null = null;
  let current: Editable | null = null;
  let slash: SlashContext | null = null;
  let menuGroup: SnippetMenuTab = "recent";
  let selected = 0;
  let paletteOpen = false;
  let quickOpen = false;
  let insertionSelection: { editor: Editable; start: number; end: number } | null = null;
  const aiUndo = new WeakMap<Editable, { before: string; after: string }>();
  let paletteQuery = "";
  let composing = false;
  let tabstops: TextRange[] = [];
  let toastText = "";
  let hideTimer = 0;
  let dismissPrompt: { editor: Editable; key: string; kind: "pins" | "menu" } | null = null;
  let dismissTimer = 0;
  const hiddenEditors = new WeakSet<HTMLElement>();
  const dismissedSlashes = new WeakMap<HTMLElement, { start: number; prefix: string }>();
  let draggingOverlay = false;
  let runningAIAction: "polish" | "translate" | "inspire" | null = null;
  let context: CreativeContext | null = null;
  let contextKey = "";
  let frame = 0;
  let geometry = "";
  let contextCheckedAt = 0;
  let observed: Editable | null = null;
  const sizeObserver = new ResizeObserver(() => {
    geometry = "";
  });
  let suggestion: {
    editor: Editable;
    before: string;
    text: string;
    contextKey: string;
    snippet?: Snippet;
    label: string;
  } | null = null;
  let suggestionTimer = 0;
  let suggestionVersion = 0;
  let requestId = "";
  let localRequestAbort: AbortController | null = null;
  let lastAIRequestAt = 0;
  let pendingCreative: { text: string; editor: Editable } | null = null;
  const suggestionCache = new Map<string, string>();
  const editorKeys = new WeakMap<HTMLElement, string>();

  const editorState = loadEditorState();

  const siteCategory = () => findSite(store.sites, hostname, location.protocol)?.category ?? "other";
  const scoped = () =>
    store.snippets.filter((item) => snippetMatchesContext(item, siteCategory(), hostname));
  const active = () => permitted && isSiteActive(store, hostname, location.protocol);
  const slashItems = () => (slash ? snippetMenuItems(scoped(), menuGroup, slash.query, usage) : []);

  function isEditable(value: EventTarget | null): value is Editable {
    return isWritingField(value);
  }

  function editableFromEvent(event: Event): Editable | null {
    if (uiHost && event.composedPath().includes(uiHost)) return null;
    const path = event
      .composedPath()
      .filter((item): item is HTMLElement => item instanceof HTMLElement);
    const formControl = path.find(
      (item) => item instanceof HTMLTextAreaElement || item instanceof HTMLInputElement,
    );
    if (formControl) return isEditable(formControl) ? formControl : null;
    const explicit = path.find((item) =>
      ["true", "plaintext-only"].includes(item.getAttribute("contenteditable") ?? ""),
    );
    if (explicit) return isEditable(explicit) ? explicit : null;
    return path.find((item) => isEditable(item)) ?? null;
  }

  function focusedExcludedField() {
    if (document.activeElement === uiHost) return false;
    let focused = document.activeElement;
    while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
    return (
      focused instanceof HTMLElement &&
      (isSearchField(focused) ||
        (focused.matches('input,textarea,select,[role="textbox"],[contenteditable]') &&
          !isEditable(focused)))
    );
  }

  function leaveEditor() {
    current = null;
    composing = false;
    clearSuggestion();
    slash = null;
    quickOpen = false;
    paletteOpen = false;
    insertionSelection = null;
    tabstops = [];
    dismissPrompt = null;
  }

  function loadEditorState(): EditorSessionState {
    try {
      const parsed = JSON.parse(
        sessionStorage.getItem(EDITOR_SESSION_KEY) ?? "null",
      ) as Partial<EditorSessionState> | null;
      const positions = (value: unknown): Record<string, FloatingPosition> => {
        if (!value || typeof value !== "object") return {};
        return Object.fromEntries(
          Object.entries(value)
            .filter(([, item]) => item && Number.isFinite(item.x) && Number.isFinite(item.y))
            .map(([key, item]) => [
              key,
              {
                x: item.x,
                y: item.y,
                fixed: item.fixed === true,
                relative: item.relative === true,
                placement: item.placement === "right" ? "right" : "editor",
                dock: item.dock === "left" ? "left" : "right",
                fractionY: Number.isFinite(item.fractionY)
                  ? Math.min(1, Math.max(0, item.fractionY))
                  : 0.5,
                ...(Number.isFinite(item.width) && item.width > 0 ? { width: item.width } : {}),
              },
            ]),
        );
      };
      return {
        relativePins: parsed?.relativePins === true,
        hidden: Array.isArray(parsed?.hidden)
          ? parsed.hidden.filter((item): item is string => typeof item === "string")
          : [],
        positions: positions(parsed?.positions),
        menuHidden: Array.isArray(parsed?.menuHidden)
          ? parsed.menuHidden.filter((item): item is string => typeof item === "string")
          : [],
        menuPositions: positions(parsed?.menuPositions),
      };
    } catch {
      return { hidden: [], positions: {}, menuHidden: [], menuPositions: {} };
    }
  }

  function saveEditorState() {
    try {
      sessionStorage.setItem(EDITOR_SESSION_KEY, JSON.stringify(editorState));
    } catch {
      /* Some embedded frames block session storage. */
    }
  }

  function editorKey(editor: Editable): string {
    const cached = editorKeys.get(editor);
    if (cached) return cached;
    const controls = Array.from(
      document.querySelectorAll<HTMLElement>(
        'textarea,input,[contenteditable="true"],[contenteditable="plaintext-only"]',
      ),
    );
    const identity = [
      location.pathname,
      editor.tagName.toLowerCase(),
      editor.id,
      editor.getAttribute("name") ?? "",
      editor.getAttribute("aria-label") ?? "",
      editor.getAttribute("placeholder") ?? "",
      String(Math.max(0, controls.indexOf(editor))),
    ].join("|");
    editorKeys.set(editor, identity);
    return identity;
  }

  function pinBarIsHidden(editor: Editable): boolean {
    return hiddenEditors.has(editor) || editorState.hidden.includes(editorKey(editor));
  }

  function updateContext() {
    const next = current
      ? readCreativeContext(
          current,
          store.settings.assistance,
          textAndCaret(current).text,
          siteCategory(),
        )
      : null;
    const key = JSON.stringify(next);
    const changed = key !== contextKey;
    context = next;
    contextKey = key;
    return changed;
  }

  function quickCandidates() {
    return context ? relevantSnippets(scoped(), context) : scoped();
  }

  function pinAnchor(editor: Editable) {
    const rect = editor.getBoundingClientRect();
    let result = rect;
    let node: HTMLElement | null = editor;
    // Find a bounded, visible composer shell, never the conversation or entire page.
    for (let depth = 0; node && depth < 7; depth++, node = node.parentElement) {
      if (node === document.body || node === document.documentElement) break;
      const outer = node.getBoundingClientRect();
      if (outer.height > Math.max(rect.height + 200, 360) || outer.width > rect.width + 320) break;
      if (node.querySelectorAll('textarea,[contenteditable="true"]').length > 1) break;
      const style = getComputedStyle(node);
      const bordered = parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== "none";
      const explicit = node.matches(
        'form,[data-composer],[data-testid*="composer"],[class*="composer"]',
      );
      if (
        (bordered ||
          explicit ||
          (parseFloat(style.borderRadius) > 0 && style.backgroundColor !== "rgba(0, 0, 0, 0)")) &&
        outer.width >= rect.width &&
        outer.height >= rect.height
      )
        result = outer;
    }
    return result;
  }

  function trackEditor() {
    if (observed !== current) {
      sizeObserver.disconnect();
      observed = current;
      geometry = "";
      if (current) {
        sizeObserver.observe(current);
        sizeObserver.observe(composerRoot(current));
      }
    }
    if (frame || !current || !active() || document.hidden) return;
    frame = requestAnimationFrame(function tick(now) {
      frame = 0;
      if (!current || !active() || document.hidden) {
        sizeObserver.disconnect();
        observed = null;
        return;
      }
      if (!current.isConnected || !isEditable(current) || focusedExcludedField()) {
        leaveEditor();
        discoverEditor();
        render();
        return;
      }
      const r = current.getBoundingClientRect();
      const a = pinAnchor(current);
      const next = [
        r.x,
        r.y,
        r.width,
        r.height,
        a.x,
        a.y,
        a.width,
        a.height,
        innerWidth,
        innerHeight,
        visualViewport?.offsetTop,
        visualViewport?.height,
      ].join(",");
      if (next !== geometry) {
        geometry = next;
        positionOverlays();
      }
      if (suggestion && !canSuggest()) clearSuggestion();
      if (now - contextCheckedAt > 300) {
        contextCheckedAt = now;
        if (updateContext()) {
          clearSuggestion();
          render();
          scheduleSuggestion();
        }
      }
      trackEditor();
    });
  }

  function discoverEditor() {
    if (focusedExcludedField()) {
      leaveEditor();
      render();
      return;
    }
    let focused = document.activeElement;
    while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
    if (isEditable(focused)) current = focused;
    else if (!current?.isConnected) {
      current =
        [
          ...document.querySelectorAll<HTMLElement>(
            'textarea,[contenteditable="true"],[contenteditable="plaintext-only"]',
          ),
        ].find((el) => isEditable(el) && el.getClientRects().length > 0) ?? null;
    }
    updateContext();
    trackEditor();
  }

  function clearSuggestion() {
    window.clearTimeout(suggestionTimer);
    suggestionVersion++;
    suggestion = null;
    if (requestId)
      void chrome.runtime
        .sendMessage({ type: "CHACI_AI_CANCEL_CREATIVE", requestId })
        .catch(() => undefined);
    requestId = "";
    localRequestAbort?.abort();
    localRequestAbort = null;
    shadow?.querySelector(".suggestion")?.remove();
  }

  function editorHasFocus(editor: HTMLElement) {
    let focused = document.activeElement;
    while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
    return (
      focused === editor ||
      editor.contains(focused) ||
      Boolean(shadow?.querySelector(".suggestion")?.contains(focused))
    );
  }

  function canSuggest() {
    if (
      !current ||
      !active() ||
      !store.settings.autocompleteEnabled ||
      composing ||
      paletteOpen ||
      quickOpen ||
      slash ||
      runningAIAction ||
      tabstops.length ||
      pinBarIsHidden(current)
    )
      return false;
    if (
      creativeSiteRule(store.settings.assistance, hostname)?.recommendations === false ||
      !editorHasFocus(current)
    )
      return false;
    const { text, caret } = textAndCaret(current);
    if (
      text.trim().length < 6 ||
      text.length > 12000 ||
      caret !== text.length ||
      hasNativePopup(current)
    )
      return false;
    if (current instanceof HTMLInputElement || current instanceof HTMLTextAreaElement)
      return current.selectionStart === current.selectionEnd;
    return window.getSelection()?.isCollapsed === true;
  }

  async function requestCreative(action: "inspire" | "complete", editor: Editable, id: string) {
    const controller = new AbortController();
    if (action === "complete") localRequestAbort = controller;
    const cancelRemote = () => {
      void chrome.runtime
        .sendMessage({ type: "CHACI_AI_CANCEL_CREATIVE", requestId: id })
        .catch(() => undefined);
    };
    controller.signal.addEventListener("abort", cancelRemote, { once: true });
    try {
      return await withAIDeadline(async (signal) => {
        const response = await chrome.runtime.sendMessage({
          type: "CHACI_AI_CREATIVE",
          action,
          requestId: id,
          text: textAndCaret(editor).text,
          context: readCreativeContext(
            editor,
            store.settings.assistance,
            textAndCaret(editor).text,
            siteCategory(),
          ),
        });
        signal.throwIfAborted();
        if (!response?.ok) throw new Error(response?.error || "AI 请求失败，请到 AI 配置检查模型");
        if (!response.useLocal) return String(response.result ?? "").trim();
        if (action === "complete" && requestId !== id) throw new Error("推荐已过期");
        if (action === "inspire")
          showToast("正在准备 Chrome 本地模型，首次使用可能需要下载；不会打开其他网页");
        return await runLocalOptimization(
          response.input,
          response.system,
          "任务数据：",
          action === "inspire"
            ? (progress) => {
                if (!signal.aborted) showToast(`本地模型下载中：${progress}%；原文保持不变`);
              }
            : undefined,
          undefined,
          undefined,
          signal,
          action !== "complete",
        );
      }, controller);
    } finally {
      controller.signal.removeEventListener("abort", cancelRemote);
      if (localRequestAbort === controller) localRequestAbort = null;
    }
  }

  function scheduleSuggestion() {
    clearSuggestion();
    if (!canSuggest()) return;
    const version = suggestionVersion;
    suggestionTimer = window.setTimeout(async () => {
      if (!canSuggest() || version !== suggestionVersion || !current) return;
      const editor = current;
      updateContext();
      const key = contextKey;
      const before = textAndCaret(editor).text;
      const candidates = quickSnippetItems(quickCandidates(), usage).filter(
        (s) => !before.includes(s.body),
      );
      const mode = store.settings.assistance.recommendationMode;
      const cacheKey = `${key}\n${before}`;
      const cached = suggestionCache.get(cacheKey);
      if (mode !== "ai" && context?.domain !== "unknown" && candidates[0]) {
        suggestion = {
          editor,
          before,
          text: candidates[0].body,
          contextKey: key,
          snippet: candidates[0],
          label: `预设 · ${candidates[0].title}`,
        };
        render();
      }
      if (mode === "preset" || (mode === "mixed" && suggestion)) return;
      try {
        if (!cached && Date.now() - lastAIRequestAt < 3000) {
          // Retry the current draft after the cooldown rather than silently
          // losing the final input event during a burst of typing.
          suggestionTimer = window.setTimeout(
            scheduleSuggestion,
            3000 - (Date.now() - lastAIRequestAt),
          );
          return;
        }
        const id = crypto.randomUUID();
        requestId = id;
        if (!cached) lastAIRequestAt = Date.now();
        const text = cached ?? (await requestCreative("complete", editor, id));
        if (requestId === id) requestId = "";
        if (
          version !== suggestionVersion ||
          current !== editor ||
          !canSuggest() ||
          textAndCaret(editor).text !== before ||
          contextKey !== key
        )
          return;
        if (!text || text === "NONE" || text === before || text.length > 800) return;
        if (suggestionCache.size >= 30)
          suggestionCache.delete(suggestionCache.keys().next().value!);
        suggestionCache.set(cacheKey, text);
        suggestion = { editor, before, text, contextKey: key, label: "AI 建议" };
        render();
      } catch (error) {
        if (version === suggestionVersion)
          showToast(error instanceof Error ? error.message : "推荐暂不可用");
      }
    }, 800);
  }

  function acceptSuggestion() {
    const next = suggestion;
    updateContext();
    if (
      !next ||
      !canSuggest() ||
      current !== next.editor ||
      textAndCaret(next.editor).text !== next.before ||
      next.contextKey !== contextKey
    ) {
      clearSuggestion();
      return false;
    }
    clearSuggestion();
    const prefix = /\s$/.test(next.before) ? "" : "\n";
    if (!replaceText(next.editor, next.before.length, next.before.length, prefix + next.text))
      return false;
    aiUndo.set(next.editor, { before: next.before, after: textAndCaret(next.editor).text });
    tabstops = findTabstops(next.text, next.before.length + prefix.length);
    if (tabstops[0]) setSelection(next.editor, tabstops[0].start, tabstops[0].end);
    if (next.snippet) {
      usage = recordSnippetUse(usage, next.snippet.id);
      void chrome.runtime
        .sendMessage({ type: "CHACI_RECORD_SNIPPET_USE", id: next.snippet.id })
        .catch(() => undefined);
    }
    clearSuggestion();
    render();
    return true;
  }

  async function inspire() {
    if (!current || runningAIAction) return;
    clearSuggestion();
    quickOpen = false;
    const editor = current;
    const before = textAndCaret(editor).text;
    updateContext();
    const key = contextKey;
    runningAIAction = "inspire";
    render();
    try {
      const result = await requestCreative("inspire", editor, crypto.randomUUID());
      if (!result) throw new Error("模型没有返回灵感，请重试");
      updateContext();
      if (
        current !== editor ||
        !editor.isConnected ||
        !active() ||
        pinBarIsHidden(editor) ||
        textAndCaret(editor).text !== before ||
        key !== contextKey
      ) {
        pendingCreative = { editor, text: result };
        showToast("输入或创作模式已变化，灵感已暂存，请确认后插入");
        return;
      }
      const addition = (before.trim() ? "\n\n" : "") + result;
      if (!replaceText(editor, before.length, before.length, addition))
        throw new Error("无法插入，请重试");
      aiUndo.set(editor, { before, after: textAndCaret(editor).text });
      slash = null;
      tabstops = [];
      showToast("灵感已插入，可撤销；请确认后自行发送");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "灵感生成失败，请检查 AI 配置");
    } finally {
      runningAIAction = null;
      render();
    }
  }

  function ensureUI() {
    if (uiHost?.isConnected && shadow) return;
    uiHost = document.createElement("div");
    uiHost.id = "chaci-extension-root";
    uiHost.dataset.chaciIgnore = "true";
    shadow = uiHost.attachShadow({ mode: "open" });
    // Shadow DOM isolates styles, not composed events. Keep extension controls
    // away from host document-level navigation/submit handlers. Bubble phase
    // preserves target handlers, editor events and our capture-phase dragging.
    for (const type of [
      "pointerdown",
      "pointerup",
      "mousedown",
      "mouseup",
      "click",
      "dblclick",
      "auxclick",
      "contextmenu",
      "touchstart",
      "touchend",
      "keydown",
      "keyup",
    ]) {
      shadow.addEventListener(type, (event) => event.stopPropagation());
    }
    const style = document.createElement("style");
    style.textContent = UI_CSS;
    shadow.append(style);
    document.documentElement.append(uiHost);
  }

  function textAndCaret(element: Editable) {
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      return { text: element.value, caret: element.selectionStart ?? element.value.length };
    }
    const selection = window.getSelection();
    const text = element.textContent ?? "";
    if (!selection?.rangeCount || !element.contains(selection.anchorNode))
      return { text, caret: text.length };
    const range = selection.getRangeAt(0).cloneRange();
    const before = range.cloneRange();
    before.selectNodeContents(element);
    before.setEnd(range.endContainer, range.endOffset);
    return { text, caret: before.toString().length };
  }

  function setContentSelection(element: HTMLElement, start: number, end: number) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    let offset = 0;
    let startNode: Node | null = null;
    let endNode: Node | null = null;
    let startOffset = 0;
    let endOffset = 0;
    while ((node = walker.nextNode())) {
      const length = node.textContent?.length ?? 0;
      if (!startNode && start <= offset + length) {
        startNode = node;
        startOffset = Math.max(0, start - offset);
      }
      if (end <= offset + length) {
        endNode = node;
        endOffset = Math.max(0, end - offset);
        break;
      }
      offset += length;
    }
    if (!startNode || !endNode) return false;
    const range = document.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return true;
  }

  function rememberInsertionSelection() {
    if (!current) return;
    if (current instanceof HTMLInputElement || current instanceof HTMLTextAreaElement) {
      insertionSelection = {
        editor: current,
        start: current.selectionStart ?? 0,
        end: current.selectionEnd ?? 0,
      };
      return;
    }
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const caret = textAndCaret(current).caret;
    if (!range || !current.contains(range.commonAncestorContainer)) {
      insertionSelection = { editor: current, start: caret, end: caret };
      return;
    }
    const before = range.cloneRange();
    before.selectNodeContents(current);
    before.setEnd(range.startContainer, range.startOffset);
    insertionSelection = { editor: current, start: before.toString().length, end: caret };
  }

  function setSelection(element: Editable, start: number, end: number) {
    element.focus();
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)
      element.setSelectionRange(start, end);
    else setContentSelection(element, start, end);
  }

  function replaceText(element: Editable, start: number, end: number, text: string): boolean {
    element.focus();
    setSelection(element, start, end);
    // Chrome otherwise collapses a suffix's leading space when a multiline
    // insertion splits a normal-white-space contenteditable into blocks.
    const previousWhiteSpace = element.style.whiteSpace;
    const preserveWhitespace =
      element.isContentEditable && getComputedStyle(element).whiteSpace === "normal";
    if (preserveWhitespace) element.style.whiteSpace = "pre-wrap";
    let inserted = false;
    try {
      inserted = document.execCommand("insertText", false, text);
    } finally {
      if (preserveWhitespace) element.style.whiteSpace = previousWhiteSpace;
    }
    if (inserted) return true;
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      const before = element.value.slice(0, start);
      const after = element.value.slice(end);
      const prototype =
        element instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      setter?.call(element, before + text + after);
      element.setSelectionRange(start + text.length, start + text.length);
      element.dispatchEvent(
        new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }),
      );
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    const selection = window.getSelection();
    if (!selection?.rangeCount) return false;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const textNode = document.createTextNode(text);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    element.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }),
    );
    return true;
  }

  async function insert(snippet: Snippet, replaceSlash: boolean) {
    if (!current || !document.contains(current)) {
      await navigator.clipboard.writeText(snippet.body);
      showToast("已复制，请点输入框后粘贴");
      paletteOpen = false;
      render();
      return;
    }
    if ((!quickOpen && !paletteOpen) || insertionSelection?.editor !== current)
      rememberInsertionSelection();
    const { caret } = textAndCaret(current);
    const range =
      replaceSlash && slash ? slash : (insertionSelection ?? { start: caret, end: caret });
    if (!replaceText(current, range.start, range.end, snippet.body)) {
      await navigator.clipboard.writeText(snippet.body);
      showToast("插入失败，已复制到剪贴板");
      return;
    }
    usage = recordSnippetUse(usage, snippet.id);
    void chrome.runtime
      .sendMessage({ type: "CHACI_RECORD_SNIPPET_USE", id: snippet.id })
      .catch(() => undefined);
    tabstops = findTabstops(snippet.body, range.start);
    const first = tabstops[0];
    if (first)
      requestAnimationFrame(() => current && setSelection(current, first.start, first.end));
    slash = null;
    paletteOpen = false;
    quickOpen = false;
    insertionSelection = null;
    paletteQuery = "";
    render();
  }

  function showToast(message: string) {
    toastText = message;
    render();
    window.setTimeout(() => {
      if (toastText === message) {
        toastText = "";
        render();
      }
    }, 1800);
  }

  function updateSlash() {
    quickOpen = false;
    if (!current || !store.settings.slashEnabled || composing) {
      slash = null;
    } else {
      const value = textAndCaret(current);
      const next = findSlashContext(value.text, value.caret);
      if (next && (!slash || next.start !== slash.start)) menuGroup = "recent";
      const dismissed = dismissedSlashes.get(current);
      const sameTrigger =
        next &&
        dismissed &&
        next.start === dismissed.start &&
        value.text.slice(0, next.start) === dismissed.prefix;
      if (!sameTrigger) dismissedSlashes.delete(current);
      slash = sameTrigger || editorState.menuHidden.includes(editorKey(current)) ? null : next;
    }
    selected = 0;
    render();
  }

  function positionOverlays() {
    if (!shadow || !current || draggingOverlay) return;
    const rect = current.getBoundingClientRect();
    const pins = shadow.querySelector<HTMLElement>(".pins");
    if (pins) {
      const anchor = pinAnchor(current);
      pins.style.maxWidth = `${store.settings.pinBarLayout === "vertical" ? 48 : innerWidth - 16}px`;
      const offset = editorState.positions[editorKey(current)] ?? { x: 0, y: 0 };
      if (store.settings.pinBarPlacement === "editor" && offset.fixed && !offset.relative) {
        offset.x -= anchor.left;
        offset.y -= anchor.top - pins.offsetHeight - 7;
        offset.relative = true;
        saveEditorState();
      }
      const side = store.settings.pinBarPlacement === "right";
      const sameSpace = (offset.placement ?? "editor") === store.settings.pinBarPlacement;
      const left = side
        ? sameSpace && offset.dock === "left"
          ? 8 + offset.x
          : innerWidth - pins.offsetWidth - 8 - (sameSpace ? offset.x : 0)
        : anchor.left + (sameSpace ? offset.x : 0);
      const top = side
        ? 8 +
          Math.max(0, innerHeight - pins.offsetHeight - 16) *
            (sameSpace ? (offset.fractionY ?? 0.5) : 0.5)
        : anchor.top - pins.offsetHeight - 7 + (sameSpace ? offset.y : 0);
      pins.style.left = `${Math.max(8, Math.min(left, innerWidth - pins.offsetWidth - 8))}px`;
      pins.style.top = `${Math.max(8, Math.min(top, innerHeight - pins.offsetHeight - 8))}px`;
    }
    const suggestionBox = shadow.querySelector<HTMLElement>(".suggestion");
    if (suggestionBox) {
      const anchor = pins?.getBoundingClientRect();
      const above = (anchor?.top ?? rect.top) - suggestionBox.offsetHeight - 6;
      const point = clampFloatingPoint(
        rect.left,
        above >= 8 ? above : rect.bottom + 6,
        { width: suggestionBox.offsetWidth, height: suggestionBox.offsetHeight },
        { width: innerWidth, height: innerHeight },
      );
      suggestionBox.style.left = `${point.x}px`;
      suggestionBox.style.top = `${point.y}px`;
    }
    const quick = shadow.querySelector<HTMLElement>(".quick-menu");
    if (quick && pins) {
      const anchor = pins.getBoundingClientRect();
      const above = anchor.top - 14;
      const below = innerHeight - anchor.bottom - 14;
      const height = Math.min(420, Math.max(above, below), innerHeight - 16);
      quick.style.maxHeight = `${Math.max(90, height)}px`;
      const top =
        above >= quick.offsetHeight || above > below
          ? anchor.top - quick.offsetHeight - 6
          : anchor.bottom + 6;
      const point = clampFloatingPoint(
        anchor.left,
        top,
        { width: quick.offsetWidth, height: quick.offsetHeight },
        { width: innerWidth, height: innerHeight },
      );
      quick.style.left = `${point.x}px`;
      quick.style.top = `${point.y}px`;
    }
    const menu = shadow.querySelector<HTMLElement>(".menu");
    if (menu) {
      const viewport = { width: innerWidth, height: innerHeight };
      const saved = editorState.menuPositions[editorKey(current)];
      menu.style.width = `${slashMenuLayout(rect, viewport, 420, saved).width}px`;
      const chromeHeight =
        (menu.querySelector<HTMLElement>(".menu-head")?.offsetHeight ?? 42) +
        (menu.querySelector<HTMLElement>(".menu-tabs")?.offsetHeight ?? 75) +
        2;
      const height =
        (menu.querySelector<HTMLElement>(".results")?.scrollHeight ?? 0) + chromeHeight;
      const layout = slashMenuLayout(rect, viewport, height, saved, chromeHeight + 50);
      menu.style.height = `${layout.height}px`;
      menu.style.left = `${layout.x}px`;
      menu.style.top = `${layout.y}px`;
    }
  }

  function dismissSlash(offerMemory = true) {
    if (!current || !slash) return;
    dismissedSlashes.set(current, {
      start: slash.start,
      prefix: textAndCaret(current).text.slice(0, slash.start),
    });
    slash = null;
    if (offerMemory) {
      dismissPrompt = { editor: current, key: editorKey(current), kind: "menu" };
      window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => {
        dismissPrompt = null;
        render();
      }, 6500);
    }
    render();
  }

  function beginMenuDrag(menu: HTMLElement, event: PointerEvent) {
    if (!current || event.button !== 0) return;
    const editor = current;
    const start = menu.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    event.preventDefault();
    event.stopPropagation();
    draggingOverlay = true;
    const move = (next: PointerEvent) => {
      if (!moved && Math.hypot(next.clientX - startX, next.clientY - startY) < 3) return;
      moved = true;
      const point = clampFloatingPoint(
        start.left + next.clientX - startX,
        start.top + next.clientY - startY,
        { width: menu.offsetWidth, height: menu.offsetHeight },
        { width: innerWidth, height: innerHeight },
      );
      menu.style.left = `${point.x}px`;
      menu.style.top = `${point.y}px`;
    };
    const finish = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", finish, true);
      draggingOverlay = false;
      if (!moved) return;
      if (document.contains(editor)) {
        const rect = editor.getBoundingClientRect();
        const key = editorKey(editor);
        const point = menu.getBoundingClientRect();
        editorState.menuPositions[key] = editorState.menuPositions[key]?.fixed
          ? { x: point.left, y: point.top, fixed: true, width: point.width }
          : {
              x: point.left - rect.left,
              y: point.top - rect.top,
              fixed: false,
              width: point.width,
            };
        saveEditorState();
      }
      render();
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", finish, true);
  }

  function toggleMenuFixed(menu: HTMLElement) {
    if (!current) return;
    const key = editorKey(current);
    const rect = current.getBoundingClientRect();
    const point = menu.getBoundingClientRect();
    const fixed = Boolean(editorState.menuPositions[key]?.fixed);
    editorState.menuPositions[key] = fixed
      ? { x: point.left - rect.left, y: point.top - rect.top, fixed: false, width: point.width }
      : { x: point.left, y: point.top, fixed: true, width: point.width };
    saveEditorState();
    showToast(fixed ? "斜杠菜单将跟随输入框" : "斜杠菜单已固定在当前位置");
  }

  function beginPinDrag(pins: HTMLElement, event: PointerEvent) {
    if (!current || event.button !== 0 || editorState.positions[editorKey(current)]?.fixed) return;
    const editor = current;
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = Number.parseFloat(pins.style.left) || pins.getBoundingClientRect().left;
    const startTop = Number.parseFloat(pins.style.top) || pins.getBoundingClientRect().top;
    event.preventDefault();
    event.stopPropagation();
    draggingOverlay = true;

    const move = (next: PointerEvent) => {
      const left = Math.max(
        8,
        Math.min(startLeft + next.clientX - startX, innerWidth - pins.offsetWidth - 8),
      );
      const top = Math.max(
        8,
        Math.min(startTop + next.clientY - startY, innerHeight - pins.offsetHeight - 8),
      );
      pins.style.left = `${left}px`;
      pins.style.top = `${top}px`;
    };
    const finish = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", finish, true);
      draggingOverlay = false;
      if (!document.contains(editor)) return;
      const rect = pinAnchor(editor);
      const key = editorKey(editor);
      const left = Number.parseFloat(pins.style.left) || rect.left;
      const top = Number.parseFloat(pins.style.top) || rect.top - pins.offsetHeight - 7;
      editorState.positions[key] = {
        x: left - rect.left,
        y: top - (rect.top - pins.offsetHeight - 7),
        fixed: false,
        relative: true,
        placement: store.settings.pinBarPlacement,
        ...(store.settings.pinBarPlacement === "right"
          ? {
              dock:
                left + pins.offsetWidth / 2 < innerWidth / 2
                  ? ("left" as const)
                  : ("right" as const),
              x:
                left + pins.offsetWidth / 2 < innerWidth / 2
                  ? left - 8
                  : innerWidth - pins.offsetWidth - 8 - left,
              fractionY: Math.min(
                1,
                Math.max(0, (top - 8) / Math.max(1, innerHeight - pins.offsetHeight - 16)),
              ),
            }
          : {}),
      };
      saveEditorState();
      render();
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", finish, true);
  }

  function togglePinFixed(pins: HTMLElement) {
    if (!current) return;
    const key = editorKey(current);
    const rect = pinAnchor(current);
    const left = Number.parseFloat(pins.style.left) || pins.getBoundingClientRect().left;
    const top = Number.parseFloat(pins.style.top) || pins.getBoundingClientRect().top;
    const fixed = Boolean(editorState.positions[key]?.fixed);
    editorState.positions[key] = {
      x:
        store.settings.pinBarPlacement === "right"
          ? left + pins.offsetWidth / 2 < innerWidth / 2
            ? left - 8
            : innerWidth - pins.offsetWidth - 8 - left
          : left - rect.left,
      y: top - (rect.top - pins.offsetHeight - 7),
      fixed: !fixed,
      relative: true,
      ...(store.settings.pinBarPlacement === "right"
        ? {
            placement: "right",
            dock: left + pins.offsetWidth / 2 < innerWidth / 2 ? "left" : "right",
            fractionY: Math.min(
              1,
              Math.max(0, (top - 8) / Math.max(1, innerHeight - pins.offsetHeight - 16)),
            ),
          }
        : { placement: "editor" }),
    };
    saveEditorState();
    showToast(
      fixed
        ? "已解锁，可拖动调整位置"
        : store.settings.pinBarPlacement === "right"
          ? "已锁定侧边位置"
          : "已锁定相对位置，仍跟随输入框",
    );
  }

  async function transformCurrentInput(action: "polish" | "translate") {
    if (!current || runningAIAction) return;
    clearSuggestion();
    quickOpen = false;
    const editor = current;
    const { text } = textAndCaret(editor);
    const source = text.trim();
    if (!source) {
      showToast(action === "translate" ? "请先输入需要翻译的内容" : "请先输入需要润色的内容");
      return;
    }
    runningAIAction = action;
    render();
    try {
      const response = await chrome.runtime.sendMessage({
        type: action === "translate" ? "CHACI_AI_TRANSLATE" : "CHACI_AI_POLISH",
        text: source,
      });
      if (!response?.ok)
        throw new Error(
          response?.error || `AI ${action === "translate" ? "翻译" : "润色"}失败，请重试`,
        );
      const result = response.useLocal
        ? action === "translate"
          ? await translateTextWithLocalAI(
              source,
              response.translationTarget,
              response.customTranslationTarget,
              (progress) => {
                if (progress < 100) showToast(`正在下载本地 AI 模型… ${progress}%`);
              },
            )
          : await optimizePromptWithLocalAI(
              source,
              (progress) => {
                if (progress < 100) showToast(`正在下载本地 AI 模型… ${progress}%`);
              },
              undefined,
              response.outputLanguage,
            )
        : String(response.result ?? "").trim();
      if (!result) throw new Error("模型没有返回可用文字");
      if ((result.match(/___/g)?.length ?? 0) !== (source.match(/___/g)?.length ?? 0)) {
        throw new Error(
          `AI ${action === "translate" ? "翻译" : "润色"}结果改变了 ___ 空位，已保留原文`,
        );
      }
      if (!document.contains(editor) || current !== editor || !active())
        throw new Error("原输入框已经关闭或切换，未写入结果");
      if (textAndCaret(editor).text !== text) {
        throw new Error(
          `${action === "translate" ? "翻译" : "润色"}期间输入内容发生了变化，未覆盖新内容；请再次点击`,
        );
      }
      if (!replaceText(editor, 0, text.length, result)) throw new Error("无法改写当前输入框");
      aiUndo.set(editor, { before: text, after: result });
      slash = null;
      tabstops = [];
      const target =
        action === "translate"
          ? resolveTranslationTarget(response.translationTarget, response.customTranslationTarget)
              .label
          : "";
      showToast(
        action === "translate"
          ? `已由 ${response.providerLabel ?? "AI"} 翻译为${target}，请确认后发送`
          : `已由 ${response.providerLabel ?? "AI"} 润色，请确认后发送`,
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : `AI ${action === "translate" ? "翻译" : "润色"}失败，请到设置中检查模型`,
      );
    } finally {
      runningAIAction = null;
      render();
    }
  }

  function itemMarkup(snippet: Snippet, index: number) {
    const escape = (value: string) =>
      value.replace(
        /[&<>"']/g,
        (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
      );
    return `<button class="item ${index === selected ? "active" : ""}" data-snippet="${escape(snippet.id)}" title="${escape(snippet.body)}"><span class="cmd">/${escape(snippet.command)}</span><span class="copy"><b>${escape(snippet.title)}</b><small>${escape(snippet.body)}</small></span><span class="enter">${index === selected ? "↵" : ""}</span></button>`;
  }

  function render() {
    if (draggingOverlay) return;
    if (current && !isEditable(current)) leaveEditor();
    if (!active() || focusedExcludedField()) {
      if (focusedExcludedField()) leaveEditor();
      uiHost?.remove();
      uiHost = null;
      shadow = null;
      return;
    }
    ensureUI();
    if (!shadow) return;
    shadow.querySelector(".chaci-ui")?.remove();
    const container = document.createElement("div");
    container.className = "chaci-ui themed";
    trackEditor();
    if (!store.settings.pinBarEnabled || store.settings.pinBarHidden.includes("quick"))
      quickOpen = false;
    const available = scoped();
    const menuItems = slashItems();
    if (slash) selected = Math.min(selected, Math.max(0, menuItems.length - 1));
    const paletteItems = paletteOpen ? filterSnippets(available, paletteQuery, 12) : [];
    const quickItems = quickSnippetItems(quickCandidates(), usage);
    const undo = current ? aiUndo.get(current) : undefined;
    const canUndo = Boolean(current && undo && textAndCaret(current).text === undo.after);
    const colors = resolvePinBarColors(
      store.settings,
      matchMedia("(prefers-color-scheme: dark)").matches,
    );
    container.style.cssText = `--p:${colors.background};--p2:${colors.chip};--t:${colors.text};--m:${colors.text};--d:${colors.text};--l:${colors.border};--a:${colors.hover};--pin-bg:${colors.background};--pin-chip:${colors.chip};--pin-hover:${colors.hover}`;
    const pinStyle = `--pin-opacity:${store.settings.pinBarOpacity};--pin-bg-rgb:${hexToRgbChannels(colors.background)};--pin-chip:${colors.chip};--pin-text:${colors.text};--pin-hover:${colors.hover};--pin-border:${colors.border}`;
    const fixed = current ? Boolean(editorState.positions[editorKey(current)]?.fixed) : false;
    const menuFixed = current
      ? Boolean(editorState.menuPositions[editorKey(current)]?.fixed)
      : false;
    container.innerHTML = `
      ${current && store.settings.pinBarEnabled && !pinBarIsHidden(current) ? `<div class="pins" style="${pinStyle}"><div class="pin-controls pin-leading"><button class="pin-drag" aria-label="拖动词条栏" title="拖动调整位置，双击恢复默认">⋮⋮</button><button class="pin-fix ${fixed ? "active" : ""}" aria-label="${fixed ? "取消固定词条栏" : "固定词条栏位置"}" aria-pressed="${fixed}" title="${fixed ? "取消固定，恢复跟随输入框" : "固定在当前位置"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8l-2 6 3 3v2H7v-2l3-3ZM12 15v6"/></svg></button></div><button class="pin-quick ${quickOpen ? "active" : ""}" aria-label="常用提示词" aria-expanded="${quickOpen}" aria-controls="chaci-quick-menu" title="常用提示词：最近使用与预设推荐"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v17l-6-4-6 4ZM9 7h6"/></svg></button><div class="pin-controls pin-trailing"><button class="pin-translate ${runningAIAction === "translate" ? "loading" : ""}" ${runningAIAction ? "disabled" : ""} aria-label="${runningAIAction === "translate" ? "正在翻译" : "翻译已输入内容"}" title="把当前输入框全文翻译为后台设置的目标语言；不会自动发送"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h10m-5-3v3m-3 3 6 6m0-8-7 9m9 2 4-9 4 9m-6-3h4"/></svg></button><button class="pin-polish ${runningAIAction === "polish" ? "loading" : ""}" ${runningAIAction ? "disabled" : ""} aria-label="${runningAIAction === "polish" ? "正在润色" : "AI 润色已输入内容"}" title="读取当前输入，调用已激活模型润色并回填；不会自动发送"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l9-9 3 3-9 9-4 1ZM15 6V3m4 5 3-2m-2 6h3"/></svg></button>${canUndo ? `<button class="pin-undo" aria-label="恢复 AI 改写前的原文" title="恢复本次润色或翻译前的原文" ${runningAIAction ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l-6 5 6 5m-5-5h9q7 0 7 8v2"/></svg></button>` : ""}<button class="pin-close" aria-label="关闭当前输入框的词条栏" title="仅关闭当前输入框">×</button></div></div>` : ""}
      ${quickOpen && current && store.settings.pinBarEnabled && !pinBarIsHidden(current) ? `<section id="chaci-quick-menu" class="quick-menu" aria-label="常用提示词"><header class="menu-head"><span>最近常用 · 预设推荐</span><span class="menu-count">${quickItems.length} 条</span><button class="menu-tool quick-close" aria-label="收起常用提示词">×</button></header><div class="results">${quickItems.length ? quickItems.map(itemMarkup).join("") : '<div class="empty">当前站点没有可用词条，可在后台添加或调整作用范围。</div>'}</div><footer class="quick-footer"><span>↑↓ 选择 · Enter 插入 · Esc 收起</span><button class="quick-search">搜索全部</button></footer></section>` : ""}
      ${slash ? `<section class="menu" aria-label="插词斜杠菜单"><header class="menu-head"><button class="menu-tool menu-drag" aria-label="拖动斜杠菜单" title="拖动调整位置，双击恢复默认">⋮⋮</button><span>${slash.query && menuGroup === "recent" ? "搜索全部分类" : "插词"}</span><span class="menu-count">${menuItems.length} 个结果</span><button class="menu-tool menu-fix ${menuFixed ? "active" : ""}" aria-label="${menuFixed ? "取消固定斜杠菜单" : "固定斜杠菜单位置"}" aria-pressed="${menuFixed}" title="${menuFixed ? "取消固定，跟随输入框" : "固定在当前位置"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8l-2 6 3 3v2H7v-2l3-3ZM12 15v6"/></svg></button><button class="menu-tool menu-close" aria-label="关闭斜杠菜单" title="关闭插词菜单，保留原生 / 命令">×</button></header><div class="results" id="chaci-menu-results" role="tabpanel" aria-label="词条列表">${menuItems.length ? menuItems.map(itemMarkup).join("") : `<div class="empty">${slash.query ? "没有匹配词条，请切换分类或调整关键词。" : "当前站点暂无此分类词条，可在后台调整词条作用范围。"}</div>`}</div><footer class="menu-tabs" role="tablist" aria-label="插词分类">${SNIPPET_MENU_TABS.map((tab) => `<button type="button" class="menu-tab ${menuGroup === tab.id ? "active" : ""}" role="tab" aria-selected="${menuGroup === tab.id}" aria-controls="chaci-menu-results" tabindex="${menuGroup === tab.id ? 0 : -1}" data-menu-group="${tab.id}" style="--tab-rgb:${tab.color}" title="${tab.id === "recent" ? "按最近使用和频率排序；没有记录时推荐常用词条" : tab.label}">${tab.label}</button>`).join("")}</footer></section>` : ""}
      ${paletteOpen ? `<div class="scrim"></div><section class="palette"><label class="search"><span>⌕</span><input id="palette-input" value="${escapeHtml(paletteQuery)}" placeholder="搜索命令、标题或正文…"></label><div class="results">${paletteItems.length ? paletteItems.map(itemMarkup).join("") : '<div class="empty">没有找到词条</div>'}</div><footer class="help">↑↓ 选择 · ↵ 插入 · Esc 关闭${current && editorState.menuHidden.includes(editorKey(current)) ? '<button class="restore-menu">恢复此输入框的斜杠菜单</button>' : ""}</footer></section>` : ""}
      ${toastText ? `<div class="toast">${escapeHtml(toastText)}</div>` : ""}
      ${dismissPrompt ? `<div class="dismiss-prompt"><span>${dismissPrompt.kind === "menu" ? "已关闭本次斜杠菜单，保留原生 /。仅在此输入框记住？" : "已关闭当前输入框。要在此标签页记住吗？其他标签页不受影响。"}</span><div class="dismiss-actions"><button data-dismiss="undo">撤销</button><button data-dismiss="remember">在此标签页记住</button></div></div>` : ""}
    `;
    shadow.append(container);
    const pinLeading = container.querySelector(".pin-leading");
    const dragButton = container.querySelector<HTMLButtonElement>(".pin-drag");
    if (dragButton) dragButton.disabled = fixed;
    const fixButton = container.querySelector<HTMLButtonElement>(".pin-fix");
    if (fixButton)
      fixButton.title = fixed
        ? "解锁拖动"
        : store.settings.pinBarPlacement === "right"
          ? "锁定侧边位置"
          : "锁定相对位置，仍跟随输入框";
    if (fixButton && fixed) {
      fixButton.style.background = colors.hover;
      fixButton.style.color = colors.background;
    }
    if (pinLeading) {
      const bulb = document.createElement("button");
      bulb.type = "button";
      bulb.className = "pin-inspire";
      bulb.disabled = Boolean(runningAIAction);
      bulb.setAttribute(
        "aria-label",
        runningAIAction === "inspire" ? "正在运行场景技能" : "场景技能",
      );
      bulb.title = `场景技能：生成创意 / 工作提示词\n${context ? contextLabel(context) : "未识别创作模式"}\n右键调整方案和输出方式`;
      bulb.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10l6-7 6 7-4 6h-4Zm4 9h4m-3 2h2"/></svg>';
      bulb.addEventListener("mousedown", (e) => e.preventDefault());
      bulb.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        void inspire();
      });
      bulb.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        void chrome.runtime
          .sendMessage({ type: "CHACI_OPEN_CREATIVE_SETTINGS" })
          .catch(() => showToast("无法打开设置，请从插件菜单进入 AI 配置"));
      });
      container.querySelector(".pin-quick")?.after(bulb);
    }
    const toolbar = container.querySelector<HTMLElement>(".pins");
    if (toolbar) {
      const layoutButton = document.createElement("button");
      layoutButton.className = "pin-layout";
      layoutButton.type = "button";
      const vertical = store.settings.pinBarLayout === "vertical";
      const label = vertical ? "切换为横排" : "切换为竖排";
      layoutButton.setAttribute("aria-label", label);
      layoutButton.title = label;
      layoutButton.innerHTML = vertical
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6v12m8-12v12m8-12v12"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12M6 12h12M6 20h12"/></svg>';
      layoutButton.addEventListener("mousedown", (event) => event.preventDefault());
      layoutButton.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        layoutButton.disabled = true;
        try {
          const latest = await readStore();
          latest.settings.pinBarLayout = vertical ? "horizontal" : "vertical";
          await writeStore(latest);
          store = latest;
          render();
        } catch {
          layoutButton.disabled = false;
          showToast("排列方式保存失败，请重试");
        }
      });
      layoutButton.querySelector("svg")!.style.cssText =
        "width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round";
      toolbar.append(layoutButton);
      toolbar.classList.toggle("vertical", store.settings.pinBarLayout === "vertical");
      for (const action of normalizeToolbarOrder(store.settings.pinBarOrder)) {
        const button = toolbar.querySelector<HTMLButtonElement>(`.pin-${action}`);
        if (store.settings.pinBarHidden.includes(action)) {
          button?.remove();
          continue;
        }
        if (button) {
          button.type = "button";
          toolbar.append(button);
        }
      }
      toolbar.querySelectorAll(".pin-controls").forEach((node) => node.remove());
    }
    if (suggestion && canSuggest()) {
      const box = document.createElement("section");
      box.className = "suggestion";
      box.setAttribute("aria-label", "输入推荐");
      box.innerHTML = `<p>${escapeHtml(suggestion.text)}</p><footer><span>${escapeHtml(suggestion.label)}</span><button type="button" class="suggestion-accept" title="Alt+Enter（Mac：Option+Enter）接受，不自动发送">接受 · Alt+Enter</button><button type="button" class="suggestion-dismiss" aria-label="忽略推荐">×</button></footer>`;
      box.addEventListener("mousedown", (e) => e.preventDefault());
      box.querySelector(".suggestion-accept")?.addEventListener("click", acceptSuggestion);
      box.querySelector(".suggestion-dismiss")?.addEventListener("click", () => {
        clearSuggestion();
        render();
      });
      container.append(box);
    }
    if (pendingCreative) {
      const pending = pendingCreative;
      const panel = document.createElement("section");
      panel.className = "creative-pending";
      panel.setAttribute("aria-label", "待确认灵感");
      panel.innerHTML = `<b>灵感已暂存 · 原稿未覆盖</b><p>${escapeHtml(pending.text)}</p><button data-pending="insert">追加到当前输入框</button><button data-pending="copy">复制</button><button data-pending="close">关闭</button>`;
      panel.addEventListener("mousedown", (e) => e.preventDefault());
      panel.querySelector('[data-pending="insert"]')?.addEventListener("click", () => {
        if (!current?.isConnected) return showToast("请先选择输入框");
        const editor = current;
        const before = textAndCaret(editor).text;
        if (
          replaceText(
            editor,
            before.length,
            before.length,
            (before.trim() ? "\n\n" : "") + pending.text,
          )
        ) {
          aiUndo.set(editor, { before, after: textAndCaret(editor).text });
          pendingCreative = null;
          render();
        }
      });
      panel.querySelector('[data-pending="copy"]')?.addEventListener("click", () => {
        void navigator.clipboard
          .writeText(pending.text)
          .then(() => showToast("灵感已复制"))
          .catch(() => showToast("复制失败，请选择上方文字复制"));
      });
      panel.querySelector('[data-pending="close"]')?.addEventListener("click", () => {
        pendingCreative = null;
        render();
      });
      container.append(panel);
    }
    const menu = container.querySelector<HTMLElement>(".menu");
    const selectMenuGroup = (group: SnippetMenuTab, focusTab = false) => {
      menuGroup = group;
      selected = 0;
      render();
      if (focusTab)
        shadow?.querySelector<HTMLButtonElement>(`[data-menu-group="${group}"]`)?.focus();
    };
    container.querySelectorAll<HTMLButtonElement>("[data-menu-group]").forEach((button) => {
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", () =>
        selectMenuGroup(button.dataset.menuGroup as SnippetMenuTab),
      );
      button.addEventListener("keydown", (event) => {
        const index = SNIPPET_MENU_TABS.findIndex((tab) => tab.id === menuGroup);
        const next =
          event.key === "ArrowRight"
            ? (index + 1) % SNIPPET_MENU_TABS.length
            : event.key === "ArrowLeft"
              ? (index + SNIPPET_MENU_TABS.length - 1) % SNIPPET_MENU_TABS.length
              : event.key === "Home"
                ? 0
                : event.key === "End"
                  ? SNIPPET_MENU_TABS.length - 1
                  : -1;
        if (next < 0) return;
        event.preventDefault();
        event.stopPropagation();
        selectMenuGroup(SNIPPET_MENU_TABS[next].id, true);
      });
    });
    container
      .querySelector<HTMLElement>(".menu-drag")
      ?.addEventListener("pointerdown", (event) => menu && beginMenuDrag(menu, event));
    container.querySelector<HTMLElement>(".menu-drag")?.addEventListener("dblclick", () => {
      if (!current) return;
      delete editorState.menuPositions[editorKey(current)];
      saveEditorState();
      showToast("斜杠菜单已恢复默认位置");
    });
    container
      .querySelectorAll<HTMLElement>(".menu-tool")
      .forEach((button) => button.addEventListener("mousedown", (event) => event.preventDefault()));
    container
      .querySelector(".menu-fix")
      ?.addEventListener("click", () => menu && toggleMenuFixed(menu));
    container.querySelector(".menu-close")?.addEventListener("click", () => dismissSlash());
    container.querySelector(".restore-menu")?.addEventListener("click", () => {
      if (!current) return;
      editorState.menuHidden = editorState.menuHidden.filter((key) => key !== editorKey(current!));
      dismissedSlashes.delete(current);
      saveEditorState();
      showToast("此输入框的斜杠菜单已恢复");
    });
    const pinBar = container.querySelector<HTMLElement>(".pins");
    container
      .querySelector(".pin-quick")
      ?.addEventListener("mousedown", (event) => event.preventDefault());
    container.querySelector(".pin-quick")?.addEventListener("click", () => {
      rememberInsertionSelection();
      quickOpen = !quickOpen;
      if (slash) dismissSlash(false);
      slash = null;
      paletteOpen = false;
      selected = 0;
      render();
      if (current && insertionSelection?.editor === current) {
        setSelection(current, insertionSelection.start, insertionSelection.end);
      }
    });
    container
      .querySelector(".quick-close")
      ?.addEventListener("mousedown", (event) => event.preventDefault());
    container.querySelector(".quick-close")?.addEventListener("click", () => {
      quickOpen = false;
      render();
    });
    container
      .querySelector(".quick-search")
      ?.addEventListener("mousedown", (event) => event.preventDefault());
    container.querySelector(".quick-search")?.addEventListener("click", () => {
      quickOpen = false;
      paletteOpen = true;
      paletteQuery = "";
      selected = 0;
      render();
    });
    container
      .querySelector(".pin-undo")
      ?.addEventListener("mousedown", (event) => event.preventDefault());
    container.querySelector(".pin-undo")?.addEventListener("click", () => {
      if (!current || runningAIAction) return;
      const editor = current;
      const previous = aiUndo.get(editor);
      if (!previous || textAndCaret(editor).text !== previous.after) return;
      if (replaceText(editor, 0, previous.after.length, previous.before)) {
        aiUndo.delete(editor);
        tabstops = [];
        showToast("已恢复 AI 改写前的原文");
      }
    });
    const dragHandle = container.querySelector<HTMLElement>(".pin-drag");
    dragHandle?.addEventListener("pointerdown", (event) => pinBar && beginPinDrag(pinBar, event));
    dragHandle?.addEventListener("dblclick", (event) => {
      event.preventDefault();
      if (!current) return;
      delete editorState.positions[editorKey(current)];
      saveEditorState();
      positionOverlays();
      showToast("已恢复默认位置");
    });
    container
      .querySelector<HTMLElement>(".pin-fix")
      ?.addEventListener("mousedown", (event) => event.preventDefault());
    container
      .querySelector<HTMLElement>(".pin-fix")
      ?.addEventListener("click", () => pinBar && togglePinFixed(pinBar));
    container
      .querySelector<HTMLElement>(".pin-translate")
      ?.addEventListener("mousedown", (event) => event.preventDefault());
    container
      .querySelector<HTMLElement>(".pin-translate")
      ?.addEventListener("click", () => void transformCurrentInput("translate"));
    container
      .querySelector<HTMLElement>(".pin-polish")
      ?.addEventListener("mousedown", (event) => event.preventDefault());
    container
      .querySelector<HTMLElement>(".pin-polish")
      ?.addEventListener("click", () => void transformCurrentInput("polish"));
    container
      .querySelector<HTMLElement>(".pin-close")
      ?.addEventListener("mousedown", (event) => event.preventDefault());
    container.querySelector<HTMLElement>(".pin-close")?.addEventListener("click", () => {
      if (!current) return;
      quickOpen = false;
      hiddenEditors.add(current);
      dismissPrompt = { editor: current, key: editorKey(current), kind: "pins" };
      window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => {
        dismissPrompt = null;
        render();
      }, 6500);
      render();
    });
    container.querySelectorAll<HTMLButtonElement>("[data-dismiss]").forEach((button) => {
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", () => {
        if (!dismissPrompt) return;
        window.clearTimeout(dismissTimer);
        if (button.dataset.dismiss === "undo") {
          const prompt = dismissPrompt;
          if (prompt.kind === "menu") dismissedSlashes.delete(prompt.editor);
          else hiddenEditors.delete(prompt.editor);
          dismissPrompt = null;
          if (prompt.kind === "menu" && current === prompt.editor) updateSlash();
          else render();
          return;
        }
        const hidden = dismissPrompt.kind === "menu" ? editorState.menuHidden : editorState.hidden;
        if (!hidden.includes(dismissPrompt.key)) hidden.push(dismissPrompt.key);
        if (dismissPrompt.kind === "menu" && current === dismissPrompt.editor) slash = null;
        saveEditorState();
        dismissPrompt = null;
        showToast("已记住：仅此标签页的当前输入框保持关闭");
      });
    });
    container.querySelectorAll<HTMLButtonElement>("[data-snippet]").forEach((button, index) => {
      button.addEventListener("mousedown", (event) => event.preventDefault());
      // Re-rendering a category can move rows under a stationary cursor. Only real
      // mouse movement should override the keyboard/category selection.
      button.addEventListener("mousemove", () => {
        selected = index;
        container.querySelectorAll("[data-snippet]").forEach((item, itemIndex) => {
          item.classList.toggle("active", itemIndex === selected);
          const indicator = item.querySelector(".enter");
          if (indicator) indicator.textContent = itemIndex === selected ? "↵" : "";
        });
      });
      button.addEventListener("click", () => {
        const snippet = store.snippets.find((item) => item.id === button.dataset.snippet);
        if (snippet) void insert(snippet, Boolean(slash));
      });
    });
    container.querySelector(".scrim")?.addEventListener("mousedown", () => {
      paletteOpen = false;
      render();
    });
    const paletteInput = container.querySelector<HTMLInputElement>("#palette-input");
    if (paletteInput) {
      paletteInput.addEventListener("input", () => {
        paletteQuery = paletteInput.value;
        selected = 0;
        if (!composing) render();
      });
      requestAnimationFrame(() => {
        shadow?.querySelector<HTMLInputElement>("#palette-input")?.focus();
        const input = shadow?.querySelector<HTMLInputElement>("#palette-input");
        input?.setSelectionRange(input.value.length, input.value.length);
      });
    }
    if (toolbar && !toolbar.querySelector("button")) toolbar.remove();
    // Position the replacement DOM before painting, including the end of a drag.
    positionOverlays();
    requestAnimationFrame(() => {
      positionOverlays();

      container.querySelectorAll<HTMLElement>(".results").forEach((results) => {
        const item = results.querySelector<HTMLElement>(".item.active");
        if (!item) return;
        const row = item.getBoundingClientRect();
        const list = results.getBoundingClientRect();
        if (row.bottom > list.bottom) results.scrollTop += row.bottom - list.bottom;
        else if (row.top < list.top) results.scrollTop -= list.top - row.top;
      });
    });
  }

  document.addEventListener(
    "focusin",
    (event) => {
      if (uiHost && event.composedPath().includes(uiHost)) return;
      if (focusedExcludedField()) {
        window.clearTimeout(hideTimer);
        leaveEditor();
        render();
        return;
      }
      const candidate = editableFromEvent(event);
      if (!candidate || !active()) return;
      window.clearTimeout(hideTimer);
      if (current !== candidate) {
        clearSuggestion();
        tabstops = [];
      }
      if (current !== candidate) quickOpen = false;
      if (current !== candidate) insertionSelection = null;
      current = candidate;
      updateContext();
      slash = null;
      render();
      scheduleSuggestion();
    },
    true,
  );

  document.addEventListener(
    "focusout",
    () => {
      hideTimer = window.setTimeout(() => {
        if (
          paletteOpen ||
          document.activeElement === uiHost ||
          (current && editorHasFocus(current))
        )
          return;
        if (
          !paletteOpen &&
          document.activeElement !== uiHost &&
          document.activeElement !== current &&
          !current?.contains(document.activeElement)
        ) {
          current = null;
          clearSuggestion();
          quickOpen = false;
          slash = null;
        }
        render();
      }, 200);
    },
    true,
  );

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (quickOpen && !event.composedPath().includes(uiHost!)) {
        quickOpen = false;
        render();
      }
      if (
        slash &&
        current &&
        !event.composedPath().includes(current) &&
        !event.composedPath().includes(uiHost!)
      )
        dismissSlash(false);
    },
    true,
  );

  document.addEventListener(
    "input",
    (event) => {
      if (current && event.composedPath().includes(current)) {
        clearSuggestion();
        if (tabstops.length) tabstops = findTabstops(textAndCaret(current).text);
        updateContext();
        updateSlash();
        scheduleSuggestion();
      }
    },
    true,
  );
  document.addEventListener(
    "compositionstart",
    () => {
      composing = true;
      clearSuggestion();
    },
    true,
  );
  document.addEventListener(
    "compositionend",
    (event) => {
      composing = false;
      if (paletteOpen && event.composedPath().includes(uiHost!)) {
        paletteQuery =
          shadow?.querySelector<HTMLInputElement>("#palette-input")?.value ?? paletteQuery;
        selected = 0;
        render();
        return;
      }
      updateSlash();
      scheduleSuggestion();
    },
    true,
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (!active() || event.isComposing || composing || event.keyCode === 229) return;
      if (focusedExcludedField()) return;
      if (document.activeElement !== uiHost && !editableFromEvent(event)) return;
      if (
        store.settings.paletteEnabled &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        rememberInsertionSelection();
        quickOpen = false;
        paletteOpen = true;
        paletteQuery = "";
        slash = null;
        selected = 0;
        render();
        return;
      }
      const results = paletteOpen
        ? filterSnippets(scoped(), paletteQuery, 12)
        : quickOpen
          ? quickSnippetItems(quickCandidates(), usage)
          : slash
            ? slashItems()
            : [];
      if (paletteOpen || slash || quickOpen) {
        if (
          !paletteOpen &&
          editableFromEvent(event) !== current &&
          !event.composedPath().includes(uiHost!)
        )
          return;
        if (
          event.key !== "Escape" &&
          event
            .composedPath()
            .some(
              (node) =>
                node instanceof HTMLElement &&
                node.matches(".menu-tool,.menu-tab,.restore-menu,.quick-search,.pins button"),
            )
        )
          return;
        if (event.key === "ArrowDown") {
          event.preventDefault();
          event.stopImmediatePropagation();
          selected = Math.min(selected + 1, Math.max(results.length - 1, 0));
          render();
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          event.stopImmediatePropagation();
          selected = Math.max(selected - 1, 0);
          render();
          return;
        }
        if (event.key === "Enter" && results[selected]) {
          event.preventDefault();
          event.stopImmediatePropagation();
          void insert(results[selected], Boolean(slash));
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (slash) {
            dismissSlash(false);
            return;
          }
          slash = null;
          quickOpen = false;
          paletteOpen = false;
          render();
          return;
        }
      }
      if (
        event.key === "Tab" &&
        !event.shiftKey &&
        current &&
        editableFromEvent(event) === current &&
        tabstops.length
      ) {
        const caret = textAndCaret(current).caret;
        const index = tabstops.findIndex((range) => range.start <= caret && caret <= range.end);
        const next =
          index >= 0 ? tabstops[index + 1] : tabstops.find((range) => range.start > caret);
        if (next) {
          event.preventDefault();
          setSelection(current, next.start, next.end);
        } else tabstops = [];
      }
    },
    true,
  );

  // Only the explicit Alt+Enter chord accepts a recommendation. Capture it
  // before a host's ordinary Enter-to-submit listener. Never consume Tab here.
  document.addEventListener(
    "keydown",
    (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        composing ||
        event.keyCode === 229 ||
        !suggestion ||
        editableFromEvent(event) !== current
      )
        return;
      if (event.key === "Escape") {
        clearSuggestion();
        render();
        return;
      }
      if (
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        event.altKey &&
        event.key === "Enter"
      ) {
        if (acceptSuggestion()) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }
    },
    true,
  );
  document.addEventListener("selectionchange", () => {
    if (suggestion && !canSuggest()) clearSuggestion();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearSuggestion();
    else {
      trackEditor();
      scheduleSuggestion();
    }
  });
  window.addEventListener("focus", () => {
    discoverEditor();
    scheduleSuggestion();
  });

  addEventListener("scroll", positionOverlays, true);
  addEventListener("resize", positionOverlays);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (store.settings.pinBarTheme === "system") render();
  });
  visualViewport?.addEventListener("resize", positionOverlays);
  visualViewport?.addEventListener("scroll", positionOverlays);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.chaciPermissionRevision) {
      permitted = false;
      clearSuggestion();
      suggestionCache.clear();
      render();
      void window.__chaciRefresh?.();
    }
    if (area === "local" && changes.chaciAIProviderSettingsV1) {
      clearSuggestion();
      suggestionCache.clear();
      scheduleSuggestion();
    }
    if (area === "local" && changes[SNIPPET_USAGE_KEY]) {
      usage = normalizeSnippetUsage(changes[SNIPPET_USAGE_KEY].newValue);
      render();
    }
    if (area !== "local" || !changes.chaciStore?.newValue) return;
    try {
      store = mergeStore(changes.chaciStore.newValue);
    } catch {
      return;
    }
    clearSuggestion();
    suggestionCache.clear();
    updateContext();
    if (active()) discoverEditor();
    render();
    scheduleSuggestion();
  });
  window.__chaciRefresh = async () => {
    [store, permitted] = await Promise.all([readStore(), checkAccess()]);
    discoverEditor();
    render();
    scheduleSuggestion();
    return active();
  };
  discoverEditor();
  render();
}
