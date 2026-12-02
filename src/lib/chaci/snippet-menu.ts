import { filterSnippets } from "./filter.ts";
import { GROUP_LABELS, GROUP_ORDER, type GroupId, type Snippet } from "./types.ts";

export type SnippetMenuTab = "recent" | GroupId;
export type SnippetUsage = Record<string, { count: number; lastUsedAt: number }>;
export const SNIPPET_USAGE_KEY = "chaciSnippetUsageV1";
const MAX_USAGE_RECORDS = 500;

export const SNIPPET_MENU_TABS: Array<{ id: SnippetMenuTab; label: string; color: string }> = [
  { id: "recent", label: "最近常用", color: "114,215,164" },
  ...GROUP_ORDER.map((id, index) => ({
    id,
    label: GROUP_LABELS[id],
    color: [
      "242,201,102",
      "104,167,255",
      "255,161,125",
      "195,140,255",
      "244,143,193",
      "104,210,219",
      "180,208,126",
    ][index],
  })),
];

export function normalizeSnippetUsage(value: unknown): SnippetUsage {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([id, record]) =>
          id &&
          record &&
          Number.isSafeInteger(record.count) &&
          record.count > 0 &&
          Number.isFinite(record.lastUsedAt) &&
          record.lastUsedAt > 0,
      )
      .sort(([, a], [, b]) => b.lastUsedAt - a.lastUsedAt)
      .slice(0, MAX_USAGE_RECORDS)
      .map(([id, record]) => [id, { count: record.count, lastUsedAt: record.lastUsedAt }]),
  );
}

export function recordSnippetUse(usage: SnippetUsage, id: string, now = Date.now()): SnippetUsage {
  const previous = Object.hasOwn(usage, id) ? usage[id] : undefined;
  return normalizeSnippetUsage({
    ...usage,
    [id]: { count: Math.min((previous?.count ?? 0) + 1, 1_000_000), lastUsedAt: now },
  });
}

/** The caller passes only snippets enabled for the current site; history never bypasses scope. */
export function snippetMenuItems(
  available: Snippet[],
  tab: SnippetMenuTab,
  query: string,
  usage: SnippetUsage,
  now = Date.now(),
): Snippet[] {
  const eligible = available.filter((snippet) => snippet.enabled);
  if (tab !== "recent") {
    const group = eligible.filter((snippet) => snippet.group === tab);
    return filterSnippets(group, query, group.length);
  }
  // Typing a command in the default tab searches all available categories, including unused entries.
  if (query.trim()) return filterSnippets(eligible, query, eligible.length);
  const used = eligible.filter((snippet) => Object.hasOwn(usage, snippet.id));
  if (used.length) {
    const score = (id: string) => {
      const record = usage[id];
      const ageDays = Math.max(0, now - record.lastUsedAt) / 86_400_000;
      return Math.log2(record.count + 1) * Math.pow(0.5, ageDays / 14);
    };
    return used
      .sort((a, b) => score(b.id) - score(a.id) || usage[b.id].lastUsedAt - usage[a.id].lastUsedAt)
      .slice(0, 8);
  }
  // A first-time user sees a mix of categories, not the first eight entries of the first category.
  const recommended = eligible.filter((snippet) => snippet.pinned).slice(0, 3);
  for (const group of GROUP_ORDER) {
    const first = eligible.find(
      (snippet) => snippet.group === group && !recommended.includes(snippet),
    );
    if (first) recommended.push(first);
  }
  return [...recommended, ...eligible.filter((snippet) => !recommended.includes(snippet))].slice(
    0,
    8,
  );
}

/** Recent usage first, then pinned/default suggestions; never leaves a short history empty. */
export function quickSnippetItems(available: Snippet[], usage: SnippetUsage): Snippet[] {
  const recent = snippetMenuItems(available, "recent", "", usage);
  const defaults = snippetMenuItems(available, "recent", "", {});
  return [
    ...new Map([...recent, ...defaults].map((snippet) => [snippet.id, snippet])).values(),
  ].slice(0, 5);
}
