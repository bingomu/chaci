import type { CreativeProfile } from "./creative-assistant";
export const CREATIVE_PRESET_VERSION = 1;
export const BUILTIN_CREATIVE_PROFILES: CreativeProfile[] = [
  {
    "id": "auto",
    "name": "自动识别 / 自由探索",
    "category": "auto",
    "creativeType": "",
    "focus": "",
    "requirements": "",
    "outputMode": "auto"
  }
];
export const MAX_CREATIVE_PROFILES = 35;
