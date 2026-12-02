import {
  normalizeSnippetUsage,
  recordSnippetUse,
  SNIPPET_USAGE_KEY,
} from "../../src/lib/chaci/snippet-menu";
import { readStore } from "./storage";

export async function readSnippetUsage() {
  const data = await chrome.storage.local.get(SNIPPET_USAGE_KEY);
  return normalizeSnippetUsage(data[SNIPPET_USAGE_KEY]);
}

// Only the background worker writes usage, serially, so simultaneous tabs cannot lose increments.
let pending: Promise<void> = Promise.resolve();
export function recordUsageInBackground(id: string): Promise<void> {
  const next = pending.then(async () => {
    const store = await readStore();
    if (!store.snippets.some((snippet) => snippet.id === id && snippet.enabled)) return;
    const usage = await readSnippetUsage();
    await chrome.storage.local.set({ [SNIPPET_USAGE_KEY]: recordSnippetUse(usage, id) });
  });
  pending = next.catch(() => undefined);
  return next;
}
