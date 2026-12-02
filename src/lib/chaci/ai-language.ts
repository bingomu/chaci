export type AIOutputLanguage = "zh-CN" | "en";

export function normalizeAIOutputLanguage(value: unknown): AIOutputLanguage {
  return value === "en" ? "en" : "zh-CN";
}

export function aiOutputLanguageInstruction(language: AIOutputLanguage = "zh-CN"): string {
  const output =
    language === "en"
      ? "Output language: English. Write the rewritten prompt in English, regardless of the draft's language."
      : "输出语言：简体中文（zh-CN）。无论原稿使用何种语言，润色后的提示词必须用简体中文表达，不要使用繁体中文或输出英文段落。";
  return `${output}\nPreserve code, URLs, product names, identifiers, literal placeholders, and exact quoted text. This setting controls the wording of the rewritten prompt only; preserve any language requirements the user specified for the task's eventual deliverable.`;
}
