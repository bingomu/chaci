import {
  createDefaultAIProviderSettings,
  normalizeAIProviderSettings,
  type AIProviderSettings,
} from "../../src/lib/chaci/ai-provider";
import type { AIOutputLanguage } from "../../src/lib/chaci/ai-language";
import {
  resolveTranslationTarget,
  type AITranslationTarget,
} from "../../src/lib/chaci/ai-translation";

export const AI_SETTINGS_KEY = "chaciAIProviderSettingsV1";

export async function readAIProviderSettings(): Promise<AIProviderSettings> {
  const result = await chrome.storage.local.get(AI_SETTINGS_KEY);
  return result[AI_SETTINGS_KEY]
    ? normalizeAIProviderSettings(result[AI_SETTINGS_KEY])
    : createDefaultAIProviderSettings();
}

export async function writeAIProviderSettings(settings: AIProviderSettings) {
  await chrome.storage.local.set({ [AI_SETTINGS_KEY]: normalizeAIProviderSettings(settings) });
}

export async function setAIOutputLanguage(language: AIOutputLanguage) {
  const settings = await readAIProviderSettings();
  settings.outputLanguage = language;
  await writeAIProviderSettings(settings);
}

export async function setAITranslationTarget(target: AITranslationTarget, customTarget?: string) {
  if (target === "custom" && customTarget !== undefined) {
    resolveTranslationTarget(target, customTarget);
  }
  const settings = await readAIProviderSettings();
  settings.translationTarget = target;
  if (customTarget !== undefined) settings.customTranslationTarget = customTarget;
  await writeAIProviderSettings(settings);
}
