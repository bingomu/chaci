import { cloneDefaultStore, mergeStore } from "../../src/lib/chaci/default-store";
import type { ChaciStore } from "../../src/lib/chaci/types";

export const STORAGE_KEY = "chaciStore";
export const RECOVERY_KEY = "chaciStoreRecoveryV1";

export async function prepareStore(input: unknown): Promise<ChaciStore> {
  const store = mergeStore(input);
  const legacy = (input as Partial<ChaciStore>).extraHosts;
  if (!legacy?.length) return store;
  // The old popup stored "example.com" even for an explicit grant to "www.example.com".
  // Recover only the exact www origins still granted by Chrome.
  const origins: string[] = chrome.permissions
    ? ((await chrome.permissions.getAll()).origins ?? [])
    : await chrome.runtime.sendMessage({ type: "CHACI_LEGACY_WWW_GRANTS", hosts: legacy });
  for (const origin of origins) {
    const match = /^(https?):\/\/(www\.([^/*]+))\/\*$/.exec(origin);
    if (
      !match ||
      !legacy.includes(match[3]) ||
      store.sites.some(
        (site) =>
          site.hosts.includes(match[2]) && (!site.protocol || site.protocol === match[1] + ":"),
      )
    )
      continue;
    store.sites.push({
      id: `legacy-origin:${origin}`,
      name: match[2],
      hosts: [match[2]],
      protocol: match[1] === "https" ? "https:" : "http:",
      enabled: true,
      builtin: false,
      category: "other",
    });
  }
  return store;
}
export async function readStore(): Promise<ChaciStore> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  if (!result[STORAGE_KEY]) {
    const initial = cloneDefaultStore();
    await writeStore(initial);
    return initial;
  }
  try {
    return await prepareStore(result[STORAGE_KEY]);
  } catch {
    // Never overwrite an unreadable original with defaults.
    const recovery = await chrome.storage.local.get(RECOVERY_KEY);
    if (!recovery[RECOVERY_KEY]) {
      await chrome.storage.local.set({ [RECOVERY_KEY]: result[STORAGE_KEY] });
    }
    return cloneDefaultStore();
  }
}

export async function writeStore(store: ChaciStore): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: store });
}

export async function replaceStore(store: ChaciStore): Promise<void> {
  const next = mergeStore(store);
  const previous = await chrome.storage.local.get(STORAGE_KEY);
  await chrome.storage.local.set({
    [STORAGE_KEY]: next,
    ...(previous[STORAGE_KEY] ? { [RECOVERY_KEY]: previous[STORAGE_KEY] } : {}),
  });
}

export async function restoreStore(): Promise<ChaciStore> {
  const recovery = await chrome.storage.local.get(RECOVERY_KEY);
  if (!recovery[RECOVERY_KEY]) throw new Error("还没有可恢复的副本");
  const next = await prepareStore(recovery[RECOVERY_KEY]);
  await replaceStore(next);
  return next;
}
