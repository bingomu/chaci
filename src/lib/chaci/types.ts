export const GROUP_ORDER = [
  "enhance",
  "research",
  "content",
  "visual",
  "video",
  "aiDevelopment",
  "acceptance",
] as const;

export type GroupId = (typeof GROUP_ORDER)[number];

export type SiteCategory = "chat" | "visual" | "other";

export type PinBarThemeId =
  "system" | "cream" | "graphite" | "paper" | "ocean" | "forest" | "plum" | "custom";

export interface PinBarColors {
  background: string;
  chip: string;
  text: string;
  hover: string;
  border: string;
}

export type Scope =
  { type: "all" } | { type: "chat" } | { type: "visual" } | { type: "hosts"; hosts: string[] };

export interface Snippet {
  taskTags?: string[];
  id: string;
  command: string;
  title: string;
  body: string;
  group: GroupId;
  pinned: boolean;
  appendOnSend: boolean;
  scope: Scope;
  enabled: boolean;
  builtin: boolean;
  updatedAt: number;
}

export interface Site {
  protocol?: "http:" | "https:";
  id: string;
  name: string;
  hosts: string[];
  category: SiteCategory;
  enabled: boolean;
  builtin: boolean;
}

export interface Settings {
  assistance: import("./creative-assistant").AssistanceSettings;
  slashEnabled: boolean;
  paletteEnabled: boolean;
  paletteKey: "mod+k";
  autocompleteEnabled: boolean;
  pinBarEnabled: boolean;
  pinBarLayout: "horizontal" | "vertical";
  pinBarPlacement: "editor" | "right";
  pinBarOrder: import("./toolbar").ToolbarAction[];
  pinBarHidden: import("./toolbar").ToolbarAction[];
  pinBarOpacity: number;
  pinBarTheme: PinBarThemeId;
  pinBarCustomColors: PinBarColors;
}

export interface ChaciStore {
  version: 1;
  snippets: Snippet[];
  sites: Site[];
  settings: Settings;
  extraHosts: string[];
}

export const GROUP_LABELS: Record<GroupId, string> = {
  enhance: "增强",
  research: "研究",
  content: "内容",
  visual: "视觉",
  video: "视频",
  aiDevelopment: "AI开发",
  acceptance: "验收",
};

export const SCOPE_LABELS: Record<Scope["type"], string> = {
  all: "所有站点",
  chat: "对话类",
  visual: "视觉类",
  hosts: "指定站点",
};
