import { aiOutputLanguageInstruction, type AIOutputLanguage } from "./ai-language.ts";
import {
  resolveTranslationTarget,
  translationSystemInstruction,
  type AITranslationTarget,
} from "./ai-translation.ts";

interface LanguageModelSessionLike {
  prompt(input: string, options?: { signal?: AbortSignal }): Promise<string>;
  destroy?: () => void;
}

interface LanguageModelMonitorLike {
  addEventListener(type: "downloadprogress", listener: (event: { loaded: number }) => void): void;
}

export interface LanguageModelLike {
  availability(): Promise<string>;
  create(options?: {
    signal?: AbortSignal;
    initialPrompts?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
    monitor?: (monitor: LanguageModelMonitorLike) => void;
  }): Promise<LanguageModelSessionLike>;
}

export class LocalAIUnavailableError extends Error {
  constructor(
    message = "当前页面无法使用 Chrome 本地 AI，原文已保留。请到插件 AI 配置中测试本地模型，确认浏览器支持且模型已就绪。",
  ) {
    super(message);
    this.name = "LocalAIUnavailableError";
  }
}

function browserLanguageModel(): LanguageModelLike | undefined {
  return (globalThis as typeof globalThis & { LanguageModel?: LanguageModelLike }).LanguageModel;
}

function countTabstops(value: string): number {
  return value.match(/___/g)?.length ?? 0;
}

export async function runLocalOptimization(
  input: string,
  system: string,
  promptPrefix: string,
  onDownloadProgress?: (progress: number) => void,
  languageModel = browserLanguageModel(),
  emptyMessage = "请先输入需要润色的内容",
  signal?: AbortSignal,
  allowDownload = true,
): Promise<string> {
  const original = input.trim();
  if (!original) throw new Error(emptyMessage);
  if (!languageModel) throw new LocalAIUnavailableError();

  const availability = await languageModel.availability();
  if (["unavailable", "no"].includes(availability)) throw new LocalAIUnavailableError();
  if (!allowDownload && availability !== "available" && availability !== "readily")
    throw new LocalAIUnavailableError("请先在 AI 配置中测试本地模型并完成下载，再开启自动补全");
  signal?.throwIfAborted();

  const session = await languageModel.create({
    signal,
    initialPrompts: [{ role: "system", content: system }],
    monitor(monitor) {
      monitor.addEventListener("downloadprogress", (event) =>
        onDownloadProgress?.(Math.round(event.loaded * 100)),
      );
    },
  });
  const abort = () => session.destroy?.();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    signal?.throwIfAborted();
    const answer = (await session.prompt(`${promptPrefix}\n\n${original}`, { signal }))
      .trim()
      .replace(/^```(?:\w+)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    if (!answer) throw new Error("本地 AI 没有返回内容，请重试");
    return answer;
  } finally {
    signal?.removeEventListener("abort", abort);
    session.destroy?.();
  }
}

export async function optimizeSnippetWithLocalAI(
  body: string,
  onDownloadProgress?: (progress: number) => void,
  languageModel = browserLanguageModel(),
  outputLanguage: AIOutputLanguage = "zh-CN",
): Promise<string> {
  const original = body.trim();
  if (!original) throw new Error("请先填写插入正文");
  const answer = await runLocalOptimization(
    original,
    `You improve reusable AI instruction snippets. Return only the improved snippet. Preserve the exact meaning, all constraints, and every literal ___ placeholder. Make the wording concise, unambiguous, logically ordered, and easy for an AI to execute. Use line breaks or numbered steps only when they improve clarity. Never add facts or commentary.\n${aiOutputLanguageInstruction(outputLanguage)}`,
    "Optimize this snippet:",
    onDownloadProgress,
    languageModel,
  );
  if (countTabstops(answer) !== countTabstops(original)) {
    throw new Error("AI 优化结果改变了 ___ 空位，已保留原文");
  }
  return answer;
}

export async function optimizePromptWithLocalAI(
  input: string,
  onDownloadProgress?: (progress: number) => void,
  languageModel = browserLanguageModel(),
  outputLanguage: AIOutputLanguage = "zh-CN",
): Promise<string> {
  return runLocalOptimization(
    input,
    `You are a professional prompt editor. Rewrite the user's draft prompt instead of answering it. Return only the improved prompt, with no explanation, title, or code fence. Preserve intent, facts, names, constraints, variables, and every literal ___ placeholder. Use helpful line breaks or numbered steps to clarify the goal, context, requirements, and output format. Do not invent information.\n${aiOutputLanguageInstruction(outputLanguage)}`,
    "Rewrite this draft prompt:",
    onDownloadProgress,
    languageModel,
  );
}

export async function translateTextWithLocalAI(
  input: string,
  target: AITranslationTarget = "zh-CN",
  customTarget = "",
  onDownloadProgress?: (progress: number) => void,
  languageModel = browserLanguageModel(),
): Promise<string> {
  const resolved = resolveTranslationTarget(target, customTarget);
  const original = input.trim();
  const answer = await runLocalOptimization(
    original,
    translationSystemInstruction(target, customTarget),
    `Translate this text to ${resolved.instruction}:`,
    onDownloadProgress,
    languageModel,
    "请先输入需要翻译的内容",
  );
  if (countTabstops(answer) !== countTabstops(original)) {
    throw new Error("AI 翻译结果改变了 ___ 空位，已保留原文");
  }
  return answer;
}
