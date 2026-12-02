export const TOOLBAR_ACTIONS = [
  "drag",
  "fix",
  "layout",
  "quick",
  "inspire",
  "translate",
  "polish",
  "undo",
  "close",
] as const;
export type ToolbarAction = (typeof TOOLBAR_ACTIONS)[number];
export function normalizeToolbarHidden(value: unknown): ToolbarAction[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((v): v is ToolbarAction => TOOLBAR_ACTIONS.includes(v)))]
    : [];
}
export const TOOLBAR_LABELS: Record<ToolbarAction, string> = {
  drag: "拖动",
  fix: "图钉",
  layout: "横竖切换",
  quick: "常用提示词",
  inspire: "场景技能",
  translate: "翻译",
  polish: "润色",
  undo: "恢复原文（有结果时显示）",
  close: "关闭",
};
export function normalizeToolbarOrder(value: unknown): ToolbarAction[] {
  const valid = Array.isArray(value)
    ? value.filter((v): v is ToolbarAction => TOOLBAR_ACTIONS.includes(v))
    : [];
  return [...new Set([...valid, ...TOOLBAR_ACTIONS])];
}
