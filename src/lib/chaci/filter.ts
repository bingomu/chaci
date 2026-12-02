import type { Snippet } from "./types";

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function filterSnippets(snippets: Snippet[], query: string, limit = 8): Snippet[] {
  const q = normalize(query.replace(/^\//, ""));
  if (!q) return snippets.filter((snippet) => snippet.enabled).slice(0, limit);
  const scored = snippets
    .filter((snippet) => snippet.enabled)
    .map((snippet, index) => {
      const command = normalize(snippet.command);
      const title = normalize(snippet.title);
      const body = normalize(snippet.body);
      let score = 0;
      if (command === q) score = 120;
      else if (command.startsWith(q)) score = 100;
      else if (command.includes(q)) score = 80;
      else if (title.includes(q)) score = 60;
      else if (body.includes(q)) score = 40;
      return { snippet, score, index };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.snippet.pinned) - Number(a.snippet.pinned) || a.index - b.index);
  return scored.slice(0, limit).map((item) => item.snippet);
}

export interface SlashContext {
  start: number;
  end: number;
  query: string;
}

export function findSlashContext(value: string, caret: number): SlashContext | null {
  const before = value.slice(0, caret);
  const slash = before.lastIndexOf("/");
  if (slash < 0) return null;
  const prefix = slash === 0 ? "" : value[slash - 1];
  if (prefix && !/\s/.test(prefix)) return null;
  const query = value.slice(slash + 1, caret);
  if (/\s/.test(query)) return null;
  return { start: slash, end: caret, query };
}
