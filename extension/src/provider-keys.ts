import { AI_PROVIDER_META, createDefaultAIProviderConfig, type RemoteAIProviderId } from "../../src/lib/chaci/ai-provider";

export type KeyPlatform = Exclude<RemoteAIProviderId, "custom"> | "siliconflow";
export const SILICONFLOW_BASE_URL = "https://api.siliconflow.cn/v1";

interface KeyConsole {
  keyUrl: string;
  guide: string;
  billing?: { url: string; label: string };
}

// These destinations are fixed public links; never build them from a user's configuration.
export const KEY_CONSOLES: Record<KeyPlatform, KeyConsole> = {
  doubao: {
    keyUrl: "https://ark.volcengine.com/region:cn-beijing/apiKey",
    guide: "在火山方舟的项目中创建 Key，并确认该项目已开通所用模型。",
  },
  deepseek: {
    keyUrl: "https://platform.deepseek.com/api_keys",
    guide: "登录 DeepSeek 开放平台创建 Key。账户余额不足时再充值。",
    billing: { url: "https://platform.deepseek.com/top_up", label: "给 DeepSeek 账户充值" },
  },
  openai: {
    keyUrl: "https://platform.openai.com/api-keys",
    guide: "在 OpenAI 开放平台选择项目，创建并复制该项目的密钥。",
  },
  anthropic: {
    keyUrl: "https://platform.claude.com/settings/keys",
    guide: "在 Claude Console 的工作区创建用于调用模型的 Developer API key。",
  },
  gemini: {
    keyUrl: "https://aistudio.google.com/apikey",
    guide: "在 Google AI Studio 选择项目，创建或复制 Gemini API 密钥。",
  },
  openrouter: {
    keyUrl: "https://openrouter.ai/settings/keys",
    guide: "第三方聚合平台。请求先发给 OpenRouter，再由其路由给所选模型的提供方，使用 OpenRouter 的 Key 和余额。",
    billing: { url: "https://openrouter.ai/settings/credits", label: "查看 OpenRouter 余额与充值" },
  },
  siliconflow: {
    keyUrl: "https://cloud.siliconflow.cn/account/ak",
    guide: "第三方模型平台。使用硅基流动中国站的 Key，在「自定义兼容接口」连接中国站，可自动匹配可用模型。",
  },
};

export function keyPlatformName(platform: KeyPlatform) {
  if (platform === "siliconflow") return "硅基流动（中国站）";
  return platform === "gemini" ? "Google Gemini" : AI_PROVIDER_META[platform].label;
}

export function platformBaseUrl(platform: KeyPlatform) {
  return platform === "siliconflow" ? SILICONFLOW_BASE_URL : createDefaultAIProviderConfig(platform).baseUrl;
}

export function apiOrigin(url: string) {
  try { return new URL(url).origin; } catch { return ""; }
}

export function keyConsoleLinks(platform: KeyPlatform) {
  const info = KEY_CONSOLES[platform];
  const link = (url: string, label: string) =>
    `<a data-key-platform="${platform}" href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  const links = [link(info.keyUrl, `获取 ${keyPlatformName(platform)} API Key`)];
  if (info.billing) links.push(link(info.billing.url, info.billing.label));
  return links.join(" ");
}
