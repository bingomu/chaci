import type { GroupId } from "./types";
export interface PresetSnippetSeed { group: GroupId; command: string; title: string; body: string; pinned: boolean }
export const PRESET_SNIPPET_SEEDS: PresetSnippetSeed[] = [
  {
    "group": "enhance",
    "command": "摘录要点",
    "title": "摘录三个要点",
    "body": "从给定文字摘出三个要点，每点保留一个支撑细节。",
    "pinned": true
  },
  {
    "group": "research",
    "command": "标记缺口",
    "title": "列出待核实信息",
    "body": "把有来源的陈述和仍需核实的陈述分开列出。",
    "pinned": true
  },
  {
    "group": "content",
    "command": "列出待办",
    "title": "整理行动清单",
    "body": "将记录转为行动清单，分别写出事项、负责人和完成条件。",
    "pinned": true
  },
  {
    "group": "visual",
    "command": "整理图注",
    "title": "整理图片说明",
    "body": "依次写出画面主体、位置和可直接观察到的细节。",
    "pinned": false
  },
  {
    "group": "video",
    "command": "梳理镜头",
    "title": "整理镜头顺序",
    "body": "按时间顺序列出镜头，每个镜头写明画面和声音。",
    "pinned": false
  },
  {
    "group": "aiDevelopment",
    "command": "明确输入",
    "title": "列出输入与输出",
    "body": "写出一个最小输入样例、预期结果和一个边界情况。",
    "pinned": false
  },
  {
    "group": "acceptance",
    "command": "核对交付",
    "title": "检查交付文件",
    "body": "逐项核对文件名称、格式以及能否正常打开。",
    "pinned": false
  }
];
