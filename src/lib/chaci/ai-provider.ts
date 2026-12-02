import {
  aiOutputLanguageInstruction,
  normalizeAIOutputLanguage,
  type AIOutputLanguage,
} from "./ai-language.ts";
import {
  normalizeAITranslationTarget,
  normalizeCustomTranslationTarget,
  translationSystemInstruction,
  type AITranslationTarget,
} from "./ai-translation.ts";

export const AI_PROVIDER_IDS = [
  "local",
  "doubao",
  "openrouter",
  "openai",
  "deepseek",
  "anthropic",
  "gemini",
  "custom",
] as const;

export type AIProviderId = (typeof AI_PROVIDER_IDS)[number];
export type RemoteAIProviderId = Exclude<AIProviderId, "local">;

export interface AIProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  maxOutputTokens: number;
  temperature: number;
  thinking: "disabled" | "enabled";
  reasoningEffort: "low" | "high" | "max";
  organization: string;
  project: string;
  httpReferer: string;
  appTitle: string;
  anthropicVersion: string;
  extraHeaders: string;
}

export interface AIProviderVerification {
  model: string;
  verifiedAt: number;
}

export interface AIProviderSettings {
  version: 1;
  activeProvider: AIProviderId;
  outputLanguage: AIOutputLanguage;
  translationTarget: AITranslationTarget;
  customTranslationTarget: string;
  providers: Record<RemoteAIProviderId, AIProviderConfig>;
  verified: Partial<Record<AIProviderId, AIProviderVerification>>;
}

export interface AIProviderMeta {
  label: string;
  shortLabel: string;
  description: string;
  docsUrl: string;
  modelPlaceholder: string;
}

export const AI_PROVIDER_META: Record<AIProviderId, AIProviderMeta> = {
  local: {
    label: "Chrome 本地 AI",
    shortLabel: "本地 AI",
    description: "默认方案。内容留在设备上，不需要 API Key。",
    docsUrl: "https://developer.chrome.com/docs/ai/prompt-api",
    modelPlaceholder: "由 Chrome 自动管理",
  },
  doubao: {
    label: "豆包 · 火山方舟",
    shortLabel: "豆包",
    description: "使用火山方舟 Responses API 和方舟 API Key。",
    docsUrl: "https://www.volcengine.com/docs/82379/1795150",
    modelPlaceholder: "例如 doubao-seed-2-0-lite-260215",
  },
  openrouter: {
    label: "OpenRouter",
    shortLabel: "OpenRouter",
    description: "通过一个接口使用 OpenRouter 上的不同模型。",
    docsUrl: "https://openrouter.ai/docs/quickstart",
    modelPlaceholder: "例如 openai/gpt-5.4-mini",
  },
  openai: {
    label: "OpenAI",
    shortLabel: "OpenAI",
    description: "使用 OpenAI Responses API，可选组织与项目请求头。",
    docsUrl: "https://developers.openai.com/api/reference/resources/responses/methods/create",
    modelPlaceholder: "例如 gpt-5.4-mini",
  },
  deepseek: {
    label: "DeepSeek",
    shortLabel: "DeepSeek",
    description: "使用 DeepSeek Chat Completions API，可设置思考模式。",
    docsUrl: "https://api-docs.deepseek.com/zh-cn/",
    modelPlaceholder: "例如 deepseek-flash",
  },
  anthropic: {
    label: "Anthropic Claude",
    shortLabel: "Claude",
    description: "使用 Claude Messages API 和 anthropic-version。",
    docsUrl: "https://platform.claude.com/docs/en/api/http/messages/create",
    modelPlaceholder: "例如 claude-opus-5",
  },
  gemini: {
    label: "Google Gemini",
    shortLabel: "Gemini",
    description: "使用 Gemini generateContent API 和 Google API Key。",
    docsUrl: "https://ai.google.dev/api/generate-content",
    modelPlaceholder: "填写可用的 Gemini 模型 ID",
  },
  custom: {
    label: "自定义兼容接口",
    shortLabel: "自定义",
    description: "连接兼容 OpenAI Chat Completions 的服务。",
    docsUrl: "https://platform.openai.com/docs/api-reference/chat/create",
    modelPlaceholder: "填写服务提供方给出的模型 ID",
  },
};

