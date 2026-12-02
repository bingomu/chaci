import {
  creativeSiteRule,
  resolveCreativeContext,
  type AssistanceSettings,
} from "../../src/lib/chaci/creative-assistant";
import type { SiteCategory } from "../../src/lib/chaci/types";

export function composerRoot(editor: HTMLElement): HTMLElement {
  const explicit = editor.closest<HTMLElement>(
    'form,[data-composer],[data-testid*="composer"],[class*="composer"]',
  );
  if (explicit && explicit !== document.body && explicit !== document.documentElement)
    return explicit;
  let root = editor.parentElement ?? editor;
  // Read only a small neighbourhood; never climb to the entire conversation.
  for (let i = 0; i < 2; i++) {
    const parent = root.parentElement;
    if (
      !parent ||
      parent === document.body ||
      parent === document.documentElement ||
      parent.querySelectorAll('textarea,[contenteditable="true"]').length > 1
    )
      break;
    root = parent;
  }
  return root;
}
const visible = (node: HTMLElement) =>
  node.getClientRects().length > 0 && getComputedStyle(node).visibility !== "hidden";
function labels(root: HTMLElement, selector: string, editor: HTMLElement) {
  try {
    return [...root.querySelectorAll<HTMLElement>(selector)]
      .filter(
        (n) =>
          !n.contains(editor) &&
          !editor.contains(n) &&
          visible(n) &&
          !n.closest('[role="log"],[data-message-author-role],.message,[data-chaci-ignore]'),
      )
      .slice(0, 4)
      .map((n) =>
        (
          n.dataset.skillName ||
          n.dataset.selectedSkill ||
          n.getAttribute("aria-label") ||
          n.textContent ||
          ""
        )
          .trim()
          .slice(0, 100),
      )
      .filter(Boolean)
      .join(" · ")
      .slice(0, 200);
  } catch {
    return "";
  }
}
export function readCreativeContext(
  editor: HTMLElement,
  settings: AssistanceSettings,
  draft: string,
  category: SiteCategory,
) {
  const root = composerRoot(editor);
  const rule = creativeSiteRule(settings, location.hostname);
  const skill = labels(
    root,
    rule?.skillSelector ||
      '[data-selected-skill],[data-skill-name],.skill-chip,[class*="skill"][aria-selected="true"],[class*="skill"][data-state="active"]',
    editor,
  );
  const selectedModes = labels(
    root,
    '[aria-pressed="true"],[role="tab"][aria-selected="true"],select option:checked',
    editor,
  );
  const selectModes = [...root.querySelectorAll<HTMLSelectElement>("select")]
    .filter((select) => visible(select) && !select.disabled)
    .slice(0, 2)
    .map((select) => select.selectedOptions[0]?.textContent?.trim().slice(0, 80) ?? "")
    .join(" · ");
  const mode = [selectedModes, selectModes].filter(Boolean).join(" · ").slice(0, 200);
  const nearby = `${editor.getAttribute("placeholder") ?? ""} ${editor.getAttribute("aria-label") ?? ""} ${labels(root, "h1,h2,h3,legend", editor)}`;
  return resolveCreativeContext(settings, {
    host: location.hostname,
    skill,
    mode,
    draft,
    category,
    nearby,
  });
}
export function hasNativePopup(editor: HTMLElement) {
  const relatedIds =
    `${editor.getAttribute("aria-controls") ?? ""} ${editor.getAttribute("aria-owns") ?? ""} ${editor.getAttribute("aria-activedescendant") ?? ""}`
      .split(/\s+/)
      .filter(Boolean);
  if (
    relatedIds.some((id) => {
      const node = editor.ownerDocument.getElementById(id);
      return node instanceof HTMLElement && visible(node);
    })
  )
    return true;
  if (editor.getAttribute("aria-expanded") === "true" && !relatedIds.length) return true;
  const composer = composerRoot(editor);
  const area = editor.getBoundingClientRect();
  return [
    ...document.querySelectorAll<HTMLElement>(
      '[role="listbox"],[role="menu"],[data-state="open"][role="dialog"]',
    ),
  ].some((node) => {
    if (!visible(node) || node.contains(editor)) return false;
    if (composer.contains(node)) return true;
    // Portalled suggestions usually touch the editor. An unrelated persistent
    // sidebar menu elsewhere on the page must not disable input recommendations.
    const rect = node.getBoundingClientRect();
    return (
      rect.left < area.right &&
      rect.right > area.left &&
      rect.bottom >= area.top - 24 &&
      rect.top <= area.bottom + 24
    );
  });
}
