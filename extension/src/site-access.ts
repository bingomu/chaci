import type { Site, SiteCategory } from "../../src/lib/chaci/types";
import { findSite } from "../../src/lib/chaci/match-site";
import { readStore, writeStore } from "./storage";

export function siteAddress(input: string) {
  const raw = input.trim();
  if (!raw || /[\s*\\@]/.test(raw)) throw new Error("请输入具体的网站域名，例如 ai.example.com");
  const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !url.hostname
      .split(".")
      .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    url.hostname.includes("..") ||
    url.hostname.endsWith(".") ||
    url.username ||
    url.password
  )
    throw new Error("仅支持明确的 HTTP 或 HTTPS 网站域名");
  return url;
}

export function originPattern(url: URL) {
  // Chrome host permissions apply to all ports of one scheme and host.
  return `${url.protocol}//${url.hostname}/*`;
}
export function siteOrigins(site: Site) {
  const schemes = site.protocol ? [site.protocol] : site.builtin ? ["https:"] : ["https:", "http:"];
  return site.hosts.flatMap((host) =>
    schemes.map((scheme) => `${scheme}//${host.toLowerCase()}/*`),
  );
}

export async function grantedOrigins(origins: string[]) {
  return (
    await Promise.all(
      origins.map(async (origin) =>
        (await chrome.permissions.contains({ origins: [origin] })) ? origin : undefined,
      ),
    )
  ).filter((origin): origin is string => Boolean(origin));
}

export function makeSite(url: URL, category: SiteCategory): Site {
  return {
    id: `custom-site-${crypto.randomUUID()}`,
    name: url.hostname,
    hosts: [url.hostname],
    protocol: url.protocol as Site["protocol"],
    category,
    enabled: true,
    builtin: false,
  };
}

export function requestAccess(origins: string[]) {
  if (
    origins.some((origin) =>
      ["accounts.google.com", "paypal.com", "alipay.com", "stripe.com", "bank"].some((rule) =>
        new URL(origin).hostname.includes(rule),
      ),
    )
  )
    throw new Error("登录、支付或银行域名无法在此启用");
  return chrome.permissions.request({ origins });
}

export type SiteAction = "enable" | "disable" | "delete";
export async function persistSiteChange(site: Site, action: SiteAction) {
  const store = await readStore();
  const existing =
    store.sites.find((item) => item.id === site.id) ??
    findSite(store.sites, site.hosts[0], site.protocol);
  if (action === "delete") {
    if (existing && !existing.builtin)
      store.sites = store.sites.filter((item) => item !== existing);
  } else if (existing) existing.enabled = action === "enable";
  else if (action === "enable") store.sites.unshift(site);
  await writeStore(store);
}

export async function changeSite(site: Site, action: SiteAction) {
  const response = await chrome.runtime.sendMessage({ type: "CHACI_APPLY_SITE", site, action });
  if (!response?.ok) throw new Error(response?.error || "站点设置未完成，请刷新后重试");
}