const COMMON_DEFAULTS: Omit<AIProviderConfig, "baseUrl" | "model"> = {
  apiKey: "",
  maxOutputTokens: 1200,
  temperature: 0.35,
  thinking: "disabled",
  reasoningEffort: "low",
  organization: "",
  project: "",
  httpReferer: "",
  appTitle: "Chaci",
  anthropicVersion: "2023-06-01",
  extraHeaders: "",
};

const PROVIDER_DEFAULTS: Record<RemoteAIProviderId, Pick<AIProviderConfig, "baseUrl" | "model">> = {
  doubao: {
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    model: "doubao-seed-2-0-lite-260215",
  },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", model: "" },
  openai: { baseUrl: "https://api.openai.com/v1", model: "" },
  deepseek: { baseUrl: "https://api.deepseek.com", model: "deepseek-flash" },
  anthropic: { baseUrl: "https://api.anthropic.com/v1", model: "" },
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta", model: "" },
  custom: { baseUrl: "", model: "" },
};

export function createDefaultAIProviderConfig(provider: RemoteAIProviderId): AIProviderConfig {
  return { ...COMMON_DEFAULTS, ...PROVIDER_DEFAULTS[provider] };
}

export function createDefaultAIProviderSettings(): AIProviderSettings {
  return {
    version: 1,
    activeProvider: "local",
    outputLanguage: "zh-CN",
    translationTarget: "zh-CN",
    customTranslationTarget: "",
    providers: Object.fromEntries(
      AI_PROVIDER_IDS.filter(
        (provider): provider is RemoteAIProviderId => provider !== "local",
      ).map((provider) => [provider, createDefaultAIProviderConfig(provider)]),
    ) as Record<RemoteAIProviderId, AIProviderConfig>,
    verified: {},
  };
}

function cleanNumber(value: unknown, fallback: number, minimum: number, maximum: number) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
}

export function normalizeAIProviderSettings(value: unknown): AIProviderSettings {
  const defaults = createDefaultAIProviderSettings();
  if (!value || typeof value !== "object") return defaults;
  const input = value as Partial<AIProviderSettings>;
  const activeProvider = AI_PROVIDER_IDS.includes(input.activeProvider as AIProviderId)
    ? (input.activeProvider as AIProviderId)
    : "local";
  const inputProviders =
    input.providers && typeof input.providers === "object" ? input.providers : {};
  const providers = Object.fromEntries(
    AI_PROVIDER_IDS.filter((provider): provider is RemoteAIProviderId => provider !== "local").map(
      (provider) => {
        const fallback = defaults.providers[provider];
        const candidate = (inputProviders as Partial<Record<RemoteAIProviderId, unknown>>)[
          provider
        ];
        const source =
          candidate && typeof candidate === "object"
            ? (candidate as Partial<AIProviderConfig>)
            : {};
        return [
          provider,
          {
            ...fallback,
            apiKey: typeof source.apiKey === "string" ? source.apiKey.trim() : "",
            baseUrl:
              typeof source.baseUrl === "string"
                ? source.baseUrl.trim().replace(/\/+$/, "")
                : fallback.baseUrl,
            model: typeof source.model === "string" ? source.model.trim() : fallback.model,
            maxOutputTokens: cleanNumber(
              source.maxOutputTokens,
              fallback.maxOutputTokens,
              64,
              8192,
            ),
            temperature: cleanNumber(source.temperature, fallback.temperature, 0, 2),
            thinking: source.thinking === "enabled" ? "enabled" : "disabled",
            reasoningEffort: ["low", "high", "max"].includes(String(source.reasoningEffort))
              ? (source.reasoningEffort as AIProviderConfig["reasoningEffort"])
              : fallback.reasoningEffort,
            organization: typeof source.organization === "string" ? source.organization.trim() : "",
            project: typeof source.project === "string" ? source.project.trim() : "",
            httpReferer: typeof source.httpReferer === "string" ? source.httpReferer.trim() : "",
            appTitle:
              typeof source.appTitle === "string" && source.appTitle.trim() !== "插词"
                ? safeHeaderValue(source.appTitle, "OpenRouter 应用名称", fallback.appTitle)
                : fallback.appTitle,
            anthropicVersion:
              typeof source.anthropicVersion === "string" && source.anthropicVersion.trim()
                ? source.anthropicVersion.trim()
                : fallback.anthropicVersion,
            extraHeaders: typeof source.extraHeaders === "string" ? source.extraHeaders.trim() : "",
          } satisfies AIProviderConfig,
        ];
      },
    ),
  ) as Record<RemoteAIProviderId, AIProviderConfig>;
  const verified: AIProviderSettings["verified"] = {};
  if (input.verified && typeof input.verified === "object") {
    for (const provider of AI_PROVIDER_IDS) {
      const item = input.verified[provider];
      if (item && typeof item.model === "string" && Number.isFinite(item.verifiedAt)) {
        verified[provider] = { model: item.model, verifiedAt: item.verifiedAt };
      }
    }
  }
  return {
    version: 1,
    activeProvider,
    outputLanguage: normalizeAIOutputLanguage(input.outputLanguage),
    translationTarget: normalizeAITranslationTarget(input.translationTarget),
    customTranslationTarget: normalizeCustomTranslationTarget(input.customTranslationTarget),
    providers,
    verified,
  };
}

