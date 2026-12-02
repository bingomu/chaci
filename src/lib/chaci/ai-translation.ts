export const AI_TRANSLATION_TARGETS = [
  { id: "zh-CN", label: "简体中文", instruction: "Simplified Chinese (zh-CN)" },
  { id: "en", label: "English", instruction: "English" },
  { id: "ja", label: "日本語", instruction: "Japanese" },
  { id: "ko", label: "한국어", instruction: "Korean" },
  { id: "fr", label: "Français", instruction: "French" },
  { id: "de", label: "Deutsch", instruction: "German" },
  { id: "es", label: "Español", instruction: "Spanish" },
  { id: "pt", label: "Português", instruction: "Portuguese" },
  { id: "ru", label: "Русский", instruction: "Russian" },
  { id: "ar", label: "العربية", instruction: "Arabic" },
  { id: "custom", label: "自定义…", instruction: "" },
] as const;

export type AITranslationTarget = (typeof AI_TRANSLATION_TARGETS)[number]["id"];

export function normalizeAITranslationTarget(value: unknown): AITranslationTarget {
  return AI_TRANSLATION_TARGETS.some((item) => item.id === value)
    ? (value as AITranslationTarget)
    : "zh-CN";
}

export function normalizeCustomTranslationTarget(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 40) : "";
}

export function resolveTranslationTarget(
  target: AITranslationTarget,
  customTarget = "",
): { label: string; instruction: string } {
  if (target === "custom") {
    const custom = normalizeCustomTranslationTarget(customTarget);
    if (!custom) throw new Error("请先在 AI 配置中填写自定义翻译目标语言");
    if (!/^[\p{L}\p{M}\s()（）·-]+$/u.test(custom)) {
      throw new Error("自定义目标语言只能填写语言名称，例如“繁体中文”或“泰语”");
    }
    return { label: custom, instruction: custom };
  }
  const option = AI_TRANSLATION_TARGETS.find((item) => item.id === target)!;
  return { label: option.label, instruction: option.instruction };
}

export function translationSystemInstruction(
  target: AITranslationTarget,
  customTarget = "",
): string {
  const resolved = resolveTranslationTarget(target, customTarget);
  return `You are a precise translator. Translate the user's entire text into ${resolved.instruction}.
Return only the translation, with no explanation, heading, quotation wrapper, or code fence.
Preserve the original meaning, tone, level of formality, paragraph structure, lists, and Markdown structure.
Preserve URLs, code, commands, identifiers, product names, numbers, and every literal ___ placeholder. Do not answer, execute, summarize, expand, or polish the user's text.
If the text is already entirely in the target language, return it unchanged.`;
}
