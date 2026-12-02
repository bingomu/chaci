import type { PinBarColors, PinBarThemeId, Settings } from "./types";

export const PIN_BAR_THEMES: Record<
  Exclude<PinBarThemeId, "custom">,
  { name: string; colors: PinBarColors }
> = {
  system: {
    name: "跟随系统",
    colors: {
      background: "#fff5df",
      chip: "#efdfbb",
      text: "#30291f",
      hover: "#713d12",
      border: "#bba476",
    },
  },
  cream: {
    name: "奶油米黄 · 默认",
    colors: {
      background: "#fff5df",
      chip: "#efdfbb",
      text: "#30291f",
      hover: "#713d12",
      border: "#bba476",
    },
  },
  graphite: {
    name: "曜石黑",
    colors: {
      background: "#14161b",
      chip: "#1d2027",
      text: "#aeb2ba",
      hover: "#f2c966",
      border: "#373c45",
    },
  },
  paper: {
    name: "暖白",
    colors: {
      background: "#f6f1e7",
      chip: "#e9dfcf",
      text: "#3e3a34",
      hover: "#8b4b00",
      border: "#a99c89",
    },
  },
  ocean: {
    name: "深海蓝",
    colors: {
      background: "#10243a",
      chip: "#173451",
      text: "#b9c9d8",
      hover: "#ffd166",
      border: "#3a6284",
    },
  },
  forest: {
    name: "墨绿",
    colors: {
      background: "#102c25",
      chip: "#174036",
      text: "#bfd3cc",
      hover: "#f4d35e",
      border: "#3e6d5e",
    },
  },
  plum: {
    name: "紫夜",
    colors: {
      background: "#2a1735",
      chip: "#3a2049",
      text: "#d8c5df",
      hover: "#ffd166",
      border: "#654478",
    },
  },
};

export const DEFAULT_PIN_BAR_CUSTOM_COLORS: PinBarColors = {
  background: "#18202b",
  chip: "#243246",
  text: "#d4dbe5",
  hover: "#ffcf66",
  border: "#52657d",
};

const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export function normalizePinBarColors(value: Partial<PinBarColors> | undefined): PinBarColors {
  return Object.fromEntries(
    Object.entries(DEFAULT_PIN_BAR_CUSTOM_COLORS).map(([key, fallback]) => {
      const candidate = value?.[key as keyof PinBarColors];
      return [
        key,
        typeof candidate === "string" && COLOR_PATTERN.test(candidate)
          ? candidate.toLowerCase()
          : fallback,
      ];
    }),
  ) as unknown as PinBarColors;
}

export function resolvePinBarColors(
  settings: Pick<Settings, "pinBarTheme" | "pinBarCustomColors">,
  systemDark = false,
): PinBarColors {
  if (settings.pinBarTheme === "system")
    return PIN_BAR_THEMES[systemDark ? "graphite" : "cream"].colors;
  if (settings.pinBarTheme === "custom") return normalizePinBarColors(settings.pinBarCustomColors);
  return PIN_BAR_THEMES[settings.pinBarTheme]?.colors ?? PIN_BAR_THEMES.graphite.colors;
}

export function hexToRgbChannels(hex: string): string {
  const safe = COLOR_PATTERN.test(hex) ? hex.slice(1) : "14161b";
  return `${Number.parseInt(safe.slice(0, 2), 16)},${Number.parseInt(safe.slice(2, 4), 16)},${Number.parseInt(safe.slice(4, 6), 16)}`;
}