export const PROMPT_POLISH_SYSTEM = `你是专业的提示词编辑器。你的任务是改写用户已经输入、准备发送给 AI 的提示词，而不是回答这个提示词。
只返回优化后的提示词正文，不要解释、评价、加标题或使用代码围栏。
严格保留用户的原始意图、事实、专有名词、约束、变量和所有字面量 ___ 占位符，不得虚构信息。
在需要时用合理换行或编号整理目标、背景、要求与输出格式，使表达清晰、具体、无歧义且便于 AI 执行。
如果原文已经清楚，只做必要的轻量编辑。`;

function joinEndpoint(baseUrl: string, endpoint: string) {
  const base = baseUrl.replace(/\/+$/, "");
  return base.endsWith(endpoint) ? base : `${base}${endpoint}`;
}

function safeHeaderValue(value: string, label: string, fallback = "") {
  const normalized = value.trim();
  if (!normalized) return fallback;
  if (/[^\x20-\x7E]/.test(normalized)) {
    if (fallback) return fallback;
    throw new Error(`${label} 只能包含英文、数字和常用符号`);
  }
  return normalized;
}

function safeReferer(value: string) {
  if (!value.trim()) return "";
  try {
    return new URL(value.trim()).href;
  } catch {
    throw new Error("HTTP-Referer 地址格式不正确");
  }
}

function safeHeaders(headers: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [
      safeHeaderValue(key, "请求头名称"),
      safeHeaderValue(value, `请求头 ${key}`),
    ]),
  );
}

function parseExtraHeaders(value: string): Record<string, string> {
  if (!value.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("附加请求头必须是有效的 JSON 对象");
  }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new Error("附加请求头必须是 JSON 对象");
  }
  const headers: Record<string, string> = {};
  for (const [key, item] of Object.entries(parsed)) {
    if (typeof item !== "string") throw new Error(`请求头 ${key} 的值必须是字符串`);
    headers[safeHeaderValue(key, "请求头名称")] = safeHeaderValue(item, `请求头 ${key}`);
  }
  return headers;
}

export interface AIRequest {
  url: string;
  init: RequestInit;
}

export interface AIModelDiscovery {
  models: string[];
  recommended: string;
  source: "provider" | "preset";
}

