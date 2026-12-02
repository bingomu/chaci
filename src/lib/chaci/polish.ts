export function buildPolishPrompt(value: string): string {
  const original = value.trim().replace(/\n{3,}/g, "\n\n");
  if (!original) return "";
  return [
    "请在不改变原意和事实的前提下，润色并重组下面的内容。",
    "",
    "要求：",
    "1. 先理清核心目标与表达逻辑，必要时调整语序。",
    "2. 删除重复和含糊表述，补足必要衔接，但不要编造信息。",
    "3. 使用清晰、自然、具体的中文，并按内容层级合理分段。",
    "4. 如果这是提示词，请保留全部约束条件，整理为便于执行的结构。",
    "5. 只输出润色后的内容，不解释修改过程。",
    "",
    "原文：",
    original,
  ].join("\n");
}
