import type { ChaciStore, Site, SiteCategory, Snippet } from "./types";

export function normalizeHost(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

export function hostMatches(hostname: string, rule: string): boolean {
  const host = normalizeHost(hostname);
  const normalizedRule = normalizeHost(rule);
  return host === normalizedRule || host.endsWith(`.${normalizedRule}`);
}

export function findSite(sites: Site[], hostname: string, protocol = "https:"): Site | undefined {
  return sites.find((site) =>
    (site.protocol ? site.protocol === protocol : !site.builtin || protocol === "https:") &&
    site.hosts.some((rule) => rule.toLowerCase() === hostname.toLowerCase())
  );
}

export function isSiteActive(store: ChaciStore, hostname: string, protocol = "https:"): boolean {
  return Boolean(findSite(store.sites, hostname, protocol)?.enabled);
}

export function snippetMatchesContext(
  snippet: Snippet,
  category: SiteCategory,
  hostname = "",
): boolean {
  if (!snippet.enabled) return false;
  switch (snippet.scope.type) {
    case "all":
      return true;
    case "chat":
    case "visual":
      return snippet.scope.type === category;
    case "hosts":
      return snippet.scope.hosts.some((rule) => hostMatches(hostname, rule));
  }
}

export function snippetsForContext(
  snippets: Snippet[],
  category: SiteCategory,
  hostname = "",
): Snippet[] {
  return snippets.filter((snippet) => snippetMatchesContext(snippet, category, hostname));
}