function validateBaseUrl(config: AIProviderConfig) {
  if (!config.apiKey) throw new Error("请填写 API Key");
  if (!config.baseUrl) throw new Error("请填写 API 地址");
  let url: URL;
  try {
    url = new URL(config.baseUrl);
  } catch {
    throw new Error("API 地址格式不正确");
  }
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("API 地址必须使用 HTTPS；仅本机调试允许 HTTP");
  }
}

function providerHeaders(provider: RemoteAIProviderId, config: AIProviderConfig) {
  const headers: Record<string, string> = {};
  if (provider === "anthropic") {
    headers["x-api-key"] = config.apiKey;
    headers["anthropic-version"] = config.anthropicVersion;
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  } else if (provider === "gemini") {
    headers["x-goog-api-key"] = config.apiKey;
  } else {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }
  if (provider === "openai") {
    if (config.organization) headers["OpenAI-Organization"] = config.organization;
    if (config.project) headers["OpenAI-Project"] = config.project;
  }
  if (provider === "openrouter") {
    const referer = safeReferer(config.httpReferer);
    if (referer) headers["HTTP-Referer"] = referer;
    headers["X-OpenRouter-Title"] = safeHeaderValue(
      config.appTitle,
      "OpenRouter 应用名称",
      "Chaci",
    );
  }
  if (provider === "custom") Object.assign(headers, parseExtraHeaders(config.extraHeaders));
  return safeHeaders(headers);
}

export function buildAIModelListRequest(
  provider: RemoteAIProviderId,
  config: AIProviderConfig,
): AIRequest | null {
  validateBaseUrl(config);
  if (provider === "doubao") return null;
  const endpoint = provider === "gemini" ? "/models?pageSize=1000" : "/models";
  return {
    url: joinEndpoint(config.baseUrl, endpoint),
    init: { method: "GET", headers: providerHeaders(provider, config) },
  };
}

function modelIdsFromPayload(provider: RemoteAIProviderId, payload: unknown) {
  if (!payload || typeof payload !== "object") return [];
  const data = payload as Record<string, unknown>;
  if (provider === "gemini") {
    return (Array.isArray(data.models) ? data.models : [])
      .filter((item) => {
        if (!item || typeof item !== "object") return false;
        const methods = (item as { supportedGenerationMethods?: unknown })
          .supportedGenerationMethods;
        return !Array.isArray(methods) || methods.includes("generateContent");
      })
      .map((item) =>
        item && typeof item === "object" && typeof (item as { name?: unknown }).name === "string"
          ? (item as { name: string }).name.replace(/^models\//, "")
          : "",
      );
  }
  return (Array.isArray(data.data) ? data.data : []).map((item) =>
    item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string"
      ? (item as { id: string }).id
      : "",
  );
}

const NON_TEXT_MODEL =
  /(?:embed|moderation|whisper|transcri|speech|tts|dall-e|image|video|audio|rerank|reward)/i;

function modelScore(provider: RemoteAIProviderId, id: string, index: number) {
  if (!id || NON_TEXT_MODEL.test(id)) return -10_000;
  let score = Math.max(0, 200 - index);
  if (/(?:mini|nano|flash|lite|haiku)/i.test(id)) score += 120;
  if (/(?:chat|instruct|sonnet)/i.test(id)) score += 70;
  if (/(?:preview|experimental|exp-|legacy)/i.test(id)) score -= 80;
  if (provider === "openrouter" && /:free$/i.test(id)) score += 45;
  if (provider === "deepseek" && id === PROVIDER_DEFAULTS.deepseek.model) score += 500;
  return score;
}

export function selectRecommendedAIModel(
  provider: RemoteAIProviderId,
  models: string[],
  currentModel = "",
) {
  const unique = [...new Set(models.map((model) => model.trim()).filter(Boolean))];
  if (currentModel && unique.includes(currentModel)) return currentModel;
  return (
    unique
      .map((id, index) => ({ id, score: modelScore(provider, id, index) }))
      .sort((a, b) => b.score - a.score)[0]?.id ?? ""
  );
}

export async function discoverAIModels(
  provider: RemoteAIProviderId,
  config: AIProviderConfig,
  fetcher: typeof fetch = fetch,
): Promise<AIModelDiscovery> {
  const request = buildAIModelListRequest(provider, config);
  if (!request) {
    const model = createDefaultAIProviderConfig(provider).model;
    return { models: [model], recommended: model, source: "preset" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetcher(request.url, { ...request.init, signal: controller.signal });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok) throw new Error(extractAPIError(payload, response.status, provider, request.url));
    const models = modelIdsFromPayload(provider, payload).filter(
      (model, index) => modelScore(provider, model, index) > -10_000,
    );
    const recommended = selectRecommendedAIModel(provider, models, config.model);
    if (!recommended) throw new Error("服务商未返回可用的文本模型");
    return { models, recommended, source: "provider" };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("读取模型列表超时，请检查网络或 API 地址");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function buildAIRequest(
  provider: RemoteAIProviderId,
  config: AIProviderConfig,
  input: string,
  outputLanguage: AIOutputLanguage = "zh-CN",
  systemOverride?: string,
): AIRequest {
  const system =
    systemOverride ?? `${PROMPT_POLISH_SYSTEM}\n${aiOutputLanguageInstruction(outputLanguage)}`;
  const text = input.trim();
  if (!text) throw new Error("请先输入需要润色的内容");
  if (!config.model) throw new Error("请填写模型 ID");
  validateBaseUrl(config);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...providerHeaders(provider, config),
  };
  let endpoint = "";
  let body: Record<string, unknown>;
  if (provider === "doubao" || provider === "openai") {
    endpoint = "/responses";
    body = {
      model: config.model,
      instructions: system,
      input: text,
      max_output_tokens: config.maxOutputTokens,
    };
    if (provider === "doubao") body.thinking = { type: config.thinking };
  } else if (provider === "anthropic") {
    endpoint = "/messages";
    body = {
      model: config.model,
      max_tokens: config.maxOutputTokens,
      temperature: config.temperature,
      system,
      messages: [{ role: "user", content: text }],
    };
  } else if (provider === "gemini") {
    endpoint = `/models/${encodeURIComponent(config.model)}:generateContent`;
    body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: {
        maxOutputTokens: config.maxOutputTokens,
        temperature: config.temperature,
      },
    };
  } else {
    endpoint = "/chat/completions";
    body = {
      model: config.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: text },
      ],
      max_tokens: config.maxOutputTokens,
      temperature: config.temperature,
      stream: false,
    };
    if (provider === "deepseek") {
      body.thinking = { type: config.thinking };
      if (config.thinking === "enabled") body.reasoning_effort = config.reasoningEffort;
    }
  }

  return {
    url: joinEndpoint(config.baseUrl, endpoint),
    init: { method: "POST", headers: safeHeaders(headers), body: JSON.stringify(body) },
  };
}

export function buildTranslationAIRequest(
  provider: RemoteAIProviderId,
  config: AIProviderConfig,
  input: string,
  target: AITranslationTarget = "zh-CN",
  customTarget = "",
): AIRequest {
  if (!input.trim()) throw new Error("请先输入需要翻译的内容");
  return buildAIRequest(
    provider,
    config,
    input,
    "zh-CN",
    translationSystemInstruction(target, customTarget),
  );
}

function textFromUnknown(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function extractAIResponse(provider: RemoteAIProviderId, payload: unknown): string {
  const data = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  let result = "";
  if (provider === "doubao" || provider === "openai") {
    result = textFromUnknown(data.output_text);
    if (!result && Array.isArray(data.output)) {
      result = data.output
        .flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const content = (item as { content?: unknown }).content;
          if (!Array.isArray(content)) return [];
          return content.map((part) =>
            part && typeof part === "object"
              ? textFromUnknown((part as { text?: unknown }).text)
              : "",
          );
        })
        .filter(Boolean)
        .join("\n");
    }
  } else if (provider === "anthropic") {
    result = Array.isArray(data.content)
      ? data.content
          .map((item) =>
            item && typeof item === "object"
              ? textFromUnknown((item as { text?: unknown }).text)
              : "",
          )
          .filter(Boolean)
          .join("\n")
      : "";
  } else if (provider === "gemini") {
    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    const content =
      candidates[0] && typeof candidates[0] === "object"
        ? (candidates[0] as { content?: { parts?: unknown } }).content
        : undefined;
    result = Array.isArray(content?.parts)
      ? content.parts
          .map((part) =>
            part && typeof part === "object"
              ? textFromUnknown((part as { text?: unknown }).text)
              : "",
          )
          .filter(Boolean)
          .join("\n")
      : "";
  } else {
    const choices = Array.isArray(data.choices) ? data.choices : [];
    const message =
      choices[0] && typeof choices[0] === "object"
        ? (choices[0] as { message?: { content?: unknown } }).message
        : undefined;
    result = textFromUnknown(message?.content);
  }
  return result
    .trim()
    .replace(/^```(?:\w+)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

export function usesOfficialDeepSeek(provider: AIProviderId, baseUrl: string) {
  if (provider !== "deepseek") return false;
  try {
    return new URL(baseUrl).origin === "https://api.deepseek.com";
  } catch {
    return false;
  }
}

function extractAPIError(payload: unknown, status: number, provider: RemoteAIProviderId, url: string) {
  if (usesOfficialDeepSeek(provider, url)) {
    if (status === 401) return "DeepSeek 验证失败（401）。请重新复制完整的 API Key，粘贴后再试。";
    if (status === 402) return "DeepSeek 账户余额不足（402）。请到官方充值页核对余额，充值后再试。";
    if (status === 429) return "DeepSeek 请求过于频繁（429），请稍后再试。";
  }
  if (status >= 500) return `AI 服务暂时故障（HTTP ${status}），请稍后重试或切换服务商。`;
  if (payload && typeof payload === "object") {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === "string" && error.trim()) return error.trim();
    if (error && typeof error === "object") {
      const message = (error as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) return message.trim();
    }
    const message = (payload as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message.trim();
  }
  return `API 请求失败（HTTP ${status}）`;
}

export async function polishPromptWithRemoteAI(
  provider: RemoteAIProviderId,
  config: AIProviderConfig,
  input: string,
  fetcher: typeof fetch = fetch,
  outputLanguage: AIOutputLanguage = "zh-CN",
): Promise<string> {
  const request = buildAIRequest(provider, config, input, outputLanguage);
  return executeRemoteAIRequest(provider, request, fetcher);
}

async function executeRemoteAIRequest(
  provider: RemoteAIProviderId,
  request: AIRequest,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<string> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) controller.abort();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetcher(request.url, { ...request.init, signal: controller.signal });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok) throw new Error(extractAPIError(payload, response.status, provider, request.url));
    const output = extractAIResponse(provider, payload);
    if (!output) throw new Error("模型没有返回可用文字，请检查模型 ID 后重试");
    return output;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("连接模型超时，请检查网络或 API 地址");
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export async function generateCreativeWithRemoteAI(
  provider: RemoteAIProviderId,
  config: AIProviderConfig,
  input: string,
  system: string,
  signal?: AbortSignal,
) {
  return executeRemoteAIRequest(
    provider,
    buildAIRequest(provider, config, input, "zh-CN", system),
    fetch,
    signal,
  );
}

export async function translateTextWithRemoteAI(
  provider: RemoteAIProviderId,
  config: AIProviderConfig,
  input: string,
  target: AITranslationTarget = "zh-CN",
  customTarget = "",
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const request = buildTranslationAIRequest(provider, config, input, target, customTarget);
  return executeRemoteAIRequest(provider, request, fetcher);
}
